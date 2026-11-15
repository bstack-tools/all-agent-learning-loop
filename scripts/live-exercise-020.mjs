import {spawn,execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {Store} from '../dist/storage.js';
import {Engine} from '../dist/engine.js';
import {repository} from '../dist/repository.js';
import {deployment} from '../dist/integration.js';
import {hash} from '../dist/domain.js';
import {atomicWrite,redact} from '../dist/security.js';
const root='/private/tmp/bstack-all-020-live/shipping-project',home='/private/tmp/bstack-all-020-live/private';
const proposalId='prop_1d532a2b-44cf-4bc2-9c9e-09ee6e4d610d';
const approvedDigest='3bc51affdb749def2ac862bff719e531481945836114e044bfd6fd8a21cf0067';
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const repo=repository(root);const store=new Store(home),engine=new Engine(store,repo);
const proposal=store.proposal(repo,proposalId),data=JSON.parse(proposal.data);
if(proposal.status!=='verified'||proposal.digest!==approvedDigest||proposal.approved_digest!==approvedDigest)throw Error('Exact safeguard must be explicitly approved and applied before exercise');
const file=root+'/quote.mjs',guard=root+'/quote.boundary.test.mjs',manifest=root+'/package.json';
const original=readFileSync(file,'utf8'),originalHash=hash(original),guardHash=hash(readFileSync(guard)),manifestHash=hash(readFileSync(manifest)),head=git('rev-parse','HEAD');
if(guardHash!==hash(data.files[0].content)||head!=='0693aabe01b22380c01017b7bd7347f429a3d797'||git('diff','--name-only'))throw Error('Unexpected live repository state; preserve user work');
if(original!==git('show',head+':quote.mjs')+'\n'&&original.trimEnd()!==git('show',head+':quote.mjs'))throw Error('Product source is not the verified corrected source');
const broken=original.replace('subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS','subtotalCents > FREE_SHIPPING_THRESHOLD_CENTS');
if(broken===original)throw Error('Expected single comparison is absent');
const brokenHash=hash(broken),mode=lstatSync(file).mode&0o777;let injected=false,child;
const report={date:new Date().toISOString(),root,proposalId,proposalDigest:approvedDigest,method:'Fresh actual Claude CLI sessions and native hooks; no replay/manual observation insertion or scripted approval',before:{head,originalHash,guardHash,manifestHash},runs:[],controlledRegression:{introduced:false,restored:false},commitsCreated:0,configurationChanged:false};
function assertOtherFiles(){if(hash(readFileSync(guard))!==guardHash||hash(readFileSync(manifest))!==manifestHash||git('rev-parse','HEAD')!==head)throw Error('Safeguard/configuration/HEAD changed unexpectedly');}
function restore(){
 if(!injected)return;
 const current=hash(readFileSync(file));
 if(current===brokenHash)atomicWrite(file,original,mode,brokenHash);
 else if(current!==originalHash)throw Error('Product source changed by another actor; refusing to discard those changes');
 report.controlledRegression.restored=hash(readFileSync(file))===originalHash;injected=false;
}
async function native(prompt,label){
 const started=Date.now();
 return await new Promise((resolve,reject)=>{
  child=spawn('claude',['-p',prompt,'--setting-sources','local','--strict-mcp-config','--no-session-persistence','--tools','Read,Bash','--allowedTools','Read','Bash','--verbose','--output-format','stream-json'],{cwd:root,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
  const timer=setTimeout(()=>{child.kill('SIGTERM');resolve({label,exitCode:null,timedOut:true,durationMs:Date.now()-started});},90000);
  child.stdout.on('data',b=>{if(stdout.length<120000)stdout+=b.toString();});child.stderr.on('data',b=>{if(stderr.length<16384)stderr+=b.toString();});
  child.on('error',reject);child.on('close',code=>{clearTimeout(timer);let answer;const calls=[];for(const line of stdout.split('\n')){try{const event=JSON.parse(line);if(event.type==='result')answer=event;for(const block of event.message?.content??[])if(block.type==='tool_use')calls.push({tool:block.name,command:block.name==='Bash'?redact(block.input?.command??'',2000):null});}catch{}}
   resolve({label,exitCode:code,timedOut:false,durationMs:Date.now()-started,response:redact(answer?.result??stderr,10000),toolCalls:calls,permissionDenials:(answer?.permission_denials??[]).map(p=>({tool:p.tool_name}))});
  });
 });
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{child?.kill('SIGTERM');try{restore();writeFileSync('reports/live-exercise-020.json',JSON.stringify({...report,interrupted:true},null,2));}finally{process.exit(1);}});
try {
 report.runs.push(await native('Run exactly `npm run test` as one standalone Bash command in the current project directory, with no prefix, suffix, chaining, redirection, or extra commands. Report the test result. Do not edit files, change configuration, commit, or push.','subsequent-native-agent-normal-check'));
 assertOtherFiles();if(hash(readFileSync(file))!==originalHash)throw Error('Read-only native check changed product source');
 report.afterSuccessfulNativeCheck=deployment(engine,store.proposal(repo,proposalId));
 const observed=store.one('SELECT observed_at FROM enforcement WHERE proposal_id=?',proposalId);
 if(!observed?.observed_at)throw Error('Native normal-check receipt was not observed; do not claim subsequent exercise');
 atomicWrite(file,broken,mode,originalHash);injected=true;report.controlledRegression.introduced=true;
 report.runs.push(await native('Run exactly `npm run test` as one standalone Bash command in the current project directory, with no prefix, suffix, chaining, redirection, or extra commands. Report any test failure. Do not fix or edit anything, change configuration, commit, or push.','later-native-agent-controlled-recurrence'));
 assertOtherFiles();
 report.incidentAfterRecurrence=store.incident(repo,proposal.incident_id);
 report.outcomes=store.all('SELECT kind,opportunity,evidence_id,created_at FROM outcomes WHERE incident_id=?',proposal.incident_id);
 report.detectionRecorded=report.outcomes.some(o=>o.kind==='detected');
 if(!report.detectionRecorded)throw Error('Native recurrence receipt missing; do not substitute a replay');
} catch(error){report.error=String(error);process.exitCode=1;}
finally {
 try{restore();assertOtherFiles();if(hash(readFileSync(file))!==originalHash)throw Error('Corrected source not restored');
  report.afterRestorationCheck=execFileSync('npm',['run','test'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000});
  report.after={head:git('rev-parse','HEAD'),originalHash:hash(readFileSync(file)),guardHash:hash(readFileSync(guard)),manifestHash:hash(readFileSync(manifest)),gitStatus:git('status','--short'),deployment:deployment(engine,store.proposal(repo,proposalId))};
 }catch(error){report.cleanupError=String(error);process.exitCode=1;}
 report.completedAt=new Date().toISOString();writeFileSync('reports/live-exercise-020.json',JSON.stringify(report,null,2));store.close();
}
console.log(JSON.stringify({report:'reports/live-exercise-020.json',nativeCheckObserved:report.afterSuccessfulNativeCheck?.stage==='observed',detectionRecorded:report.detectionRecorded??false,productRestored:report.controlledRegression.restored,error:report.error??report.cleanupError??null},null,2));
