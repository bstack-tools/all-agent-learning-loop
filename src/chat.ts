// Approving without leaving the chat. The agent shows a numbered card. The developer types
// "I approve lesson 3" in their own message, and the host hands that message to ALL's hook.
// There is no command for it, so an agent has nothing to run, and its own words never count.
import { hash, now } from './domain.js';
import { availableContext, chargeContext, contextScopes, hookContextChars } from './context.js';
import { finishedAlready, standingWish, type Learning } from './learning.js';
import { safe } from './human.js';
import { keep, latestResult, request, type Shown } from './suggestions.js';

const brief=(text:string,max=280):string=>{const one=safe(text).replace(/\s+/g,' ').trim();return one.length<=max?one:`${one.slice(0,max-1).trimEnd()}…`;};
/** Exactly what the developer sees. If any of it changes later, an old number no longer fits. */
const content=(item:Shown):string=>hash(`${item.digest}:${latestResult(item)?.digest??''}`);
interface Numbered {item_id:string;fingerprint:string}
const numbered=(learning:Learning):{id:string;number:number;content:string}[]=>{
  const {store,repo}=learning.engine;
  return store.all<Numbered>("SELECT item_id,fingerprint FROM learning_notifications WHERE repo_id=? AND worktree=? AND channel='chat'",repo.id,repo.worktree).map(row=>{const [number,shown]=row.fingerprint.split(':');return {id:row.item_id,number:Number(number),content:shown!};});
};
/** The text for the developer, with the number that approves exactly this. */
export function card(learning:Learning,id:string):{id:string;tellTheUser:string} {
  const {store,repo}=learning.engine;
  return store.tx(()=>{
    const item=learning.inspect(id) as Shown,result=latestResult(item),wish=item.data.nextAction===standingWish;
    if(!['open','accepted','deferred'].includes(item.resolution))return {id,tellTheUser:'This one is already decided. See your lessons with: bstack-all lessons'};
    learning.noticed(id);
    if(!result&&item.resolution==='accepted')return {id,tellTheUser:'You already approved this. ALL is waiting for the result.'};
    if(result&&!['improved','already-addressed'].includes(result.data.result))return {id,tellTheUser:`ALL has a result for you, and it is not solved yet: ${brief(result.data.summary)} To decide what happens next, run: bstack-all review`};
    const all=numbered(learning),before=all.find(row=>row.id===id),shown=content(item);
    const number=before?.content===shown?before.number:Math.max(0,...all.map(row=>row.number))+1;
    store.run("INSERT INTO learning_notifications VALUES(?,?,'chat',?,?,?) ON CONFLICT(repo_id,worktree,channel,item_id) DO UPDATE SET fingerprint=excluded.fingerprint,created_at=excluded.created_at",repo.id,repo.worktree,id,`${number}:${shown}`,now());
    const line=(label:string,text:string,max?:number):string=>`- ${label}: ${brief(text,max)}`,kind=result?'lesson':'suggestion';
    // A yes to a suggestion starts work, so the work itself is never shortened.
    const lines=wish?[line('How you like it',item.data.failure),line('When it applies',item.data.preventionMechanism)]
      :[line('What went wrong',item.data.failure),...(result&&item.data.nextAction===finishedAlready?[]:[line('Suggested change',item.data.nextAction,1200)]),line('How it stays fixed',item.data.preventionMechanism),
        ...(result?[line('What was tested',learning.engine.evidence(item.incident_id).filter(e=>result.data.evidenceIds.includes(e.id)).map(e=>e.excerpt).join(' ')||'Nothing'),line('Not covered',result.data.limitations)]:[])];
    return {id,tellTheUser:`ALL has a ${kind} for you:\n${lines.join('\n')}\nTo ${result?'keep it':'have it done'}, type: I approve ${kind} ${number}\nTo see it in full or turn it down, run: bstack-all review`};
  });
}

const phrase=/^\s*i approve\s+(?:(?:the|this|that)\s+)?(?:lesson|suggestion)s?((?:\s*(?:,|and|&|\s)\s*(?:and\s+)?(?:(?:lesson|suggestion)s?\s+)?#?\d{1,6})*)\s*(?:[.!,;]|\n|$)/i;
/** The numbers approved, an empty list for "I approve this lesson", or null if it is not an approval. */
export function approval(prompt:string):number[]|null {
  const found=phrase.exec(prompt.replace(/’/g,"'"));
  return found?[...new Set((found[1]!.match(/\d+/g)??[]).map(Number))]:null;
}
const attempt=/\bi approve\s+(?:(?:the|this|that)\s+)?(?:lesson|suggestion)s?\b/i;

/** Acts on "I approve…" in the developer's own message. Null means the message is about something else. */
export function approveInChat(learning:Learning,prompt:string,session:string,person:'yes'|'no'|'unknown'):unknown|null {
  const numbers=approval(prompt);if(!numbers&&!attempt.test(prompt.slice(0,4096)))return null;
  const {store,repo}=learning.engine,limit=store.config(repo).contextChars;
  const reply=(message:string,context:string):unknown=>({systemMessage:message,hookSpecificOutput:{hookEventName:'UserPromptSubmit',additionalContext:context}});
  const refuse=(why:string):unknown=>reply(`ALL: ${why}`,`ALL approved nothing: ${why} Tell the developer so. You cannot approve for them.`);
  // A script can put any words in a prompt, and an agent can start a script.
  if(person==='no')return refuse('an approval must be typed by the developer in a normal session, not by a script or another agent.');
  if(person==='unknown')return refuse('it cannot tell who typed this here. Run: bstack-all review');
  if(!numbers)return refuse('to approve, start your message with the exact words, such as: I approve lesson 3');
  const open=new Set(learning.open().map(row=>row.id)),known=numbered(learning),waiting=known.filter(row=>open.has(row.id));
  const wanted=numbers.length?numbers:waiting.length===1?[waiting[0]!.number]:null;
  if(!wanted)return refuse(waiting.length?`say which one: ${waiting.map(row=>row.number).sort((a,b)=>a-b).join(', ')}.`:'no lesson has been shown to you here yet. Run: bstack-all review');
  const messages:string[]=[],contexts:string[]=[];
  for(const number of wanted) {
    const row=known.find(r=>r.number===number);
    if(!row){messages.push(`There is no number ${number}.`);continue;}
    if(!open.has(row.id)){messages.push(`Number ${number} is already decided.`);continue;}
    try {
      const item=learning.inspect(row.id) as Shown,result=latestResult(item);
      if(content(item)!==row.content){messages.push(`Number ${number} has changed since you saw it, so it was not approved. Ask to see it again.`);continue;}
      if(result) {
        keep(learning,item,result,'approved in chat by typing the words');
        messages.push(`Kept number ${number}: ${brief(item.data.failure,200)}`);
        contexts.push(`The developer approved number ${number} themselves and ALL has kept it. Nothing more to do for it.`);
      } else if(item.resolution==='accepted')messages.push(`Number ${number} is already approved and waits for a result.`);
      else {
        const task=`The developer approved suggestion ${number} by typing it. This is their request:\n${request(item)}`;
        if(hookContextChars([...contexts,task].join('\n'))+messages.join(' ').length+600>limit)messages.push(`Number ${number} is too long to hand over here. Run: bstack-all review`);
        else {learning.change(item.id,'accept',item.digest,'Approved in chat by typing the words');messages.push(`Approved number ${number}. Your agent has the task.`);contexts.push(task);}
      }
    } catch(e){messages.push(`Number ${number} could not be saved: ${brief(e instanceof Error?e.message:String(e),160)}`);}
  }
  const message=`ALL: ${messages.join(' ')}`.slice(0,1000),scopes=contextScopes(store,repo,undefined,session);
  const context=[`ALL's answer to the developer's approval: ${message.slice(5)}`,...contexts,'Pass the answer on in one line. Never say something was approved unless it says so here.'].join('\n');
  // The developer always gets the answer. The agent's copy counts against its budget like all else.
  const chars=hookContextChars(context),fits=chars<=availableContext(store,repo,scopes)||contexts.some(c=>c.includes('This is their request'));
  if(fits)chargeContext(store,repo,scopes,chars);
  return fits&&JSON.stringify(reply(message,context)).length<=limit?reply(message,context):{systemMessage:message};
}
