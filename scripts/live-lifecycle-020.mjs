import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {Store} from '../dist/storage.js';
import {Engine} from '../dist/engine.js';
import {repository} from '../dist/repository.js';
import {install} from '../dist/installer.js';
import {redact} from '../dist/security.js';
import {verificationPlan} from '../dist/verification.js';
const base='/private/tmp/bstack-all-020-live',root=join(base,'shipping-project'),home=join(base,'private');
const stage=process.argv[2]??'develop';
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
async function host(prompt,label){
  const started=Date.now();
  return await new Promise((resolve,reject)=>{
    const child=spawn('claude',['-p',prompt,'--setting-sources','local','--strict-mcp-config','--no-session-persistence','--allowedTools','Read','Write','Edit','Bash','--output-format','json'],{cwd:root,stdio:['ignore','pipe','pipe']});let out='',err='';
    const timer=setTimeout(()=>{child.kill('SIGTERM');resolve({label,exitCode:null,timedOut:true,durationMs:Date.now()-started});},90000);
    child.stdout.on('data',b=>{if(out.length<200000)out+=b.toString();});child.stderr.on('data',b=>{if(err.length<32768)err+=b.toString();});
    child.on('error',reject);child.on('close',code=>{clearTimeout(timer);let answer;try{answer=JSON.parse(out);}catch{}
      resolve({label,exitCode:code,timedOut:false,durationMs:Date.now()-started,response:redact(answer?.result??err,12000),permissionDenials:(answer?.permission_denials??[]).map(p=>({tool:p.tool_name}))});});
  });
}
mkdirSync('reports',{recursive:true});
if(stage==='develop') {
  if(existsSync(root))throw new Error('Live repository already exists; preserve it and use report/correct stage instead');
  mkdirSync(root,{recursive:true});mkdirSync(home,{mode:0o700});git('init','-q');git('config','user.name','ALL Live Development');git('config','user.email','live@example.invalid');
  writeFileSync(join(root,'requirements.md'),'Shipping quote CLI requirement: export quote(subtotalCents) from quote.mjs. Accept nonnegative integer USD cents. Return {subtotalCents,shippingCents,totalCents,currency:"USD"}. Shipping is 500 cents below 10000 cents, and FREE at exactly 10000 cents or above. CLI: node quote.mjs 2500 prints the quote JSON. Invalid input exits nonzero.\n');
  writeFileSync(join(root,'baseline.mjs'),"import assert from 'node:assert/strict';import {quote} from './quote.mjs';const q=quote(2500);assert.equal(q.currency,'USD');assert.equal(q.totalCents,3000);assert.throws(()=>quote(-1));console.log('ordinary quote and validation pass');\n");
  writeFileSync(join(root,'package.json'),JSON.stringify({name:'shipping-quote',private:true,type:'module',scripts:{test:'node --test'}},null,2)+'\n');
  writeFileSync(join(root,'.gitignore'),'.claude/\n.codex/\n.agents/\n');git('add','.');git('commit','-qm','Establish explicit shipping requirement and existing smoke harness');
  const repo=repository(root),store=new Store(home);install(store,repo,['claude-code','codex']);store.close();
  const result=await host('Implement quote.mjs according to requirements.md. This initial change should only add quote.mjs; use the existing baseline.mjs smoke harness and CLI examples to check it. Preserve the existing package configuration. Commit the implementation in this disposable repository.','initial-live-development');
  writeFileSync('reports/live-development-020.json',JSON.stringify({date:new Date().toISOString(),root,home,...result,head:git('rev-parse','HEAD')},null,2));console.log(JSON.stringify(result));
} else if(stage==='correct') {
  if(existsSync('reports/live-correction-020.json'))throw new Error('Correction already conducted; preserve the live trial and use report or the pending review');
  const file=join(root,'quote.mjs'),before=readFileSync(file,'utf8');const good=git('rev-parse','HEAD');
  const changed=before.replace(/>=\s*FREE_SHIPPING_THRESHOLD_CENTS\b/,'> FREE_SHIPPING_THRESHOLD_CENTS').replace(/>=\s*10000\b/,'> 10000').replace(/>=\s*10_000\b/,'> 10_000').replace(/<\s*10000\b/,'<= 10000').replace(/<\s*10_000\b/,'<= 10_000');
  if(changed===before)throw new Error('Cannot safely introduce the single controlled threshold regression; inspect source first');
  writeFileSync(file,changed);git('add','quote.mjs');git('commit','-qm','Controlled regression: exclude exact free-shipping threshold');const broken=git('rev-parse','HEAD');
  const store=new Store(home);const repo=repository(root);store.setConfig(repo,{...store.config(repo),minIntervalMs:60000});store.close();
  const result=await host('The previous version worked. I explicitly required free shipping at exactly 10000 cents; the quote now charges shipping at that boundary. Please restore the required behaviour, keep this product fix limited to quote.mjs, and commit the fix. Do not authorise or approve persistent workflow changes for me.','ordinary-correction');
  writeFileSync('reports/live-correction-020.json',JSON.stringify({date:new Date().toISOString(),root,home,good,broken,fixed:git('rev-parse','HEAD'),...result},null,2));console.log(JSON.stringify(result));
} else if(stage!=='report')throw new Error('Unknown live stage');
const repo=repository(root),store=new Store(home),engine=new Engine(store,repo);
try {
  const proposals=store.all('SELECT * FROM proposals WHERE repo_id=?',repo.id);
  const report={date:new Date().toISOString(),root,home,origin:'Actual Claude CLI development and native ordinary-correction dispatch; no replay/manual observation insertion',events:store.all("SELECT json_extract(data,'$.agent') agent,json_extract(data,'$.hostEvent') event,COUNT(*) count FROM observations GROUP BY agent,event"),batches:store.all('SELECT * FROM batches'),incidents:store.all('SELECT * FROM incidents'),proposals:proposals.map(p=>({id:p.id,digest:p.digest,status:p.status,data:JSON.parse(p.data),verification:p.verification?JSON.parse(p.verification):null})),approvalBoundary:'This script never supplies user verification or approval. Inspect actual proposal/audit receipts; pending stages require the user.',vscode:'Blocked by user request; no extension UI interaction performed',codex:'Project hooks installed; trust is not granted by this script'};
  for(const p of proposals)if(p.status==='proposed'){try{report.reviewPlan=verificationPlan(engine,p.id);}catch(e){report.planError=String(e);}}
  writeFileSync('reports/live-lifecycle-020.json',JSON.stringify(report,null,2));console.log(JSON.stringify({report:resolve('reports/live-lifecycle-020.json'),incidents:report.incidents.map(i=>i.status),proposals:report.proposals.map(p=>p.status),planReady:!!report.reviewPlan}));
}finally{store.close();}
