import {hash} from '../dist/domain.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { apply, approve, execute, verificationPlan, verify } from '../dist/verification.js';
import { capture } from '../dist/capture.js';
import { temp, fixture, confirmed, proposal, write, git, incident, decision } from './helpers.mjs';

test('complete incident → proposed → approved → verified loop records real broken/fixed execution',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);const p=ctx.engine.propose(proposal(ctx,i,refs));
  assert.equal(p.status,'proposed');assert.equal(existsSync(join(ctx.root,'all-card.test.mjs')),false);
  const plan=verificationPlan(ctx.engine,p.id);await assert.rejects(()=>verify(ctx.engine,p.id,'wrong'),/not authorised/);
  assert.throws(()=>approve(ctx.engine,p.id,p.digest),/verification/);
  const result=await verify(ctx.engine,p.id,plan.digest);assert(result.passed,result.reason);assert.equal(result.runs.brokenWithSafeguard.exitCode,1);assert.equal(result.runs.fixedWithSafeguard.exitCode,0);assert(existsSync(join(result.artifactDir,'result.json')));
  assert(!existsSync(join(result.artifactDir,'snapshots')));assert.throws(()=>approve(ctx.engine,p.id,'old-digest'));
  approve(ctx.engine,p.id,p.digest);assert.equal(ctx.store.incident(ctx.repo,i.id).status,'approved');
  const applied=apply(ctx.engine,p.id);assert.equal(applied.status,'verified');assert.equal(ctx.store.incident(ctx.repo,i.id).status,'verified');assert.equal(readFileSync(join(ctx.root,'all-card.test.mjs'),'utf8'),proposal(ctx,i,refs).files[0].content);
  assert.equal(apply(ctx.engine,p.id).status,'verified');
  // Independent check runs without ALL and catches a later simulated regression.
  write(ctx.root,'app.mjs',"export function title(){return 'Evidence'}\nexport function openCard(){return false}\n");
  const recurrence=await execute({executable:'node',args:['all-card.test.mjs'],timeoutMs:5000},ctx.root,ctx.home);assert.equal(recurrence.exitCode,1);assert.match(recurrence.stderr,/CARD_INTERACTION_REQUIRED/);
  const evidence=ctx.engine.addEvidence(i.id,'reproduction',recurrence.stderr,'simulated regression command');ctx.engine.outcome(i.id,'known-encounter',evidence,'regression-2');ctx.engine.outcome(i.id,'detected',evidence,'regression-2');assert.equal(ctx.store.incident(ctx.repo,i.id).status,'reopened');assert.equal(ctx.store.incident(ctx.repo,i.id).recurrence_count,1);
});
test('ineffective historical check that passes broken code cannot be approved',async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);const p=ctx.engine.propose(proposal(ctx,i,refs,{files:[{path:'ineffective.mjs',content:"console.log('build passes');\n"}],verification:{...proposal(ctx,i,refs).verification,command:{executable:'node',args:['ineffective.mjs'],timeoutMs:5000}}}));
  const r=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert.equal(r.passed,false);assert.match(r.reason,/detectsFailure=false/);assert.throws(()=>approve(ctx.engine,p.id,p.digest));
});
test('existing tests cannot be weakened and sensitive configuration is never automatic apply',t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);
  assert.throws(()=>ctx.engine.propose(proposal(ctx,i,refs,{files:[{path:'baseline.mjs',content:'// disable old test'}]})),/existing files/);
  assert.throws(()=>ctx.engine.propose(proposal(ctx,i,refs,{files:[{path:'.github/workflows/check.yml',content:'disable-security: true'}]})),/Sensitive/);
  assert.throws(()=>ctx.engine.propose(proposal(ctx,i,refs,{files:[{path:'package.json',content:'{}'}]})));
});
test('apply refuses dirty tracked work and preserves it',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),p=ctx.engine.propose(proposal(ctx,i,refs));await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);
  const userChange='user work must survive';write(ctx.root,'app.mjs',userChange);assert.throws(()=>apply(ctx.engine,p.id),/Tracked files changed/);assert.equal(readFileSync(join(ctx.root,'app.mjs'),'utf8'),userChange);
});
test('timeout and excessive output reject execution and bound stored evidence',async t=>{
  const ctx=temp(t);
  const timeout=await execute({executable:'node',args:['-e','setInterval(()=>{},1000)'],timeoutMs:100},ctx.root,ctx.home);assert(timeout.timedOut);
  const noisy=await execute({executable:'node',args:['-e',"process.stdout.write('x'.repeat(100000))"],timeoutMs:2000},ctx.root,ctx.home);assert(noisy.truncated);assert(noisy.stdout.length<=32768);
  const env=await execute({executable:'node',args:['-e',"if(process.env.OPENAI_API_KEY||process.env.AWS_SECRET_ACCESS_KEY)process.exit(7)"],timeoutMs:2000},ctx.root,ctx.home);assert.equal(env.exitCode,0);
});
test('cross-agent continuity retrieves verified checks, suppresses repeats, detects drift',{skip:'Policy 4 disables ALL application; retained historical application-dependent test, not current safety evidence'},async t=>{
  const ctx=temp(t),refs=fixture(ctx);const correction=capture(ctx.home,ctx.repo,'claude-code',{session_id:'claude-origin',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'You forgot the required card interaction'});assert(correction.captured);ctx.engine.process();
  const i=ctx.store.one('SELECT * FROM incidents');ctx.engine.analyse(decision(ctx,i));ctx.engine.confirmAnalysis(i.id,hash(ctx.store.incident(ctx.repo,i.id).analysis));const p=ctx.engine.propose(proposal(ctx,i,refs));await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);apply(ctx.engine,p.id);
  assert.match(ctx.engine.retrieve('card interaction','codex-later'),/all-card.test.mjs/);
  const payload={session_id:'codex-later',turn_id:'1',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'Update the card interaction'};
  const first=capture(ctx.home,ctx.repo,'codex',payload);assert.match(first.output.hookSpecificOutput.additionalContext,/Verified safeguard/);
  assert.equal(capture(ctx.home,ctx.repo,'codex',{...payload,turn_id:'2'}).output,null);
  write(ctx.root,'all-card.test.mjs','// intentionally changed');assert.equal(ctx.engine.retrieve('card interaction','third'),'');
});

test('draft revisions preserve lineage, reset verification and never transfer approval',async t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx);const input=proposal(ctx,i,refs),p=ctx.engine.propose(input);
  assert.equal(ctx.engine.propose(input).id,p.id,'identical proposal replay must be idempotent');
  const revised=ctx.engine.propose({...input,title:'Improved card interaction assertion'},p.id);
  assert.notEqual(revised.id,p.id);assert.equal(ctx.store.proposal(ctx.repo,p.id).status,'retired');assert.equal(revised.verification,null);assert.equal(revised.approved_digest,null);
  assert.equal(ctx.store.one("SELECT COUNT(*) n FROM audit WHERE entity=? AND action='proposal-superseded'",p.id).n,1);
  await verify(ctx.engine,revised.id,verificationPlan(ctx.engine,revised.id).digest);approve(ctx.engine,revised.id,revised.digest);
  assert.throws(()=>ctx.engine.propose({...input,title:'Would invalidate existing human approval'},revised.id),/unapproved draft/);
});
test('review can dismiss or investigate an unapproved proposal and retire its draft',t=>{
  const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),p=ctx.engine.propose(proposal(ctx,i,refs));
  ctx.engine.move(i.id,'investigating','Requirement source needs review');assert.equal(ctx.store.proposal(ctx.repo,p.id).status,'retired');assert.equal(ctx.store.incident(ctx.repo,i.id).status,'investigating');assert.throws(()=>approve(ctx.engine,p.id,p.digest));
});
