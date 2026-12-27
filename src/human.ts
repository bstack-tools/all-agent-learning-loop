// Plain text for a person at a terminal. Agents and scripts never see this: they
// get the JSON, which stays inside the context budget. Nothing here changes state.
import { basename } from 'node:path';

/** The same as in package.json; a test compares them. */
export const version='1.1.0';
export const shortHelp=`bstack ALL ${version}: turns corrections you give a coding agent into lessons it keeps

  bstack-all setup        once: have your agent offer ALL in each new project
  bstack-all init         connect ALL to Claude Code and Codex in this project
  bstack-all review       go through what ALL has noticed, and decide
  bstack-all status       see what is waiting
  bstack-all lessons      see the lessons you have kept (forget N drops one)
  bstack-all learn --text "You forgot the click handler"
                          note a correction yourself
  bstack-all pause        stop noticing corrections (resume starts again)
  bstack-all doctor       check the installation
  bstack-all uninstall    disconnect this project; your records stay

Useful options: --dry-run (with init), --agents claude-code or codex,
--repo PATH, --json. Everything else: bstack-all help advanced

ALL makes no network or model calls. It never edits your code.
`;

type Data=Record<string,any>;
export interface View {command:string|undefined;value:unknown;review?:Data}

const names:Record<string,string>={'claude-code':'Claude Code',codex:'Codex'};
export const plural=(n:number,one:string,many=`${one}s`):string=>`${n} ${n===1?one:many}`;
const list=(items:string[]):string=>items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} and ${items.at(-1)}`;

/** Wrap to a readable width, so a long suggestion is not one endless line. */
export function wrap(text:string,indent='',width=78):string {
  return text.split('\n').map(line=>{
    const out:string[]=[];let row='';
    for(const word of line.trim().split(/\s+/)) {
      if(row&&indent.length+row.length+word.length+1>width){out.push(indent+row);row=word;}
      else row=row?`${row} ${word}`:word;
    }
    return [...out,indent+row].join('\n');
  }).join('\n');
}

/** Corrections are quoted from chats and logs, so control codes must not reach the terminal. */
// eslint-disable-next-line no-control-regex
export const safe=(text:unknown):string=>String(text??'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'');

/** What is waiting, in the words a person would use. */
export function waiting(review:Data):string[] {
  const counts=(review.counts??{}) as Record<string,number>;
  const lines:string[]=[];
  const doing=Number(review.waitingOnAgent??0),open=Number(review.pendingRecommendations??0)-doing,unread=(counts['unanalysed-candidate']??0)+(counts['unresolved-investigation']??0),kept=counts['completed-learning']??0;
  if(open)lines.push(`${plural(open,'suggestion')} for you to look at. Run: bstack-all review`);
  if(doing)lines.push(`${plural(doing,'suggestion')} you said yes to, with no result from your agent yet.`);
  if(unread)lines.push(`${plural(unread,'correction')} your agent has not looked at yet. It is asked at the end of a turn here. Or run bstack-all review to clear any that were not corrections.`);
  if(counts['consequential-decision'])lines.push(`${plural(counts['consequential-decision'],'older record')} needing a closer look. Run: bstack-all review --advanced`);
  if(kept)lines.push(`${plural(kept,'lesson')} kept. Your agent is reminded of one when a prompt touches the same thing.`);
  return lines.length?lines:['Nothing waiting.'];
}

/** A readable fallback for commands without a view of their own. */
export function describe(value:unknown,indent=''):string {
  if(value===null||value===undefined)return `${indent}none`;
  if(typeof value!=='object')return safe(value).split('\n').map(line=>indent+line).join('\n');
  if(Array.isArray(value))return value.length?value.map(item=>typeof item==='object'&&item!==null?`${indent}- ${describe(item,`${indent}  `).trimStart()}`:`${indent}- ${safe(item)}`).join('\n'):`${indent}none`;
  return Object.entries(value as Data).map(([key,item])=>{
    const label=key.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
    const nested=typeof item==='object'&&item!==null&&(Array.isArray(item)?item.length:Object.keys(item).length);
    const flat=typeof item==='object'&&item!==null?'none':item===true?'yes':item===false?'no':item===null?'none':safe(item);
    return nested?`${indent}${label}:\n${describe(item,`${indent}  `)}`:`${indent}${label}: ${flat}`;
  }).join('\n');
}

export function render({command,value,review}:View):string {
  if(typeof value==='string')return safe(value);
  const v=(value??{}) as Data;
  switch(command) {
    case 'init': {
      const agents=(v.agents as string[]).map(a=>names[a]??a),files=v.files as string[];
      if(v.dryRun)return files.length?`This would connect ALL to ${list(agents)} by writing:\n${files.map(f=>`  ${f}`).join('\n')}\n\nNothing was changed. Run it again without --dry-run to go ahead.`:'Nothing would change.';
      if(!agents.length)return `ALL is on in ${basename(v.root)}, without agent hooks. Note corrections with: bstack-all learn --text "..."`;
      const steps=['Restart your agent session, so it picks up the hooks.'];
      if((v.agents as string[]).includes('codex'))steps.push('In Codex, type /hooks and trust ALL. Codex skips new hooks until you do.');
      steps.push('Work as usual. When you correct your agent, ALL notices.','Run bstack-all review when it says a suggestion is ready.');
      const others=((v.notConnected??[]) as string[]);
      return [`ALL is connected to ${list(agents)} in ${basename(v.root)}.`,...(others.length?[`${list(others.map(a=>names[a]??a))} ${others.length===1?'is':'are'} installed but not connected. To add: bstack-all init --agents ${[...(v.agents as string[]),...others].join(',')}`]:[]),...(files.length?['','Files written:',...files.map(f=>`  ${f}`)]:['It was already set up, so nothing changed.']),'','What next:',...steps.map((s,i)=>`  ${i+1}. ${s}`),'',`Your records stay on this computer, in ${v.privateState}`,...(v.offerElsewhere?['','Have your agent offer this in each new project: bstack-all setup']:[])].join('\n');
    }
    case 'setup': {
      const agents=list((v.agents as string[]).map(a=>names[a]??a)),files=(v.files as string[]).map(f=>`  ${f}`);
      if(v.dryRun)return files.length?`This would change:\n${files.join('\n')}\n\nNothing was changed. Run it again without --dry-run to go ahead.`:'Nothing would change.';
      if(!v.on)return files.length?`Your agent no longer offers ALL in new projects. Changed:\n${files.join('\n')}\n\nProjects that already use ALL carry on as before.`:'It was already off, so nothing changed.';
      const steps=['Restart your agent session.',...((v.agents as string[]).includes('codex')?['In Codex, type /hooks and trust ALL. Codex skips new hooks until you do.']:[]),'Open a project without ALL. Your agent asks whether you want it there.'];
      return [`${agents} will offer ALL in each new project.`,'',...(files.length?['Changed:',...files]:['It was already on, so nothing changed.']),'','What next:',...steps.map((s,i)=>`  ${i+1}. ${s}`),'','Say no, and it does not ask again in that project. To stop altogether: bstack-all setup --off'].join('\n');
    }
    case 'show':case 'lesson':case 'report':return safe(v.tellTheUser);
    case 'skip':return `Your agent will not offer ALL in ${basename(v.skipped)} again. Changed your mind? Run: bstack-all init`;
    case 'status':
      return [v.paused?`ALL is paused in ${basename(v.repository.root)}. Run: bstack-all resume`:`ALL is on in ${basename(v.repository.root)}.`,'',...waiting(review??{})].join('\n');
    case 'lessons': {
      const all=value as Data[];
      return all.length?['Your agent is reminded of these when a prompt touches the same thing:',...all.flatMap((l,i)=>['',`${i+1}. ${wrap(safe(l.failure),'   ').trimStart()}`,wrap(`${l.wish?'When':'Keep it fixed'}: ${safe(l.prevention)}`,'   '),`   Kept on ${new Date(l.kept).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}`]),'','To drop one: bstack-all forget NUMBER'].join('\n'):'No lessons kept yet. They appear here once you confirm a fix in bstack-all review.';
    }
    case 'pause':case 'resume':
      return v.paused?'Paused. ALL will not notice corrections here until you run: bstack-all resume':'ALL is on again.';
    case 'learn':
      if(Array.isArray(value))return value.length?'Noted. Your agent will look at it when it next finishes a turn here, and suggest what to do.':'Nothing new to note.';
      if(Array.isArray(v.candidates))return v.candidates.length?['Corrections your agent has not looked at yet:','',...(v.candidates as Data[]).map(c=>wrap(safe((c.evidence as Data[])[0]?.excerpt??'(no longer stored)'),'  ')),...(v.nextOffset?['',`More: bstack-all learn --offset ${v.nextOffset}`]:[])].join('\n'):'No corrections waiting.';
      return describe(value);
    case 'doctor': {
      const ok=(good:boolean,text:string):string=>`${good?'ok  ':'!!  '}${text}`;
      const files=(v.installation?.files??[]) as Data[],broken=files.filter(f=>!f.present||!f.managedContentIntact);
      const seen=new Set((v.payloads as Data[]).filter(p=>p.count).map(p=>p.agent as string));
      const wired=new Set(files.map(f=>String(f.path).startsWith('.claude')?'claude-code':'codex'));
      const lines=[ok(Boolean(v.enrolled),v.enrolled?'ALL is set up in this project':'ALL is not set up here. Run: bstack-all init')];
      for(const host of v.hosts as Data[]) {
        const name=names[host.agent]??host.agent;
        if(!host.version)lines.push(`--  ${name} is not installed`);
        else if(!host.compatible)lines.push(ok(false,`${name} ${host.version} is too old for ALL. ${host.detail}`));
        else if(!v.enrolled||!wired.has(host.agent))lines.push(`--  ${name} ${host.version} is installed, not connected here`);
        else lines.push(ok(seen.has(host.agent),seen.has(host.agent)?`${name} ${host.version} is connected and has sent events`:`${name} ${host.version} is connected, but has sent nothing yet. Restart it${host.agent==='codex'?', then trust ALL in /hooks':''}`));
      }
      if(files.length)lines.push(broken.length?ok(false,`Changed or missing: ${list(broken.map(f=>f.path as string))}. Run bstack-all init to put them back`):ok(true,'Hook and skill files are as ALL wrote them'));
      if(v.config?.paused)lines.push(ok(false,'Paused. Run: bstack-all resume'));
      const lost=((v.captureHealth?.recent??[]) as unknown[]).length;
      if(lost)lines.push(ok(false,`${plural(lost,'event')} could not be read recently, so a correction may have been missed`));
      return lines.join('\n');
    }
    case 'uninstall': {
      const kept=v.preserved as string[];
      return ['ALL is disconnected from this project. Restart your agent session.',...(kept.length?['',`Left alone because you changed them: ${list(kept)}`]:[]),'',`Your records are still in ${v.privateDataRetained}`].join('\n');
    }
    default:return describe(value);
  }
}
