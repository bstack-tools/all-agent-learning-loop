import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { ProposalInput, VERIFICATION_POLICY, assertTransition, hash, id, now, type Command, type ProposalInput as Proposal } from './domain.js';
import { applyChanges, filesMatch } from './changes.js';
import { executionTarget, seatbeltPolicyDigest } from './sandbox.js';
import { bindNormalCheck, type IntegrationBinding } from './integration.js';
import { Engine } from './engine.js';
import { atomicWrite, privateDir, redact, safePath } from './security.js';
import { coveragePreserved, coverageEvidence, evidenceMatches } from './coverage.js';
import { preflight, provision, type Environment } from './environment.js';
import type { ProposalRow } from './storage.js';
export interface Execution { executable:string;args:string[];exitCode:number|null;signal:string|null;timedOut:boolean;truncated:boolean;stdout:string;stderr:string;durationMs:number }
export interface VerificationPlan { proposalId:string;proposalDigest:string;brokenCommit:string;fixedCommit:string;command:Command;baseline:Command;expectedFailure:string;level:string;provider:string;integrationCommand:Command|null;coverageCommand:Command|null;providerPolicy?:string;policyVersion:number;environment:Environment;digest:string;warning:string }
export interface VerificationResult { passed:boolean;level:string;plan:VerificationPlan;runs:Record<string,Execution>;createdAt:string;artifactDir:string;reason:string;integrationPassed?:boolean;integrationBinding?:IntegrationBinding;policyVersion:number;outcome:string;applicationSupported:false;preservationAssurance:'sampled-execution-only';executionEvidenceDigest?:string;contribution?:{path:string;executed:boolean;ablationPassed:boolean}[] }
function git(root:string,args:string[],maxBuffer=1048576):Buffer {
  return execFileSync('git',['-C',root,...args],{timeout:5000,maxBuffer,env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'},stdio:['ignore','pipe','pipe']});
}
function commit(root:string,ref:string):string {
  if(!/^[A-Za-z0-9][A-Za-z0-9._/@^~{}+-]{0,199}$/.test(ref))throw new Error('Invalid Git ref');
  const result=git(root,['rev-parse','--verify','--end-of-options',`${ref}^{commit}`]).toString().trim();
  if(!/^[a-f0-9]{40,64}$/.test(result))throw new Error('Invalid commit resolution');return result;
}
export function verificationPlan(engine:Engine,proposalId:string):VerificationPlan {
  const p=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(p.worktree);
  if(!['proposed','approved'].includes(p.status))throw new Error('Verification requires an unapplied proposal');
  if(engine.hasRestrictedHistory(p.incident_id))throw new Error('Historical analysis and derived verification metadata are restricted');
  engine.requireSemanticReview(p.incident_id);
  const data=ProposalInput.parse(JSON.parse(p.data));engine.protectVerification(data);if(!data.verification)throw new Error('No executable verification plan; manual evaluation is required');
  if(!engine.repo.commonDir)throw new Error('Git history is required; commit representative fixtures in a Git repository');
  const v=data.verification;
  const brokenCommit=commit(engine.repo.root,v.brokenRef),fixedCommit=commit(engine.repo.root,v.fixedRef);
  const sources=data.files.map(f=>f.content);
  const treePaths=git(engine.repo.root,['ls-tree','-r','--name-only',fixedCommit]).toString().split('\n');
  const sourcePaths=treePaths.filter(p=>/\.[cm]?js$/.test(p));
  const manifest=treePaths.includes('package.json')?JSON.parse(git(engine.repo.root,['show',`${fixedCommit}:package.json`]).toString()) as {scripts?:Record<string,string>}:{};
  const check=['test','verify','check'].find(name=>typeof manifest.scripts?.[name]==='string');
  const coverageCommand:Command|null=v.integrationCommand??(!check?null:v.provider==='macos-seatbelt'&&manifest.scripts?.[check]==='node --test'?{executable:'node',args:['--test'],timeoutMs:10000}:{executable:'npm',args:['run',check],timeoutMs:10000});
  for(const path of sourcePaths.slice(0,5000))sources.push(git(engine.repo.root,['show',`${fixedCommit}:${path}`]).toString());
  let environment=preflight(engine.repo.root,sources);
  if(environment.supported)for(const [name,expected]of Object.entries(environment.inputs))if(name!=='package-requirements') {
    try{if(hash(git(engine.repo.root,['show',`${brokenCommit}:${name}`]))!==expected||hash(git(engine.repo.root,['show',`${fixedCommit}:${name}`]))!==expected)environment={...environment,supported:false,reason:'Historical dependency lockfile differs; reviewed external provisioning required'};}catch{environment={...environment,supported:false,reason:'Historical dependency lockfile missing; reviewed external provisioning required'};}
  }
  const plan={policyVersion:VERIFICATION_POLICY,environment,coverageCommand,proposalId,proposalDigest:p.digest,brokenCommit,fixedCommit,command:v.command,baseline:v.baseline,expectedFailure:v.expectedFailure,level:v.level,provider:v.provider??'process',integrationCommand:v.integrationCommand??null,...(v.provider==='macos-seatbelt'?{providerPolicy:seatbeltPolicyDigest}:{})};
  if(plan.brokenCommit===plan.fixedCommit)throw new Error('Broken and corrected commits must differ');
  return {...plan,digest:hash(JSON.stringify(plan)),warning:`Provider: ${plan.provider}. ${plan.provider==='macos-seatbelt'?'Experimental deprecated macOS Seatbelt profile: Node-only, network and outside writes denied; outside reads remain allowed. It does not protect confidential files from reads; review measured limitations. ':'Unsandboxed: '}This executes repository code with your OS permissions in isolated file snapshots. It is NOT a security sandbox. Review code, commands and refs; no dependencies are installed. Execution requires --trust with this exact digest.`};
}
function exportTree(root:string,ref:string,target:string):Map<string,string> {
  const hashes=new Map<string,string>();
  const entries=git(root,['ls-tree','-r','-z',ref],2000000).toString().split('\0').filter(Boolean);
  if(entries.length>5000)throw new Error('Verification snapshot exceeds 5000 tracked files; use a smaller fixture');
  let total=0;
  for(const entry of entries) {
    const match=/^(\d+) blob ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
    if(!match||!['100644','100755'].includes(match[1]!))throw new Error('Snapshot contains symlinks/submodules or unsupported Git entries');
    const [,mode,blob,name]=match;
    const dest=safePath(target,name!);const size=Number(git(root,['cat-file','-s',blob!]).toString());
    total+=size;if(size>1048576||total>25*1048576)throw new Error('Verification snapshot exceeds 1 MiB/file or 25 MiB total');
    const data=git(root,['cat-file','blob',blob!],1048576);
    mkdirSync(dirname(dest),{recursive:true,mode:0o700});writeFileSync(dest,data,{flag:'wx',mode:mode==='100755'?0o700:0o600});hashes.set(name!,hash(data));
  }
  return hashes;
}
function inputsMatch(root:string,hashes:Map<string,string>):boolean {
  try {
    const directories=new Set<string>();
    for(const path of hashes.keys()){const parts=path.split('/');for(let i=1;i<parts.length;i++)directories.add(parts.slice(0,i).join('/'));}
    let files=0;
    const visit=(prefix:string):void=>{for(const entry of readdirSync(prefix?join(root,prefix):root,{withFileTypes:true})){
      const name=prefix?`${prefix}/${entry.name}`:entry.name;
      if(entry.isDirectory()){if(!directories.has(name))throw new Error('Unexpected snapshot directory');visit(name);}
      else {files++;if(!hashes.has(name))throw new Error('Unexpected snapshot artifact');}
    }};
    visit('');return files===hashes.size&&[...hashes].every(([name,digest])=>hash(readFileSync(safePath(root,name)))===digest);
  }catch{return false;}
}
function addSafeguards(root:string,p:Proposal):void {applyChanges(root,p.files);}
export async function execute(command:Command,cwd:string,home:string,provider='process',coverageDir?:string):Promise<Execution> {
  const started=performance.now();const target=executionTarget(command,cwd,home,provider);
  // Commands are argv arrays. Only explicit trust can reach this function; evidence is never a command source.
  return await new Promise(resolve=>{
    let stdout='',stderr='',bytes=0,truncated=false,timedOut=false,finished=false;
    const child=spawn(target.executable,target.args,{cwd,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe'],shell:false,
      env:{PATH:`${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,HOME:home,TMPDIR:home,CI:'1',NO_COLOR:'1',BSTACK_ALL_VERIFY:'1',...(coverageDir?{NODE_V8_COVERAGE:coverageDir}:{})}});
    const kill=():void=>{try{if(child.pid&&process.platform!=='win32')process.kill(-child.pid,'SIGKILL');else child.kill('SIGKILL');}catch{/* already exited */}};
    const timer=setTimeout(()=>{timedOut=true;kill();child.stdout.destroy();child.stderr.destroy();child.unref();finish(null,'SIGKILL');},command.timeoutMs);
    const onData=(channel:'stdout'|'stderr',data:Buffer):void=>{
      bytes+=data.length;if(bytes>65536){truncated=true;kill();return;}
      if(channel==='stdout')stdout+=data.toString();else stderr+=data.toString();
    };
    child.stdout.on('data',(d:Buffer)=>onData('stdout',d));child.stderr.on('data',(d:Buffer)=>onData('stderr',d));
    const finish=(exitCode:number|null,signal:string|null,error?:string):void=>{
      if(finished)return;finished=true;clearTimeout(timer);kill();
      resolve({executable:command.executable,args:command.args,exitCode,signal,timedOut,truncated,stdout:redact(stdout,32768),stderr:redact(error??stderr,32768),durationMs:performance.now()-started});
    };
    child.on('error',e=>finish(null,null,e.message));child.on('close',(code,signal)=>finish(code,signal));
  });
}
export async function verify(engine:Engine,proposalId:string,trustDigest:string):Promise<VerificationResult> {
  const plan=verificationPlan(engine,proposalId);
  if(trustDigest!==plan.digest)throw new Error(`Execution is not authorised for this plan. Review verify --plan and supply --trust ${plan.digest}`);
  const p=engine.store.proposal(engine.repo,proposalId);const data=ProposalInput.parse(JSON.parse(p.data));
  const evidenceDir=privateDir(join(engine.store.home,'verification'));
  const artifactDir=privateDir(join(evidenceDir,id('run')));
  // Small and written first, so deleting a project's records can always find this folder.
  atomicWrite(join(artifactDir,'owner.json'),JSON.stringify({repoId:engine.repo.id,proposalId}));
  const temp=mkdtempSync(join(artifactDir,'snapshots-'));const broken=join(temp,'broken'),fixed=join(temp,'fixed');
  mkdirSync(broken,{mode:0o700});mkdirSync(fixed,{mode:0o700});
  const runs:Record<string,Execution>={};let reason='';
  // Inside each run's own home, the only place besides the snapshot that Seatbelt lets it write.
  const coverageOf=(name:string):string=>join(temp,`home-${name}`,'coverage');const covered:string[]=[];
  try {
    const brokenInputs=exportTree(engine.repo.root,plan.brokenCommit,broken);const fixedInputs=exportTree(engine.repo.root,plan.fixedCommit,fixed);
    let inputsUnchanged=true;
    let outcome='unverified',integrationPassed=false;let integrationBinding:IntegrationBinding|undefined;
    const contribution:{path:string;executed:boolean;ablationPassed:boolean}[]=[];
    const bounded=(r:Execution):boolean=>!r.timedOut&&!r.truncated&&r.signal===null&&r.exitCode!==null;
    const good=(r:Execution):boolean=>bounded(r)&&r.exitCode===0;
    const nodeCommand=['node',process.execPath].includes(plan.command.executable);
    const args=plan.command.args;
    const target=nodeCommand&&(args.length===1||args.length===2&&args[0]==='--test')?args.at(-1)?.replace(/^\.\//,''):null;
    const attributable=data.category==='behavioural-test'&&data.files.length===1&&data.files[0]!.originalContent===undefined&&/\.[cm]?js$/.test(data.files[0]!.path)&&target===data.files[0]!.path;
    // The release supports one independent Node safeguard per proposal. Multi-file,
    // existing-file and architectural attribution require separate reviewed evidence.
    if(!plan.environment.supported){outcome='environment-blocked';reason=plan.environment.reason;}
    else if(!attributable){outcome='unsupported-attribution';reason='No new verification credit: supported attribution requires one independent new Node test explicitly executed by the command; detectsFailure=false for unsupported proposal identity';}
    else {
      // Historical dependency inputs must match the authorised installed environment.
      for(const [name,expected]of Object.entries(plan.environment.inputs))if(name!=='package-requirements') {
        if(brokenInputs.get(name)!==expected||fixedInputs.get(name)!==expected)throw new Error('Environment inputs differ from historical lockfile; external provisioning required');
      }
      provision(engine.repo.root,broken,plan.environment);provision(engine.repo.root,fixed,plan.environment);
      for(const [path,digest]of Object.entries(plan.environment.dependencyFiles)){brokenInputs.set(path,digest);fixedInputs.set(path,digest);}
      const run=async(name:string,command:Command,root:string,coverage=false):Promise<Execution>=>{
        const runHome=privateDir(join(temp,`home-${name}`));const coverageDir=coverage?privateDir(coverageOf(name)):undefined;if(coverage)covered.push(name);
        const r=await execute(command,root,runHome,plan.provider,coverageDir);runs[name]=r;
        inputsUnchanged&&=inputsMatch(root,root===broken?brokenInputs:fixedInputs);return r;
      };
      await run('baselineBroken',plan.baseline,broken);await run('baselineFixed',plan.baseline,fixed);
      let preservationSupported=true;
      if(plan.coverageCommand){preservationSupported=bindNormalCheck(fixed,plan.coverageCommand).isolatedNodeRunner;await run('existingCoverageBroken',plan.coverageCommand,broken);await run('existingCoverageFixed',plan.coverageCommand,fixed,true);}
      addSafeguards(broken,data);addSafeguards(fixed,data);
      for(const f of data.files){brokenInputs.set(f.path,hash(f.content));fixedInputs.set(f.path,hash(f.content));}
      await run('brokenWithSafeguard',plan.command,broken,true);await run('fixedWithSafeguard',plan.command,fixed,true);
      await run('fixedBaselineWithSafeguard',plan.baseline,fixed);
      const proposed=data.files[0]!;
      const executed=(name:string,root:string):boolean=>{
        try{return readdirSync(coverageOf(name)).some(file=>{
          const coverage=JSON.parse(readFileSync(join(coverageOf(name),file),'utf8')) as {result?:{url:string;functions:{ranges:{count:number}[]}[]}[]};
          return coverage.result?.some(script=>script.url===pathToFileURL(safePath(root,proposed.path)).href&&script.functions.some(fn=>fn.ranges.some(range=>range.count>0)));
        });}catch{return false;}
      };
      if(plan.integrationCommand) {
        integrationBinding=bindNormalCheck(fixed,plan.integrationCommand);
        if(bindNormalCheck(broken,plan.integrationCommand).script!==integrationBinding.script)throw new Error('Normal-check declaration differs between snapshots');
        await run('integrationBroken',plan.integrationCommand,broken,true);await run('integrationFixed',plan.integrationCommand,fixed,true);
      }
      if(plan.coverageCommand&&!plan.integrationCommand)await run('preservationFixed',plan.coverageCommand,fixed,true);
      const preservedCoverage=!plan.coverageCommand||coveragePreserved(coverageOf('existingCoverageFixed'),coverageOf(plan.integrationCommand?'integrationFixed':'preservationFixed'),fixed);
      // Controlled ablation preserves the command/discovery path while removing the
      // proposed behaviour. It must remove detection on broken code.
      writeFileSync(safePath(broken,proposed.path),'// safeguard ablated\n');brokenInputs.set(proposed.path,hash('// safeguard ablated\n'));
      await run('ablatedBroken',plan.command,broken);
      if(plan.integrationCommand)await run('integrationAblatedBroken',plan.integrationCommand,broken);
      writeFileSync(safePath(broken,proposed.path),proposed.content);brokenInputs.set(proposed.path,hash(proposed.content));
      const identity=executed('brokenWithSafeguard',broken)&&executed('fixedWithSafeguard',fixed);
      const detects=bounded(runs.brokenWithSafeguard!)&&runs.brokenWithSafeguard!.exitCode!==0&&`${runs.brokenWithSafeguard!.stdout}\n${runs.brokenWithSafeguard!.stderr}`.includes(plan.expectedFailure);
      const errorOutput=runs.brokenWithSafeguard!.stderr+'\n'+runs.brokenWithSafeguard!.stdout;
      const firstAssertionFrame=/AssertionError[\s\S]*?\n\s*at (?:[^\n(]*\()?(file:\/\/[^\s)]+?|\/[^\s)]+?):\d+:\d+/m.exec(errorOutput)?.[1];
      const assertionOrigin=firstAssertionFrame===pathToFileURL(safePath(broken,proposed.path)).href||firstAssertionFrame===safePath(broken,proposed.path);
      const ablation=good(runs.ablatedBroken!);
      contribution.push({path:proposed.path,executed:identity,ablationPassed:ablation});
      const alreadyCovered=!!runs.existingCoverageBroken&&bounded(runs.existingCoverageBroken)&&runs.existingCoverageBroken.exitCode!==0&&good(runs.existingCoverageFixed!);
      if(plan.integrationCommand)integrationPassed=good(runs.existingCoverageBroken!)&&good(runs.existingCoverageFixed!)&&bounded(runs.integrationBroken!)&&runs.integrationBroken!.exitCode!==0&&good(runs.integrationFixed!)&&good(runs.integrationAblatedBroken!)&&executed('integrationBroken',broken)&&executed('integrationFixed',fixed);
      const allBounded=Object.values(runs).every(bounded);
      const controlGood=[runs.baselineBroken!,runs.baselineFixed!,runs.fixedBaselineWithSafeguard!].every(good);
      const unchanged=filesMatch(broken,data.files)&&filesMatch(fixed,data.files);
      const success=preservationSupported&&preservedCoverage&&allBounded&&controlGood&&detects&&good(runs.fixedWithSafeguard!)&&identity&&assertionOrigin&&ablation&&unchanged&&inputsUnchanged&&(!plan.integrationCommand||integrationPassed);
      outcome=alreadyCovered?'already-covered':!preservationSupported?'unsupported-preservation':success?'new-independent-detection':'ineffective';
      reason=alreadyCovered?'Existing normal coverage detects the broken state; no new intervention credit.':!preservationSupported?'Existing normal runner preservation is unsupported; separate engineering review is required.':success?'Historical detection evidence only: executed safeguard detects broken behaviour, passes corrected behaviour and loses detection under ablation. Sampled coverage cannot establish future preservation; application is restricted and semantic relevance requires review.':`Verification rejected: bounded=${allBounded}, baseline=${controlGood}, detectsFailure=${detects}, preservation=${preservedCoverage}, executed=${identity}, assertionOrigin=${assertionOrigin}, ablation=${ablation}, safeguardUnchanged=${unchanged}, inputsUnchanged=${inputsUnchanged}`;
    }
    const evidence:Record<string,unknown>={};
    for(const name of covered){try{evidence[`coverage-${name}`]=coverageEvidence(coverageOf(name),name.toLowerCase().includes('broken')?broken:fixed);}catch{evidence[`coverage-${name}`]={status:'unavailable'};}}
    const executionEvidence=JSON.stringify({policyVersion:VERIFICATION_POLICY,proposalDigest:p.digest,planDigest:plan.digest,runner:'Node V8 precise execution ranges; not authenticated against malicious same-account code',traces:evidence});
    if(Buffer.byteLength(executionEvidence)>16*1048576)throw new Error('Execution evidence exceeds bounded provider capacity');
    atomicWrite(join(artifactDir,'execution-evidence.json'),executionEvidence);
    const executionEvidenceDigest=hash(executionEvidence);
    const passed=outcome==='new-independent-detection';
    const result:VerificationResult={applicationSupported:false,preservationAssurance:'sampled-execution-only',policyVersion:VERIFICATION_POLICY,executionEvidenceDigest,outcome,contribution,passed,level:plan.level,plan,runs,createdAt:now(),artifactDir,reason,integrationPassed,...(integrationBinding?{integrationBinding}:{})};
    atomicWrite(join(artifactDir,'result.json'),JSON.stringify(result,null,2));
    engine.store.tx(()=>{
      const fresh=engine.store.proposal(engine.repo,proposalId);
      if(fresh.digest!==plan.proposalDigest||!['proposed','approved'].includes(fresh.status))throw new Error('Proposal changed during verification');
      if(fresh.verification)engine.store.audit(engine.repo.id,proposalId,'verification-receipt-archived',{verification:fresh.verification,reason:'Preserved byte-for-byte before replacement by a separately authorised run'});
      engine.store.run('UPDATE proposals SET verification=?,updated_at=? WHERE id=?',JSON.stringify(result),now(),proposalId);
      engine.store.audit(engine.repo.id,proposalId,passed?'verification-passed':'verification-failed',{planDigest:plan.digest,level:plan.level,artifactDir,reason});
    });return result;
  } catch(e) {
    engine.store.tx(()=>{
      const previous=engine.store.proposal(engine.repo,proposalId);if(previous.verification)engine.store.audit(engine.repo.id,proposalId,'verification-receipt-archived',{verification:previous.verification,reason:'Preserved byte-for-byte before failed revalidation clears current assurance'});
      engine.store.run('UPDATE proposals SET verification=NULL,updated_at=? WHERE id=?',now(),proposalId);
      engine.store.audit(engine.repo.id,proposalId,'verification-failed',{planDigest:plan.digest,error:redact(e instanceof Error?e.message:String(e))});
    });throw e;
  } finally {rmSync(temp,{recursive:true,force:true});}
}
export function approve(engine:Engine,proposalId:string,digest:string):void {
  engine.store.tx(()=>{
    const p=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(p.worktree);
    if(p.status==='approved'&&p.approved_digest===digest){if(!verificationReusable(engine,p))throw new Error('Approval needs current-policy revalidation');return;}
    if(p.status!=='proposed'||digest!==p.digest)throw new Error('Approval requires the current proposal digest');
    const result=p.verification?JSON.parse(p.verification) as VerificationResult:null;
    if(!result?.passed||!verificationReusable(engine,p))throw new Error('An executable safeguard must pass broken/fixed verification before approval');
    const incident=engine.store.incident(engine.repo,p.incident_id);assertTransition(incident.status,'approved');
    engine.store.run("UPDATE proposals SET status='approved',approved_digest=?,updated_at=? WHERE id=?",digest,now(),p.id);
    engine.store.run("UPDATE incidents SET status='approved',updated_at=? WHERE id=?",now(),p.incident_id);
    engine.store.audit(engine.repo.id,p.id,'operator-approved',{digest,authority:'explicit CLI invocation; same-OS-user processes cannot be distinguished'});
  });
}
export function apply(engine:Engine,proposalId:string):ProposalRow {
  const proposal=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(proposal.worktree);
  // Sampled snapshots/coverage cannot prove preservation under future conditions.
  // Neither a passing receipt nor operator approval grants this capability.
  throw new Error('Application restricted: ALL cannot establish preservation of existing checks for arbitrary executable additions. Use a separate reviewed repository engineering workflow; ALL will not write or reconcile applied safeguards in this release.');
}

export function verificationReusable(engine:Engine,p:ProposalRow):boolean {
 try{const result=p.verification?JSON.parse(p.verification) as VerificationResult:null;return !!result?.passed&&result.policyVersion===VERIFICATION_POLICY&&result.plan.proposalDigest===p.digest&&result.plan.digest===verificationPlan(engine,p.id).digest&&evidenceMatches(result);}catch{return false;}
}

export function refresh(engine:Engine,proposalId:string):ProposalRow {
 const original=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(original.worktree);
 if(!['proposed','approved'].includes(original.status))throw new Error('Only unapplied proposals can be refreshed; applied safeguards require a separate reviewed proposal');
 if(git(engine.repo.root,['status','--porcelain','--untracked-files=no']).length)throw new Error('Tracked files changed; preserve and commit work before refreshing');
 const data=ProposalInput.parse(JSON.parse(original.data));if(!data.verification)throw new Error('No executable plan to refresh');
 return engine.propose({...data,verification:{...data.verification,fixedRef:commit(engine.repo.root,'HEAD')}},proposalId,true);
}
export function applicationReadiness(engine:Engine,p:ProposalRow):string|null {
 try{const result=p.verification?JSON.parse(p.verification) as VerificationResult:null;
  if(result&&commit(engine.repo.root,'HEAD')!==result.plan.fixedCommit)return 'stale proposal: HEAD moved; run refresh ID to prepare a new draft with separate verification and approval';
  if(git(engine.repo.root,['status','--porcelain','--untracked-files=no']).length)return 'dirty worktree: preserve and commit tracked work before application';
  return null;
 }catch{return 'Verification base is unavailable; inspect and refresh the draft';}
}
