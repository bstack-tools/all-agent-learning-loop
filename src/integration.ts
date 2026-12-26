import { existsSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { ProposalInput, VERIFICATION_POLICY, hash, type Command, type Observation } from './domain.js';
import { evidenceMatches } from './coverage.js';
import { preflight } from './environment.js';
import { filesMatch } from './changes.js';
import { boundedRead, safePath } from './security.js';
import type { Engine } from './engine.js';
import type { ProposalRow } from './storage.js';
export function inspectVerification(root:string,paths:string[]):unknown {
 const scripts=existsSync(join(root,'package.json'))?(JSON.parse(boundedRead(join(root,'package.json'),65536)) as {scripts?:Record<string,string>}).scripts??{}:{};
 return {checks:Object.entries(scripts).filter(([key])=>/^(test|check|verify)(:|$)/.test(key)).map(([name,value])=>({name,script:value,discovery:paths.map(path=>({path,likelyDiscovered:value==='node --test'&&/\.(test|spec)\.[cm]?js$/.test(path)}))})),claim:'Static hints only; generic successful commands never prove specific safeguard execution.'};
}
export interface IntegrationBinding {path:'package.json';hash:string;scriptName:string;script:string;policyVersion:number;node:string;inputs:Record<string,string>;supported:boolean;isolatedNodeRunner:boolean}
function runnerInputs(root:string):Record<string,string> {
 const result:Record<string,string>={};let count=0;
 const walk=(prefix:string):void=>{for(const entry of readdirSync(prefix?join(root,prefix):root,{withFileTypes:true})) {
   if(['.git','.agents','.codex','.claude','.aws','.ssh','node_modules','vendor'].includes(entry.name)||/^\.env(?:\.|$)/.test(entry.name))continue;
   const name=prefix?`${prefix}/${entry.name}`:entry.name,full=safePath(root,name);
   if(++count>5000)throw new Error('Runner input inventory exceeds supported bounds');
   if(lstatSync(full).isSymbolicLink())throw new Error('Unknown runner dependency closure: symlink');
   if(entry.isDirectory())walk(name);
   else if(name!=='package.json')result[name]=hash(boundedRead(full,1048576));
 }};walk('');return result;
}
export function bindNormalCheck(root:string,command:Command):IntegrationBinding {
 const document=JSON.parse(boundedRead(join(root,'package.json'),65536)) as {scripts?:Record<string,string>;type?:string;dependencies?:unknown;devDependencies?:unknown};
 let scriptName:string|undefined;
 if(command.executable==='npm'&&command.args.length===1&&command.args[0]==='test')scriptName='test';
 if(command.executable==='npm'&&command.args.length===2&&command.args[0]==='run'&&/^(?:test|check|verify)(?::[\w-]+)?$/.test(command.args[1]??''))scriptName=command.args[1];
 if(['node',process.execPath].includes(command.executable)&&command.args.length===1&&command.args[0]==='--test')scriptName=Object.entries(document.scripts??{}).find(([,value])=>value==='node --test')?.[0];
 const script=scriptName?document.scripts?.[scriptName]:undefined;
 if(!scriptName||!script)throw new Error('Integration requires actual declared package normal-check provenance');
 const relevant={scripts:document.scripts??{},type:document.type,dependencies:document.dependencies,devDependencies:document.devDependencies};
 const inputs=runnerInputs(root);const environment=preflight(root,[]);inputs['installed-environment']=environment.identity;inputs['package.json#runner']=hash(JSON.stringify(relevant));
 const isolatedNodeRunner=environment.supported&&script==='node --test'&&!document.scripts?.[`pre${scriptName}`]&&!document.scripts?.[`post${scriptName}`]&&!existsSync(join(root,'.npmrc'));
 // npm's effective external config/executable dependency closure is unknown.
 const supported=false; // Arbitrary Node file reads/dynamic dependencies have no proven current closure.
 return {path:'package.json',hash:hash(JSON.stringify(inputs)),scriptName,script,policyVersion:VERIFICATION_POLICY,node:process.version,inputs,supported,isolatedNodeRunner};
}
export function bindingMatches(root:string,binding:IntegrationBinding|undefined):boolean {
 if(!binding||binding.policyVersion!==VERIFICATION_POLICY||binding.node!==process.version)return false;
 try{return bindNormalCheck(root,{executable:'npm',args:['run',binding.scriptName],timeoutMs:10000}).hash===binding.hash;}catch{return false;}
}
export function deployment(engine:Engine,p:ProposalRow):{stage:string;currentEnforcement:string;historicallyVerified:boolean;currentPolicyVerified:boolean;filesMatch:boolean;integratedAt:string|null;observedAt:string|null;integration:unknown} {
 p=engine.store.proposal(engine.repo,p.id);
 const restricted=engine.hasRestrictedHistory(p.incident_id);
 const data=ProposalInput.parse(JSON.parse(p.data));const enforcement=engine.store.one<{integration:string;integrated_at:string;observed_at:string|null}>('SELECT * FROM enforcement WHERE proposal_id=?',p.id);
 const receipt=enforcement?JSON.parse(enforcement.integration) as {binding?:IntegrationBinding}:null;
 const verification=p.verification?JSON.parse(p.verification) as {passed:boolean;policyVersion?:number;artifactDir:string;executionEvidenceDigest?:string}:null;
 const historicallyVerified=!!verification?.passed,currentPolicyVerified=historicallyVerified&&verification?.policyVersion===VERIFICATION_POLICY&&evidenceMatches(verification);
 const applied=['implemented','verified'].includes(p.status),effective=filesMatch(engine.repo.root,data.files),bindingValid=!!receipt&&bindingMatches(engine.repo.root,receipt.binding);
 const currentEnforcement=restricted?'restricted-history':!currentPolicyVerified?'needs-revalidation':!effective&&applied?'invalidated':!enforcement?'unknown':!bindingValid?'invalidated':!receipt?.binding?.supported?'unknown':'configuration-matches';
 return {stage:restricted?'restricted-history':!currentPolicyVerified&&historicallyVerified?'needs-revalidation':!applied?(currentPolicyVerified?'verified':'proposed'):!effective?'drifted':enforcement&&!bindingValid?'integration-drifted':enforcement&&!receipt?.binding?.supported?'enforcement-unknown':enforcement?'integrated':'applied',currentEnforcement,historicallyVerified,currentPolicyVerified,filesMatch:effective,integratedAt:enforcement?.integrated_at??null,observedAt:enforcement?.observed_at??null,integration:restricted?null:receipt};
}
export function commandText(command:Command):string{return [command.executable,...command.args].join(' ');}
export function observeEnforcement(engine:Engine,obs:Observation):void {
 // Host completion metadata has no runner-owned safeguard identity. Retain it as
 // observation evidence only; do not promote body markers or exit status into
 // safeguard execution, detection, prevention, or recurrence receipts.
 if(!obs.command||obs.type!=='tool-result'||obs.executionStatus!=='host-success'||obs.exitCode!==0)return;
 const records=engine.store.all<{id:string;integration:string}>("SELECT p.id,e.integration FROM proposals p JOIN enforcement e ON e.proposal_id=p.id WHERE p.repo_id=? AND p.worktree=? AND p.status='verified'",engine.repo.id,engine.repo.worktree);
 for(const row of records){const receipt=JSON.parse(row.integration) as {command:Command;binding?:IntegrationBinding};if(obs.command.replace(/^npm test$/,'npm run test')!==commandText(receipt.command).replace(/^npm test$/,'npm run test'))continue;
   if(!bindingMatches(engine.repo.root,receipt.binding))continue;
   engine.store.audit(engine.repo.id,row.id,'normal-command-reported-success',{observationId:obs.id,specificSafeguardExecution:'unknown',authority:'unauthenticated host-shaped report'});
 }
}
