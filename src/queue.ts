import { chmodSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  const event=Observation.parse(input);let db:DatabaseSync|undefined;
  try {
    db=inbox(home);const queue=db;
    return transaction(queue,()=>{
      if(queue.prepare('SELECT id FROM pending WHERE id=?').get(event.id))return true;
      const count=(queue.prepare('SELECT COUNT(*) n FROM pending').get() as {n:number}).n;
      if(count>=limit)return false;
      queue.prepare('INSERT INTO pending VALUES(?,?,?,?,?)').run(event.id,event.repoId,event.worktree,JSON.stringify(event),event.timestamp);return true;
    });
  }catch(e){if(/busy|locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(e instanceof Error?e.message:String(e)))return false;throw e;}
  finally{db?.close();}
}
export function drainQueue(store:Store,repo:Repository,limit=100,budgetMs=Infinity):number {
  if(!existsSync(join(store.home,'queue.sqlite'))||store.config(repo).paused)return 0;
  const queue=inbox(store.home);
  try {
    return transaction(queue,()=>{
      const rows=queue.prepare('SELECT id,data FROM pending WHERE repo_id=? AND worktree=? ORDER BY created_at,id LIMIT ?').all(repo.id,repo.worktree,limit) as unknown as Queued[];
      let count=0;const started=performance.now();
      for(const row of rows) {
        if(performance.now()-started>=budgetMs)break;
        const parsed=Observation.safeParse((()=>{try{return JSON.parse(row.data) as unknown;}catch{return null;}})());
        if(parsed.success&&parsed.data.repoId===repo.id&&parsed.data.worktree===repo.worktree) {
          // If a crash follows this commit, queue rollback replays the exact same ID.
          // Main-store uniqueness makes that retry safe without two-DB transactions.
          store.tx(()=>store.insertObservation(parsed.data));
          observeEnforcement(new Engine(store,repo),parsed.data);count++;
        }
        queue.prepare('DELETE FROM pending WHERE id=?').run(row.id);
      }
      return count;
    });
  }finally{queue.close();}
}
export function deleteQueuedRepository(home:string,repoId:string):number {
  if(!existsSync(join(home,'queue.sqlite')))return 0;
  const queue=inbox(home);try{return transaction(queue,()=>Number(queue.prepare('DELETE FROM pending WHERE repo_id=?').run(repoId).changes));}finally{queue.close();}
}
