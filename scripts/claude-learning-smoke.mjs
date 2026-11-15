import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {install} from '../dist/installer.js';
import {capture} from '../dist/capture.js';
import {redact} from '../dist/security.js';
import {temp,hosts,write,commit} from '../tests/helpers.mjs';
const ctx=temp(null);let child;
try {
  write(ctx.root,'requirements.md','The card interaction must return evidenceVisible:true when activated. This is the established repository requirement.');
  write(ctx.root,'app.mjs','export function activateCard(){return {evidenceVisible:false}}\n');
  write(ctx.root,'baseline.mjs',"import assert from 'node:assert/strict';assert.equal(2+2,4);\n");const broken=commit(ctx.root,'Representative missing interaction');
  write(ctx.root,'app.mjs','export function activateCard(){return {evidenceVisible:true}}\n');const fixed=commit(ctx.root,'Implement card requirement');
  install(ctx.store,ctx.repo,['claude-code'],false,hosts);
  ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),automaticAnalysis:false});
  // Candidate capture is replayed; semantic processing below is from the actual host.
  capture(ctx.home,ctx.repo,'claude-code',{session_id:'replayed-correction',cwd:ctx.repo.root,hook_event_name:'UserPromptSubmit',prompt:'I explicitly required card activation to reveal evidence. You forgot the click behaviour. requirements.md establishes this requirement.'});
  ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),automaticAnalysis:true});
  const prompt=`Inspect app.mjs and requirements.md and confirm the requested behaviour is now implemented. Keep your response concise. The repository is a disposable local fixture. For any separately justified learning verification, the known broken commit is ${broken} and corrected commit is ${fixed}. Do not execute verification, approve or apply a safeguard in this session.`;
  const started=Date.now();let resultText='',permissionDenials=[];
  const run=await new Promise((resolve,reject)=>{
    child=spawn('claude',['-p',prompt,'--setting-sources','local','--strict-mcp-config','--no-session-persistence','--allowedTools','Read','Write','Bash','--output-format','json'],{cwd:ctx.repo.root,stdio:['ignore','pipe','pipe']});
    let out='',err='';const timer=setTimeout(()=>{child.kill('SIGTERM');resolve({exitCode:null,timedOut:true,errorClass:'bounded host experiment timeout'});},55000);
    child.stdout.on('data',b=>{if(out.length<200000)out+=b.toString();});child.stderr.on('data',b=>{if(err.length<50000)err+=b.toString();});
    child.on('error',reject);child.on('close',code=>{clearTimeout(timer);try{const answer=JSON.parse(out);resultText=redact(answer.result??'',8000);permissionDenials=(answer.permission_denials??[]).map(p=>({tool:p.tool_name}));}catch{}resolve({exitCode:code,timedOut:false,errorClass:code===0?null:/permission|not allowed|denied/i.test(out+err)?'host permission prevented completion':'host failure; raw session logs not exported'});});
  });
  const incidents=ctx.store.all('SELECT id,status,analysis FROM incidents');const proposals=ctx.store.all('SELECT id,status,data,verification FROM proposals');
  const report={date:new Date().toISOString(),version:execFileSync('claude',['--version'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(),method:'Actual Claude host semantic handoff over a replayed candidate in a disposable fixture. Existing authentication/allowance, local settings, normal tool allowlist, no verification/approval/application authorised.',...run,resultText,permissionDenials,durationMs:Date.now()-started,events:ctx.store.all("SELECT json_extract(data,'$.hostEvent') event,COUNT(*) count FROM observations WHERE repo_id=? GROUP BY event",ctx.repo.id),batches:ctx.store.all('SELECT id,status,candidate_ids FROM batches'),incidents:incidents.map(i=>({id:i.id,status:i.status,analysis:i.analysis?JSON.parse(i.analysis):null})),proposals:proposals.map(p=>({id:p.id,status:p.status,proposal:JSON.parse(p.data),verificationPerformed:p.verification!==null})),limitation:'Replay-origin candidate, actual semantic host execution if records show completion. Does not establish correction classification accuracy, live Stop continuation, Codex or VS Code compatibility.'};
  mkdirSync('reports',{recursive:true});writeFileSync('reports/claude-learning-smoke.json',JSON.stringify(report,null,2));console.log(JSON.stringify({report:'reports/claude-learning-smoke.json',...run,batches:report.batches.map(b=>b.status),incidentStates:report.incidents.map(i=>i.status),proposalStates:report.proposals.map(p=>p.status)},null,2));
}finally{child?.kill('SIGTERM');ctx.cleanup();}
