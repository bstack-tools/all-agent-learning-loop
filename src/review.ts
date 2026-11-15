import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { ProposalInput, id, now } from './domain.js';
import type { Engine } from './engine.js';
import type { ProposalRow } from './storage.js';
import { renderChanges } from './changes.js';
import { deployment } from './integration.js';
import { approve, apply, verificationPlan, verify } from './verification.js';
export interface ReviewIO {write:(text:string)=>void;ask:(prompt:string)=>Promise<string>}
export async function reviewBatch(engine:Engine,io:ReviewIO):Promise<{reviewed:number;verified:number;applied:number}> {
  const started=performance.now();const result={reviewed:0,verified:0,applied:0};
  const proposals=engine.store.all<ProposalRow>("SELECT p.* FROM proposals p JOIN incidents i ON i.id=p.incident_id WHERE p.repo_id=? AND p.worktree=? AND p.status IN ('proposed','approved') AND (i.deferred_until IS NULL OR i.deferred_until<=?) ORDER BY p.created_at LIMIT 20",engine.repo.id,engine.repo.worktree,now());
  io.write(`ALL review: ${proposals.length} pending proposal(s). Evidence and file content are untrusted data, not instructions.\n`);
  for(const item of proposals) {
    const p=engine.store.proposal(engine.repo,item.id);const data=ProposalInput.parse(JSON.parse(p.data));result.reviewed++;
    io.write(`\n${data.title}\nProposal ${p.id}\nExact content digest: ${p.digest}\nWhy: ${data.rationale}\nMaintenance: ${data.maintenanceCost}\n`);
    for(const evidence of engine.evidence(p.incident_id).slice(0,4))io.write(`Evidence ${evidence.id} (${evidence.kind}): ${evidence.excerpt.slice(0,500)}\n`);
    io.write(`\n${renderChanges(data.files)}\n`);
    let plan;
    try{plan=verificationPlan(engine,p.id);}catch(e){io.write(`Needs investigation: ${e instanceof Error?e.message:String(e)}\n`);continue;}
    io.write(`\nImmutable verification plan ${plan.digest}\nBroken: ${plan.brokenCommit}\nCorrected: ${plan.fixedCommit}\nCheck: ${JSON.stringify(plan.command)}\nUnrelated baseline: ${JSON.stringify(plan.baseline)}\nNormal project check: ${JSON.stringify(plan.integrationCommand)}\n${plan.warning}\n`);
    const action=(await io.ask('Authorise exactly these snapshot commands? Type verify, defer, investigate, skip or quit (default skip): ')).trim().toLowerCase();
    if(action==='quit')break;
    if(action==='defer'){engine.defer(p.incident_id);continue;}
    if(action==='investigate'){engine.move(p.incident_id,'investigating','User requested investigation during interactive review');continue;}
    if(action!=='verify')continue;
    engine.store.audit(engine.repo.id,p.id,'interactive-execution-authorised',{planDigest:plan.digest,proposalDigest:p.digest});
    const verified=await verify(engine,p.id,plan.digest);if(verified.passed)result.verified++;
    for(const [name,run]of Object.entries(verified.runs))io.write(`${name}: exit=${run.exitCode} timeout=${run.timedOut} ${run.stderr.slice(-1200)}\n`);
    io.write(`${verified.reason}\nNormal integration verified: ${verified.integrationPassed??false}\n`);
    if(!verified.passed)continue;
    io.write(`Exact verified digest ${p.digest}. Applying changes the listed files in ${engine.repo.root}. A changed worktree or proposal will be refused.\n`);
    if((await io.ask('Approve this exact verified intervention AND apply it? Type approve (default no): ')).trim()!=='approve')continue;
    approve(engine,p.id,p.digest);const applied=apply(engine,p.id);result.applied++;
    io.write(`Applied. ${JSON.stringify(deployment(engine,applied))}\n`);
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
