import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { capture } from '../dist/capture.js';
import { install } from '../dist/installer.js';
import { temp, hosts, hookPath } from '../tests/helpers.mjs';
const ctx=temp(null);
const percentile=(values,q)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*q)-1];
const summary=values=>({samples:values.length,p50Ms:percentile(values,.5),p95Ms:percentile(values,.95),maxMs:Math.max(...values)});
try {
  install(ctx.store,ctx.repo,['claude-code','codex'],false,hosts);ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),automaticAnalysis:false});
  const warm=[],processes=[],corrections=[];
  for(let n=0;n<220;n++) {
    const event={session_id:'latency',turn_id:String(n),tool_use_id:String(n),cwd:ctx.root,hook_event_name:'PostToolUse',tool_name:'Bash',tool_input:{command:'npm test'},tool_response:{exit_code:0,stdout:'ok'}};
    const start=performance.now();capture(ctx.home,ctx.repo,n%2?'codex':'claude-code',event);if(n>=20)warm.push(performance.now()-start);
  }
  for(let n=0;n<60;n++) {
    const event={session_id:'process-latency',tool_use_id:String(n),cwd:ctx.root,hook_event_name:'PostToolUse',tool_name:'Bash',tool_input:{command:'npm test'},tool_response:{exit_code:0}};
    const start=performance.now();execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--agent','codex','--repo',ctx.repo.root,'--data',ctx.home],{input:JSON.stringify(event),stdio:['pipe','pipe','pipe']});processes.push(performance.now()-start);
  }
  for(let n=0;n<50;n++) {
    const event={session_id:'boundary-latency',turn_id:String(n),cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'I asked for the required card interaction'};
    const start=performance.now();execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--agent','claude-code','--repo',ctx.repo.root,'--data',ctx.home],{input:JSON.stringify(event),stdio:['pipe','pipe','pipe']});corrections.push(performance.now()-start);
  }
  const report={date:new Date().toISOString(),node:process.version,platform:process.platform,arch:process.arch,machine:'development machine; no claim of representative user population',method:'Sequential synthetic supported events, WAL SQLite, 20 warmup captures excluded; process measurement includes Node startup and excludes host startup. Analysis/model/verification never run in capture.',warmCapture:summary(warm),wholeHookProcess:summary(processes),promptBoundaryProcess:summary(corrections),targetP95Ms:150,targetMet:percentile(processes,.95)<150&&percentile(corrections,.95)<150};
  mkdirSync('reports',{recursive:true});writeFileSync('reports/capture-benchmark.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{ctx.cleanup();}
