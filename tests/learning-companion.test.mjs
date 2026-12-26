import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,mkdirSync,copyFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {temp,incident,cli,fixture,confirmed,proposal} from './helpers.mjs';
import {Learning} from '../dist/learning.js';
import {Store} from '../dist/storage.js';
import {Engine} from '../dist/engine.js';
import {repository} from '../dist/repository.js';
import {capture} from '../dist/capture.js';
import {deleteRepositoryData} from '../dist/privacy.js';
import {verify,verificationPlan,apply} from '../dist/verification.js';
import {availableContext,contextScopes} from '../dist/context.js';
const worker=resolve('dist/companion.js');
export function suggestion(ctx,i,extra={}){return {incidentId:i.id,failure:'Required card click does not open evidence',evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),expectedBehaviour:'Click opens the evidence panel',scope:{kind:'repository',target:ctx.repo.id},rootCauseHypotheses:['Possibly missing interaction coverage'],preventionMechanism:'Review the interaction contract; add a regression check if useful',rationale:'Check observable behaviour near the interaction',uncertainty:'User correction only; root cause and existing coverage need review',maintenanceBurden:'One small public interaction check',nextAction:'Inspect existing checks and separately authorise the agent to add missing coverage',...extra};}
function setup(t,git=false){const ctx=temp(t,git),i=incident(ctx),learning=new Learning(ctx.engine),r=learning.recommend(suggestion(ctx,i));return {...ctx,i,learning,r};}
function outcome(ctx,result='improved'){const e=ctx.engine.addEvidence(ctx.i.id,'review','Reviewed diff and supplied test log: click contract exercised','sanitised engineering review');return ctx.learning.recordOutcome({recommendationId:ctx.r.id,summary:'Ordinary agent engineering reviewed',evidenceIds:[e],result,limitations:'External supplied evidence; not independently reproduced'});}
function finish(ctx,result='improved'){const o=outcome(ctx,result);ctx.learning.reviewOutcome(o.id,o.digest,'Reviewed supplied diff/log');ctx.learning.change(ctx.r.id,'review',ctx.r.digest,'Suggestion is relevant');ctx.learning.change(ctx.r.id,result==='already-addressed'?'no-change':'complete',ctx.r.digest,'Reviewed evidence supports resolution');return o;}
function ui(ctx,action,extra={}){return JSON.parse(execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',worker],{input:JSON.stringify({root:ctx.root,home:ctx.home,action,...extra}),encoding:'utf8',stdio:['pipe','pipe','pipe']}));}

test('L01: useful provisional recommendation needs no commits, test suite, confirmation or proposal',t=>{
 const ctx=setup(t);assert.equal(ctx.store.incident(ctx.repo,ctx.i.id).status,'candidate');assert.equal(ctx.store.one('SELECT COUNT(*) n FROM proposals').n,0);assert.equal(ctx.r.reviewStatus,'provisional');assert.equal(ctx.learning.review().pendingRecommendations,1);assert.equal(ctx.engine.claimBatch('next-session'),null);assert.match(ctx.learning.task(ctx.r.id).text,/separately authorise/);assert.equal(readdirSync(ctx.root).filter(n=>n!=='.bstack-all-repository-id').length,0);
});
test('L02: exact acceptance grants no execution and cannot confirm semantic knowledge or apply files',t=>{
 const ctx=setup(t);assert.throws(()=>ctx.learning.change(ctx.r.id,'accept','stale','User authorised task'),/digest/);
 const result=ctx.learning.change(ctx.r.id,'accept',ctx.r.digest,'User explicitly authorised ordinary agent task');assert.equal(result.executionGranted,false);assert.equal(ctx.store.incident(ctx.repo,ctx.i.id).status,'candidate');assert.equal(ctx.store.one('SELECT COUNT(*) n FROM proposals').n,0);assert.throws(()=>ctx.engine.confirmAnalysis(ctx.i.id,'fake'),/analysis/);assert.equal(ctx.learning.notification('vscode'),null);
});
test('L03: supplied, reviewed external and completed learning have distinct assurance and no auto-promotion',t=>{
 const ctx=setup(t),o=outcome(ctx);assert.equal(ctx.learning.inspect(ctx.r.id).outcomes[0].level,'supplied-evidence');assert.throws(()=>ctx.learning.change(ctx.r.id,'complete',ctx.r.digest,'Looks fixed'),/Review/);
 ctx.learning.change(ctx.r.id,'review',ctx.r.digest,'Relevant suggestion');assert.throws(()=>ctx.learning.change(ctx.r.id,'complete',ctx.r.digest,'Looks fixed'),/reviewed engineering evidence/);
 assert.throws(()=>ctx.learning.reviewOutcome(o.id,'wrong','Reviewed log'),/digest/);ctx.learning.reviewOutcome(o.id,o.digest,'Reviewed actual supplied evidence');ctx.learning.change(ctx.r.id,'complete',ctx.r.digest,'Evidence supports completion');
 assert.equal(ctx.learning.inspect(ctx.r.id).outcomes[0].level,'reviewed-external');assert.equal(ctx.store.incident(ctx.repo,ctx.i.id).status,'candidate');assert.equal(ctx.learning.review().counts['completed-learning'],1);assert.match(ctx.engine.retrieve('card click','future'),/Reviewed engineering lesson/);assert.doesNotMatch(ctx.engine.retrieve('card click','future'),/Verified safeguard/);
 const payload={session_id:'future-delivery',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'Please improve the card click layout'};
 const delivered=capture(ctx.home,ctx.repo,'codex',payload);assert.match(JSON.stringify(delivered.output),/Reviewed engineering lesson/);assert.equal(capture(ctx.home,ctx.repo,'codex',{...payload,turn_id:'again'}).output,null);
});
test('L04: no-change resolves existing coverage without authoring redundant safeguards',t=>{
 const ctx=setup(t);finish(ctx,'already-addressed');assert.equal(ctx.learning.row(ctx.r.id).resolution,'no-change');assert.equal(ctx.store.one('SELECT COUNT(*) n FROM proposals').n,0);assert.equal(ctx.learning.notification('vscode'),null);
});
test('L05: wrong-incident, altered, expired evidence and model-chosen assurance cannot close learning',t=>{
 const ctx=setup(t),other=incident(ctx,'You forgot tax in the total','other');assert.throws(()=>ctx.learning.recordOutcome({recommendationId:ctx.r.id,summary:'Fixed',evidenceIds:ctx.engine.evidence(other.id).map(e=>e.id),result:'improved',limitations:'external'}),/linked/);
 const o=outcome(ctx);const row=ctx.store.one('SELECT data FROM learning_outcomes WHERE id=?',o.id);assert(!row.data.includes('Reviewed diff and supplied test log'));
 const data=JSON.parse(row.data);ctx.store.run('UPDATE evidence SET excerpt=? WHERE id=?','changed',data.evidenceIds[0]);assert.throws(()=>ctx.learning.reviewOutcome(o.id,o.digest,'Reviewed'),/Retained|changed/);assert.equal(ctx.learning.inspect(ctx.r.id).outcomes[0].level,'evidence-unavailable');
 assert.throws(()=>ctx.learning.recordOutcome({...data,assurance:'independently-reproduced'}));
});
test('L06: revised recommendations cannot reuse reviewed outcomes from an earlier digest',t=>{
 const ctx=setup(t);finish(ctx);ctx.learning.change(ctx.r.id,'reopen',ctx.r.digest,'New requirement scope warrants reanalysis');const updated=ctx.learning.recommend(suggestion(ctx,ctx.i,{nextAction:'Inspect a different interaction failure'}));ctx.learning.change(updated.id,'review',updated.digest,'Reviewed revised suggestion');assert.throws(()=>ctx.learning.change(updated.id,'complete',updated.digest,'Reuse previous evidence'),/reviewed engineering evidence/);assert.equal(ctx.learning.inspect(updated.id).outcomes[0].level,'evidence-unavailable');
});
test('L07: paused learning is inspectable, but mutation, notification and automatic delivery stop',t=>{
 const ctx=setup(t);ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),paused:true});assert.equal(ctx.learning.notification('vscode'),null);assert.equal(ctx.learning.deliver('paused'),'');assert.throws(()=>ctx.learning.change(ctx.r.id,'dismiss',ctx.r.digest,'Not useful'),/paused/);assert.throws(()=>ctx.learning.recommend(suggestion(ctx,ctx.i)),/paused/);assert.equal(ctx.learning.review().pendingRecommendations,1);assert.equal(ui(ctx,'notification').notification,null);
});
test('L08: notifications batch related work, require exact acknowledgement, suppress unchanged content and recover deferrals',t=>{
 const ctx=setup(t);const second=incident(ctx,'You forgot duplicate-key handling','second');ctx.learning.recommend(suggestion(ctx,second));let notice=ctx.learning.notification('vscode');assert.equal(notice.items.length,2);assert.throws(()=>ctx.learning.acknowledge('vscode','stale'),/changed/);ctx.learning.acknowledge('vscode',notice.digest);assert.equal(ctx.learning.notification('vscode'),null);
 ctx.learning.change(ctx.r.id,'defer',ctx.r.digest,'Later');assert.equal(ctx.learning.notification('vscode'),null);assert.equal(ctx.learning.review().counts.recommendation,2);
 ctx.store.run('UPDATE recommendations SET deferred_until=? WHERE id=?','2000-01-01T00:00:00.000Z',ctx.r.id);notice=ctx.learning.notification('vscode');assert.equal(notice.items.length,1);assert.equal(notice.items[0].id,ctx.r.id);
});
test('L09: notification budget exhaustion does not consume undelivered recommendations',t=>{
 const ctx=setup(t);ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),contextChars:1500});const scopes=contextScopes(ctx.store,ctx.repo,undefined,'budget');ctx.store.run('INSERT INTO context_usage VALUES(?,?,?,?)',ctx.repo.id,ctx.repo.worktree,scopes[0],5999);assert.equal(ctx.learning.deliver('budget'),'');assert(ctx.learning.notification('agent'));assert.equal(availableContext(ctx.store,ctx.repo,scopes),1);const text=ctx.learning.deliver('fresh');assert.match(text,/review --json/);assert.equal(ctx.learning.notification('agent'),null);
});
test('L10: repository/worktree isolation and restricted historical metadata apply to all new projections',t=>{
 const ctx=setup(t);const nested=join(ctx.base,'other-root');mkdirSync(nested);const otherRepo=repository(nested);ctx.store.enrol(otherRepo);const otherLearning=new Learning(new Engine(ctx.store,otherRepo));assert.throws(()=>otherLearning.row(ctx.r.id),/not found/);assert.equal(otherLearning.review().pendingRecommendations,0);
 const evidence=ctx.engine.evidence(ctx.i.id)[0];ctx.store.run("UPDATE evidence SET source='import:restricted' WHERE id=?",evidence.id);assert.equal(ctx.learning.review().pendingRecommendations,0);assert.equal(ctx.learning.notification('vscode'),null);assert.throws(()=>ctx.learning.task(ctx.r.id),/restricted/);assert.throws(()=>ctx.learning.recommend({...suggestion(ctx,ctx.i),evidenceIds:[evidence.id]}),/restricted/);assert(!JSON.stringify(ctx.learning.review()).includes('Required card click'));
});
test('L11: real schema-5 migration preserves historical bytes and refuses downgrades',t=>{
 const ctx=temp(t),state=join(ctx.base,'old');mkdirSync(state,{mode:0o700});copyFileSync('fixtures/corrective-021/schema-4.sqlite',join(state,'all.sqlite'));let migrated=new Store(state);const proposals=migrated.all('SELECT * FROM proposals'),audits=migrated.all('SELECT * FROM audit');migrated.db.exec('DROP TABLE learning_notifications; DROP TABLE learning_outcomes; DROP TABLE recommendations; PRAGMA user_version=5;');migrated.close();migrated=new Store(state);assert.equal(migrated.one('PRAGMA user_version').user_version,6);assert.deepEqual(migrated.all('SELECT * FROM proposals'),proposals);assert.deepEqual(migrated.all('SELECT * FROM audit'),audits);migrated.close();
});
test('L12: ordinary review and task pagination obey bounded CLI output at the smallest configured budget',t=>{
 const ctx=setup(t);ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),contextChars:1500});let offset=0,assembled='';
 do{const raw=cli(ctx,'recommendation',ctx.r.id,'task','--offset',String(offset),'--session','task-pages');assert(raw.length<=1500);const page=JSON.parse(raw);assert.equal(typeof page.text,'string');assembled+=page.text;offset=page.nextOffset;}while(offset!==null);assert.equal(assembled,ctx.learning.task(ctx.r.id).text);
 const raw=cli(ctx,'review','--session','review-pages');assert(raw.length<=1500);const review=JSON.parse(raw);assert.equal(review.items[0].id,ctx.r.id);assert.equal(review.pendingRecommendations,1);
});
test('L13: actual UI worker protocol rejects arbitrary commands and preserves local-only task authority',t=>{
 const ctx=setup(t);const review=ui(ctx,'review');assert.equal(review.items[0].id,ctx.r.id);const task=ui(ctx,'task',{id:ctx.r.id});assert.match(task.text,/grants no authority/);
 const bad=spawnSync(process.execPath,[worker],{input:JSON.stringify({action:'verify',root:ctx.root,home:ctx.home,command:'touch PWNED'}),encoding:'utf8'});assert.equal(bad.status,1);assert.match(bad.stdout,/error/);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM proposals').n,0);assert(!readdirSync(ctx.root).includes('PWNED'));
});
test('L14: independent historical assurance requires real applicable engine evidence and remains application-restricted',async t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),learning=new Learning(ctx.engine),r=learning.recommend(suggestion(ctx,i));const p=ctx.engine.propose(proposal(ctx,i,refs));let input={recommendationId:r.id,summary:'Historical detection experiment',evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),result:'improved',limitations:'Sampled historical detection only',verificationProposalId:p.id};assert.throws(()=>learning.recordOutcome(input),/receipt/);const v=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);assert(v.passed,v.reason);const o=learning.recordOutcome(input);assert.equal(learning.inspect(r.id).outcomes[0].level,'supplied-evidence');learning.reviewOutcome(o.id,o.digest,'Reviewed experiment and relevance');assert.equal(learning.inspect(r.id).outcomes[0].level,'independently-reproduced-fixture');assert.throws(()=>apply(ctx.engine,p.id),/Application restricted/);
});
test('L15: repository privacy deletion removes recommendations, outcomes and notification state',t=>{
 const ctx=setup(t);outcome(ctx);const n=ctx.learning.notification('vscode');ctx.learning.acknowledge('vscode',n.digest);deleteRepositoryData(ctx.store,ctx.repo);for(const table of ['recommendations','learning_outcomes','learning_notifications'])assert.equal(ctx.store.one(`SELECT COUNT(*) n FROM ${table}`).n,0);
});
test('L16: extension exposes only fixed native UI actions and protects workspace trust and executable settings',()=>{
 const source=readFileSync('extension/extension.cjs','utf8'),manifest=JSON.parse(readFileSync('extension/package.json','utf8'));assert.equal(manifest.capabilities.untrustedWorkspaces.supported,false);assert.equal(manifest.contributes.configuration.properties['bstackAll.nodePath'].scope,'machine');assert.match(source,/workspace.isTrusted/);assert.match(source,/globalValue/);assert.doesNotMatch(source,/executeCommand\(|createTerminal|sendText|shell\s*:\s*true|globalStorageUri|workspaceState/);assert.equal(manifest.contributes.commands.length,4);
});

// Reproduced by the read-only independent reviewer against candidate 1.
test('L17: all projections fail closed on changed recommendation data',t=>{
 const ctx=setup(t);finish(ctx);const row=ctx.learning.row(ctx.r.id),data=JSON.parse(row.data);data.preventionMechanism='TAMPERED_ADVICE';ctx.store.run('UPDATE recommendations SET data=? WHERE id=?',JSON.stringify(data),row.id);
 for(const inspect of [()=>ctx.learning.inspect(row.id),()=>ctx.learning.retrieve('card'),()=>ctx.learning.review(),()=>ctx.learning.notification('vscode')])assert.throws(inspect,/integrity mismatch/);
});
test('L18: expired original evidence permits dismissal, deferral and reanalysis but no promotion',t=>{
 const ctx=setup(t);ctx.store.run('UPDATE evidence SET excerpt=? WHERE id=?','[expired by retention]',ctx.engine.evidence(ctx.i.id)[0].id);
 for(const action of ['review','accept','complete','no-change'])assert.throws(()=>ctx.learning.change(ctx.r.id,action,ctx.r.digest,'Expired evidence review'),/Retained/);
 for(const action of ['defer','dismiss','reopen'])assert.doesNotThrow(()=>ctx.learning.change(ctx.r.id,action,ctx.r.digest,'Operator disposition after expiry'));
 const e=ctx.engine.addEvidence(ctx.i.id,'review','New independently supplied engineering observation','new review');const r=ctx.learning.recommend(suggestion(ctx,ctx.i,{evidenceIds:[e],uncertainty:'New observation; previous correction expired'}));assert.notEqual(r.digest,ctx.r.digest);
});
test('L19: primary CLI review retains actionable work beside a valid long-title advanced proposal',t=>{
 const ctx=temp(t),refs=fixture(ctx),i=confirmed(ctx),learning=new Learning(ctx.engine),r=learning.recommend(suggestion(ctx,i));ctx.engine.propose(proposal(ctx,i,refs,{title:'Long but valid historical proposal title: '+'interaction contract '.repeat(11)}));ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),contextChars:1500});const raw=cli(ctx,'review','--session','mixed-review');assert(raw.length<=1500);const page=JSON.parse(raw);assert.equal(page.items[0].id,r.id);assert.equal(page.pendingRecommendations,1);assert.match(page.items[0].nextAction,/Inspect/);assert.equal(page.proposals,undefined);
});
