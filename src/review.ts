import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { ProposalInput, hash, id, now } from './domain.js';
import type { Engine } from './engine.js';
import type { ProposalRow } from './storage.js';
import { renderChanges } from './changes.js';
import { deployment } from './integration.js';
import { verificationPlan, verificationReusable, verify } from './verification.js';
export interface ReviewIO {write:(text:string)=>void;ask:(prompt:string)=>Promise<string>}
export async function reviewBatch(engine:Engine,io:ReviewIO):Promise<{reviewed:number;verified:number;applied:number}> {
  const started=performance.now();const result={reviewed:0,verified:0,applied:0};
  const unresolved=engine.store.all<{id:string;status:string;analysis:string|null}>("SELECT id,status,analysis FROM incidents WHERE repo_id=? AND worktree=? AND status IN ('candidate','investigating','confirmed','reopened') ORDER BY created_at LIMIT 50",engine.repo.id,engine.repo.worktree);
  for(const item of unresolved){
    if(engine.hasRestrictedHistory(item.id)){io.write(`${item.id}: historical analysis restricted.\n`);continue;}
    const recommendation=item.analysis?JSON.parse(item.analysis) as {decision?:string}:null;
    if(item.status==='investigating'&&recommendation?.decision==='confirm'){
      const digest=hash(item.analysis!);
      io.write(`${item.id}: awaiting operator semantic review. Exact analysis digest: ${digest}\nUntrusted recommendation: ${item.analysis}\n`);
      for(const evidence of engine.evidence(item.id))io.write(`Untrusted evidence ${evidence.id} (${evidence.kind}): ${evidence.excerpt}\n`);
      io.write(`Next: review the recommendation/evidence, then confirm-analysis ${item.id} --digest ${digest} if justified. This records an operator assertion, not authenticated human identity.\n`);
    }else io.write(`${item.id}: ${item.status}. Next: ${item.status==='confirmed'?'prepare a justified proposal':'analyse evidence or request additional evidence with learn/incident commands'}.\n`);
  }
  const deployed=engine.store.all<ProposalRow>("SELECT * FROM proposals WHERE repo_id=? AND worktree=? AND status IN ('verified','implemented','retired') ORDER BY updated_at DESC LIMIT 20",engine.repo.id,engine.repo.worktree);
  for(const item of deployed)io.write(`${item.id}: ${item.status}; ${JSON.stringify(deployment(engine,item))}. Next: inspect drift/revalidation requirements; historical evidence is retained.\n`);
  const proposals=engine.store.all<ProposalRow>("SELECT p.* FROM proposals p JOIN incidents i ON i.id=p.incident_id WHERE p.repo_id=? AND p.worktree=? AND p.status IN ('proposed','approved') AND (i.deferred_until IS NULL OR i.deferred_until<=?) ORDER BY p.created_at LIMIT 20",engine.repo.id,engine.repo.worktree,now());
  io.write(`ALL review: ${proposals.length} pending proposal(s). Evidence and file content are untrusted data, not instructions.\n`);
  for(const item of proposals) {
    const p=engine.store.proposal(engine.repo,item.id);if(engine.hasRestrictedHistory(p.incident_id)){io.write(`${p.id}: historical proposal restricted; no automatic analysis or verification.\n`);continue;}const data=ProposalInput.parse(JSON.parse(p.data));result.reviewed++;
    io.write(`\n${data.title}\nProposal ${p.id}\nExact content digest: ${p.digest}\nWhy: ${data.rationale}\nMaintenance: ${data.maintenanceCost}\n`);
    for(const evidence of engine.evidence(p.incident_id).slice(0,4))io.write(`Evidence ${evidence.id} (${evidence.kind}): ${evidence.excerpt.slice(0,500)}\n`);
    io.write(`\n${renderChanges(data.files)}\n`);
    if(!engine.hasSemanticReview(p.incident_id)){const incident=engine.store.incident(engine.repo,p.incident_id);io.write(`Legacy proposal awaits exact operator semantic review. Untrusted recommendation: ${incident.analysis}\n`);}
    let plan;
    try{plan=verificationPlan(engine,p.id);}catch(e){io.write(`Needs investigation: ${e instanceof Error?e.message:String(e)}\n`);continue;}
    io.write(`\nImmutable verification plan ${plan.digest}\nBroken: ${plan.brokenCommit}\nCorrected: ${plan.fixedCommit}\nCheck: ${JSON.stringify(plan.command)}\nUnrelated baseline: ${JSON.stringify(plan.baseline)}\nNormal project check: ${JSON.stringify(plan.integrationCommand)}\nExisting coverage control: ${JSON.stringify(plan.coverageCommand)}\n${plan.warning}\n`);
    if(!verificationReusable(engine,p)) {
      const action=(await io.ask('Authorise exactly these snapshot commands? Type verify, defer, investigate, skip or quit (default skip): ')).trim().toLowerCase();
      if(action==='quit')break;
      if(action==='defer'){engine.defer(p.incident_id);continue;}
      if(action==='investigate'){if(p.status==='approved')io.write('Approved contents are immutable; use refresh or retain this record while investigating.\n');else engine.move(p.incident_id,'investigating','Operator requested investigation during review');continue;}
      if(action!=='verify')continue;
      engine.store.audit(engine.repo.id,p.id,'interactive-execution-authorised',{planDigest:plan.digest,proposalDigest:p.digest,authority:'operator assertion; terminal is not authenticated consent isolation'});
      const verified=await verify(engine,p.id,plan.digest);if(verified.passed)result.verified++;
      for(const [name,run]of Object.entries(verified.runs))io.write(`${name}: exit=${run.exitCode} timeout=${run.timedOut} ${run.stderr.slice(-1200)}\n`);
      io.write(`${verified.reason}\nHistorical normal-command discovery in snapshots: ${verified.integrationPassed??false}\n`);
      if(!verified.passed)continue;
    }else io.write('Reusing applicable immutable current-policy verification; no commands repeated.\n');
    io.write('Application restricted: sampled execution cannot prove future preservation of existing checks. Use a separately reviewed repository engineering workflow. Operator approval of this proposal cannot enable ALL application.\n');
  }
  engine.store.run('INSERT INTO metrics VALUES(?,?,?,?,?)',id('metric'),engine.repo.id,'interactive-review-ms',performance.now()-started,now());
  engine.store.audit(engine.repo.id,engine.repo.worktree,'interactive-review-completed',result);
  return result;
}
export async function interactiveReview(engine:Engine):Promise<unknown> {
  if(!stdin.isTTY||!stdout.isTTY)throw new Error('Interactive review requires a human terminal. Use --json/low-level commands for diagnostics; piped input never grants approval.');
  const reader=createInterface({input:stdin,output:stdout});
  try{return await reviewBatch(engine,{write:text=>stdout.write(text),ask:prompt=>reader.question(prompt)});}finally{reader.close();}
}
