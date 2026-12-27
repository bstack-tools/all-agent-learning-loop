import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { repository } from '../dist/repository.js';
import { Store } from '../dist/storage.js';
import { Engine } from '../dist/engine.js';
import { hash } from '../dist/domain.js';
import { manualObservation } from '../dist/capture.js';
export const cliPath=resolve('dist/cli.js');
export const hookPath=resolve('dist/hook.js');
export const hosts=[{agent:'claude-code',version:'2.1.325',compatible:true,detail:'fixture'},{agent:'codex',version:'0.163.0',compatible:true,detail:'fixture'}];
export function temp(t,git=true) {
  const base=mkdtempSync(join(tmpdir(),'bstack-all-test-'));const root=join(base,'project with spaces');mkdirSync(root);const home=join(base,'private');mkdirSync(home,{mode:0o700});
  if(git){execFileSync('git',['init','-q',root]);execFileSync('git',['-C',root,'config','user.name','ALL Fixture']);execFileSync('git',['-C',root,'config','user.email','fixture@example.invalid']);}
  const repo=repository(root);const store=new Store(home);store.enrol(repo);const engine=new Engine(store,repo);
  if(t)t.after(()=>{try{store.close();}catch{}rmSync(base,{recursive:true,force:true});});
  return {base,root,home,repo,store,engine,cleanup(){try{store.close();}catch{}rmSync(base,{recursive:true,force:true});}};
}
export function git(root,...args){return execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
export function write(root,path,content){const full=join(root,path);mkdirSync(join(full,'..'),{recursive:true});writeFileSync(full,content);}
export function commit(root,message){git(root,'add','.');git(root,'commit','-qm',message);return git(root,'rev-parse','HEAD');}
export function incident(ctx,text='I explicitly required the card click behaviour. You forgot the interaction',session='fixture-session') {
  const obs=manualObservation(ctx.repo,text,session);ctx.store.tx(()=>ctx.store.insertObservation(obs));ctx.engine.process();
  return ctx.store.one('SELECT * FROM incidents WHERE repo_id=? AND session=? ORDER BY created_at DESC LIMIT 1',ctx.repo.id,session);
}
export function decision(ctx,i,extra={}) {
  const source=ctx.engine.addEvidence(i.id,'source','Observed card click leaves evidence panel closed','fixture:observed-behaviour');
  const evidence=ctx.engine.evidence(i.id);
  return {candidateId:i.id,classification:'implementation-failure',confidence:0.9,description:'Required card click behaviour is missing',originalRequirement:'Click the card to open supporting evidence',observed:'Click leaves evidence closed',expected:'Click opens supporting evidence',evidenceIds:evidence.map(e=>e.id),requirementEvidenceIds:evidence.filter(e=>e.id!==source).map(e=>e.id),files:['app.mjs'],scope:{kind:'repository',target:ctx.repo.id},severity:'medium',rootCauseHypotheses:['No behavioural regression coverage'],confirmedRootCause:null,uncertainty:'Fixture observations only; original agent reasoning is unknown',decision:'confirm',reason:'Established correction and distinct behavioural evidence',...extra};
}
export function acceptAnalysis(ctx,i,d=decision(ctx,i)){ctx.engine.analyse(d);if(ctx.engine.confirmAnalysis)ctx.engine.confirmAnalysis(i.id,hash(ctx.store.incident(ctx.repo,i.id).analysis));return ctx.store.incident(ctx.repo,i.id);}
export function confirmed(ctx) {const i=incident(ctx);return acceptAnalysis(ctx,i);}
export function fixture(ctx) {
  write(ctx.root,'app.mjs',"export function title(){return 'Evidence'}\nexport function openCard(){return false}\n");
  write(ctx.root,'baseline.mjs',"import assert from 'node:assert/strict';import {title} from './app.mjs';assert.equal(title(),'Evidence');\n");
  const broken=commit(ctx.root,'fixture: omitted click effect');
  write(ctx.root,'app.mjs',"export function title(){return 'Evidence'}\nexport function openCard(){return true}\n");
  const fixed=commit(ctx.root,'fixture: implement click effect');return {broken,fixed};
}
export function proposal(ctx,inc,refs,extra={}) {
  return {incidentId:inc.id,title:'Card interaction opens evidence',category:'behavioural-test',rationale:'Small check covers one public interaction contract',alternatives:'Architecture change would be disproportionate for this fixture',maintenanceCost:'One dependency-free Node check',files:[{path:'all-card.test.mjs',content:"import assert from 'node:assert/strict';import {openCard} from './app.mjs';assert.equal(openCard(),true,'CARD_INTERACTION_REQUIRED');\n"}],verification:{brokenRef:refs.broken,fixedRef:refs.fixed,level:'representative-fixture',command:{executable:'node',args:['all-card.test.mjs'],timeoutMs:5000},baseline:{executable:'node',args:['baseline.mjs'],timeoutMs:5000},expectedFailure:'CARD_INTERACTION_REQUIRED'},...extra};
}
export function cli(ctx,...args){return execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',cliPath,'all',...args,'--repo',ctx.root,'--data',ctx.home,'--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']});}
