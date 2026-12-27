import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { supportedEvents } from './adapters.js';
import { hash, now, type Agent } from './domain.js';
import type { Repository } from './repository.js';
import { Store } from './storage.js';
import { atomicWrite, boundedRead, inside, privateDir, safePath, shellQuote } from './security.js';
/** Homebrew keeps each version in its own folder and deletes the old one on upgrade.
 * Its `opt` link always points at the current version, so hooks must use that. */
export function lasting(path:string):string {
  const match=/^(.*)\/Cellar\/([^/]+)\/[^/]+\/(.+)$/.exec(path);if(!match)return path;
  const link=join(match[1]!,'opt',match[2]!,match[3]!);
  try{return realpathSync(link)===realpathSync(path)?link:path;}catch{return path;}
}
const packageRoot=fileURLToPath(new URL('../',import.meta.url));
export const minimumVersions={ 'claude-code':'2.1.325',codex:'0.163.0' };
export interface HostInfo {agent:Exclude<Agent,'manual'>;version:string|null;compatible:boolean;detail:string}
export function detectHosts():HostInfo[] {
  return (['claude-code','codex'] as const).map(agent=>{
    let version:string|null=null;let detail='not installed';
    try {const output=execFileSync(agent==='codex'?'codex':'claude',['--version'],{encoding:'utf8',timeout:3000,maxBuffer:4096,stdio:['ignore','pipe','ignore']});version=output.match(/\d+\.\d+\.\d+/)?.[0]??null;detail='installed; host execution not yet observed';}catch{/* unavailable */}
    const minimum=minimumVersions[agent].split('.').map(Number),actual=version?.split('.').map(Number);
    const compatible=!!actual&&actual.reduce((result,n,i)=>result||Math.sign(n-minimum[i]!),0)>=0;
    return {agent,version,compatible,detail:version&&!compatible?`Below conservative supported baseline ${minimumVersions[agent]}; manual mode available`:detail};
  });
}
interface Edit {path:string;before:string|null;after:string;kind:'config'|'skill';entries?:Record<string,unknown[]>}
interface Manifest {version:1;root:string;repoId:string;worktree:string;createdAt:string;edits:Edit[];status:'prepared'|'installed'}
function manifestPath(home:string,repo:Repository):string{return join(privateDir(join(home,'installations')),`${repo.worktree}.json`);}
function readManifest(home:string,repo:Repository):Manifest|null {
  const path=manifestPath(home,repo);if(!existsSync(path))return null;
  const value=JSON.parse(boundedRead(path,1048576)) as Manifest;
  if(value.version!==1||value.root!==repo.root||value.repoId!==repo.id||!Array.isArray(value.edits))throw new Error('Invalid install manifest');return value;
}
export function withLock<T>(home:string,name:string,fn:()=>T):T {
  const path=join(privateDir(join(home,'locks')),`${hash(name)}.lock`);
  try {writeFileSync(path,JSON.stringify({pid:process.pid,createdAt:now()}),{flag:'wx',mode:0o600});}
  catch(e) {
    if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
    let alive=true;
    try {const value=JSON.parse(boundedRead(path,1024)) as {pid:number};if(!Number.isInteger(value.pid)||value.pid<1)throw new Error('Invalid lock');try{process.kill(value.pid,0);}catch(err){if((err as NodeJS.ErrnoException).code==='ESRCH')alive=false;}}
    catch {throw new Error('Unreadable operation lock; inspect with doctor before removing it');}
    if(alive)throw new Error('Another ALL operation is active; retry shortly');
    rmSync(path);return withLock(home,name,fn);
  }
  try{return fn();}finally{rmSync(path,{force:true});}
}
function current(root:string,path:string):string|null {const target=safePath(root,path);return existsSync(target)?boundedRead(target,1048576):null;}
function configObject(raw:string|null):Record<string,unknown> {
  const value:unknown=raw===null?{}:JSON.parse(raw);
  if(typeof value!=='object'||value===null||Array.isArray(value))throw new Error('Host config must be a JSON object');
  return value as Record<string,unknown>;
}
function stripEntries(raw:string,entries:Record<string,unknown[]>):string {
  const config=configObject(raw);const hooks=config.hooks;
  if(typeof hooks!=='object'||hooks===null||Array.isArray(hooks))return raw;
  const map=hooks as Record<string,unknown>;
  for(const [event,owned] of Object.entries(entries)) {
    if(!Array.isArray(map[event]))continue;
    const remaining=(map[event] as unknown[]).filter(entry=>!owned.some(o=>JSON.stringify(o)===JSON.stringify(entry)));
    if(remaining.length)map[event]=remaining;else delete map[event];
  }
  if(!Object.keys(map).length)delete config.hooks;
  return JSON.stringify(config,null,2)+'\n';
}
/** The agents this project is connected to now. */
export function connectedAgents(home:string,repo:Repository):Exclude<Agent,'manual'>[] {
  const paths=readManifest(home,repo)?.edits.map(e=>e.path)??[];
  return [...(paths.includes('.claude/settings.local.json')?['claude-code' as const]:[]),...(paths.includes('.codex/hooks.json')?['codex' as const]:[])];
}
export function installPlan(home:string,repo:Repository,agents:Exclude<Agent,'manual'>[],hosts=detectHosts()):Edit[] {
  if(inside(repo.root,home))throw new Error('Private ALL data must be outside the repository');
  const old=readManifest(home,repo);const edits:Edit[]=[];
  const hookPath=join(packageRoot,'dist','hook.js');if(!existsSync(hookPath))throw new Error('Build ALL before init');
  for(const agent of agents) {
    if(!hosts.some(h=>h.agent===agent&&h.compatible))throw new Error(`Unsupported or missing ${agent}; run doctor or use init --agents manual`);
    const path=agent==='codex'?'.codex/hooks.json':'.claude/settings.local.json';
    const before=current(repo.root,path);const prior=old?.edits.find(e=>e.path===path);
    const clean=before!==null&&prior?.entries?stripEntries(before,prior.entries):before;
    const config=configObject(clean);const hooks=config.hooks??{};
    if(typeof hooks!=='object'||hooks===null||Array.isArray(hooks))throw new Error(`Invalid hooks in ${path}`);
    const map=hooks as Record<string,unknown>;const entries:Record<string,unknown[]>={};
    const command=[lasting(process.execPath),'--disable-warning=ExperimentalWarning',lasting(hookPath),'--agent',agent,'--repo',repo.root,'--data',home].map(shellQuote).join(' ');
    for(const event of supportedEvents[agent]) {
      const entry={hooks:[{type:'command',command,timeout:2}]};
      if(map[event]!==undefined&&!Array.isArray(map[event]))throw new Error(`Invalid ${event} config in ${path}`);
      map[event]=[...(map[event] as unknown[]??[]),entry];entries[event]=[entry];
    }
    config.hooks=map;edits.push({path,before,after:JSON.stringify(config,null,2)+'\n',kind:'config',entries});
    for(const skill of ['bstack-all-learn','bstack-all-verify']) {
      const skillPath=`${agent==='codex'?'.agents':'.claude'}/skills/${skill}/SKILL.md`;
      const existing=current(repo.root,skillPath);const source=readFileSync(join(packageRoot,'skills',skill,'SKILL.md'),'utf8');
      const previous=old?.edits.find(e=>e.path===skillPath);
      if(existing!==null&&existing!==source&&existing!==previous?.after)throw new Error(`Existing skill has user changes: ${skillPath}`);
      edits.push({path:skillPath,before:existing,after:source,kind:'skill'});
    }
  }
  // Updating an install must not silently abandon a previously configured adapter.
  if(old&&old.edits.some(e=>!edits.some(n=>n.path===e.path)))throw new Error('Changing the adapter set requires uninstall first; existing files are preserved');
  return edits;
}
export function install(store:Store,repo:Repository,agents:Exclude<Agent,'manual'>[],dryRun=false,hosts=detectHosts()):unknown {
  return withLock(store.home,`install:${repo.root}`,()=>{
    const edits=installPlan(store.home,repo,agents,hosts);
    const summary={root:repo.root,agents,files:edits.filter(e=>e.before!==e.after).map(e=>e.path),privateState:store.home,hostTrustRequired:true,dryRun};
    if(dryRun)return summary;
    const old=readManifest(store.home,repo);
    const manifest:Manifest={version:1,root:repo.root,repoId:repo.id,worktree:repo.worktree,createdAt:old?.createdAt??now(),status:'prepared',edits:edits.map(e=>{
      const prior=old?.edits.find(p=>p.path===e.path);
      // An unchanged reinstall preserves original bytes. A user edit since the previous
      // install becomes the new restoration baseline with only owned groups stripped.
      const baseline=prior?(e.before===prior.after?prior.before:(e.kind==='config'&&e.before!==null&&prior.entries?stripEntries(e.before,prior.entries):e.before)):e.before;
      return {...e,before:baseline};
    })};
    // Journal before mutation, and preserve original bytes for exact reversal.
    atomicWrite(manifestPath(store.home,repo),JSON.stringify(manifest));
    for(const e of edits) {
      if(current(repo.root,e.path)!==e.before)throw new Error('Configuration changed during init; retry without losing user edits');
      if(e.before!==e.after)atomicWrite(safePath(repo.root,e.path),e.after,e.kind==='skill'?0o644:0o600);
    }
    store.enrol(repo);const enrolled=privateDir(join(store.home,'enrolled'));
    atomicWrite(join(enrolled,`${hash(repo.root)}.json`),JSON.stringify(repo));
    manifest.status='installed';atomicWrite(manifestPath(store.home,repo),JSON.stringify(manifest));
    return summary;
  });
}
export function uninstall(store:Store,repo:Repository):unknown {
  return withLock(store.home,`install:${repo.root}`,()=>{
    const manifest=readManifest(store.home,repo);const changed:string[]=[],preserved:string[]=[];
    // Disable capture first, including hooks still active in an existing host process.
    rmSync(join(store.home,'enrolled',`${hash(repo.root)}.json`),{force:true});
    store.tx(()=>{store.run('UPDATE enrolments SET enabled=0 WHERE repo_id=? AND worktree=?',repo.id,repo.worktree);store.audit(repo.id,repo.worktree,'uninstalled',{verifiedSafeguardsRetained:true});});
    for(const edit of manifest?.edits??[]) {
      const raw=current(repo.root,edit.path);if(raw===null)continue;
      if(raw===edit.after) {
        if(edit.before===null)rmSync(safePath(repo.root,edit.path));else atomicWrite(safePath(repo.root,edit.path),edit.before);
        changed.push(edit.path);
      } else if(edit.kind==='config'&&edit.entries) {
        try {const cleaned=stripEntries(raw,edit.entries);if(cleaned!==raw)atomicWrite(safePath(repo.root,edit.path),cleaned);changed.push(edit.path);}
        catch {preserved.push(edit.path);}
      } else preserved.push(edit.path);
    }
    rmSync(manifestPath(store.home,repo),{force:true});
    return {changed,preserved,privateDataRetained:store.home,safeguardsRetained:true,restartAgents:true};
  });
}
export function installationHealth(store:Store,repo:Repository):unknown {
  const manifest=readManifest(store.home,repo);
  return {manifest:manifest?.status??'absent',files:manifest?.edits.map(e=>({path:e.path,present:current(repo.root,e.path)!==null,managedContentIntact:current(repo.root,e.path)===e.after}))??[],
    outstandingLocks:existsSync(join(store.home,'locks'))?readdirSync(join(store.home,'locks')).filter(name=>name.endsWith('.lock')):[]};
}
