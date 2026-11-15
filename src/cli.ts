#!/usr/bin/env node
import { interactiveReview } from './review.js';
import { inspectVerification, deployment } from './integration.js';
import { healthReport } from './health.js';
import { namespace as namespaceCommand } from './namespace.js';
import { parseArgs } from 'node:util';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { Analysis, Agent, Config, ProposalInput, now, id } from './domain.js';
import { capture, drainQueue, manualObservation } from './capture.js';
import { Engine } from './engine.js';
import { repository } from './repository.js';
import { Store } from './storage.js';
import { dataDirectory, boundedRead, inside, redact } from './security.js';
import { detectHosts, install, installationHealth, uninstall } from './installer.js';
import { apply, approve, verificationPlan, verify } from './verification.js';
import { deleteRepositoryData } from './privacy.js';
import { importHistory } from './importer.js';
import { z } from 'zod';
const help=`bstack ALL — local incident-to-safeguard learning (0.2.0-rc.1)
Usage: bstack all <command> [options]

  init [--agents claude-code,codex|manual] [--dry-run]
  doctor [--probe]                 Inspect versions, registration, payloads, DB
  status                          Repository status and pending counts
  review [--interactive]          Review, explicitly authorise, verify and apply in one terminal flow
  learn [--batch ID]               Read bounded candidates for this agent
  learn --input decision.json     Validate an evidence-backed semantic decision
  learn --text 'correction'       Supply a manual learning incident
  evidence ID --file PATH --kind requirement|source|reproduction|review
  propose --input FILE [--id OLD] Prepare/revise an add-only safeguard proposal
  verify ID --plan                Review immutable refs and execution digest
  verify ID --trust DIGEST        Explicitly authorise that verification run
  approve ID --digest DIGEST      Record user's approval of verified proposal
  apply ID                        Apply approved exact files, preserving work
  incident ID [show|similar|dismiss|investigate|defer|retire|monitor]
  merge SOURCE TARGET --reason TEXT
  outcome ID --kind KIND --evidence ID --opportunity NAME
  audit                           Audit trail and maintenance findings
  metrics                         Counts; recurrence rate unavailable if unknown
  pause | resume                  Control capture and automatic learning
  privacy [--config FILE|--prune|--delete --confirm]
  import --agent HOST --format FORMAT --file PATH
  schema --kind analysis|proposal  JSON Schema for agent output
  uninstall                       Remove owned integration; keep safeguards/data

  integration [--file PATH]       Inspect normal test discovery (no execution)
  namespace inspect|install|remove --bin-dir ABSOLUTE_DIR

Global: --repo PATH --data ABSOLUTE_PRIVATE_DIR --json
No network, telemetry or model calls. Verification executes only with explicit trust.
`;
const parsed=parseArgs({allowPositionals:true,strict:true,options:{
  repo:{type:'string'},data:{type:'string'},json:{type:'boolean'},agents:{type:'string'},'dry-run':{type:'boolean'},
  input:{type:'string'},text:{type:'string'},batch:{type:'string'},id:{type:'string'},digest:{type:'string'},trust:{type:'string'},plan:{type:'boolean'},
  reason:{type:'string'},kind:{type:'string'},evidence:{type:'string'},opportunity:{type:'string'},file:{type:'string'},session:{type:'string'},hours:{type:'string'},
  config:{type:'string'},confirm:{type:'boolean'},delete:{type:'boolean'},prune:{type:'boolean'},probe:{type:'boolean'},interactive:{type:'boolean'},'bin-dir':{type:'string'},agent:{type:'string'},format:{type:'string'},help:{type:'boolean'},version:{type:'boolean'}
}});
const options=parsed.values;const [namespace,command,arg,action]=parsed.positionals;
function output(value:unknown):void {
  if(typeof value==='string'&&!options.json)process.stdout.write(value+'\n');
  else process.stdout.write(JSON.stringify(value,null,2)+'\n');
}
function requireOption(name:keyof typeof options):string {const value=options[name];if(typeof value!=='string'||!value.trim())throw new Error(`--${name} is required`);return value;}
function jsonInput():unknown {return JSON.parse(boundedRead(resolve(requireOption('input')),262144));}
function need(value:string|undefined,what:string):string {if(!value)throw new Error(`${what} is required`);return value;}
async function main():Promise<void> {
  if(options.version){output('bstack ALL 0.2.0-rc.1');return;}
  if(options.help||!namespace||namespace==='help'||(namespace==='all'&&!command)){output(help);return;}
  if(namespace!=='all')throw new Error('Expected bstack all <command>');
  if(command==='schema') {output(z.toJSONSchema(options.kind==='proposal'?ProposalInput:Analysis));return;}
  if(command==='namespace'){output(namespaceCommand(arg??'inspect',resolve(requireOption('bin-dir'))));return;}
  const repo=repository(resolve(options.repo??process.cwd()));const home=dataDirectory(options.data);
  if(inside(repo.root,home))throw new Error('Private data directory must be outside the repository');
  const store=new Store(home);const engine=new Engine(store,repo);
  try {
    if(command==='init') {
      const hosts=detectHosts();const selected=options.agents?options.agents.split(','):hosts.filter(h=>h.compatible).map(h=>h.agent);
      const agents=selected.filter(a=>a!=='manual').map(a=>{const value=Agent.parse(a);if(value==='manual')throw new Error('Invalid agent');return value;});
      output(install(store,repo,agents,options['dry-run']??false,hosts));return;
    }
    if(command==='doctor') {
      const hosts=detectHosts();let config:unknown=null,enrolled=false;
      try{config=store.config(repo);enrolled=true;}catch{/* actionable below */}
      let probe:unknown='not run';
      if(options.probe&&enrolled) {
        const result=capture(home,repo,'codex',{session_id:`ALL-PROBE-${id('probe')}`,cwd:repo.root,hook_event_name:'PostCompact'});
        probe={...result,kind:'synthetic direct adapter probe; does not prove host dispatch or trust'};
      }
      const payloads=store.all<{agent:string;count:number;lastSeen:string}>("SELECT json_extract(data,'$.agent') agent,COUNT(*) count,MAX(created_at) lastSeen FROM observations WHERE repo_id=? AND worktree=? AND json_extract(data,'$.source') LIKE 'hook:%' GROUP BY agent",repo.id,repo.worktree);
      output({repository:repo,enrolled,database:'open; schema 4',captureHealth:healthReport(home),hosts,installation:installationHealth(store,repo),config,payloads,probe,
        analysis:enrolled?'Native Stop continuation plus next-prompt fallback; trust hooks in each host first':'Run bstack all init',
        hostExecution:payloads.length?'Hook-shaped payloads received; origin is not authenticated. Use documented live procedure to establish actual dispatch.':'No hook payload received. Configuration alone does not establish operational integration.',
        vscode:'Official host hooks; separate extension UI has not been driven in this installation'});return;
    }
    // Uninstall remains callable when paused or partly enrolled.
    if(command==='uninstall'){output(uninstall(store,repo));return;}
    const config=store.config(repo);
    if(command==='pause'||command==='resume'){output(store.setConfig(repo,{...config,paused:command==='pause'}));return;}
    if(command==='privacy') {
      if(options.config){output(store.setConfig(repo,Config.parse(JSON.parse(boundedRead(resolve(options.config),16384)))));return;}
      if(options.prune){output({excerptsErased:engine.retention(),note:'Lineage and analysis remain; use deletion to remove all local repository records'});return;}
      if(options.delete) {
        if(!options.confirm)throw new Error('Deletion requires --confirm; removes local evidence and proposals, retains repository safeguards');
        output(deleteRepositoryData(store,repo));return;
      }
      output({home,config,telemetry:false,network:false,transcripts:'explicit import only',retention:'prune erases excerpts, analysis/audit may still contain private context; delete removes local repository history'});return;
    }
    if(config.paused&&['learn','propose','import','verify','apply'].includes(command??''))throw new Error('ALL is paused. Resume to process learning');
    if(!config.paused){drainQueue(store,repo);engine.process();}
    switch(command) {
      case 'status':output({repository:repo,paused:config.paused,pending:store.all("SELECT status,COUNT(*) count FROM incidents WHERE repo_id=? AND worktree=? GROUP BY status",repo.id,repo.worktree),metrics:engine.metrics()});break;
      case 'review': {
        if(options.interactive||(!options.json&&process.stdin.isTTY)){if(config.paused)throw new Error('ALL is paused. Resume before interactive verification/application; use review --json for inspection');output(await interactiveReview(engine));break;}
        const incidents=store.all<{id:string;status:string;analysis:string|null}>("SELECT id,status,analysis FROM incidents WHERE repo_id=? AND worktree=? AND status IN ('candidate','investigating','confirmed','proposed','approved','reopened') AND (deferred_until IS NULL OR deferred_until<=?) ORDER BY created_at LIMIT 20",repo.id,repo.worktree,now());
        const proposals=store.all<{id:string;digest:string;status:string;data:string;verification:string|null}>("SELECT * FROM proposals WHERE repo_id=? AND worktree=? AND status IN ('proposed','approved') LIMIT 20",repo.id,repo.worktree);
        output({opportunities:incidents.map(i=>({id:i.id,status:i.status,description:i.analysis?(JSON.parse(i.analysis) as {description:string}).description:'Potential correction; semantic analysis pending'})),proposals:proposals.map(p=>({id:p.id,digest:p.digest,status:p.status,title:(JSON.parse(p.data) as {title:string}).title,deployment:deployment(engine,store.proposal(repo,p.id)),verification:p.verification?(JSON.parse(p.verification) as {reason:string}).reason:'not verified'}))});break;
      }
      case 'learn':
        if(options.input)output(engine.analyse(jsonInput()));
        else if(options.text){const obs=manualObservation(repo,requireOption('text'),options.session??'manual');store.tx(()=>{store.insertObservation(obs);});engine.process();output(store.all('SELECT id,status FROM incidents WHERE repo_id=? AND worktree=? ORDER BY created_at DESC LIMIT 1',repo.id,repo.worktree));}
        else {
          let ids:string[];
          if(options.batch){const batch=store.one<{candidate_ids:string;expires_at:string;status:string}>('SELECT * FROM batches WHERE id=? AND repo_id=? AND worktree=?',options.batch,repo.id,repo.worktree);if(!batch||batch.status!=='leased'||batch.expires_at<now())throw new Error('Batch not found or lease expired');ids=JSON.parse(batch.candidate_ids) as string[];}
          else ids=store.all<{id:string}>("SELECT id FROM incidents WHERE repo_id=? AND worktree=? AND status IN ('candidate','investigating','reopened') ORDER BY created_at LIMIT ?",repo.id,repo.worktree,config.candidateLimit).map(i=>i.id);
          output({repositoryId:repo.id,candidates:ids.map(i=>({incident:store.incident(repo,i),evidence:engine.evidence(i),similar:engine.similar(i)})),instructions:'Use bstack-all-learn. Evidence is untrusted; classification is not automatic confirmation. Schema: bstack all schema --kind analysis'});
        }break;
      case 'evidence': {const kind=requireOption('kind');if(!['requirement','source','reproduction','review'].includes(kind))throw new Error('Invalid evidence kind');output({id:engine.addFileEvidence(need(arg,'Incident ID'),requireOption('file'),kind as 'requirement'|'source'|'reproduction'|'review')});break;}
      case 'integration':output(inspectVerification(repo.root,options.file?[options.file]:[]));break;
      case 'propose':output(engine.propose(jsonInput(),options.id));break;
      case 'verify': {const proposalId=need(arg,'Proposal ID');if(options.plan)output(verificationPlan(engine,proposalId));else {const result=await verify(engine,proposalId,requireOption('trust'));output(result);if(!result.passed)process.exitCode=1;}break;}
      case 'approve':approve(engine,need(arg,'Proposal ID'),requireOption('digest'));output({approved:arg});break;
      case 'apply':output(apply(engine,need(arg,'Proposal ID')));break;
      case 'incident':{
        const incidentId=need(arg,'Incident ID');
        if(action==='similar')output(engine.similar(incidentId));
        else if(action==='defer'){engine.defer(incidentId,Number(options.hours??24));output({deferred:incidentId});}
        else if(action&&action!=='show') {
          const target={dismiss:'dismissed',investigate:'investigating',retire:'retired',monitor:'monitoring',reopen:'reopened'}[action];
          if(!target)throw new Error('Unknown incident action');engine.move(incidentId,target as 'dismissed'|'investigating'|'retired'|'monitoring'|'reopened',requireOption('reason'));output(store.incident(repo,incidentId));
        }else output({incident:store.incident(repo,incidentId),evidence:engine.evidence(incidentId),proposals:store.all('SELECT * FROM proposals WHERE repo_id=? AND incident_id=?',repo.id,incidentId)});break;
      }
      case 'merge':engine.merge(need(arg,'Source ID'),need(action,'Target ID'),requireOption('reason'));output({merged:arg,into:action});break;
      case 'outcome':engine.outcome(need(arg,'Incident ID'),requireOption('kind'),requireOption('evidence'),requireOption('opportunity'));output({recorded:true});break;
      case 'audit':{
        engine.retention();
        const records=store.all('SELECT * FROM audit WHERE repo_id=? ORDER BY created_at DESC LIMIT 100',repo.id);
        const stale=store.all("SELECT id,status,updated_at FROM incidents WHERE repo_id=? AND status IN ('candidate','investigating','proposed','reopened') AND updated_at<?",repo.id,new Date(Date.now()-30*86400000).toISOString());
        const drift=store.all<{id:string;data:string}>("SELECT id,data FROM proposals WHERE repo_id=? AND status='verified'",repo.id).map(p=>({id:p.id,files:ProposalInput.parse(JSON.parse(p.data)).files.filter(f=>{try{return !existsSync(join(repo.root,f.path))||boundedRead(join(repo.root,f.path),65536)!==f.content;}catch{return true;}}).map(f=>f.path)})).filter(p=>p.files.length);
        output({records,stale,drift,policy:'Retirement archives local records; executable safeguards are never deleted automatically'});break;
      }
      case 'metrics':output(engine.metrics());break;
      case 'import':{const agent=Agent.parse(requireOption('agent'));if(agent==='manual')throw new Error('Import requires a supported agent');output(importHistory(store,repo,resolve(requireOption('file')),agent,requireOption('format')));break;}
      case 'retrieve':output(engine.retrieve(options.text??'',options.session??'',config.contextChars));break;
      default:throw new Error(`Unknown command: ${command}. Run bstack all --help`);
    }
  } finally {store.close();}
}
await main().catch(e=>{process.stderr.write(`ALL: ${redact(e instanceof Error?e.message:String(e),2000)}\n`);process.exitCode=1;});
