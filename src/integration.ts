import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ProposalInput, hash, type Command, type Observation } from './domain.js';
import { filesMatch } from './changes.js';
import { boundedRead } from './security.js';
import type { Engine } from './engine.js';
import type { ProposalRow } from './storage.js';

export function inspectVerification(root:string,paths:string[]):unknown {
  const manifest=join(root,'package.json');let scripts:Record<string,string>={};
  if(existsSync(manifest)) {try{const p=JSON.parse(boundedRead(manifest,65536)) as {scripts?:Record<string,string>};scripts=p.scripts??{};}catch{/* diagnostics below */}}
  const checks=Object.entries(scripts).filter(([key,value])=>/^(test|check|verify)(:|$)/.test(key)&&typeof value==='string').map(([name,value])=>({name,command:{executable:'npm',args:['run',name],timeoutMs:10000},script:value,
    discovery:paths.map(path=>({path,likelyDiscovered:/\bnode\s+--test\s*$/.test(value)&&/(?:^|\/)test[^/]*\.[cm]?js$|\.(?:test|spec)\.[cm]?js$/.test(path)||value.includes(path)}))}));
  return {checks,claim:'Static hints only. Mark integrated only after the normal command detects the broken state and passes the corrected state.',supported:'Inspect other language runners and CI with the host agent; ALL does not guess their discovery conventions.'};
}
export function deployment(engine:Engine,p:ProposalRow):unknown {
  const data=ProposalInput.parse(JSON.parse(p.data));
  const enforcement=engine.store.one<{integration:string;integrated_at:string;observed_at:string|null}>('SELECT * FROM enforcement WHERE proposal_id=?',p.id);
  const receipt=enforcement?JSON.parse(enforcement.integration) as {binding?:IntegrationBinding}:null;
  const bindingValid=!!receipt&&bindingMatches(engine.repo.root,receipt.binding);
  const applied=['implemented','verified'].includes(p.status),effective=filesMatch(engine.repo.root,data.files);
  const verified=!!p.verification&&(JSON.parse(p.verification) as {passed:boolean}).passed;
  return {stage:!applied?(verified?'verified':'proposed'):!effective?'drifted':enforcement&&!bindingValid?'integration-drifted':enforcement?.observed_at?'observed':enforcement?'integrated':'applied',filesMatch:effective,
    integratedAt:enforcement?.integrated_at??null,observedAt:enforcement?.observed_at??null,integration:enforcement?JSON.parse(enforcement.integration) as unknown:null};
}
export function commandText(command:Command):string {return [command.executable,...command.args].join(' ');}
export function observeEnforcement(engine:Engine,obs:Observation):void {
  if(!obs.command||obs.exitCode===null||obs.exitCode===undefined||!['tool-result','tool-failure'].includes(obs.type))return;
  const records=engine.store.all<{id:string;integration:string;observed_at:string|null;integrated_at:string}>("SELECT p.id,e.integration,e.observed_at,e.integrated_at FROM proposals p JOIN enforcement e ON e.proposal_id=p.id WHERE p.repo_id=? AND p.status='verified' ORDER BY e.integrated_at DESC LIMIT 100",engine.repo.id);
  const observed=obs.command.trim().replace(/^npm test$/,'npm run test');
  const relevant=records.map(row=>({row,receipt:JSON.parse(row.integration) as {command?:Command;binding?:IntegrationBinding;expectedFailure?:string}})).filter(({row,receipt})=>obs.timestamp>=row.integrated_at&&receipt.command&&observed===commandText(receipt.command).replace(/^npm test$/,'npm run test')&&(obs.exitCode===0?!row.observed_at:!!receipt.expectedFailure&&obs.excerpt.includes(receipt.expectedFailure))).slice(0,3);
  for(const {row,receipt}of relevant) {
    const p=engine.store.proposal(engine.repo,row.id),data=ProposalInput.parse(JSON.parse(p.data));
    if(!filesMatch(engine.repo.root,data.files)||!bindingMatches(engine.repo.root,receipt.binding))continue;
    if(obs.exitCode===0) {
      engine.store.run('UPDATE enforcement SET observed_at=?,observation_id=? WHERE proposal_id=? AND observed_at IS NULL',obs.timestamp,obs.id,p.id);
      engine.store.audit(engine.repo.id,p.id,'safeguard-observed',{agent:obs.agent,session:obs.session,observationId:obs.id,command:obs.command,claim:'Successful native-shaped normal check observation; result origin is not cryptographically authenticated'});
    }else {
      const evidenceId=`ev_${obs.id}`;
      if(!engine.store.one('SELECT id FROM evidence WHERE id=? AND repo_id=?',evidenceId,engine.repo.id))continue;
      engine.store.run('INSERT OR IGNORE INTO incident_evidence VALUES(?,?)',p.incident_id,evidenceId);
      const episode=`native:${obs.agent}:${hash(obs.session)}`;
      engine.outcome(p.incident_id,'known-encounter',evidenceId,episode,true);
      if(engine.store.one("SELECT id FROM outcomes WHERE incident_id=? AND opportunity=? AND kind='known-encounter'",p.incident_id,episode))engine.outcome(p.incident_id,'detected',evidenceId,episode);
    }
  }
}

export interface IntegrationBinding {path:'package.json';hash:string;scriptName:string;script:string}
export function bindNormalCheck(root:string,command:Command):IntegrationBinding {
  const document=JSON.parse(boundedRead(join(root,'package.json'),65536)) as {scripts?:Record<string,string>};
  let scriptName:string|undefined;
  if(command.executable==='npm'&&command.args.length===1&&command.args[0]==='test')scriptName='test';
  if(command.executable==='npm'&&command.args.length===2&&command.args[0]==='run'&&/^(?:test|check|verify)(?::[\w-]+)?$/.test(command.args[1]??''))scriptName=command.args[1];
  if(['node',process.execPath].includes(command.executable)&&command.args.length===1&&command.args[0]==='--test')scriptName=Object.entries(document.scripts??{}).find(([,value])=>value==='node --test')?.[0];
  const script=scriptName?document.scripts?.[scriptName]:undefined;
  if(!scriptName||!script)throw new Error('Integration requires an actual declared package test/check/verify command; a standalone safeguard is not normal-check provenance');
  return {path:'package.json',hash:hash(boundedRead(join(root,'package.json'),65536)),scriptName,script};
}
export function bindingMatches(root:string,binding:IntegrationBinding|undefined):boolean {
  if(!binding||binding.path!=='package.json')return false;
  try{return hash(boundedRead(join(root,binding.path),65536))===binding.hash;}catch{return false;}
}
