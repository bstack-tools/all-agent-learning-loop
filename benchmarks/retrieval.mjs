import {writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {temp,hookPath} from '../tests/helpers.mjs';
import {hash} from '../dist/domain.js';
const ctx=temp(null);const samples=[];const count=100,filesPerSafeguard=10,bytesPerFile=65000;
try {
 const ts=new Date().toISOString();
 ctx.store.tx(()=>{
  for(let n=0;n<count;n++) {
   const inc=`inc_populated_${n}`,prop=`prop_populated_${n}`;const files=[];
   for(let f=0;f<filesPerSafeguard;f++)files.push({path:`synthetic-${n}-${f}.mjs`,content:'x'.repeat(bytesPerFile)});
   const data={incidentId:inc,title:`Synthetic historical safeguard ${n}`,category:'behavioural-test',rationale:'synthetic latency data',alternatives:'synthetic',maintenanceCost:'synthetic',files,verification:null};
   ctx.store.run('INSERT INTO incidents(id,repo_id,worktree,session,status,fingerprint,analysis,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',inc,ctx.repo.id,ctx.repo.worktree,'benchmark','verified',hash(inc),JSON.stringify({description:'Synthetic indexed history',files:[],scope:{kind:'repository',target:ctx.repo.id}}),ts,ts);
   ctx.store.run('INSERT INTO proposals VALUES(?,?,?,?,?,?,?,?,?,?,?)',prop,ctx.repo.id,ctx.repo.worktree,inc,'verified',hash(JSON.stringify(data)),JSON.stringify(data),null,null,ts,ts);
   ctx.store.run('INSERT INTO retrieval_index VALUES(?,?,?,?)',prop,ctx.repo.id,data.title,JSON.stringify({kind:'repository',target:ctx.repo.id}));
  }
 });
 ctx.store.setConfig(ctx.repo,{...ctx.store.config(ctx.repo),automaticAnalysis:false});
 const inProcess=[];
 for(let n=0;n<30;n++){let start=performance.now();ctx.engine.retrieve('unrelated-new-task','latency');inProcess.push(performance.now()-start);start=performance.now();const result=spawnSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--agent','codex','--repo',ctx.repo.root,'--data',ctx.home],{input:JSON.stringify({session_id:'latency',turn_id:String(n),cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'unrelated-new-task'}),encoding:'utf8',timeout:3000});if(result.status!==0)throw new Error('Hook failed');samples.push(performance.now()-start);}
 const summary=values=>{const v=[...values].sort((a,b)=>a-b);return {samples:v.length,p50Ms:v[Math.ceil(v.length*.5)-1],p95Ms:v[Math.ceil(v.length*.95)-1],maxMs:v.at(-1)}};
 const report={date:new Date().toISOString(),fixture:{proposals:count,filesPerSafeguard,bytesPerFile,source:'Synthetic seeded metadata/content for latency only; no assertion these were real verified safeguards',totalStoredContentBytes:count*filesPerSafeguard*bytesPerFile},method:'Unrelated prompts must score bounded metadata before loading full files; no repository files are read for unrelated indexed records',inProcess:summary(inProcess),wholeHook:summary(samples)};
 writeFileSync('reports/retrieval-benchmark-020.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{ctx.cleanup();}
