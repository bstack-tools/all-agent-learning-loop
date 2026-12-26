// Reproducible scripted companion workflows. Preauthored engineering judgements,
// not hosted model analysis, blinded semantic labels or real human usability data.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {repository} from '../dist/repository.js';
import {Store} from '../dist/storage.js';
import {Engine} from '../dist/engine.js';
import {Learning} from '../dist/learning.js';
import {hash} from '../dist/domain.js';
import {install} from '../dist/installer.js';
const reportDir=resolve('reports/learning-030');mkdirSync(reportDir,{recursive:true});
const base=mkdtempSync(join(tmpdir(),'all-learning-evaluation-'));
const stores=[],contexts=[],workflows=[],dogfood=[],latencies=[];
function setup(name){const root=join(base,name),home=join(base,name+'-private');mkdirSync(root);mkdirSync(home,{mode:0o700});const repo=repository(root),store=new Store(home);stores.push(store);install(store,repo,[],false,[]);const ctx={root,home,repo,store,engine:new Engine(store,repo),session:name,outputs:[]};contexts.push(ctx);return ctx;}
function hook(ctx,prompt,agent='codex'){
 const payload={cwd:ctx.root,session_id:ctx.session,hook_event_name:'UserPromptSubmit',turn_id:hash(prompt),prompt};
 const begin=performance.now(),result=spawnSync(process.execPath,['--disable-warning=ExperimentalWarning',resolve('dist/hook.js'),'--repo',ctx.root,'--data',ctx.home,'--agent',agent],{input:JSON.stringify(payload),encoding:'utf8'});latencies.push(performance.now()-begin);assert.equal(result.status,0,result.stderr);ctx.outputs.push({chars:result.stdout.length,bytes:Buffer.byteLength(result.stdout),agent});ctx.engine.process();
 const incident=ctx.store.one('SELECT * FROM incidents WHERE repo_id=? ORDER BY created_at DESC LIMIT 1',ctx.repo.id);assert(incident);return incident;
}
function recommend(ctx,i,action,prevention='Add the smallest appropriate safeguard after checking existing coverage'){
 const learning=new Learning(ctx.engine),input={incidentId:i.id,failure:ctx.engine.evidence(i.id)[0].excerpt.slice(0,600),evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),expectedBehaviour:'Preserve the explicitly stated engineering contract',scope:{kind:'repository',target:ctx.repo.id},rootCauseHypotheses:[],preventionMechanism:prevention,rationale:'Use a narrow, maintainable response to the supported correction',uncertainty:'Sanitised/scripted evidence; relevance is engineering judgement, not semantic proof',maintenanceBurden:'Review existing protections before adding anything',nextAction:action};return {learning,r:learning.recommend(input)};
}
function reviewedResolution(ctx,i,learning,r,summary,result='improved',source='scripted engineering review'){
 const ev=ctx.engine.addEvidence(i.id,'review',summary,source),o=learning.recordOutcome({recommendationId:r.id,summary:'Reviewed engineering outcome',evidenceIds:[ev],result,limitations:'Supplied/reviewed external evidence; no independent historical experiment or future-preservation guarantee'});
 learning.reviewOutcome(o.id,o.digest,'Fixture operator inspected retained evidence');learning.change(r.id,'review',r.digest,'Fixture operator reviewed relevance');learning.change(r.id,result==='already-addressed'?'no-change':'complete',r.digest,'Retained reviewed evidence supports this resolution');
 return learning.inspect(r.id).outcomes[0].level;
}
try{
 // Real subprocess broken/fixed test in an ordinary repository workflow. ALL does
 // not write or execute this engineering work; fixture operator authorises it.
 {
  const ctx=setup('interaction'),i=hook(ctx,'I explicitly required clicking the card. You forgot the interaction');writeFileSync(join(ctx.root,'card.mjs'),'export const openCard=()=>false;\n');
  const {learning,r}=recommend(ctx,i,'Inspect the click contract and add missing public interaction regression coverage');assert(learning.notification('vscode'));const task=learning.task(r.id);assert(task.text.includes('separately authorise'));
  learning.change(r.id,'accept',r.digest,'Fixture operator separately authorises ordinary agent implementation and test execution');
  writeFileSync(join(ctx.root,'card.test.mjs'),"import assert from 'node:assert/strict';import {openCard} from './card.mjs';assert.equal(openCard(),true,'CARD_INTERACTION_REQUIRED');\n");
  const broken=spawnSync(process.execPath,['card.test.mjs'],{cwd:ctx.root,encoding:'utf8'});assert.notEqual(broken.status,0);assert(broken.stderr.includes('CARD_INTERACTION_REQUIRED'));
  writeFileSync(join(ctx.root,'card.mjs'),'export const openCard=()=>true;\n');const fixed=spawnSync(process.execPath,['card.test.mjs'],{cwd:ctx.root,encoding:'utf8'});assert.equal(fixed.status,0);
  const evidence=`Ordinary authorised fixture engineering: added public click assertion CARD_INTERACTION_REQUIRED. Broken execution exit ${broken.status}, corrected exit ${fixed.status}. Test sha256 ${hash(readFileSync(join(ctx.root,'card.test.mjs')))}. ${broken.stderr.slice(0,700)}`;
  const level=reviewedResolution(ctx,i,learning,r,evidence);workflows.push({name:'missing interaction, no Git history',correctionsCaptured:1,recommendations:1,completed:1,unresolved:0,operatorLearningDecisions:4,correctionMessages:1,automaticAnalysisOffers:ctx.store.one('SELECT COUNT(*) n FROM batches').n,hostedAdditionalAnalysis:'unmeasured; none invoked by this script',engineeringCommands:2,usefulFixtureImprovements:1,evidenceLevel:level});
 }
 {
  const ctx=setup('documentation'),i=hook(ctx,'I asked for the setup example. You forgot the required explanation','claude-code'),{learning,r}=recommend(ctx,i,'Add the missing setup explanation through the normal review workflow','Document the prerequisite next to the example; no executable proposal needed');
  learning.change(r.id,'accept',r.digest,'Fixture operator authorises ordinary documentation edit');writeFileSync(join(ctx.root,'SETUP.md'),'The example requires a local configuration file. Create it before starting.\n');
  const level=reviewedResolution(ctx,i,learning,r,'Reviewed SETUP.md now places the prerequisite next to the example. SHA256 '+hash(readFileSync(join(ctx.root,'SETUP.md'))));workflows.push({name:'documentation, no test suite',correctionsCaptured:1,recommendations:1,completed:1,unresolved:0,operatorLearningDecisions:4,correctionMessages:1,engineeringCommands:0,usefulFixtureImprovements:1,evidenceLevel:level});
 }
 {
  const ctx=setup('existing-coverage'),i=hook(ctx,'That is wrong: duplicate keys must return 409'),{learning,r}=recommend(ctx,i,'Inspect the existing duplicate-key assertion; resolve with no new intervention if adequate','Keep the existing adequate assertion; avoid redundant safeguards');
  const level=reviewedResolution(ctx,i,learning,r,'Fixture review: an existing contract check already asserts 409 for duplicate keys. No new safeguard proposed.','already-addressed');workflows.push({name:'already addressed',correctionsCaptured:1,recommendations:1,completed:1,unresolved:0,operatorLearningDecisions:3,correctionMessages:1,engineeringCommands:0,usefulFixtureImprovements:0,redundantSafeguards:0,evidenceLevel:level});
 }
 {
  const ctx=setup('unsupported-environment'),i=hook(ctx,'You forgot the browser Save interaction. Please fix it'),{learning,r}=recommend(ctx,i,'Review the browser interaction in the normal project environment; historical verification is optional');
  learning.change(r.id,'defer',r.digest,'Fixture operator defers to normal browser work');assert.equal(learning.notification('vscode'),null);const reopened=new Store(ctx.home);try{const recovered=new Learning(new Engine(reopened,ctx.repo));assert.equal(recovered.review().counts.recommendation,1);assert.equal(recovered.row(r.id).resolution,'deferred');}finally{reopened.close();}
  workflows.push({name:'unsupported browser environment, deferred and reopened process',correctionsCaptured:1,recommendations:1,completed:0,unresolved:1,operatorLearningDecisions:1,correctionMessages:1,engineeringCommands:0,usefulFixtureImprovements:0,advancedVerificationRequired:false});
 }
 {
  const ctx=setup('ignored'),i=hook(ctx,'No, the total must include tax'),{learning}=recommend(ctx,i,'Inspect calculation scope before deciding whether a check is useful');const n=learning.notification('vscode');learning.acknowledge('vscode',n.digest);assert.equal(learning.notification('vscode'),null);assert.equal(learning.review().pendingRecommendations,1);workflows.push({name:'ignored notification',correctionsCaptured:1,recommendations:1,completed:0,unresolved:1,operatorLearningDecisions:0,correctionMessages:1,repeatedUnchangedNotifications:0,engineeringCommands:0,usefulFixtureImprovements:0});
 }
 {
  const ctx=setup('changed-preference'),i=hook(ctx,'I asked for blue; now I prefer green');ctx.engine.analyse({candidateId:i.id,classification:'preference',confidence:0.9,description:'Changed colour preference',originalRequirement:'',observed:'New colour requested',expected:'Use green now',evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),requirementEvidenceIds:[],files:[],scope:{kind:'task',target:ctx.session},severity:'low',rootCauseHypotheses:[],confirmedRootCause:null,uncertainty:'Scripted semantic decision, not measured model accuracy',decision:'dismiss',reason:'Changed preference does not justify an engineering safeguard'});workflows.push({name:'changed preference, no recommendation',correctionsCaptured:0,candidatesCaptured:1,recommendations:0,completed:0,unresolved:0,operatorLearningDecisions:0,correctionMessages:1,engineeringCommands:0,usefulFixtureImprovements:0});
 }
 // Explicitly authorised sanitised engineering incident descriptions. Never import
 // private agent history or bulk audit text. Bind summaries to source report hashes.
 const incidents=[
  ['future-preservation','Sampled historical checks failed to establish arbitrary future safeguard preservation.','reports/corrective-021/independent/CANDIDATE-2-FAIL.md','ALL apply now rejects every proposal; direct restriction and future-condition tests exist.','already-addressed','Retain unconditional application denial and narrow historical claims'],
  ['capture-contention','Concurrent SQLite writer contention previously lost correction observations.','docs/corrective-021/MATRIX.md','Private immutable spool and dual-lock recovery regressions already protect the tested case.','already-addressed','Keep existing durability regressions; add no redundant safeguard'],
  ['history-metadata','Legacy imported proposal metadata previously escaped the history restriction.','reports/corrective-021/independent/CANDIDATE-1-FAIL.md','Default derived metadata masking and retained R2 regression address the tested leak.','already-addressed','Preserve whole-incident restrictions and privacy regression'],
  ['status-provenance','Contradictory structured exit metadata was labelled host success.','reports/corrective-021/independent/CANDIDATE-1-FAIL.md','Conflict handling now yields ambiguous/null; current enforcement claims remain unavailable.','already-addressed','Retain structured status ambiguity regression'],
  ['context-budget','Implicit help once emitted output without cumulative accounting.','reports/corrective-021/independent/CANDIDATE-2-FAIL.md','Corrective R18 covers implicit-cwd help and shared output accounting.','already-addressed','Keep exact budget boundary tests; avoid duplicating checks'],
  ['trusted-extensions','Actual trusted Codex and Claude official VS Code session compatibility remains unmeasured.','docs/corrective-021/LIMITATIONS.md','Configuration/replay evidence is insufficient for native dispatch and semantic completion.','inconclusive','Run documented native extension procedure and retain session-correlated receipts'],
  ['semantic-relevance','Engineering-labelled synthetic detector results do not establish blinded semantic relevance.','docs/corrective-021/LIMITATIONS.md','Synthetic misses and false positives remain; no blinded real-episode study exists.','inconclusive','Design a consented blinded study before semantic accuracy claims'],
  ['environment-portability','Historical verification supports only a narrow installed locked Node environment.','docs/corrective-021/LIMITATIONS.md','Documentation/browser/workflow recommendations remain useful without advanced execution.','inconclusive','Use ordinary authorised engineering evidence for unsupported environments']
 ];
 const ctx=setup('sanitised-dogfood');
 for(const [key,description,path,review,result,next] of incidents){
  ctx.session='dogfood-'+key;const i=hook(ctx,'You forgot this engineering restriction: '+description);const source=ctx.engine.addEvidence(i.id,'review',review,`sanitised-summary:${path}#sha256=${hash(readFileSync(path))}`);const {learning,r}=recommend(ctx,i,next,next);
  if(result==='already-addressed')reviewedResolution(ctx,i,learning,r,review,'already-addressed',`sanitised-summary:${path}#sha256=${hash(readFileSync(path))}`);
  dogfood.push({recommendation:learning.inspect(r.id),supportingEvidence:ctx.engine.evidence(i.id),key,incidentId:i.id,recommendationId:r.id,description,evidenceSource:path,sourceSha256:hash(readFileSync(path)),reviewEvidenceId:source,result,resolution:learning.row(r.id).resolution,newSafeguards:0,nextAction:next});
 }
 for(const [index,workflow] of workflows.entries()){const ctx=contexts[index];workflow.allControlledHookChars=ctx.outputs.reduce((n,o)=>n+o.chars,0);workflow.allControlledHookBytes=ctx.outputs.reduce((n,o)=>n+o.bytes,0);workflow.allSessionReservedChars=ctx.store.one("SELECT SUM(used_chars) n FROM context_usage WHERE scope LIKE 'session:%'").n??0;workflow.analysisOffers=ctx.store.one('SELECT COUNT(*) n FROM batches').n;workflow.additionalHostedAnalysis='Unmeasured; preauthored judgements, zero hosted model calls';}
 const report={date:'2026-11-20',timezone:'Asia/Singapore',method:'Controlled actual hook subprocesses and core workflow; preauthored engineering judgements; disposable projects; no private history, hosted model or native agent extension interaction',workflows,totals:{requiredOperatorLearningDecisions:workflows.reduce((s,w)=>s+w.operatorLearningDecisions,0),recommendations:workflows.reduce((s,w)=>s+w.recommendations,0),completedLearning:workflows.reduce((s,w)=>s+w.completed,0),unresolved:workflows.reduce((s,w)=>s+w.unresolved,0),usefulFixtureImprovements:workflows.reduce((s,w)=>s+w.usefulFixtureImprovements,0),newModelCalls:0,missedCorrections:'Use unchanged held-out detector evaluation; these scripted admitted corrections cannot measure recall',falseRecommendations:'No model-generated relevance evaluation; the scripted preference case creates zero suggestions',realUserInteractions:'Unmeasured; operator decisions are scripted API/CLI decision counts, not UI clicks or actual human effort',additionalAgentTokens:'Unmeasured; ALL character output is not host token use'},hookSubprocessMs:{n:latencies.length,min:Math.min(...latencies),p95:[...latencies].sort((a,b)=>a-b)[Math.ceil(latencies.length*.95)-1],max:Math.max(...latencies)},limitations:['No population correction capture or recommendation relevance claim','No real human friction reduction measurement','No recurrence reduction or comparative superiority evidence','Supplied log review is not an independently reproduced historical experiment']};
 writeFileSync(join(reportDir,'daily-workflows.json'),JSON.stringify(report,null,2)+'\n');writeFileSync(join(reportDir,'dogfood.json'),JSON.stringify({date:report.date,authorisation:'User assignment authorises sanitised audit incident descriptions and engineering review evidence only',privateHistoryImported:false,incidents:dogfood,total:dogfood.length,noChange:dogfood.filter(i=>i.result==='already-addressed').length,unresolved:dogfood.filter(i=>i.result==='inconclusive').length,newSafeguards:0,existingCoverageNotRecredited:true,semanticJudgements:'Preauthored engineering review, not independently blinded model accuracy'},null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{for(const store of stores)store.close();rmSync(base,{recursive:true,force:true});}
