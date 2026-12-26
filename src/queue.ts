import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spoolObservation, drainSpool, deleteSpooledRepository } from './spool.js';
import { recordHealth } from './health.js';
import { Engine } from './engine.js';
import { observeEnforcement } from './integration.js';
import { Observation } from './domain.js';
import type { Repository } from './repository.js';
import { Store } from './storage.js';
import { noSymlinks, privateDir } from './security.js';
interface Queued {id:string;data:string}
// An independent inbox database can accept an observation while the primary
// lifecycle DB is locked. Capacity checks, consumption and deletion are atomic.
function inbox(home:string):DatabaseSync {
  privateDir(home);const path=join(home,'queue.sqlite');
  for(const suffix of ['','-wal','-shm'])if(existsSync(path+suffix))noSymlinks(path+suffix);
  const db=new DatabaseSync(path,{timeout:40});
  try {
    chmodSync(path,0o600);db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;');
    const version=(db.prepare('PRAGMA user_version').get() as {user_version:number}).user_version;
    if(version>1)throw new Error('Inbox schema is newer than this ALL version');
    db.exec('CREATE TABLE IF NOT EXISTS pending(id TEXT PRIMARY KEY,repo_id TEXT NOT NULL,worktree TEXT NOT NULL,data TEXT NOT NULL,created_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS pending_scope ON pending(repo_id,worktree,created_at); PRAGMA user_version=1;');
    for(const suffix of ['-wal','-shm'])if(existsSync(path+suffix))chmodSync(path+suffix,0o600);
    return db;
  }catch(e){db.close();throw e;}
}
function transaction<T>(db:DatabaseSync,fn:()=>T):T {
  db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
}
export function queueObservation(home:string,input:Observation,limit=1000):boolean {
  const event=Observation.parse(input);if(existsSync(join(home,'deleted',event.repoId)))return false;let db:DatabaseSync|undefined;
  try {
    db=inbox(home);const queue=db;
    return transaction(queue,()=>{
      if(queue.prepare('SELECT id FROM pending WHERE id=?').get(event.id))return true;
      const count=(queue.prepare('SELECT COUNT(*) n FROM pending').get() as {n:number}).n;
      if(count>=limit)return false;
      queue.prepare('INSERT INTO pending VALUES(?,?,?,?,?)').run(event.id,event.repoId,event.worktree,JSON.stringify(event),event.timestamp);if(existsSync(join(home,'deleted',event.repoId))){queue.prepare('DELETE FROM pending WHERE id=?').run(event.id);return false;}return true;
    });
  }catch(e){if(/busy|locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(e instanceof Error?e.message:String(e)))return spoolObservation(home,event,limit);throw e;}
  finally{db?.close();}
}
export function drainQueue(store:Store,repo:Repository,limit=100,budgetMs=Infinity):number {
  if(store.config(repo).paused)return 0;
  const started=performance.now();let count=drainSpool(store,repo,limit,budgetMs);
  if(!existsSync(join(store.home,'queue.sqlite'))||count>=limit)return count;
  let queue:DatabaseSync|undefined;
  try {
    queue=inbox(store.home);
    // Do not hold the inbox writer lock while committing to the primary store.
    const rows=queue.prepare('SELECT id,data FROM pending WHERE repo_id=? AND worktree=? ORDER BY created_at,id LIMIT ?').all(repo.id,repo.worktree,limit-count) as unknown as Queued[];
    for(const row of rows) {
      if(performance.now()-started>=budgetMs)break;
      const parsed=Observation.safeParse((()=>{try{return JSON.parse(row.data) as unknown;}catch{return null;}})());
      if(!parsed.success){recordHealth(store.home,'capture-rejected',repo.id);queue.prepare('DELETE FROM pending WHERE id=?').run(row.id);continue;}
      const obs=parsed.data;
      if(obs.repoId!==repo.id||obs.worktree!==repo.worktree)throw new Error('Inbox scope mismatch');
      store.tx(()=>store.insertObservation(obs));observeEnforcement(new Engine(store,repo),obs);
      queue.prepare('DELETE FROM pending WHERE id=?').run(row.id);count++;
    }
  }catch(e){if(!/busy|locked/i.test(String(e)))throw e;}
  finally{queue?.close();}
  return count;
}
export function deleteQueuedRepository(home:string,repoId:string):number {
  const spooled=deleteSpooledRepository(home,repoId);
  if(!existsSync(join(home,'queue.sqlite')))return spooled;
  const queue=inbox(home);try{return spooled+transaction(queue,()=>Number(queue.prepare('DELETE FROM pending WHERE repo_id=?').run(repoId).changes));}finally{queue.close();}
}
