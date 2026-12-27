import {readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {correctionSignal} from '../dist/adapters.js';
import {hash} from '../dist/domain.js';
import {temp,cli,hookPath} from '../tests/helpers.mjs';
import {queueObservation,drainQueue,manualObservation} from '../dist/capture.js';
const destination=process.env.BSTACK_ALL_REPORT_DIR??'reports/corrective-021';mkdirSync(destination,{recursive:true});
const dataset=JSON.parse(readFileSync('fixtures/corrective-021/detector-heldout.json','utf8'));const started=performance.now();
const results=dataset.map(row=>({...row,predicted:correctionSignal(row.text)!=='none'}));
const matrix=rows=>{const tp=rows.filter(r=>r.label&&r.predicted).length,fp=rows.filter(r=>!r.label&&r.predicted).length,fn=rows.filter(r=>r.label&&!r.predicted).length,tn=rows.filter(r=>!r.label&&!r.predicted).length;return {tp,fp,fn,tn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,candidateVolume:tp+fp};};
const detection={clientDate:'2026-11-20',runtime:process.version,detectorSourceSha256:hash(readFileSync('src/adapters.ts')),datasetSha256:hash(readFileSync('fixtures/corrective-021/detector-heldout.json')),method:'Engineering-labelled synthetic prospective hold-out, separate from five audit/development examples. Created after detector changes and not used to tune on observed results. No independent labelling or semantic-accuracy claim.',overall:matrix(results),multilingual:matrix(results.filter(r=>r.language)),sessions:[...new Set(results.map(r=>r.session))].map(session=>({session,...matrix(results.filter(r=>r.session===session))})),evaluationMs:performance.now()-started,misses:results.filter(r=>r.label!==r.predicted),captureCost:'Candidate phrase evaluation only; real hook latency measured separately'};
writeFileSync(join(destination,'detector-evaluation.json'),JSON.stringify(detection,null,2));
const ctx=temp();const metrics=[];
function executableHook(n,agent){return new Promise((resolveHook,reject)=>{const begin=performance.now();const child=spawn(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--repo',ctx.root,'--data',ctx.home,'--agent',agent],{stdio:['pipe','pipe','pipe']});let out='',err='';child.stdout.on('data',s=>out+=s);child.stderr.on('data',s=>err+=s);child.on('error',reject);child.on('close',code=>{metrics.push({n,agent,latencyMs:performance.now()-begin,stdoutChars:out.length,stdoutBytes:Buffer.byteLength(out),code});code===0?resolveHook():reject(new Error(err));});child.stdin.end(JSON.stringify({session_id:'benchmark-'+n,cwd:ctx.root,hook_event_name:'UserPromptSubmit',turn_id:String(n),prompt:'You forgot the required behaviour '+n}));});}
try{
 cli(ctx,'init','--agents','manual');queueObservation(ctx.home,manualObservation(ctx.repo,'You forgot the seed','seed'));drainQueue(ctx.store,ctx.repo);
 for(let n=0;n<8;n++)await executableHook(n,n%2?'codex':'claude-code');
 const lockScript=`import {DatabaseSync} from 'node:sqlite';const a=new DatabaseSync(${JSON.stringify(join(ctx.home,'all.sqlite'))}),b=new DatabaseSync(${JSON.stringify(join(ctx.home,'queue.sqlite'))});a.exec('BEGIN IMMEDIATE');b.exec('BEGIN IMMEDIATE');process.stdout.write('READY\\n');process.stdin.once('data',()=>{b.exec('ROLLBACK');a.exec('ROLLBACK');b.close();a.close();});`;
 const locker=spawn(process.execPath,['--disable-warning=ExperimentalWarning','--input-type=module','-e',lockScript],{stdio:['pipe','pipe','pipe']});await new Promise((r,j)=>{locker.stdout.once('data',r);locker.once('error',j);});
 try{await Promise.all(Array.from({length:4},(_,worker)=>(async()=>{for(let turn=0;turn<4;turn++)await executableHook(8+worker*4+turn,worker%2?'codex':'claude-code');})()));}
 finally{const closed=new Promise(r=>locker.once('close',r));locker.stdin.end('release');await closed;}
 drainQueue(ctx.store,ctx.repo,1000);drainQueue(ctx.store,ctx.repo,1000);ctx.engine.process(1000);const logical=ctx.store.one("SELECT COUNT(*) n FROM observations WHERE session LIKE 'benchmark-%'").n;assert.equal(logical,24);
 const stats=items=>{const times=items.map(i=>i.latencyMs).sort((a,b)=>a-b);return {count:times.length,p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.min(times.length-1,Math.floor(times.length*.95))],maxMs:times.at(-1)};};
 const capture={clientDate:'2026-11-20',runtime:process.version,method:'Actual hook executables, both hosts replay-shaped inputs; independent process holds both SQLite writer locks, four independent worker streams, no host retry. Latency includes subprocess startup. Not live hosted-agent dispatch.',expected:24,logicalRecovered:logical,duplicateObservations:logical-24,normal:stats(metrics.filter(r=>r.n<8)),bothLocks:stats(metrics.filter(r=>r.n>=8)),durability:'File fsync + hard-link publication + directory fsync; bounded fallback and best-effort diagnostics on exhausted storage. No universal zero-loss claim.',samples:metrics};writeFileSync(join(destination,'capture-benchmark.json'),JSON.stringify(capture,null,2));
 console.log(JSON.stringify({detector:detection.overall,capture:{normal:capture.normal,bothLocks:capture.bothLocks,logicalRecovered:logical}},null,2));
}finally{ctx.cleanup();}
