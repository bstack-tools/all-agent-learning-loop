import { readFileSync, existsSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { temp, write, commit, git, decision } from '../tests/helpers.mjs';
import { capture } from '../dist/capture.js';
import { verificationPlan, verify, approve, apply, execute } from '../dist/verification.js';
const ctx=temp(null);const reportPath=resolve('reports/browser-scenario.json');
try {
  const brokenSource=readFileSync('fixtures/card-ui/server.broken.mjs','utf8');
  write(ctx.root,'server.mjs',brokenSource);write(ctx.root,'baseline.mjs',readFileSync('fixtures/card-ui/baseline.mjs','utf8'));
  const broken=commit(ctx.root,'Representative fixture: card has no click behaviour');
  write(ctx.root,'server.mjs',readFileSync('fixtures/card-ui/server.fixed.mjs','utf8'));const fixed=commit(ctx.root,'Representative fixture: implement card click');
  capture(ctx.home,ctx.repo,'claude-code',{session_id:'scenario-A-claude',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'I explicitly required clicking the review card to open supporting evidence. You forgot the click behaviour.'});ctx.engine.process();
  const incident=ctx.store.one('SELECT * FROM incidents');ctx.engine.analyse(decision(ctx,incident,{files:['server.mjs']}));
  const content=readFileSync('fixtures/card-ui/card.browser.mjs','utf8');
  const proposal=ctx.engine.propose({incidentId:incident.id,title:'Clicking a review card opens supporting evidence',category:'behavioural-test',rationale:'Exercise a real browser mouse click and inspect visible evidence; build checks cannot catch this omission',alternatives:'A structural UI change is disproportionate; prose would not detect a missing listener',maintenanceCost:'One browser harness; requires local Chrome, no npm/browser downloads',files:[{path:'card.browser.mjs',content}],verification:{brokenRef:broken,fixedRef:fixed,level:'representative-fixture',command:{executable:'node',args:['card.browser.mjs'],timeoutMs:40000},baseline:{executable:'node',args:['baseline.mjs'],timeoutMs:5000},expectedFailure:'CARD_CLICK_MUST_OPEN_EVIDENCE'}});
  const plan=verificationPlan(ctx.engine,proposal.id);const result=await verify(ctx.engine,proposal.id,plan.digest);mkdirSync('reports',{recursive:true});writeFileSync('reports/browser-verification-last.json',JSON.stringify(result,null,2));assert(result.passed,result.reason);
  approve(ctx.engine,proposal.id,proposal.digest);apply(ctx.engine,proposal.id);
  const retrieved=capture(ctx.home,ctx.repo,'codex',{session_id:'scenario-C-codex',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'Update the review card supporting evidence layout'});assert.match(retrieved.output.hookSpecificOutput.additionalContext,/card.browser.mjs/);
  const current=await execute({executable:'node',args:['card.browser.mjs'],timeoutMs:40000},ctx.root,ctx.home);assert.equal(current.exitCode,0,current.stderr);
  mkdirSync('reports',{recursive:true});assert(existsSync(join(ctx.root,'card-proof.png')));copyFileSync(join(ctx.root,'card-proof.png'),'reports/card-proof.png');
  write(ctx.root,'server.mjs',brokenSource);const recurrence=await execute({executable:'node',args:['card.browser.mjs'],timeoutMs:40000},ctx.root,ctx.home);assert.equal(recurrence.exitCode,1);assert.match(recurrence.stderr,/CARD_CLICK_MUST_OPEN_EVIDENCE/);
  const ev=ctx.engine.addEvidence(incident.id,'reproduction',recurrence.stderr,'real Chrome click against reintroduced representative regression');ctx.engine.outcome(incident.id,'known-encounter',ev,'simulated-recurrence-1');ctx.engine.outcome(incident.id,'detected',ev,'simulated-recurrence-1');
  const report={date:new Date().toISOString(),level:'Native-payload replay + actual local Chrome execution on representative fixture; not live agent or VS Code compatibility',scenarioA:{incident:incident.id,proposal:proposal.id,verification:result,applied:true},scenarioC:{sourceAgent:'claude-code replay',nextAgent:'codex replay',retrieved:retrieved.output},recurrence:{exitCode:recurrence.exitCode,detected:true,prevented:false},screenshot:'reports/card-proof.png'};
  writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({report:reportPath,passed:true,level:report.level}));
}finally{ctx.cleanup();}
