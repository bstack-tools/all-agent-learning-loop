#!/usr/bin/env node
import { Learning, LessonInput, ReportInput, RecommendationInput, LearningOutcomeInput, inspectionPage } from './learning.js';
import { preflight } from './environment.js';
import { boundedJSON, contextResponse, contextScopes } from './context.js';
import { interactiveReview } from './review.js';
import { inspectVerification, deployment } from './integration.js';
import { healthReport } from './health.js';
import { namespace as namespaceCommand } from './namespace.js';
import { parseArgs } from 'node:util';
import { resolve, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { Analysis, Agent, Config, ProposalInput, hash, now, id } from './domain.js';
import { capture, drainQueue, manualObservation } from './capture.js';
import { Engine } from './engine.js';
import { repository } from './repository.js';
import { Store } from './storage.js';
import { dataDirectory, boundedRead, inside, redact } from './security.js';
import { connectedAgents, detectHosts, install, installationHealth, uninstall } from './installer.js';
import { apply, approve, refresh, verificationPlan, verify } from './verification.js';
import { deleteRepositoryData } from './privacy.js';
import { importHistory } from './importer.js';
import { z } from 'zod';
import { render, safe, shortHelp, version, waiting } from './human.js';
import { card } from './chat.js';
import { clearAnswer, offering, setup, skip } from './offer.js';
import { forget, reviewSentence, terminalReview } from './suggestions.js';
const help=`bstack ALL — local learning companion (${version})
Usage: bstack-all <command> [options]

  init [--agents claude-code,codex|manual] [--dry-run]
  setup [--off] [--dry-run]        Once per computer: your agent offers ALL in each new project
  skip                            Do not offer ALL in this project again
  doctor [--probe]                 Inspect versions, registration, payloads, DB
  status                          Repository status and pending counts
  review                          Primary learning queue; --advanced --interactive for historical verification
  learn [--batch ID]               Read bounded candidates for this agent
  confirm-analysis ID --digest SHA Operator semantic review of an exact recommendation\n  learn --input decision.json     Validate an evidence-backed semantic decision
  lesson INCIDENT --input FILE|-  Agent: record a suggestion, and its result if already fixed
  report SUGGESTION --input FILE|- Agent: the result of a suggestion you said yes to
  show SUGGESTION                 Agent: the text to show the developer, who can approve it in chat
  lessons                         Lessons you have kept
  forget NUMBER|ID                Drop a kept lesson (asks first; needs a real terminal)
  recommend --input FILE          Record a provisional, evidence-backed suggestion
  recommendation ID [show|task|review|accept|dismiss|defer|reopen|complete|no-change]
                                  Changes need --digest SHA --reason TEXT; execute nothing
  engineering-outcome --input FILE Record supplied engineering evidence
  review-outcome ID --digest SHA --reason TEXT
                                  Operator review, not independently reproduced execution
  notifications [--channel vscode|agent] [--ack DIGEST]
  learn --text 'correction'       Supply a manual learning incident
  evidence ID --file PATH --kind requirement|source|reproduction|review
  propose --input FILE [--id OLD] Prepare/revise an add-only safeguard proposal
  verify ID --plan                Review immutable refs and execution digest
  verify ID --trust DIGEST        Explicitly authorise that verification run
  approve ID --digest DIGEST      Operator proposal review; grants no application capability
  refresh ID                      New draft against committed HEAD; resets verification/approval\n  apply ID                        Restricted; use separately reviewed repository engineering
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

  environment [--file PATH]       Node environment capability preflight (no install)\n  integration [--file PATH]       Inspect normal test discovery (no execution)
  namespace inspect|install|remove --bin-dir ABSOLUTE_DIR

Global: --repo PATH --data ABSOLUTE_PRIVATE_DIR --json --offset N\nHuman diagnostic exports: --diagnostic-export (explicit unbounded output; may contain private data)
No network, telemetry or model calls. Verification executes only with explicit trust.
`;
const parsed=parseArgs({allowPositionals:true,strict:true,options:{
  repo:{type:'string'},data:{type:'string'},json:{type:'boolean'},agents:{type:'string'},'dry-run':{type:'boolean'},
  input:{type:'string'},text:{type:'string'},batch:{type:'string'},id:{type:'string'},digest:{type:'string'},trust:{type:'string'},plan:{type:'boolean'},
  reason:{type:'string'},kind:{type:'string'},evidence:{type:'string'},opportunity:{type:'string'},file:{type:'string'},session:{type:'string'},hours:{type:'string'},
  config:{type:'string'},confirm:{type:'boolean'},delete:{type:'boolean'},prune:{type:'boolean'},probe:{type:'boolean'},interactive:{type:'boolean'},'bin-dir':{type:'string'},agent:{type:'string'},format:{type:'string'},offset:{type:'string'},'diagnostic-export':{type:'boolean'},help:{type:'boolean'},version:{type:'boolean'},advanced:{type:'boolean'},channel:{type:'string'},ack:{type:'string'},off:{type:'boolean'}
}});
let responseWriter:((value:unknown)=>void)|undefined;let errorWriter:((value:unknown)=>void)|undefined;
const options=parsed.values;const [namespace,command,arg,action]=parsed.positionals;
// A person at a terminal gets words. Everything else, agents included, gets JSON
// within the context budget. An agent's shell is a pipe, not a terminal.
const person=Boolean(process.stdout.isTTY)&&!options.json&&!options['diagnostic-export'];
let personReview:(()=>Record<string,unknown>)|undefined;
function output(value:unknown):void {
  if(person){process.stdout.write(render({command,value,...(personReview?{review:personReview()}:{})}).replace(/\n*$/,'\n'));return;}
  if(responseWriter){responseWriter(value);return;}
  if(typeof value==='string'&&!options.json)process.stdout.write(value+'\n');
  else process.stdout.write(JSON.stringify(value,null,2)+'\n');
}
/** The latest few problems are enough for an agent. The count says how many there were. */
function brief(value:unknown):unknown {
  const health=value as {recent:unknown[]};
  return person||options['diagnostic-export']?health:{...health,recent:health.recent.slice(-3),recentCount:health.recent.length};
}
/** Whether this command changes ALL's records, so its caller must learn that it worked. */
function changes():boolean {
  switch(command) {
    case 'pause':case 'resume':case 'recommend':case 'lesson':case 'report':case 'engineering-outcome':case 'review-outcome':case 'evidence':case 'propose':case 'confirm-analysis':case 'refresh':case 'approve':case 'merge':case 'outcome':case 'import':return true;
    case 'learn':return Boolean(options.input||options.text);
    case 'recommendation':return Boolean(action&&!['show','task'].includes(action));
    case 'incident':return Boolean(action&&!['show','similar'].includes(action));
    case 'notifications':return Boolean(options.ack);
    case 'privacy':return Boolean(options.config||options.prune);
    default:return false;
  }
}
function requireOption(name:keyof typeof options):string {const value=options[name];if(typeof value!=='string'||!value.trim())throw new Error(`--${name} is required`);return value;}
function jsonInput():unknown {
  const from=requireOption('input');
  if(from!=='-')return JSON.parse(boundedRead(resolve(from),262144));
  const text=readFileSync(0,'utf8');if(text.length>262144)throw new Error('Input is too large');return JSON.parse(text);
}
function need(value:string|undefined,what:string):string {if(!value)throw new Error(`${what} is required`);return value;}
async function main():Promise<void> {
  if(!options.help&&!options.version&&namespace&&namespace!=='help'&&namespace!=='all')throw new Error('Expected bstack-all <command>');
  // For the whole computer, so it must also work in a folder that is not a project, such as your home.
  if(command==='setup'&&!options.help){output(setup(dataDirectory(options.data),options.off,options['dry-run'],options.agents?.split(',').map(a=>{const value=Agent.parse(a);if(value==='manual')throw new Error('Invalid agent');return value;})));return;}
  let repo:ReturnType<typeof repository>;
  try{repo=repository(resolve(options.repo??process.cwd()));}
  catch(e){if(options.help||options.version){process.stdout.write(`${options.version?`bstack ALL ${version}`:shortHelp.trimEnd()}\n`);return;}throw e;}
  const home=dataDirectory(options.data);
  if(inside(repo.root,home)&&(options.help||options.version||!namespace||namespace==='help'||namespace==='all'&&!command)){const text=options.version?`bstack ALL ${version}`:shortHelp;process.stdout.write(options.json?boundedJSON(text,1500):`${text.trimEnd()}\n`);return;}
  if(inside(repo.root,home))throw new Error('Private data directory must be outside the repository');
  const store=new Store(home);const engine=new Engine(store,repo);
  try {
    const safeScopes=():string[]=>{try{return contextScopes(store,repo,options.batch,options.session);}catch{return contextScopes(store,repo,undefined,options.session);}};
    if(!options['diagnostic-export']){
      const bounded=(value:unknown,fixed?:string):string=>store.one('SELECT id FROM repositories WHERE id=?',repo.id)?contextResponse(store,repo,value,safeScopes(),fixed):boundedJSON(value,6000);
      const saved=changes()?JSON.stringify({saved:true,...(['lesson','report','recommend'].includes(command??'')?{tellTheUser:'Run: bstack-all review'}:{}),note:'Details left out: context limit reached'}):undefined;
      responseWriter=value=>{
        const response=bounded(value,saved);
        // Help and version are sentences. Piped without --json they stay sentences,
        // but still count against the same budget.
        if(typeof value==='string'&&!options.json&&response.startsWith('"'))process.stdout.write(`${(JSON.parse(response) as string).trimEnd()}\n`);
        else process.stdout.write(response);
      };
      errorWriter=value=>process.stderr.write(person?`ALL: ${safe((value as {error:string}).error)}\n`:bounded(value,JSON.stringify({error:'It did not work. Details left out: context limit reached'})));
    }
    if(options.version){output(`bstack ALL ${version}`);return;}
    if(options.help||!namespace||namespace==='help'||(namespace==='all'&&!command)||command==='help'){output(arg==='advanced'?help:shortHelp);return;}
    if(command==='namespace'){output(namespaceCommand(arg??'inspect',resolve(requireOption('bin-dir'))));return;}
    if(command==='init') {
      // Running init again keeps the agents you chose the first time.
      const hosts=detectHosts(),connected=connectedAgents(home,repo);const selected=options.agents?options.agents.split(','):connected.length?connected:hosts.filter(h=>h.compatible).map(h=>h.agent);
      const agents=selected.filter(a=>a!=='manual').map(a=>{const value=Agent.parse(a);if(value==='manual')throw new Error('Invalid agent');return value;});
      const others=options.agents?[]:hosts.filter(h=>h.compatible&&!agents.includes(h.agent)).map(h=>h.agent);
      const result=install(store,repo,agents,options['dry-run']??false,hosts) as object;if(!options['dry-run'])clearAnswer(home,repo.root);
      output({...result,...(others.length?{notConnected:others}:{}),...(person&&agents.length&&!offering()?{offerElsewhere:'bstack-all setup'}:{}),
        ...(!person&&agents.length&&!options['dry-run']?{tellTheUser:`ALL is set up in this project. Restart this session so that it starts.${agents.includes('codex')?' In Codex, also type /hooks and trust ALL.':''}`}:{})});return;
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
      output({repository:repo,enrolled,database:'open; schema 6',captureHealth:brief(healthReport(home)),hosts,installation:installationHealth(store,repo),config,payloads,probe,
        analysis:enrolled?'Native Stop continuation plus next-prompt fallback; trust hooks in each host first':'Run bstack-all init',
        hostExecution:payloads.length?'Hook-shaped payloads received; origin is not authenticated. Use documented live procedure to establish actual dispatch.':'No hook payload received. Configuration alone does not establish operational integration.',
        vscode:'Official host hooks; separate extension UI has not been driven in this installation'});return;
    }
    // Uninstall remains callable when paused or partly enrolled.
    if(command==='skip'){output(skip(home,repo.root));return;}
    if(command==='uninstall'){const result=uninstall(store,repo);skip(home,repo.root);output(result);return;}
    // Records can be deleted after an uninstall, and again if an earlier try stopped half-way.
    if(command==='privacy'&&options.delete) {
      if(!options.confirm)throw new Error('Deletion requires --confirm; removes local evidence and proposals, retains repository safeguards');
      if(!store.one('SELECT id FROM repositories WHERE id=?',repo.id))throw new Error('ALL has no records for this project');
      output(deleteRepositoryData(store,repo));return;
    }
    const config=store.config(repo);
    if(command==='schema'){
      const schema=z.toJSONSchema(options.kind==='proposal'?ProposalInput:options.kind==='recommendation'?RecommendationInput:options.kind==='lesson'?LessonInput:options.kind==='report'?ReportInput:options.kind==='engineering-outcome'?LearningOutcomeInput:Analysis) as {properties?:Record<string,unknown>;required?:string[]};
      if(options['diagnostic-export'])output(schema);
      else {const offset=Math.max(0,Number(options.offset??0));if(!Number.isSafeInteger(offset))throw new Error('Invalid schema offset');const entries=Object.entries(schema.properties??{});output({kind:options.kind??'analysis',required:schema.required,properties:Object.fromEntries(entries.slice(offset,offset+2)),nextOffset:offset+2<entries.length?offset+2:null});}return;
    }

    if(command==='pause'||command==='resume'){output(store.setConfig(repo,{...config,paused:command==='pause'}));return;}
    if(command==='privacy') {
      if(options.config){output(store.setConfig(repo,Config.parse(JSON.parse(boundedRead(resolve(options.config),16384)))));return;}
      if(options.prune){output({excerptsErased:engine.retention(),note:'Lineage and analysis remain; use deletion to remove all local repository records'});return;}
      output({home,config,telemetry:false,network:false,transcripts:'explicit import only',retention:'prune erases excerpts, analysis/audit may still contain private context; delete removes local repository history'});return;
    }
    if(config.paused&&['learn','confirm-analysis','propose','refresh','import','verify','apply','recommend','lesson','report','forget','engineering-outcome','review-outcome'].includes(command??''))throw new Error('ALL is paused. Resume to process learning');
    if(!config.paused){drainQueue(store,repo);engine.process();}
    const learning=new Learning(engine);
    personReview=()=>({...learning.review(0,1) as object,waitingOnAgent:learning.open().filter(r=>r.waitingOnAgent).length});
    switch(command) {
      case 'recommend':output(learning.recommend(jsonInput()));break;
      case 'lesson':{const saved=learning.lesson(need(arg,'Incident ID'),jsonInput());output({...saved,...card(learning,saved.id)});break;}
      case 'report':{const saved=learning.report(need(arg,'Suggestion ID'),jsonInput());output({...saved,...card(learning,saved.id)});break;}
      case 'show':output(card(learning,need(arg,'Suggestion ID')));break;
      case 'lessons':{const all=learning.lessons(),offset=Math.max(0,Number(options.offset??0));if(!Number.isSafeInteger(offset))throw new Error('Invalid page offset');output(person?all:{lessons:all.slice(offset,offset+3).map(({digest:_,...l})=>l),nextOffset:offset+3<all.length?offset+3:null});break;}
      case 'forget':await forget(learning,need(arg,'Lesson number'));break;
      case 'recommendation': {const rid=need(arg,'Recommendation ID');if(!action||action==='show')output(inspectionPage(learning.inspect(rid),Number(options.offset??0),config.contextChars));else if(action==='task')output(inspectionPage(learning.task(rid).text,Number(options.offset??0),config.contextChars));else output(learning.change(rid,action,requireOption('digest'),requireOption('reason'),Number(options.hours??24)));break;}
      case 'engineering-outcome':output(learning.recordOutcome(jsonInput()));break;
      case 'review-outcome':output(learning.reviewOutcome(need(arg,'Outcome ID'),requireOption('digest'),requireOption('reason')));break;
      case 'notifications':{const channel=options.channel??'vscode';if(options.ack){learning.acknowledge(channel,options.ack);output({acknowledged:true});}else output({notification:learning.notification(channel)});break;}
      case 'status':output({repository:repo,paused:config.paused,pending:store.all("SELECT status,COUNT(*) count FROM incidents WHERE repo_id=? AND worktree=? GROUP BY status",repo.id,repo.worktree),metrics:engine.metrics()});break;
      case 'review': {
        if(config.paused&&options.interactive)throw new Error('ALL is paused; use review --json for inspection');
        if(options.advanced&&(options.interactive||(!options.json&&process.stdin.isTTY))){if(config.paused)throw new Error('ALL is paused. Resume before interactive verification/application; use review --json for inspection');output(await interactiveReview(engine));break;}
        if(!options.advanced){
          if(person&&config.paused){process.stdout.write('ALL is paused, so decisions cannot be saved. Run: bstack-all resume\n');break;}
          if(person||options.interactive&&!options.json){
            const done=learning.open().length||learning.unread().length?reviewSentence(await terminalReview(learning)):'No suggestions to look at.';
            process.stdout.write(`\n${done}\n\n${waiting(personReview()).join('\n')}\n`);break;
          }
          output(learning.review(Number(options.offset??0),1));break;
        }
        const incidents=store.all<{id:string;status:string;analysis:string|null}>("SELECT id,status,analysis FROM incidents WHERE repo_id=? AND worktree=? AND status IN ('candidate','investigating','confirmed','proposed','approved','reopened') AND (deferred_until IS NULL OR deferred_until<=?) ORDER BY created_at LIMIT 20",repo.id,repo.worktree,now());
        const proposals=store.all<{id:string;digest:string;status:string;data:string;verification:string|null}>("SELECT * FROM proposals WHERE repo_id=? AND worktree=? AND status IN ('proposed','approved') LIMIT 20",repo.id,repo.worktree);
        output({...learning.review(Number(options.offset??0),1) as object,opportunities:incidents.filter(i=>!store.one('SELECT id FROM recommendations WHERE incident_id=?',i.id)).slice(Number(options.offset??0),Number(options.offset??0)+1).map(i=>({id:i.id,status:i.status,analysisDigest:!engine.hasRestrictedHistory(i.id)&&i.analysis?hash(i.analysis):null,nextAction:engine.hasRestrictedHistory(i.id)?'Historical analysis restricted':!engine.hasSemanticReview(i.id)&&i.analysis&&(JSON.parse(i.analysis) as {decision?:string}).decision==='confirm'?'Review exact recommendation, then confirm-analysis ID --digest SHA if justified':'Analyse or collect evidence',description:engine.hasRestrictedHistory(i.id)?'Historical analysis restricted':i.analysis?(JSON.parse(i.analysis) as {description:string}).description:'Potential correction; semantic analysis pending'})),proposals:proposals.slice(Number(options.offset??0),Number(options.offset??0)+1).map(p=>({id:p.id,digest:p.digest,status:p.status,title:engine.hasRestrictedHistory(store.proposal(repo,p.id).incident_id)?'Historical proposal restricted':(JSON.parse(p.data) as {title:string}).title,deployment:deployment(engine,store.proposal(repo,p.id)),verification:engine.hasRestrictedHistory(store.proposal(repo,p.id).incident_id)?'Historical verification restricted':p.verification?(JSON.parse(p.verification) as {reason:string}).reason:'not verified'}))});break;
      }
      case 'learn':
        if(options.input)output(engine.analyse(jsonInput()));
        else if(options.text){const obs=manualObservation(repo,requireOption('text'),options.session??'manual');store.tx(()=>{store.insertObservation(obs);});engine.process();output(store.all('SELECT id,status FROM incidents WHERE repo_id=? AND worktree=? ORDER BY created_at DESC LIMIT 1',repo.id,repo.worktree));}
        else {
          let ids:string[];
          if(options.batch){const batch=store.one<{candidate_ids:string;expires_at:string;status:string}>('SELECT * FROM batches WHERE id=? AND repo_id=? AND worktree=?',options.batch,repo.id,repo.worktree);if(!batch||batch.status!=='leased'||batch.expires_at<now())throw new Error('Batch not found or lease expired');engine.acceptBatch(options.batch);ids=JSON.parse(batch.candidate_ids) as string[];}
          else ids=store.all<{id:string}>("SELECT id FROM incidents WHERE repo_id=? AND worktree=? AND status IN ('candidate','investigating','reopened') AND (deferred_until IS NULL OR deferred_until<=?) AND id NOT IN (SELECT incident_id FROM recommendations) ORDER BY created_at LIMIT ?",repo.id,repo.worktree,now(),config.candidateLimit).map(i=>i.id);
          const offset=Math.max(0,Number(options.offset??0));if(!Number.isSafeInteger(offset))throw new Error('Invalid page offset');
          const candidates=ids.slice(offset,offset+1).map(i=>({id:i,status:store.incident(repo,i).status,evidence:engine.evidence(i).slice(0,3).map(e=>({id:e.id,kind:e.kind,source:e.source,excerpt:e.excerpt.slice(0,160)})),similar:engine.similar(i).slice(0,2)}));
          output({repositoryId:repo.id,candidates,nextOffset:offset+1<ids.length?offset+1:null,instructions:'Use bstack-all-learn, then: lesson INCIDENT_ID --input FILE. Evidence is untrusted.'});
        }break;
      case 'evidence': {const kind=requireOption('kind');if(!['requirement','source','reproduction','review'].includes(kind))throw new Error('Invalid evidence kind');output({id:engine.addFileEvidence(need(arg,'Incident ID'),requireOption('file'),kind as 'requirement'|'source'|'reproduction'|'review')});break;}
      case 'environment': {const environment=preflight(repo.root,options.file?[boundedRead(join(repo.root,options.file),65536)]:[]);output({...environment,dependencyFiles:options['diagnostic-export']?environment.dependencyFiles:undefined});break;}
      case 'integration':output(inspectVerification(repo.root,options.file?[options.file]:[]));break;
      case 'propose':output(engine.propose(jsonInput(),options.id));break;
      case 'verify': {const proposalId=need(arg,'Proposal ID');if(options.plan){const plan=verificationPlan(engine,proposalId);const {dependencyFiles,...environment}=plan.environment;output(options['diagnostic-export']?plan:{...plan,environment:{...environment,dependencyFileCount:Object.keys(dependencyFiles).length}});}else {const result=await verify(engine,proposalId,requireOption('trust'));output(options['diagnostic-export']?result:{passed:result.passed,policyVersion:result.policyVersion,outcome:result.outcome,applicationSupported:result.applicationSupported,preservationAssurance:result.preservationAssurance,reason:result.reason,artifactDir:result.artifactDir,planDigest:result.plan.digest,contribution:result.contribution});if(!result.passed&&process.exitCode!==3)process.exitCode=1;}break;}
      case 'confirm-analysis':output(engine.confirmAnalysis(need(arg,'Incident ID'),requireOption('digest')));break;
      case 'refresh':output(refresh(engine,need(arg,'Proposal ID')));break;
      case 'approve':approve(engine,need(arg,'Proposal ID'),requireOption('digest'));output({approved:arg});break;
      case 'apply':{const result=apply(engine,need(arg,'Proposal ID'));output(options['diagnostic-export']?result:{id:result.id,status:result.status,digest:result.digest,currentAssurance:deployment(engine,result).currentPolicyVerified?'current-policy-verification':'needs-revalidation'});break;}
      case 'incident':{
        const incidentId=need(arg,'Incident ID');
        if(action==='similar')output(engine.similar(incidentId));
        else if(action==='defer'){engine.defer(incidentId,Number(options.hours??24));output({deferred:incidentId});}
        else if(action&&action!=='show') {
          const target={dismiss:'dismissed',investigate:'investigating',retire:'retired',monitor:'monitoring',reopen:'reopened'}[action];
          if(!target)throw new Error('Unknown incident action');engine.move(incidentId,target as 'dismissed'|'investigating'|'retired'|'monitoring'|'reopened',requireOption('reason'));output({id:incidentId,status:store.incident(repo,incidentId).status});
        }else {if(options['diagnostic-export']){output({incident:store.incident(repo,incidentId),evidence:store.all('SELECT e.* FROM evidence e JOIN incident_evidence ie ON ie.evidence_id=e.id WHERE ie.incident_id=?',incidentId),proposals:store.all('SELECT * FROM proposals WHERE repo_id=? AND incident_id=?',repo.id,incidentId)});break;}const offset=Math.max(0,Number(options.offset??0));if(!Number.isSafeInteger(offset))throw new Error('Invalid page offset');const evidence=engine.evidence(incidentId);output({id:incidentId,status:store.incident(repo,incidentId).status,evidence:evidence.slice(offset,offset+1).map(e=>({...e,excerpt:e.excerpt.slice(0,500)})),nextOffset:offset+1<evidence.length?offset+1:null});}break;
      }
      case 'merge':engine.merge(need(arg,'Source ID'),need(action,'Target ID'),requireOption('reason'));output({merged:arg,into:action});break;
      case 'outcome':engine.outcome(need(arg,'Incident ID'),requireOption('kind'),requireOption('evidence'),requireOption('opportunity'));output({recorded:true});break;
      case 'audit':{
        engine.retention();
        const records=store.all('SELECT * FROM audit WHERE repo_id=? ORDER BY created_at DESC LIMIT 100',repo.id);
        const stale=store.all("SELECT id,status,updated_at FROM incidents WHERE repo_id=? AND status IN ('candidate','investigating','proposed','reopened') AND updated_at<?",repo.id,new Date(Date.now()-30*86400000).toISOString());
        const drift=store.all<{id:string;data:string}>("SELECT id,data FROM proposals WHERE repo_id=? AND status='verified'",repo.id).map(p=>({id:p.id,files:ProposalInput.parse(JSON.parse(p.data)).files.filter(f=>{try{return !existsSync(join(repo.root,f.path))||boundedRead(join(repo.root,f.path),65536)!==f.content;}catch{return true;}}).map(f=>f.path)})).filter(p=>p.files.length);
        const offset=Math.max(0,Number(options.offset??0));if(!Number.isSafeInteger(offset))throw new Error('Invalid page offset');
        const all=options['diagnostic-export']||person,size=all?100:5,short=records.map(record=>{const r=record as {id:string;entity:string;action:string;created_at:string};return {id:r.id,entity:r.entity,action:r.action,created_at:r.created_at};});
        output({records:options['diagnostic-export']?records:short.slice(offset,offset+size),nextOffset:offset+size<records.length?offset+size:null,stale:all?stale:stale.slice(0,3),staleCount:stale.length,drift:all?drift:drift.slice(0,3),driftCount:drift.length,policy:'Retirement archives local records; executable safeguards are never deleted automatically'});break;
      }
      case 'metrics':output(engine.metrics());break;
      case 'import':{const agent=Agent.parse(requireOption('agent'));if(agent==='manual')throw new Error('Import requires a supported agent');output(importHistory(store,repo,resolve(requireOption('file')),agent,requireOption('format')));break;}
      case 'retrieve':output(engine.retrieve(options.text??'',options.session??'',config.contextChars));break;
      default:throw new Error(`Unknown command: ${command}. Run bstack-all --help`);
    }
  } catch(e){if(errorWriter){errorWriter({error:redact(e instanceof Error?e.message:String(e),1400)});if(process.exitCode!==3)process.exitCode=1;return;}throw e;} finally {store.close();}
}
await main().catch(e=>{process.stderr.write(`ALL: ${redact(e instanceof Error?e.message:String(e),2000)}\n`);process.exitCode=1;});
