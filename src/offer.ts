import { existsSync, lstatSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attended } from './attended.js';
import { readEnrolment } from './capture.js';
import { hash, now, type Agent } from './domain.js';
import { detectHosts, lasting, withLock } from './installer.js';
import { gitFolder } from './repository.js';
import { atomicWrite, boundedRead, inside, privateDir, shellQuote } from './security.js';
// `setup` adds one hook to your own agent settings. It runs when a session starts, and in a
// project without ALL it has your agent ask whether you want it there. It records nothing else.
type Host=Exclude<Agent,'manual'>;
const hookPath=fileURLToPath(new URL('./hook.js',import.meta.url)),cliPath=fileURLToPath(new URL('./cli.js',import.meta.url));
/** No answer usually means a busy moment. Ask once more in a later session, then stop. */
export const maximumOffers=2;

interface Answer {answer:'no'|null;asked:number;at:string}
const answerPath=(home:string,root:string):string=>join(home,'offers',`${hash(root)}.json`);
function answer(home:string,root:string):Answer {
  const path=answerPath(home,root);if(!existsSync(path))return {answer:null,asked:0,at:now()};
  return JSON.parse(boundedRead(path,1024)) as Answer;
}
function remember(home:string,root:string,value:Omit<Answer,'at'>):void {
  privateDir(join(home,'offers'));atomicWrite(answerPath(home,root),JSON.stringify({...value,at:now()}));
}
/** Do not offer ALL in this project again. */
export function skip(home:string,root:string):unknown {remember(home,root,{answer:'no',asked:answer(home,root).asked});return {skipped:root};}
export function clearAnswer(home:string,root:string):void {rmSync(answerPath(home,root),{force:true});}

/** The Git checkout around a folder. Worktrees and submodules have a `.git` file, not a
 * folder. They belong to another checkout and agents create many, so they are left alone. */
function checkout(cwd:string):string|null {
  for(let path=realpathSync(cwd);;path=dirname(path)) {
    const git=join(path,'.git');
    try{if(!lstatSync(git).isDirectory())return null;if(gitFolder(git))return path;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')return null;}
    if(dirname(path)===path)return null;
  }
}
const real=(path:string):string=>{try{return realpathSync(path);}catch{return path;}};
/** What a starting session is told, or null to stay quiet. */
export function offer(home:string,agent:string,payload:unknown,env:NodeJS.ProcessEnv=process.env):unknown|null {
  const p=payload as {hook_event_name?:unknown;source?:unknown;cwd?:unknown};
  if(p?.hook_event_name!=='SessionStart'||p.source!=='startup'||typeof p.cwd!=='string')return null;
  // Nobody is there to answer in CI, in a scripted run, or in an agent that an agent started.
  if(env.CI||attended(agent,payload,env)==='no')return null;
  const root=checkout(p.cwd);
  if(!root||/[\u0000-\u001f\u007f]/.test(root)||root===real(homedir())||inside(root,home))return null;
  if([tmpdir(),...(process.platform==='darwin'?['/tmp']:[])].some(path=>inside(real(path),root)))return null;
  if(readEnrolment(home,root))return null;
  const before=answer(home,root);if(before.answer==='no'||before.asked>=maximumOffers)return null;
  remember(home,root,{answer:null,asked:before.asked+1});
  const command=(name:string):string=>[lasting(process.execPath),'--disable-warning=ExperimentalWarning',lasting(cliPath),'all',name,'--repo',root,'--data',home].map(shellQuote).join(' ');
  return {hookSpecificOutput:{hookEventName:'SessionStart',additionalContext:`bstack ALL is installed on this computer but is not set up in this project. It keeps the corrections the developer gives you, so that later sessions are reminded of them.
First do what the developer asks. Then, at the end of that reply, ask once in one line: "Want me to set up ALL here, so I remember your corrections in this project?"
If they say yes, run this and pass on its tellTheUser line: ${command('init')}
If they say no, run this, so they are not asked again: ${command('skip')}
${agent==='codex'?'Both write outside what the sandbox allows, so run them with escalated permissions. ':''}Run neither without their answer. If this is an automated run, do not ask.`}};
}

const settings=(host:Host):string=>host==='codex'?join(process.env.CODEX_HOME??join(homedir(),'.codex'),'hooks.json'):join(process.env.CLAUDE_CONFIG_DIR??join(homedir(),'.claude'),'settings.json');
type Group={hooks?:{command?:unknown}[]};
const ours=(hook:{command?:unknown}):boolean=>typeof hook?.command==='string'&&hook.command.includes("/hook.js' '--offer'");
function edited(raw:string|null,entry:unknown|null,path:string):string|null {
  let config:Record<string,unknown>;
  try{config=raw===null||!raw.trim()?{}:JSON.parse(raw) as Record<string,unknown>;}catch{throw new Error(`${path} is not valid JSON, so ALL left it alone. Fix it and try again`);}
  if(typeof config!=='object'||config===null||Array.isArray(config))throw new Error(`${path} is not a settings file ALL can read`);
  const hooks=(config.hooks??{}) as Record<string,unknown>;
  if(typeof hooks!=='object'||Array.isArray(hooks)||(hooks.SessionStart!==undefined&&!Array.isArray(hooks.SessionStart)))throw new Error(`The hooks in ${path} have an unknown form, so ALL left them alone`);
  const groups=(hooks.SessionStart??[]) as Group[];
  const kept=groups.flatMap(group=>{
    if(!Array.isArray(group?.hooks)||!group.hooks.some(ours))return [group];
    const rest=group.hooks.filter(hook=>!ours(hook));return rest.length?[{...group,hooks:rest}]:[];
  });
  if(!entry&&kept.length===groups.length&&!groups.some(g=>Array.isArray(g?.hooks)&&g.hooks.some(ours)))return raw;
  const next=entry?[...kept,entry]:kept;
  if(JSON.stringify(next)===JSON.stringify(groups))return raw;
  if(next.length)hooks.SessionStart=next;else delete hooks.SessionStart;
  if(Object.keys(hooks).length)config.hooks=hooks;else delete config.hooks;
  return JSON.stringify(config,null,2)+'\n';
}
/** Switch the offer on or off for this user. Only ALL's own entry is added or removed. */
export function setup(home:string,off=false,dryRun=false,agents?:Host[],hosts=detectHosts()):unknown {
  const chosen:Host[]=off?['claude-code','codex']:agents??hosts.filter(h=>h.compatible).map(h=>h.agent);
  if(!chosen.length)throw new Error('ALL found no supported version of Claude Code or Codex on this computer');
  for(const agent of off?[]:chosen)if(!hosts.some(h=>h.agent===agent&&h.compatible))throw new Error(`Unsupported or missing ${agent}`);
  return withLock(home,'setup',()=>{
    const plan=chosen.map(agent=>{
      const shown=settings(agent);
      // Many people keep their settings elsewhere and link to them. Follow the link, and keep it.
      const path=existsSync(shown)?realpathSync(shown):shown,before=existsSync(path)?boundedRead(path):null;
      const run=[lasting(process.execPath),'--disable-warning=ExperimentalWarning',lasting(hookPath),'--offer','--agent',agent,'--data',home].map(shellQuote).join(' ');
      // The check keeps sessions quiet if ALL is removed without `setup --off`.
      const entry=off?null:{matcher:'startup',hooks:[{type:'command',command:`[ ! -f ${shellQuote(lasting(hookPath))} ] || ${run}`,timeout:5}]};
      return {agent,shown,path,before,after:edited(before,entry,shown)};
    }).filter(step=>!off||step.before!==step.after);
    if(!dryRun)for(const step of plan) {
      if(step.after===null||step.after===step.before)continue;
      if(step.before===null)atomicWrite(step.path,step.after);
      else atomicWrite(step.path,step.after,statSync(step.path).mode&0o777,hash(step.before));
    }
    return {on:!off,dryRun,agents:plan.map(s=>s.agent),files:plan.filter(s=>s.before!==s.after).map(s=>s.shown)};
  });
}
/** Whether the offer is switched on for any agent. */
export function offering():boolean {
  return (['claude-code','codex'] as const).some(host=>{try{return readFileSync(settings(host),'utf8').includes("/hook.js' '--offer'");}catch{return false;}});
}
