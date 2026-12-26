import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { hash } from '../dist/domain.js';
import { Engine } from '../dist/engine.js';
import { repository } from '../dist/repository.js';
import { Store } from '../dist/storage.js';
import { queueObservation, drainQueue, manualObservation } from '../dist/capture.js';
import { install, uninstall, withLock } from '../dist/installer.js';
import { verify, verificationPlan, approve, apply, execute } from '../dist/verification.js';
import { deleteRepositoryData } from '../dist/privacy.js';
import { temp, hosts, write, commit, git, confirmed, incident, decision, fixture, proposal } from './helpers.mjs';

test('re-init followed by uninstall preserves config changes made after original installation',t=>{
  const ctx=temp(t);write(ctx.root,'.codex/hooks.json','{}\n');install(ctx.store,ctx.repo,['codex'],false,hosts);
  const path=join(ctx.root,'.codex/hooks.json'),json=JSON.parse(readFileSync(path));json.userAddedAfterInstall='preserve me';writeFileSync(path,JSON.stringify(json));
  install(ctx.store,ctx.repo,['codex'],false,hosts);uninstall(ctx.store,ctx.repo);
  assert.equal(JSON.parse(readFileSync(path)).userAddedAfterInstall,'preserve me');assert.equal(JSON.parse(readFileSync(path)).hooks,undefined);
});
test('verification rejects a safeguard that changes historical implementation inputs',async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);
  const mutator="import {readFileSync,writeFileSync} from 'node:fs';const source=readFileSync('app.mjs','utf8');writeFileSync('app.mjs',source.replace('return false','return true'));if(source.includes('return false')){console.error('CARD_INTERACTION_REQUIRED');process.exit(1);}\n";
  const p=ctx.engine.propose(proposal(ctx,i,refs,{files:[{path:'mutator.mjs',content:mutator}],verification:{...proposal(ctx,i,refs).verification,command:{executable:'node',args:['mutator.mjs'],timeoutMs:5000}}}));
  const result=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert.equal(result.passed,false);assert.match(result.reason,/inputsUnchanged=false/);assert.throws(()=>approve(ctx.engine,p.id,p.digest));
});
test('all semantic and proposal metadata is checked for secrets before storage',t=>{
  const ctx=temp(t),refs=fixture(ctx),i=incident(ctx);const d=decision(ctx,i);
  assert.throws(()=>ctx.engine.analyse({...d,description:'password=REVIEW_SECRET_12345'}),/secret/);assert.equal(ctx.store.incident(ctx.repo,i.id).analysis,null);
  ctx.engine.analyse(d);ctx.engine.confirmAnalysis(i.id,hash(ctx.store.incident(ctx.repo,i.id).analysis));
  for(const metadata of [{rationale:'API_KEY=REVIEW_SECRET_12345'},{maintenanceCost:'Bearer REVIEW_SECRET_12345'},{title:'token=REVIEW_SECRET_12345'}])assert.throws(()=>ctx.engine.propose(proposal(ctx,i,refs,metadata)),/secret/);
  assert.equal(ctx.store.all('SELECT * FROM proposals').length,0);
});
test('queue filtering cannot starve a repository and transactional capacity enforces its configured bound',t=>{
  const ctx=temp(t),otherRoot=join(ctx.base,'other-repo');mkdirSync(otherRoot);const other=repository(otherRoot);ctx.store.enrol(other);
  for(let n=0;n<30;n++)queueObservation(ctx.home,manualObservation(other,'I asked for a different card',`other-${n}`));
  queueObservation(ctx.home,manualObservation(ctx.repo,'You forgot clicking','active'));
  assert.equal(drainQueue(ctx.store,ctx.repo,1),1);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations WHERE repo_id=?',ctx.repo.id).n,1);
  const bounded=join(ctx.base,'bounded');mkdirSync(bounded,{mode:0o700});const event=manualObservation(ctx.repo,'I asked for a fix','bounded');
  for(let n=0;n<10;n++)assert(queueObservation(bounded,manualObservation(ctx.repo,'I asked for a fix',`bounded-${n}`),10));assert.equal(queueObservation(bounded,event,10),false);
});
test('stale apply locks recover and partially applied exact files resume without overwrite',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),p=ctx.engine.propose(proposal(ctx,i,refs));await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);
  mkdirSync(join(ctx.home,'locks'),{recursive:true,mode:0o700});writeFileSync(join(ctx.home,'locks',`${hash(`apply-worktree:${ctx.repo.worktree}`)}.lock`),JSON.stringify({pid:2147483000}),{mode:0o600});
  write(ctx.root,'all-card.test.mjs',proposal(ctx,i,refs).files[0].content);
  assert.equal(apply(ctx.engine,p.id).status,'verified');
});
test('hard timeout returns even when a detached grandchild holds output pipes',async t=>{
  const ctx=temp(t);const childCode="setTimeout(()=>{},1500)";
  const code=`require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(childCode)}],{detached:true,stdio:['ignore',1,2]}).unref();setTimeout(()=>{},5000)`;
  const start=performance.now();const r=await execute({executable:'node',args:['-e',code],timeoutMs:100},ctx.root,ctx.home);
  assert(r.timedOut);assert(performance.now()-start<1000,'hard execution deadline was not enforced');
});
test('deleting a repository cleans every worktree private backup and disables all hooks',t=>{
  const ctx=temp(t);write(ctx.root,'file','initial');commit(ctx.root,'initial');
  const other=join(ctx.base,'other-worktree');git(ctx.root,'worktree','add','-qb','other',other);const repo2=repository(other);ctx.store.enrol(repo2);
  write(ctx.root,'.codex/hooks.json','{}');write(other,'.codex/hooks.json','{"privateSetting":"REVIEW_PRIVATE_CONFIG"}');
  install(ctx.store,ctx.repo,['codex'],false,hosts);install(ctx.store,repo2,['codex'],false,hosts);
  const result=deleteRepositoryData(ctx.store,ctx.repo);assert(result.deleted);assert.equal(result.worktrees.length,2);
  for(const r of [ctx.repo,repo2]){assert(!existsSync(join(ctx.home,'installations',`${r.worktree}.json`)));assert(!existsSync(join(ctx.home,'enrolled',`${hash(r.root)}.json`)));}
  assert.equal(JSON.parse(readFileSync(join(other,'.codex/hooks.json'))).privateSetting,'REVIEW_PRIVATE_CONFIG');assert.equal(ctx.store.one('SELECT COUNT(*) n FROM enrolments').n,0);
});
test('automatic handoff includes a usable exact CLI prefix for custom roots and state',t=>{
  const ctx=temp(t);incident(ctx);const batch=ctx.engine.claimBatch('host');
  assert(batch.context.includes(ctx.home));assert(batch.context.includes(ctx.root));assert(batch.context.includes("'--data'"));
  // Execute the offered read command after extracting its instruction line.
  const line=batch.context.split('\n').find(l=>l.startsWith('At this task boundary'));
  const cmd=line.slice(line.indexOf('and run ')+8,line.indexOf(' --json.')+7);
  const result=JSON.parse(execFileSync('/bin/sh',['-c',cmd],{encoding:'utf8'}));assert.equal(result.repositoryId,ctx.repo.id);assert.equal(result.candidates.length,1);
});

test('inbox consumption cannot lose a concurrent producer observation',t=>{
  const ctx=temp(t);const first=manualObservation(ctx.repo,'You forgot the first click','first');const second=manualObservation(ctx.repo,'You forgot the second click','second');
  queueObservation(ctx.home,first,10);const original=ctx.store.insertObservation.bind(ctx.store);let nested=false;
  ctx.store.insertObservation=event=>{
    if(!nested){nested=true;assert.equal(queueObservation(ctx.home,second,10),true,'producers can persist while the drain commits primary observations');}
    return original(event);
  };
  assert.equal(drainQueue(ctx.store,ctx.repo,1),1);
  assert(queueObservation(ctx.home,second,10));assert.equal(drainQueue(ctx.store,ctx.repo,10),1);
  assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations').n,2);
});
test('inbox rollback after primary commit replays idempotently and preserves records',t=>{
  const ctx=temp(t);const event=manualObservation(ctx.repo,'You forgot the required interaction','crash');queueObservation(ctx.home,event,10);
  const queue=new DatabaseSync(join(ctx.home,'queue.sqlite'));
  queue.exec('BEGIN IMMEDIATE');queue.prepare('DELETE FROM pending WHERE id=?').run(event.id);
  ctx.store.tx(()=>ctx.store.insertObservation(event));queue.exec('ROLLBACK');queue.close();
  assert.equal(drainQueue(ctx.store,ctx.repo),1);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM observations').n,1);assert.equal(drainQueue(ctx.store,ctx.repo),0);
});
