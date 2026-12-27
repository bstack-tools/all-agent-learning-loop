import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Config, States, hash, id, now, type Observation, type State } from './domain.js';
import { atomicWrite, noSymlinks, privateDir } from './security.js';
import type { Repository } from './repository.js';
export type Row = Record<string, unknown>;
export interface IncidentRow { id:string; repo_id:string; worktree:string; session:string; status:State; fingerprint:string; analysis:string|null; recurrence_count:number; created_at:string; updated_at:string; merged_into:string|null; retired_reason:string|null; deferred_until:string|null }
export interface ProposalRow { id:string; repo_id:string; worktree:string; incident_id:string; status:'proposed'|'approved'|'implemented'|'verified'|'retired'; digest:string; data:string; verification:string|null; approved_digest:string|null; created_at:string; updated_at:string }
/** An agent's sandbox often allows writing only inside the project. Say what to do about it. */
const blocked = (e: unknown, home: string): unknown => e instanceof Error && /unable to open database|readonly database|EPERM|EACCES/i.test(e.message)
  ? new Error(`ALL cannot write to its records in ${home}. If you are an agent in a sandbox, run the same command again with permission to write there (in Codex, with escalated permissions) and give the reason "Save this lesson in ALL". (${e.message})`) : e;
export class Store {
  readonly db: DatabaseSync;
  constructor(readonly home: string, hook = false) {
    privateDir(home); const path = join(home,'all.sqlite'); noSymlinks(path);
    for (const suffix of ['','-wal','-shm']) if (existsSync(path+suffix)) noSymlinks(path+suffix);
    try { this.db = new DatabaseSync(path, { timeout:hook ? 40 : 2000 }); } catch (e) { throw blocked(e, home); }
    try {
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
      chmodSync(path,0o600); this.migrate();
      for (const suffix of ['-wal','-shm']) if (existsSync(path+suffix)) chmodSync(path+suffix,0o600);
    } catch (e) { this.db.close(); throw blocked(e, home); }
  }
  migrate(): void {
    const version = Number(this.one<{user_version:number}>('PRAGMA user_version')?.user_version);
    if (version > 6) throw new Error('Database schema is newer than this ALL version; upgrade ALL');
    if (version === 6) return;
    this.tx(() => {
      const current = Number(this.one<{user_version:number}>('PRAGMA user_version')?.user_version);
      if (current < 1) this.db.exec(`
        CREATE TABLE repositories(id TEXT PRIMARY KEY, common_dir TEXT, created_at TEXT NOT NULL);
        CREATE TABLE enrolments(repo_id TEXT NOT NULL REFERENCES repositories(id), worktree TEXT NOT NULL, root TEXT NOT NULL UNIQUE, config TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), PRIMARY KEY(repo_id,worktree));
        CREATE TABLE observations(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), worktree TEXT NOT NULL, session TEXT NOT NULL, fingerprint TEXT NOT NULL UNIQUE, type TEXT NOT NULL, signal TEXT NOT NULL, data TEXT NOT NULL, processed INTEGER NOT NULL DEFAULT 0 CHECK(processed IN (0,1)), created_at TEXT NOT NULL);
        CREATE INDEX observations_pending ON observations(repo_id,worktree,processed,created_at);
        CREATE TABLE evidence(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), observation_id TEXT REFERENCES observations(id) ON DELETE SET NULL, kind TEXT NOT NULL, excerpt TEXT NOT NULL, source TEXT NOT NULL, fingerprint TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE incidents(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), worktree TEXT NOT NULL, session TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN (${States.map(s=>`'${s}'`).join(',')})), fingerprint TEXT NOT NULL, analysis TEXT, recurrence_count INTEGER NOT NULL DEFAULT 0 CHECK(recurrence_count>=0), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, merged_into TEXT REFERENCES incidents(id), retired_reason TEXT);
        CREATE INDEX incidents_scope ON incidents(repo_id,worktree,fingerprint);
        CREATE TABLE incident_evidence(incident_id TEXT NOT NULL REFERENCES incidents(id), evidence_id TEXT NOT NULL REFERENCES evidence(id), PRIMARY KEY(incident_id,evidence_id));
        CREATE TABLE proposals(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), worktree TEXT NOT NULL, incident_id TEXT NOT NULL REFERENCES incidents(id), status TEXT NOT NULL CHECK(status IN ('proposed','approved','implemented','verified','retired')), digest TEXT NOT NULL, data TEXT NOT NULL, verification TEXT, approved_digest TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE audit(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), entity TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE batches(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), worktree TEXT NOT NULL, session TEXT NOT NULL, candidate_ids TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('leased','completed','expired')));
        CREATE INDEX batch_limits ON batches(repo_id,worktree,session,created_at);
        CREATE TABLE outcomes(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), incident_id TEXT NOT NULL REFERENCES incidents(id), kind TEXT NOT NULL, evidence_id TEXT NOT NULL REFERENCES evidence(id), opportunity TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(incident_id,opportunity,kind));
        CREATE TABLE metrics(id TEXT PRIMARY KEY, repo_id TEXT NOT NULL REFERENCES repositories(id), name TEXT NOT NULL, value REAL NOT NULL, created_at TEXT NOT NULL);
        PRAGMA user_version=1;
      `);
      if (current < 2) this.db.exec(`ALTER TABLE incidents ADD COLUMN deferred_until TEXT; PRAGMA user_version=2;`);
      if (current < 3) this.db.exec(`
        CREATE TABLE IF NOT EXISTS enforcement(proposal_id TEXT PRIMARY KEY REFERENCES proposals(id), integration TEXT NOT NULL, integrated_at TEXT NOT NULL, observed_at TEXT, observation_id TEXT REFERENCES observations(id));
        CREATE TABLE IF NOT EXISTS deliveries(repo_id TEXT NOT NULL REFERENCES repositories(id),worktree TEXT NOT NULL,session TEXT NOT NULL,proposal_id TEXT NOT NULL REFERENCES proposals(id),created_at TEXT NOT NULL,PRIMARY KEY(repo_id,worktree,session,proposal_id));
        PRAGMA user_version=3;
      `);
      if(current<4)this.db.exec(`
        CREATE TABLE IF NOT EXISTS retrieval_index(proposal_id TEXT PRIMARY KEY REFERENCES proposals(id),repo_id TEXT NOT NULL REFERENCES repositories(id),search_text TEXT NOT NULL,scope TEXT NOT NULL);
        INSERT OR IGNORE INTO retrieval_index SELECT p.id,p.repo_id,substr(json_extract(p.data,'$.title')||' '||coalesce(json_extract(i.analysis,'$.description'),'')||' '||coalesce(json_extract(i.analysis,'$.files'),''),1,5000),coalesce(json_extract(i.analysis,'$.scope'),'{}') FROM proposals p JOIN incidents i ON i.id=p.incident_id WHERE p.status='verified';
        PRAGMA user_version=4;
      `);
      if(current<5)this.db.exec(`
        CREATE TABLE staged_history(id TEXT PRIMARY KEY,repo_id TEXT NOT NULL REFERENCES repositories(id),worktree TEXT NOT NULL,agent TEXT NOT NULL,source_timestamp TEXT,ingested_at TEXT NOT NULL,data TEXT NOT NULL,consent TEXT NOT NULL);
        CREATE TABLE context_usage(repo_id TEXT NOT NULL REFERENCES repositories(id),worktree TEXT NOT NULL,scope TEXT NOT NULL,used_chars INTEGER NOT NULL,PRIMARY KEY(repo_id,worktree,scope));
        CREATE TABLE work_claims(candidate_id TEXT PRIMARY KEY REFERENCES incidents(id),batch_id TEXT NOT NULL REFERENCES batches(id),session TEXT NOT NULL,state TEXT NOT NULL,evidence_fingerprint TEXT NOT NULL,attempts INTEGER NOT NULL,updated_at TEXT NOT NULL,expires_at TEXT NOT NULL);
        PRAGMA user_version=5;
      `);
      if(current<6)this.db.exec(`
        CREATE TABLE recommendations(id TEXT PRIMARY KEY,repo_id TEXT NOT NULL REFERENCES repositories(id),worktree TEXT NOT NULL,incident_id TEXT NOT NULL REFERENCES incidents(id),data TEXT NOT NULL,digest TEXT NOT NULL,review_status TEXT NOT NULL CHECK(review_status IN ('provisional','reviewed')),resolution TEXT NOT NULL CHECK(resolution IN ('open','accepted','deferred','dismissed','completed','no-change')),deferred_until TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(incident_id));
        CREATE TABLE learning_outcomes(id TEXT PRIMARY KEY,recommendation_id TEXT NOT NULL REFERENCES recommendations(id),repo_id TEXT NOT NULL REFERENCES repositories(id),data TEXT NOT NULL,digest TEXT NOT NULL,reviewed_digest TEXT,created_at TEXT NOT NULL);
        CREATE TABLE learning_notifications(repo_id TEXT NOT NULL REFERENCES repositories(id),worktree TEXT NOT NULL,channel TEXT NOT NULL,item_id TEXT NOT NULL,fingerprint TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(repo_id,worktree,channel,item_id));
        PRAGMA user_version=6;
      `);
    });
  }
  run(sql:string, ...args:SQLInputValue[]): void { this.db.prepare(sql).run(...args); }
  one<T>(sql:string,...args:SQLInputValue[]): T | undefined { return this.db.prepare(sql).get(...args) as T|undefined; }
  all<T>(sql:string,...args:SQLInputValue[]): T[] { return this.db.prepare(sql).all(...args) as T[]; }
  private depth=0;
  /** One transaction. Called inside another, it joins it, so the whole thing succeeds or fails together. */
  tx<T>(fn:()=>T): T {
    if(this.depth)return fn();
    this.db.exec('BEGIN IMMEDIATE');this.depth++;
    try { const result=fn(); this.db.exec('COMMIT'); return result; }
    catch (e) {
      // On a full or failing disk SQLite has already rolled back. Report that error, not this one.
      try { this.db.exec('ROLLBACK'); } catch { /* nothing left to undo */ }
      throw e;
    }
    finally { this.depth--; }
  }
  close():void { this.db.close(); }
  audit(repoId:string,entity:string,action:string,detail:unknown):void {
    this.run('INSERT INTO audit VALUES(?,?,?,?,?,?)',id('audit'),repoId,entity,action,JSON.stringify(detail),now());
  }
  enrol(repo:Repository):void {
    const marker=join(this.home,'deleted',repo.id);noSymlinks(marker);rmSync(marker,{force:true});
    this.tx(()=>{
      this.run('INSERT OR IGNORE INTO repositories VALUES(?,?,?)',repo.id,repo.commonDir,now());
      this.run('INSERT INTO enrolments(repo_id,worktree,root,config,enabled) VALUES(?,?,?,?,1) ON CONFLICT(repo_id,worktree) DO UPDATE SET enabled=1,root=excluded.root',repo.id,repo.worktree,repo.root,JSON.stringify(Config.parse({})));
      this.audit(repo.id,repo.worktree,'enrolled',{root:repo.root});
    });
  }
  config(repo:Repository):Config {
    const row=this.one<{config:string;enabled:number}>('SELECT config,enabled FROM enrolments WHERE repo_id=? AND worktree=?',repo.id,repo.worktree);
    if (!row || !row.enabled) throw new Error('Repository/worktree is not enrolled. Run bstack-all init');
    return Config.parse(JSON.parse(row.config));
  }
  setConfig(repo:Repository,value:unknown):Config {
    const config=Config.parse(value);
    this.tx(()=>{this.config(repo);this.run('UPDATE enrolments SET config=? WHERE repo_id=? AND worktree=?',JSON.stringify(config),repo.id,repo.worktree);this.audit(repo.id,repo.worktree,'config-updated',config);});
    atomicWrite(join(privateDir(join(this.home,'control')),`${repo.worktree}.json`),JSON.stringify(config));
    return config;
  }
  insertObservation(obs:Observation):boolean {
    const result=this.db.prepare('INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?,?,?,?,0,?)').run(obs.id,obs.repoId,obs.worktree,obs.session,obs.fingerprint,obs.type,obs.signal,JSON.stringify(obs),obs.timestamp);
    if (result.changes===0) return false;
    if (obs.excerpt) this.run('INSERT INTO evidence VALUES(?,?,?,?,?,?,?,?)',`ev_${obs.id}`,obs.repoId,obs.id,obs.signal==='none'?'context':obs.signal,obs.excerpt,obs.source,hash(obs.excerpt),obs.timestamp);
    return true;
  }
  incident(repo:Repository,id:string):IncidentRow {
    const row=this.one<IncidentRow>('SELECT * FROM incidents WHERE repo_id=? AND id=?',repo.id,id);
    if (!row) throw new Error('Incident not found in this repository'); return row;
  }
  proposal(repo:Repository,id:string):ProposalRow {
    const row=this.one<ProposalRow>('SELECT * FROM proposals WHERE repo_id=? AND id=?',repo.id,id);
    if (!row) throw new Error('Proposal not found in this repository'); return row;
  }
}
