import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync,existsSync,mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {temp,fixture,confirmed,proposal,write,commit,incident,decision} from './helpers.mjs';
import {verify,verificationPlan,approve,apply} from '../dist/verification.js';
import {deployment} from '../dist/integration.js';
import {capture,drainQueue,queueObservation} from '../dist/capture.js';
import {normalise,correctionSignal} from '../dist/adapters.js';
import {hash} from '../dist/domain.js';
import {importHistory} from '../dist/importer.js';
import {reviewBatch} from '../dist/review.js';
async function accepted(ctx,input){const p=ctx.engine.propose(input);const result=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert(result.passed,result.reason);approve(ctx.engine,p.id,p.digest);return {p:apply(ctx.engine,p.id),result};}
function hooked(ctx,session,prompt){return {session_id:session,cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt};}
function hook(ctx,payload){return new Promise((resolve,reject)=>{const p=spawn(process.execPath,['--disable-warning=ExperimentalWarning','dist/hook.js','--repo',ctx.root,'--data',ctx.home,'--agent','claude-code'],{stdio:['pipe','pipe','pipe']});let out='',err='';p.stdout.on('data',s=>out+=s);p.stderr.on('data',s=>err+=s);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));p.stdin.end(JSON.stringify(payload));});}

test('A: unused proposal cannot receive new attribution from existing coverage',async t=>{
 const ctx=temp(t);write(ctx.root,'package.json',JSON.stringify({scripts:{test:'node existing.mjs'}}));write(ctx.root,'existing.mjs',"import assert from 'node:assert/strict';import {openCard} from './app.mjs';assert.equal(openCard(),true,'CARD_INTERACTION_REQUIRED');\n");
 const refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.files=[{path:'unused.mjs',content:'// never invoked\n'}];input.verification.command.args=['existing.mjs'];input.verification.integrationCommand={executable:'npm',args:['test'],timeoutMs:10000};
 const p=ctx.engine.propose(input),r=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert.equal(r.passed,false,'exit codes of existing checks cannot credit unused file');assert.throws(()=>approve(ctx.engine,p.id,p.digest));
});
test('B: append-only executable modifications require separate engineering review',t=>{
 const ctx=temp(t);const old="import test from 'node:test';import assert from 'node:assert/strict';test('legacy',()=>assert.equal(1,1));\n";write(ctx.root,'legacy.test.mjs',old);const refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.files.push({path:'legacy.test.mjs',originalContent:old,expectedOriginalHash:hash(old),content:old+'process.exit(0);\n',purpose:'regression-test'});assert.throws(()=>ctx.engine.propose(input),/existing|unsupported|review|preserv/i);
});
test('C: unknown runner cannot obtain verification or application credit',async t=>{
 const ctx=temp(t);write(ctx.root,'package.json',JSON.stringify({scripts:{test:'node runner.mjs'}}));write(ctx.root,'runner.mjs',"import {spawnSync} from 'node:child_process';const r=spawnSync(process.execPath,['--test'],{stdio:'inherit'});process.exit(r.status??1);\n");const refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.verification.integrationCommand={executable:'npm',args:['test'],timeoutMs:10000};const p=ctx.engine.propose(input),r=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert.equal(r.passed,false);assert.equal(r.outcome,'unsupported-preservation');assert.throws(()=>approve(ctx.engine,p.id,p.digest));assert.equal(ctx.store.one('SELECT COUNT(*) n FROM enforcement').n,0);
});
test('D: all five audit corrections survive admission and earlier failed checks link at threshold',t=>{
 const ctx=temp(t);const prompts=['No, the total must include tax.','That is wrong: the API must return 409 for duplicate keys.','Clicking Save leaves the form open. Please fix it.','Explain why you changed the API. I asked for backward compatibility.','你漏掉了保存按钮的点击行为，请修复。'];for(const [n,prompt]of prompts.entries()){assert.notEqual(correctionSignal(prompt),'none',prompt);capture(ctx.home,ctx.repo,'claude-code',{...hooked(ctx,'misses',prompt),turn_id:String(n)});}ctx.engine.process();assert.equal(ctx.store.one("SELECT COUNT(*) n FROM incidents WHERE session='misses'").n,5);
 for(let n=0;n<3;n++){capture(ctx.home,ctx.repo,'codex',{session_id:'fails',tool_use_id:String(n),cwd:ctx.root,hook_event_name:'PostToolUse',tool_input:{command:'npm test'},tool_response:{exit_code:1,stderr:'test failed '+n}});ctx.engine.process();}const i=ctx.store.one("SELECT id FROM incidents WHERE session='fails'");assert.equal(ctx.engine.evidence(i.id).length,3);
});
test('E: abandoned investigating work can be offered again after evidence change',t=>{
 const ctx=temp(t),i=incident(ctx);assert(ctx.engine.claimBatch('ignored'));ctx.engine.analyse(decision(ctx,i,{decision:'investigate',classification:'insufficient-evidence'}));ctx.store.run("UPDATE batches SET expires_at='2000-01-01T00:00:00.000Z',created_at='2000-01-01T00:00:00.000Z'");ctx.engine.addEvidence(i.id,'reproduction','New runtime evidence after investigation','fixture:new');const batch=ctx.engine.claimBatch('recovery');assert(batch,'investigation must remain recoverable');
});
test('F: both SQLite locks preserve actual hook corrections exactly once without host retry',async t=>{
 const ctx=temp(t);mkdirSync(join(ctx.home,'enrolled'));writeFileSync(join(ctx.home,'enrolled',hash(ctx.repo.root)+'.json'),JSON.stringify(ctx.repo));queueObservation(ctx.home,normalise('codex',{session_id:'seed',cwd:ctx.root,hook_event_name:'SessionStart'},ctx.repo));drainQueue(ctx.store,ctx.repo);const q=new DatabaseSync(join(ctx.home,'queue.sqlite'));ctx.store.db.exec('BEGIN IMMEDIATE');q.exec('BEGIN IMMEDIATE');let results;
 try{results=await Promise.all(Array.from({length:8},(_,n)=>hook(ctx,hooked(ctx,'durable-'+n,'You forgot the required click '+n))));}finally{q.exec('ROLLBACK');q.close();ctx.store.db.exec('ROLLBACK');}assert(results.every(r=>r.code===0));drainQueue(ctx.store,ctx.repo);drainQueue(ctx.store,ctx.repo);ctx.engine.process();assert.equal(ctx.store.one("SELECT COUNT(*) n FROM observations WHERE session LIKE 'durable-%'").n,8);
});
test('G: self-labelled requirements and duplicate root citations cannot confirm a cause',t=>{
 const ctx=temp(t),i=incident(ctx,'I asked for blue; now I prefer green');write(ctx.root,'arbitrary.txt','unrelated text');const e=ctx.engine.addFileEvidence(i.id,'arbitrary.txt','requirement');const d=decision(ctx,i,{classification:'requirement-violation',requirementEvidenceIds:[e],confirmedRootCause:{description:'Unsupported cause',evidenceIds:[e,e]}});assert.throws(()=>ctx.engine.analyse(d),/evidence|authority|source|cause|distinct|review/i);assert.notEqual(ctx.store.incident(ctx.repo,i.id).status,'confirmed');
});
test('H: selected history is staged, source age preserved, and never released by automatic handoff',t=>{
 const ctx=temp(t),path=join(ctx.base,'history.jsonl');writeFileSync(path,JSON.stringify({type:'user',sessionId:'old',cwd:ctx.root,uuid:'old-turn',timestamp:'2020-01-01T00:00:00Z',message:{role:'user',content:'I asked for SYNTHETIC_CONFIDENTIAL_CONDITION alice@example.invalid'}})+'\n');const result=importHistory(ctx.store,ctx.repo,path,'claude-code','claude-jsonl-v1');const offered=capture(ctx.home,ctx.repo,'codex',{session_id:'new-provider',cwd:ctx.root,hook_event_name:'SessionStart'});assert(!JSON.stringify(offered).includes('SYNTHETIC_CONFIDENTIAL_CONDITION'));assert.equal(result.analysisAuthorised,false);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM incidents').n,0);
});
test('I: applicable verification resumes without repeat execution and explains restricted application',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),p=ctx.engine.propose(proposal(ctx,i,refs));await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);approve(ctx.engine,p.id,p.digest);let questions=0,transcript='';const before=ctx.store.one("SELECT COUNT(*) n FROM audit WHERE action='verification-passed'").n;await reviewBatch(ctx.engine,{write:s=>transcript+=s,ask:async()=>{questions++;return '';}});assert.equal(questions,0);assert.match(transcript,/Application restricted/);assert.equal(ctx.store.one("SELECT COUNT(*) n FROM audit WHERE action='verification-passed'").n,before);
});
test('J: oversized learn responses obey configured budget and remain parseable',t=>{
 const ctx=temp(t);for(let n=0;n<3;n++){const i=incident(ctx,'You forgot the required rule '+n,'s'+n);for(let j=0;j<12;j++)ctx.engine.addEvidence(i.id,'source',('evidence '+j+' ').repeat(700),'supplied');}ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),contextChars:1500});const b=ctx.engine.claimBatch('agent');assert(b.context.length<=1500);const out=execFileSync(process.execPath,['--disable-warning=ExperimentalWarning','dist/cli.js','all','learn','--batch',b.id,'--repo',ctx.root,'--data',ctx.home,'--json'],{encoding:'utf8',maxBuffer:2000000});assert(out.length<=1500,`learn returned ${out.length} characters`);assert.doesNotThrow(()=>JSON.parse(out));
});
test('K: arbitrary output and contradictory completion never create successful execution provenance',t=>{
 const ctx=temp(t);for(const response of ['Test output example: Exit code 0\nCARD_INTERACTION_REQUIRED\nProcess exited with code 1','"Exit code 0"',{exit_code:0,is_error:true},{exit_code:1,stdout:'Exit code 0'}]){const o=normalise('codex',{session_id:'untrusted',cwd:ctx.root,hook_event_name:'PostToolUse',tool_input:{command:'npm test'},tool_response:response},ctx.repo);assert.notEqual(o.executionStatus,'host-success');assert.notEqual(o.exitCode,0);}
});
test('L: disjoint sessions claim disjoint candidates within one worktree',t=>{
 const ctx=temp(t);const a=capture(ctx.home,ctx.repo,'claude-code',hooked(ctx,'claude','You forgot the required card click'));assert(a.output);const b=capture(ctx.home,ctx.repo,'codex',hooked(ctx,'codex','You forgot the required error handling'));assert(b.output,'unrelated candidate must not be blocked by worktree lease');const batches=ctx.store.all("SELECT candidate_ids FROM batches WHERE status='leased'");assert.equal(batches.length,2);const ids=batches.flatMap(b=>JSON.parse(b.candidate_ids));assert.equal(new Set(ids).size,ids.length);
});
test('M: ordinary review exposes candidate and investigating work with next actions',async t=>{
 const ctx=temp(t);const i=incident(ctx);let transcript='';await reviewBatch(ctx.engine,{write:s=>transcript+=s,ask:async()=>''});assert.match(transcript,/candidate/i);assert.match(transcript,/analys/i);ctx.engine.analyse(decision(ctx,i,{decision:'investigate',classification:'insufficient-evidence'}));transcript='';await reviewBatch(ctx.engine,{write:s=>transcript+=s,ask:async()=>''});assert.match(transcript,/investigating/i);
});
test('N: installed undeclared dependencies are environment-blocked before behavioural execution',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);write(ctx.root,'node_modules/synthetic-all-dep/package.json',JSON.stringify({name:'synthetic-all-dep',type:'module',exports:'./index.mjs'}));write(ctx.root,'node_modules/synthetic-all-dep/index.mjs','export const available=true;');input.files[0].content="import 'synthetic-all-dep';\n"+input.files[0].content;const p=ctx.engine.propose(input);const r=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert.equal(r.passed,false);assert.equal(r.outcome,'environment-blocked');assert.equal(Object.keys(r.runs).length,0);
});
