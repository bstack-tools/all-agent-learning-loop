import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ProposalInput, assertTransition, hash, id, now, type Command, type ProposalInput as Proposal } from './domain.js';
import { applyChanges, filesMatch } from './changes.js';
import { executionTarget, seatbeltPolicyDigest } from './sandbox.js';
import { bindNormalCheck, type IntegrationBinding } from './integration.js';
import { Engine } from './engine.js';
import { withLock } from './installer.js';
import { atomicWrite, privateDir, redact, safePath } from './security.js';
import type { ProposalRow } from './storage.js';
export interface Execution { executable:string;args:string[];exitCode:number|null;signal:string|null;timedOut:boolean;truncated:boolean;stdout:string;stderr:string;durationMs:number }
export interface VerificationPlan { proposalId:string;proposalDigest:string;brokenCommit:string;fixedCommit:string;command:Command;baseline:Command;expectedFailure:string;level:string;provider:string;integrationCommand:Command|null;providerPolicy?:string;digest:string;warning:string }
export interface VerificationResult { passed:boolean;level:string;plan:VerificationPlan;runs:Record<string,Execution>;createdAt:string;artifactDir:string;reason:string;integrationPassed?:boolean;integrationBinding?:IntegrationBinding }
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
  const data=ProposalInput.parse(JSON.parse(p.data));engine.protectVerification(data);if(!data.verification)throw new Error('No executable verification plan; manual evaluation is required');
  if(!engine.repo.commonDir)throw new Error('Git history is required; commit representative fixtures in a Git repository');
  const v=data.verification;
  const plan={proposalId,proposalDigest:p.digest,brokenCommit:commit(engine.repo.root,v.brokenRef),fixedCommit:commit(engine.repo.root,v.fixedRef),command:v.command,baseline:v.baseline,expectedFailure:v.expectedFailure,level:v.level,provider:v.provider??'process',integrationCommand:v.integrationCommand??null,...(v.provider==='macos-seatbelt'?{providerPolicy:seatbeltPolicyDigest}:{})};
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
  try{return [...hashes].every(([name,digest])=>hash(readFileSync(safePath(root,name)))===digest);}catch{return false;}
}
function addSafeguards(root:string,p:Proposal):void {applyChanges(root,p.files);}
export async function execute(command:Command,cwd:string,home:string,provider='process'):Promise<Execution> {
  const started=performance.now();const target=executionTarget(command,cwd,home,provider);
  // Commands are argv arrays. Only explicit trust can reach this function; evidence is never a command source.
  return await new Promise(resolve=>{
    let stdout='',stderr='',bytes=0,truncated=false,timedOut=false,finished=false;
    const child=spawn(target.executable,target.args,{cwd,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe'],shell:false,
      env:{PATH:`${dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,HOME:home,TMPDIR:home,CI:'1',NO_COLOR:'1',BSTACK_ALL_VERIFY:'1'}});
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
  const temp=mkdtempSync(join(artifactDir,'snapshots-'));const broken=join(temp,'broken'),fixed=join(temp,'fixed'),emptyHome=privateDir(join(temp,'home'));
  mkdirSync(broken,{mode:0o700});mkdirSync(fixed,{mode:0o700});
  const runs:Record<string,Execution>={};let reason='';
  try {
    const brokenInputs=exportTree(engine.repo.root,plan.brokenCommit,broken);const fixedInputs=exportTree(engine.repo.root,plan.fixedCommit,fixed);
    let inputsUnchanged=true;
    runs.baselineBroken=await execute(plan.baseline,broken,emptyHome,plan.provider);inputsUnchanged&&=inputsMatch(broken,brokenInputs);
    runs.baselineFixed=await execute(plan.baseline,fixed,emptyHome,plan.provider);inputsUnchanged&&=inputsMatch(fixed,fixedInputs);
    addSafeguards(broken,data);addSafeguards(fixed,data);
    for(const f of data.files){brokenInputs.set(f.path,hash(f.content));fixedInputs.set(f.path,hash(f.content));}
    runs.brokenWithSafeguard=await execute(plan.command,broken,emptyHome,plan.provider);inputsUnchanged&&=inputsMatch(broken,brokenInputs);
    runs.fixedWithSafeguard=await execute(plan.command,fixed,emptyHome,plan.provider);inputsUnchanged&&=inputsMatch(fixed,fixedInputs);
    runs.fixedBaselineWithSafeguard=await execute(plan.baseline,fixed,emptyHome,plan.provider);inputsUnchanged&&=inputsMatch(fixed,fixedInputs);
    let integrationPassed=false;let integrationBinding:IntegrationBinding|undefined;
    if(plan.integrationCommand) {
      integrationBinding=bindNormalCheck(fixed,plan.integrationCommand);
      if(bindNormalCheck(broken,plan.integrationCommand).hash!==integrationBinding.hash)throw new Error('Normal-check declaration differs between snapshots');
      runs.integrationBroken=await execute(plan.integrationCommand,broken,emptyHome,plan.provider);
      runs.integrationFixed=await execute(plan.integrationCommand,fixed,emptyHome,plan.provider);
      inputsUnchanged&&=inputsMatch(broken,brokenInputs)&&inputsMatch(fixed,fixedInputs);
      integrationPassed=runs.integrationBroken.exitCode!==0&&runs.integrationFixed.exitCode===0&&`${runs.integrationBroken.stdout}\n${runs.integrationBroken.stderr}`.includes(plan.expectedFailure);
    }
    const brokenRun=runs.brokenWithSafeguard;
    const allBounded=Object.values(runs).every(r=>!r.timedOut&&!r.truncated&&r.signal===null&&r.exitCode!==null);
    const controlGood=[runs.baselineBroken,runs.baselineFixed,runs.fixedBaselineWithSafeguard].every(r=>r.exitCode===0);
    const detects=brokenRun.exitCode!==0&&`${brokenRun.stdout}\n${brokenRun.stderr}`.includes(plan.expectedFailure);
    const passes=runs.fixedWithSafeguard.exitCode===0;
    // A command that mutates its check cannot establish reusable safeguard verification.
    const unchanged=filesMatch(broken,data.files)&&filesMatch(fixed,data.files);
    const passed=allBounded&&controlGood&&detects&&passes&&unchanged&&inputsUnchanged&&(!plan.integrationCommand||integrationPassed);
    reason=passed?'Broken implementation detected; corrected implementation and unrelated baseline pass.':`Verification rejected: bounded=${allBounded}, baseline=${controlGood}, detectsFailure=${detects}, fixedPasses=${passes}, safeguardUnchanged=${unchanged}, inputsUnchanged=${inputsUnchanged}`;
    const result:VerificationResult={passed,level:plan.level,plan,runs,createdAt:now(),artifactDir,reason,integrationPassed,...(integrationBinding?{integrationBinding}:{})};
    atomicWrite(join(artifactDir,'result.json'),JSON.stringify(result,null,2));
    engine.store.tx(()=>{
      const fresh=engine.store.proposal(engine.repo,proposalId);
      if(fresh.digest!==plan.proposalDigest||!['proposed','approved'].includes(fresh.status))throw new Error('Proposal changed during verification');
      engine.store.run('UPDATE proposals SET verification=?,updated_at=? WHERE id=?',JSON.stringify(result),now(),proposalId);
      engine.store.audit(engine.repo.id,proposalId,passed?'verification-passed':'verification-failed',{planDigest:plan.digest,level:plan.level,artifactDir,reason});
    });return result;
  } catch(e) {
    engine.store.tx(()=>{
      engine.store.run('UPDATE proposals SET verification=NULL,updated_at=? WHERE id=?',now(),proposalId);
      engine.store.audit(engine.repo.id,proposalId,'verification-failed',{planDigest:plan.digest,error:redact(e instanceof Error?e.message:String(e))});
    });throw e;
  } finally {rmSync(temp,{recursive:true,force:true});}
}
export function approve(engine:Engine,proposalId:string,digest:string):void {
  engine.store.tx(()=>{
    const p=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(p.worktree);
    if(p.status==='approved'&&p.approved_digest===digest)return;
    if(p.status!=='proposed'||digest!==p.digest)throw new Error('Approval requires the current proposal digest');
    const result=p.verification?JSON.parse(p.verification) as VerificationResult:null;
    if(!result?.passed||result.plan.proposalDigest!==p.digest)throw new Error('An executable safeguard must pass broken/fixed verification before approval');
    const incident=engine.store.incident(engine.repo,p.incident_id);assertTransition(incident.status,'approved');
    engine.store.run("UPDATE proposals SET status='approved',approved_digest=?,updated_at=? WHERE id=?",digest,now(),p.id);
    engine.store.run("UPDATE incidents SET status='approved',updated_at=? WHERE id=?",now(),p.incident_id);
    engine.store.audit(engine.repo.id,p.id,'human-approved',{digest,authority:'explicit CLI invocation; same-OS-user processes cannot be distinguished'});
  });
}
export function apply(engine:Engine,proposalId:string):ProposalRow {
  return withLock(engine.store.home,`apply-worktree:${engine.repo.worktree}`,()=>{
    const p=engine.store.proposal(engine.repo,proposalId);engine.assertWorktree(p.worktree);const data=ProposalInput.parse(JSON.parse(p.data));
    if(['implemented','verified'].includes(p.status))return p;
    if(p.status!=='approved'||p.approved_digest!==p.digest)throw new Error('Apply requires human approval of this exact proposal');
    const result=p.verification?JSON.parse(p.verification) as VerificationResult:null;
    if(!result?.passed)throw new Error('Proposal lacks effective verification');
    if(commit(engine.repo.root,'HEAD')!==result.plan.fixedCommit)throw new Error('HEAD differs from verified corrected commit; re-verify against the intended base');
    const journalPath=join(engine.store.home,`apply-${proposalId}.json`);
    const journal=existsSync(journalPath)?JSON.parse(readFileSync(journalPath,'utf8')) as {digest:string}:null;
    const dirty=git(engine.repo.root,['diff','--name-only','-z','HEAD','--']).toString().split('\0').filter(Boolean);
    if(git(engine.repo.root,['status','--porcelain','--untracked-files=no']).length&&(!journal||journal.digest!==p.digest||dirty.some(path=>!data.files.some(f=>f.path===path&&existsSync(safePath(engine.repo.root,path))&&hash(readFileSync(safePath(engine.repo.root,path)))===hash(f.content)))))throw new Error('Tracked files changed since verification; preserve them and commit/re-verify first');
    atomicWrite(journalPath,JSON.stringify({proposalId,digest:p.digest,files:data.files.map(f=>({path:f.path,hash:hash(f.content),originalContent:f.originalContent??null}))}));
    applyChanges(engine.repo.root,data.files,journal?.digest===p.digest);
    engine.store.tx(()=>{
      const fresh=engine.store.proposal(engine.repo,proposalId);
      if(fresh.status!=='approved'||fresh.approved_digest!==p.digest)throw new Error('Approval changed during apply; inspect prepared files');
      assertTransition(engine.store.incident(engine.repo,p.incident_id).status,'implemented');
      engine.store.run("UPDATE proposals SET status='implemented',updated_at=? WHERE id=?",now(),p.id);
      engine.store.run("UPDATE incidents SET status='implemented',updated_at=? WHERE id=?",now(),p.incident_id);
      engine.store.audit(engine.repo.id,p.id,'implemented',{files:data.files.map(f=>f.path)});
      assertTransition('implemented','verified');
      engine.store.run("UPDATE proposals SET status='verified',updated_at=? WHERE id=?",now(),p.id);
      engine.store.run("UPDATE incidents SET status='verified',updated_at=? WHERE id=?",now(),p.incident_id);
      if(result.integrationPassed&&data.verification?.integrationCommand) {
        engine.store.run('INSERT OR REPLACE INTO enforcement VALUES(?,?,?,NULL,NULL)',p.id,JSON.stringify({command:data.verification.integrationCommand,planDigest:result.plan.digest,normalCheckPassedInSnapshot:true,binding:result.integrationBinding,expectedFailure:data.verification.expectedFailure}),now());
        engine.store.audit(engine.repo.id,p.id,'safeguard-integrated',{command:data.verification.integrationCommand,evidence:'normal command detects actual broken snapshot and passes corrected snapshot; applied content matches'});
      }
      engine.store.run("INSERT OR REPLACE INTO retrieval_index SELECT p.id,p.repo_id,substr(json_extract(p.data,'$.title')||' '||coalesce(json_extract(i.analysis,'$.description'),'')||' '||coalesce(json_extract(i.analysis,'$.files'),''),1,5000),coalesce(json_extract(i.analysis,'$.scope'),'{}') FROM proposals p JOIN incidents i ON i.id=p.incident_id WHERE p.id=?",p.id);
      engine.store.audit(engine.repo.id,p.id,'verified',{level:result.level,verificationAt:result.createdAt,planDigest:result.plan.digest,currentFilesMatch:true,ongoingEffectiveness:'unmeasured'});
    });rmSync(journalPath,{force:true});return engine.store.proposal(engine.repo,proposalId);
  });
}
