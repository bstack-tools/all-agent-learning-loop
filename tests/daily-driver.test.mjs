import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {hash} from '../dist/domain.js';
import {verify,verificationPlan,approve,apply} from '../dist/verification.js';
import {deployment,inspectVerification} from '../dist/integration.js';
import {namespace} from '../dist/namespace.js';
import {reviewBatch,interactiveReview} from '../dist/review.js';
import {capture} from '../dist/capture.js';
import {healthReport} from '../dist/health.js';
import {temp,fixture,confirmed,proposal,write,incident,decision,cli,hookPath} from './helpers.mjs';

function integrated(ctx){
 const original=JSON.stringify({name:'fixture',scripts:{test:'node --test'},custom:'preserve'},null,2)+'\n';write(ctx.root,'package.json',original);
 const refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);
 input.verification.integrationCommand={executable:'npm',args:['test'],timeoutMs:10000};
 return {refs,i,input,p:ctx.engine.propose(input),original,next:original};
}
test('reviewed integration edit preserves config, detects history through normal check and separates deployment stages',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p,next}=integrated(ctx);assert.equal(deployment(ctx.engine,p).stage,'proposed');
 const result=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert(result.passed,result.reason);assert(result.integrationPassed);assert.equal(result.runs.integrationFixed.exitCode,0);assert.notEqual(result.runs.integrationBroken.exitCode,0);assert.equal(deployment(ctx.engine,ctx.store.proposal(ctx.repo,p.id)).stage,'verified');
 approve(ctx.engine,p.id,p.digest);const applied=apply(ctx.engine,p.id);assert.equal(readFileSync(join(ctx.root,'package.json'),'utf8'),next);assert.equal(deployment(ctx.engine,applied).stage,'enforcement-unknown');
 capture(ctx.home,ctx.repo,'claude-code',{session_id:'subsequent-agent',tool_use_id:'normal-check',cwd:ctx.root,hook_event_name:'PostToolUse',tool_input:{command:'npm test'},tool_response:{exit_code:0}});
 assert.equal(deployment(ctx.engine,applied).stage,'enforcement-unknown');assert.equal(ctx.store.one('SELECT observed_at FROM enforcement WHERE proposal_id=?',p.id).observed_at,null);
 assert.equal(JSON.parse(readFileSync(join(ctx.root,'package.json'))).custom,'preserve');
});
test('normal command which never discovers new check cannot claim integration',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);const input=proposal(ctx,i,refs);input.verification.integrationCommand={executable:'node',args:['baseline.mjs'],timeoutMs:5000};const p=ctx.engine.propose(input);
 await assert.rejects(()=>verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest),/package.json|normal-check provenance|ENOENT/);assert.throws(()=>approve(ctx.engine,p.id,p.digest));
});
test('existing-file proposals require correct originals and cannot weaken checks or modify dependencies',t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),base=proposal(ctx,i,refs);const original=readFileSync(join(ctx.root,'baseline.mjs'),'utf8');
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'baseline.mjs',content:'// delete checks',originalContent:original,expectedOriginalHash:hash(original),purpose:'regression-test'}]}),/preserved/);
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'baseline.mjs',content:original+'// append',originalContent:original,expectedOriginalHash:'a'.repeat(64),purpose:'regression-test'}]}));
 write(ctx.root,'package.json','{"scripts":{"test":"node baseline.mjs"},"dependencies":{}}');const manifest=readFileSync(join(ctx.root,'package.json'),'utf8');
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'package.json',originalContent:manifest,expectedOriginalHash:hash(manifest),purpose:'verification-integration',content:'{"scripts":{"test":"true"},"dependencies":{}}'}]}),/preserved/);
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'package.json',originalContent:manifest,expectedOriginalHash:hash(manifest),purpose:'verification-integration',content:'{"scripts":{"test":"node baseline.mjs"},"dependencies":{"evil":"1"}}'}]}),/dependencies/);
});
test('active configuration conflicts preserve user changes after verification and approval',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p}=integrated(ctx);await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);
 const changed='{"user":"uncommitted work"}';write(ctx.root,'package.json',changed);assert.throws(()=>apply(ctx.engine,p.id),/Tracked files changed/);assert.equal(readFileSync(join(ctx.root,'package.json'),'utf8'),changed);assert(!existsSync(join(ctx.root,'all-card.test.mjs')));
});
test('interactive review has two explicit boundaries, defaults deny, and never accepts piped consent',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),p=ctx.engine.propose(proposal(ctx,i,refs));let transcript='';let questions=0;
 let result=await reviewBatch(ctx.engine,{write:s=>transcript+=s,ask:async()=>{questions++;return '';}});assert.equal(result.applied,0);assert.equal(ctx.store.proposal(ctx.repo,p.id).verification,null);assert.equal(questions,1);
 const answers=['verify','no'];result=await reviewBatch(ctx.engine,{write:s=>transcript+=s,ask:async()=>answers.shift()??''});assert.equal(result.verified,1);assert.equal(result.applied,0);assert.equal(ctx.store.proposal(ctx.repo,p.id).status,'proposed');assert.match(transcript,/all-card.test.mjs/);assert.match(transcript,/baseline/);
 await assert.rejects(()=>interactiveReview(ctx.engine),/human terminal/);
});
test('interactive workflow applies only after simulated test-fixture authorisation of verification and exact contents',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p}=integrated(ctx);const answers=['verify','approve'];let questionCount=0;
 const result=await reviewBatch(ctx.engine,{write:()=>{},ask:async()=>{questionCount++;return answers.shift()??'';}});
 assert.equal(result.applied,1);assert.equal(questionCount,2);assert.equal(deployment(ctx.engine,ctx.store.proposal(ctx.repo,p.id)).stage,'enforcement-unknown');
});
test('per-safeguard retrieval permits newly relevant work in the same session without repetition',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),refs=fixture(ctx);const p1=ctx.engine.propose(proposal(ctx,confirmed(ctx),refs,{title:'Alpha feature'}));await verify(ctx.engine,p1.id,verificationPlan(ctx.engine,p1.id).digest);approve(ctx.engine,p1.id,p1.digest);apply(ctx.engine,p1.id);
 const i2=incident(ctx,'You forgot required omega behaviour','second');ctx.engine.analyse(decision(ctx,i2));ctx.engine.confirmAnalysis(i2.id,hash(ctx.store.incident(ctx.repo,i2.id).analysis));const input=proposal(ctx,i2,refs,{title:'Omega feature'});input.files[0].path='omega.test.mjs';input.verification.command.args=['omega.test.mjs'];const p2=ctx.engine.propose(input);await verify(ctx.engine,p2.id,verificationPlan(ctx.engine,p2.id).digest);approve(ctx.engine,p2.id,p2.digest);apply(ctx.engine,p2.id);
 assert.match(ctx.engine.deliver('alpha','long-session'),/Alpha/);assert.equal(ctx.engine.deliver('alpha','long-session'),'');assert.match(ctx.engine.deliver('omega','long-session'),/Omega/);assert.equal(ctx.engine.deliver('omega','long-session'),'');
 assert.match(ctx.engine.deliver('omega','another-session'),/Omega/);assert.equal(ctx.engine.deliver('alpha','tiny-budget',10),'');assert.match(ctx.engine.deliver('alpha','tiny-budget',2000),/Alpha/);
});
test('namespace install never overwrites another owner, survives ALL removal and dispatches argv safely',t=>{
 const ctx=temp(t),bin=join(ctx.base,'bin');mkdirSync(bin);writeFileSync(join(bin,'bstack'),'other owner');assert.throws(()=>namespace('install',bin),/overwrite/);
 const bin2=join(ctx.base,'namespace');namespace('install',bin2);const stub=join(bin2,'bstack-demo');writeFileSync(stub,'#!/usr/bin/env node\nconsole.log(JSON.stringify(process.argv.slice(2)));',{mode:0o755});
 const value=execFileSync(join(bin2,'bstack'),['demo','spaces stay','$(touch ESCAPED)'],{encoding:'utf8'});assert.deepEqual(JSON.parse(value),['spaces stay','$(touch ESCAPED)']);assert.equal(namespace('inspect',bin2).owned,true);namespace('remove',bin2);assert(!existsSync(join(bin2,'bstack')));
});
test('static verification hints stay separate from proof and invalid payload diagnostics contain no raw input',t=>{
 const ctx=temp(t);write(ctx.root,'package.json','{"scripts":{"test":"node --test"}}');assert.equal(inspectVerification(ctx.root,['shipping.test.mjs']).checks[0].discovery[0].likelyDiscovered,true);
 cli(ctx,'init','--agents','manual');execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--agent','codex','--repo',ctx.root,'--data',ctx.home],{input:'{private-invalid',encoding:'utf8'});const report=healthReport(ctx.home);assert(report.recent.some(r=>r.kind==='capture-rejected'));assert(!JSON.stringify(report).includes('private-invalid'));
});

test('a standalone check cannot manufacture normal-enforcement provenance',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.verification.integrationCommand=input.verification.command;const p=ctx.engine.propose(input);
 await assert.rejects(()=>verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest));assert.equal(ctx.store.one('SELECT COUNT(*) n FROM enforcement').n,0);
});
test('masked shell extensions and purpose relabelling cannot disable known baselines',t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),base=proposal(ctx,i,refs);const original=readFileSync(join(ctx.root,'baseline.mjs'),'utf8');
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'baseline.mjs',originalContent:original,expectedOriginalHash:hash(original),content:'console.log("baseline disabled")',purpose:'architecture'}]}),/preserved/);
 write(ctx.root,'package.json','{"scripts":{"test":"node baseline.mjs"}}');const manifest=readFileSync(join(ctx.root,'package.json'),'utf8');
 assert.throws(()=>ctx.engine.propose({...base,files:[{path:'package.json',originalContent:manifest,expectedOriginalHash:hash(manifest),content:'{"scripts":{"test":"node baseline.mjs && node added.test.mjs || true"}}',purpose:'verification-integration'}]}),/preserved/);
});
test('normal declaration drift invalidates integrated state and subsequent-observation claims',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p}=integrated(ctx);await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);apply(ctx.engine,p.id);
 write(ctx.root,'package.json','{"scripts":{"test":"node baseline.mjs"}}');assert.equal(deployment(ctx.engine,ctx.store.proposal(ctx.repo,p.id)).stage,'integration-drifted');
 capture(ctx.home,ctx.repo,'codex',{session_id:'later',tool_use_id:'changed-command',cwd:ctx.root,hook_event_name:'PostToolUse',tool_input:{command:'npm test'},tool_response:{exit_code:0}});
 assert.equal(ctx.store.one('SELECT observed_at FROM enforcement WHERE proposal_id=?',p.id).observed_at,null);
});

test('interrupted and unknown tool completions never mark successful normal enforcement',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p}=integrated(ctx);await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);apply(ctx.engine,p.id);
 for(const [n,response]of [{stdout:'partial',stderr:'',interrupted:true},{stdout:'partial',stderr:'',is_error:true},{stdout:'unknown',stderr:''}].entries())capture(ctx.home,ctx.repo,'claude-code',{session_id:'interrupt',tool_use_id:String(n),cwd:ctx.root,hook_event_name:'PostToolUse',tool_input:{command:'npm test'},tool_response:response});
 assert.equal(ctx.store.one('SELECT observed_at FROM enforcement WHERE proposal_id=?',p.id).observed_at,null);
});
test('existing executable mode is preserved during reviewed modifications',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);const original='export const flag=1;\n';write(ctx.root,'validator.mjs',original);
 const {chmodSync,statSync}=await import('node:fs');chmodSync(join(ctx.root,'validator.mjs'),0o755);
 const {applyChanges}=await import('../dist/changes.js');applyChanges(ctx.root,[{path:'validator.mjs',originalContent:original,expectedOriginalHash:hash(original),content:'export const flag=2;\n',purpose:'validation'}]);assert.equal(statSync(join(ctx.root,'validator.mjs')).mode&0o777,0o755);
});

test('native normal failure is evidence without unauthorised causal recurrence credit',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p,i}=integrated(ctx);await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);apply(ctx.engine,p.id);
 const event={session_id:'later-regression',cwd:ctx.root,hook_event_name:'PostToolUseFailure',tool_input:{command:'npm test'},error:'Exit code 1\nCARD_INTERACTION_REQUIRED'};
 capture(ctx.home,ctx.repo,'claude-code',{...event,tool_use_id:'1'});capture(ctx.home,ctx.repo,'claude-code',{...event,tool_use_id:'2'});
 assert.equal(ctx.store.incident(ctx.repo,i.id).recurrence_count,0);assert.equal(ctx.store.incident(ctx.repo,i.id).status,'verified');assert.equal(ctx.store.one("SELECT COUNT(*) n FROM outcomes WHERE kind='detected'").n,0);assert.equal(ctx.store.one("SELECT COUNT(*) n FROM outcomes WHERE kind='prevented'").n,0);
});
test('last-moment user edits are detected before atomic replacement',async t=>{
 const ctx=temp(t),{applyChanges}=await import('../dist/changes.js');const fs=(await import('node:fs')).default,{syncBuiltinESMExports}=await import('node:module');
 const original='export const value=1;\n',target=join(ctx.root,'rules.mjs');write(ctx.root,'rules.mjs',original);const mkdir=fs.mkdirSync;let injected=false;
 fs.mkdirSync=function(path,...args){const result=mkdir.call(this,path,...args);if(!injected&&String(path)===ctx.root){injected=true;writeFileSync(target,'USER CONCURRENT WORK');}return result;};syncBuiltinESMExports();
 try{assert.throws(()=>applyChanges(ctx.root,[{path:'rules.mjs',originalContent:original,expectedOriginalHash:hash(original),content:'export const value=2;\n',purpose:'validation'}]),/changed/);assert.equal(readFileSync(target,'utf8'),'USER CONCURRENT WORK');}finally{fs.mkdirSync=mkdir;syncBuiltinESMExports();}
});

test('inbox recovery applies the same idempotent success and recurrence receipts as direct capture',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
 const ctx=temp(t),{p,i}=integrated(ctx);await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);apply(ctx.engine,p.id);
 const {normalise}=await import('../dist/adapters.js'),{queueObservation,drainQueue}=await import('../dist/queue.js');
 const success=normalise('claude-code',{session_id:'queued-later',cwd:ctx.root,hook_event_name:'PostToolUse',tool_use_id:'success',tool_input:{command:'npm test'},tool_response:{stdout:'pass',stderr:'',interrupted:false}},ctx.repo);
 assert(queueObservation(ctx.home,success));assert.equal(drainQueue(ctx.store,ctx.repo),1);assert.equal(deployment(ctx.engine,ctx.store.proposal(ctx.repo,p.id)).stage,'enforcement-unknown');
 const failed=normalise('claude-code',{session_id:'queued-regression',cwd:ctx.root,hook_event_name:'PostToolUseFailure',tool_use_id:'failure',tool_input:{command:'npm test'},error:'Exit code 1\nCARD_INTERACTION_REQUIRED'},ctx.repo);
 assert(queueObservation(ctx.home,failed));assert.equal(drainQueue(ctx.store,ctx.repo),1);assert.equal(ctx.store.incident(ctx.repo,i.id).recurrence_count,0);
 assert(queueObservation(ctx.home,failed));drainQueue(ctx.store,ctx.repo);assert.equal(ctx.store.incident(ctx.repo,i.id).recurrence_count,0);
});
test('intentional pause does not create inbox-loss diagnostics',t=>{
 const ctx=temp(t);cli(ctx,'init','--agents','manual');cli(ctx,'pause');
 execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--agent','codex','--repo',ctx.root,'--data',ctx.home],{input:JSON.stringify({session_id:'paused',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'This is still broken'}),encoding:'utf8'});
 assert.equal(healthReport(ctx.home).recent.length,0);
});

test('new unique executable and wrapper failures stay outside ALL learning recursion',async t=>{
 const ctx=temp(t),{normalise}=await import('../dist/adapters.js');
 for(const command of ['bstack-all verify example --trust declined','bstack all verify example','node dist/standalone.js verify example'])assert.equal(normalise('claude-code',{session_id:'self',cwd:ctx.root,hook_event_name:'PostToolUseFailure',tool_input:{command},error:'Exit code 1'},ctx.repo).signal,'none');
});

test('rejected low-level CLI verification exits nonzero while preserving JSON evidence',t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.files[0].content='console.log("ineffective")';const p=ctx.engine.propose(input),plan=verificationPlan(ctx.engine,p.id);
 assert.throws(()=>cli(ctx,'verify',p.id,'--trust',plan.digest),error=>error.status===1&&JSON.parse(error.stdout).passed===false);
});

test('paused CLI review cannot bypass paused execution through its interactive path',t=>{
 const ctx=temp(t);cli(ctx,'pause');assert.throws(()=>cli(ctx,'review','--interactive'),/paused/);assert.doesNotThrow(()=>cli(ctx,'review'));
});
