import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { Store } from '../dist/storage.js';
import { repository } from '../dist/repository.js';
import { normalise } from '../dist/adapters.js';
import { capture, queueObservation, drainQueue, manualObservation } from '../dist/capture.js';
import { Engine } from '../dist/engine.js';
import { temp, incident, decision, git, write, commit, cliPath, hookPath } from './helpers.mjs';

test('observation writes and candidate generation are idempotent, not recurrences',t=>{
  const ctx=temp(t);const o=manualObservation(ctx.repo,'I asked for the card click','same');
  ctx.store.tx(()=>{assert.equal(ctx.store.insertObservation(o),true);assert.equal(ctx.store.insertObservation(o),false);});
  assert.equal(ctx.engine.process(),1);assert.equal(ctx.engine.process(),0);
  assert.equal(ctx.store.one('SELECT COUNT(*) n FROM incidents').n,1);assert.equal(ctx.store.one('SELECT recurrence_count n FROM incidents').n,0);
});
test('repository identity isolates same-name clones and shares Git worktree history',t=>{
  const ctx=temp(t);write(ctx.root,'file','ok');commit(ctx.root,'initial');
  const other=join(ctx.base,'other','project with spaces');mkdirSync(other,{recursive:true});git(other,'init','-q');assert.notEqual(repository(other).id,ctx.repo.id);
  const worktree=join(ctx.base,'worktree');git(ctx.root,'worktree','add','-qb','alternate',worktree);
  const r=repository(worktree);assert.equal(r.id,ctx.repo.id);assert.notEqual(r.worktree,ctx.repo.worktree);assert.throws(()=>ctx.store.config(r));
  ctx.store.enrol(r);const i=incident(ctx);assert.throws(()=>new Engine(ctx.store,r).analyse(decision(ctx,i)),/worktree/);
  const nongit=join(ctx.base,'plain');mkdirSync(nongit);assert.equal(repository(nongit).id,repository(nongit).id);assert.notEqual(repository(nongit).id,ctx.repo.id);
});
test('transient verification failures stay unconfirmed and exploratory commands do not create candidates',t=>{
  const ctx=temp(t);
  const event=(tool_use_id,command)=>({session_id:'s',cwd:ctx.root,hook_event_name:'PostToolUse',tool_use_id,tool_input:{command},tool_response:{exit_code:1,stderr:'expected exploration'}});
  capture(ctx.home,ctx.repo,'codex',event('1','rg absent'));ctx.engine.process();assert.equal(ctx.store.all('SELECT * FROM incidents').length,0);
  capture(ctx.home,ctx.repo,'codex',event('2','npm test'));ctx.engine.process();assert.equal(ctx.store.all('SELECT * FROM incidents').length,0);
  capture(ctx.home,ctx.repo,'codex',event('3','npm test'));capture(ctx.home,ctx.repo,'codex',event('4','npm test'));ctx.engine.process();
  assert(ctx.store.all('SELECT * FROM incidents').every(i=>i.status==='candidate'));
});
test('bounded inbox recovers malformed records and duplicate replay',t=>{
  const ctx=temp(t);const o=manualObservation(ctx.repo,'I asked for clicking','queue');
  assert(queueObservation(ctx.home,o));assert(queueObservation(ctx.home,o));
  const queue=new DatabaseSync(join(ctx.home,'queue.sqlite'));
  queue.prepare('INSERT INTO pending VALUES(?,?,?,?,?)').run('malformed',ctx.repo.id,ctx.repo.worktree,'{partial',new Date().toISOString());queue.close();
  assert.equal(drainQueue(ctx.store,ctx.repo),1);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations').n,1);assert.equal(drainQueue(ctx.store,ctx.repo),0);
});
test('Stop analysis is bounded, leased, backoff aware, and recursion safe',t=>{
  const ctx=temp(t);incident(ctx);
  const stop={session_id:'s',cwd:ctx.root,hook_event_name:'Stop',stop_hook_active:false};
  const first=capture(ctx.home,ctx.repo,'codex',stop);assert.equal(first.output.decision,'block');
  assert.equal(capture(ctx.home,ctx.repo,'codex',stop).output,null);
  assert.equal(capture(ctx.home,ctx.repo,'codex',{...stop,stop_hook_active:true}).output,null);
  assert.equal(capture(ctx.home,ctx.repo,'claude-code',{...stop,session_id:'other'}).output,null);
  assert.equal(ctx.store.one('SELECT COUNT(*) n FROM batches').n,1);
  ctx.store.run("UPDATE batches SET expires_at='2000-01-01T00:00:00.000Z'");
  assert.equal(ctx.engine.claimBatch('fresh'),null);assert.equal(ctx.store.one('SELECT status FROM batches').status,'expired');
});
test('prompt fallback, pause controls and task background work are respected',t=>{
  const ctx=temp(t);incident(ctx);ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),stopContinuation:false});
  assert.equal(capture(ctx.home,ctx.repo,'claude-code',{session_id:'s',cwd:ctx.root,hook_event_name:'Stop'}).output,null);
  const next=capture(ctx.home,ctx.repo,'claude-code',{session_id:'s',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'Continue work'});assert(next.output.hookSpecificOutput.additionalContext.includes('bounded learning batch'));
  const before=ctx.store.one('SELECT COUNT(*) n FROM observations').n;
  ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),paused:true});
  assert.equal(capture(ctx.home,ctx.repo,'codex',{session_id:'paused',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'I asked for a fix'}).captured,false);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations').n,before);
});
test('schema migration from v1 preserves data and future versions are rejected',t=>{
  const ctx=temp(t);const i=incident(ctx);ctx.store.close();
  const db=new DatabaseSync(join(ctx.home,'all.sqlite'));db.exec('DROP TABLE learning_notifications; DROP TABLE learning_outcomes; DROP TABLE recommendations; DROP TABLE work_claims; DROP TABLE staged_history; DROP TABLE context_usage; ALTER TABLE incidents DROP COLUMN deferred_until; PRAGMA user_version=1;');db.close();
  const updated=new Store(ctx.home);assert.equal(updated.one('PRAGMA user_version').user_version,6);assert.equal(updated.incident(ctx.repo,i.id).status,'candidate');updated.close();
  const future=new DatabaseSync(join(ctx.home,'all.sqlite'));future.exec('PRAGMA user_version=999');future.close();assert.throws(()=>new Store(ctx.home),/newer/);
});
test('capture fails open on malformed/oversized events without touching repositories',t=>{
  const ctx=temp(t);
  for(const input of ['{bad',JSON.stringify({session_id:'x',cwd:ctx.root,hook_event_name:'FutureEvent'}),'x'.repeat(270000)]){
    const output=execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--repo',ctx.root,'--data',ctx.home,'--agent','codex'],{input,encoding:'utf8'});assert.equal(output,'');
  }
  assert.equal(ctx.store.all('SELECT * FROM observations').length,0);
});
test('concurrent process capture persists each observation once with durable queue recovery',async t=>{
  const ctx=temp(t);
  const script=`import {Store} from ${JSON.stringify(new URL('../dist/storage.js',import.meta.url).href)};import {capture} from ${JSON.stringify(new URL('../dist/capture.js',import.meta.url).href)};const repo=${JSON.stringify(ctx.repo)};for(let i=0;i<10;i++)capture(${JSON.stringify(ctx.home)},repo,'codex',{session_id:'parallel-'+process.argv[1],turn_id:String(i),cwd:repo.root,hook_event_name:'UserPromptSubmit',prompt:'I asked for click behaviour'});`;
  await Promise.all(Array.from({length:4},(_,i)=>new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,['--disable-warning=ExperimentalWarning','--input-type=module','-e',script,String(i)],{stdio:['ignore','pipe','pipe']});let err='';p.stderr.on('data',s=>err+=s);p.on('error',reject);p.on('close',code=>code===0?resolve():reject(new Error(err)));
  })));
  drainQueue(ctx.store,ctx.repo,1000);ctx.engine.process();assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations').n,40);
  assert.equal(ctx.store.one('SELECT COUNT(*) n FROM incidents').n,4);
});
test('retention removes expired excerpts while preserving lineage and explicit recurrence idempotency',t=>{
  const ctx=temp(t);const i=incident(ctx);const evidence=ctx.engine.evidence(i.id)[0];
  ctx.engine.outcome(i.id,'known-encounter',evidence.id,'attempt-2');ctx.engine.outcome(i.id,'known-encounter',evidence.id,'attempt-2');
  assert.equal(ctx.store.incident(ctx.repo,i.id).recurrence_count,1);
  assert.throws(()=>ctx.engine.outcome(i.id,'prevented','unrelated','attempt-3'));
  ctx.store.run("UPDATE evidence SET created_at='2000-01-01T00:00:00.000Z'");ctx.store.run("UPDATE observations SET created_at='2000-01-01T00:00:00.000Z'");
  assert(ctx.engine.retention()>0);assert.equal(ctx.engine.evidence(i.id)[0].excerpt,'[expired by retention]');assert.equal(JSON.parse(ctx.store.one('SELECT data FROM observations').data).excerpt,'');
});

test('unfinished prompt-offered batch gets one Stop continuation and cannot loop',t=>{
  const ctx=temp(t);incident(ctx);
  const offered=capture(ctx.home,ctx.repo,'claude-code',{session_id:'same-session',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'Please finish the current task'});
  assert(offered.output.hookSpecificOutput.additionalContext.includes('bounded learning batch'));
  const stop={session_id:'same-session',cwd:ctx.root,hook_event_name:'Stop',stop_hook_active:false};
  assert.equal(capture(ctx.home,ctx.repo,'claude-code',stop).output.decision,'block');
  assert.equal(capture(ctx.home,ctx.repo,'claude-code',stop).output,null);
  assert.equal(capture(ctx.home,ctx.repo,'claude-code',{...stop,stop_hook_active:true}).output,null);
  assert.equal(ctx.store.one('SELECT COUNT(*) n FROM batches').n,1);
  assert.equal(ctx.store.one("SELECT COUNT(*) n FROM audit WHERE action='stop-continuation'").n,1);
});
