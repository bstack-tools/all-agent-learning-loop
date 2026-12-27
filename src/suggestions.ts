// The everyday review: one suggestion at a time, in plain words, one key each.
// It only calls the same digest-checked operations as the individual commands,
// with the digest of exactly what was shown. It never runs or edits anything.
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import type { Learning } from './learning.js';
import type { ReviewIO } from './review.js';
import { plural, safe, wrap } from './human.js';
import { finishedAlready, standingWish } from './learning.js';
import { copy } from './clipboard.js';

export interface Outcome {id:string;digest:string;retained:boolean;reviewed:boolean;superseded:boolean;data:{summary:string;result:string;limitations:string;evidenceIds:string[]}}
export interface Shown {id:string;digest:string;incident_id:string;resolution:string;data:{failure:string;expectedBehaviour:string;nextAction:string;preventionMechanism:string;uncertainty:string};outcomes:Outcome[]}
export interface ReviewSummary {accepted:number;dismissed:number;later:number;kept:number;reopened:number;skipped:number}

/** The step still to take. A lesson recorded as finished has none, unless the person says it did not work. */
const step=(item:Pick<Shown,'data'>):string=>item.data.nextAction===finishedAlready?'The earlier fix did not hold. Find out why, and fix it properly.':item.data.nextAction;

/** What to paste. The person has just read these exact words and chosen to go ahead. */
export const request=(item:Pick<Shown,'id'|'data'>):string=>safe(`Please do this. I have read it and I want it done, with your usual permissions and checks.

Problem: ${item.data.failure}
Expected: ${item.data.expectedBehaviour}
Change: ${step(item)}
Keep it fixed: ${item.data.preventionMechanism}
Not certain: ${item.data.uncertainty}

Check first whether something already covers this. If so, say so and add nothing.
When you are done, use the bstack-all-learn skill to report the result for ${item.id}, with your test output as evidence. Say plainly if it did not work. I will confirm it myself.`);

/** The result the person has not decided on yet, if there is one. */
export const latestResult=(item:Pick<Shown,'outcomes'>):Outcome|undefined=>item.outcomes.filter(o=>o.retained&&!o.reviewed&&!o.superseded).at(-1);
/** All or nothing: a half-saved yes would hide the result from the next review. */
export function keep(learning:Learning,item:Shown,result:Outcome,how:string):void {
  learning.engine.store.tx(()=>{
    learning.reviewOutcome(result.id,result.digest,`Result ${how}`);
    learning.change(item.id,'review',item.digest,`Lesson ${how}`);learning.change(item.id,result.data.result==='improved'?'complete':'no-change',item.digest,`Result ${how}`);
  });
}

const field=(label:string,text:string):string=>`${label}\n${wrap(safe(text).trim(),'  ')}\n`;

export async function reviewSuggestions(learning:Learning,io:ReviewIO&{copy?:(text:string)=>boolean}):Promise<ReviewSummary> {
  const result:ReviewSummary={accepted:0,dismissed:0,later:0,kept:0,reopened:0,skipped:0};
  const queue=learning.open();let stopped=false;
  const ask=async(prompt:string,keys:string):Promise<string>=>{
    for(;;) {
      const key=(await io.ask(`\n${prompt} `)).trim().toLowerCase()[0]??'';
      if(!key||keys.includes(key))return key;
      io.write(`Type one of: ${[...keys].join(', ')}, or press Enter to skip.\n`);
    }
  };
  for(const [index,row] of queue.entries()) {
    const item=learning.inspect(row.id) as Shown,evidence=learning.engine.evidence(item.incident_id);
    io.write(`\n${index?'\n':''}Suggestion ${index+1} of ${queue.length}${item.resolution==='accepted'?' (you said yes to this)':''}\n\n`);
    const done=latestResult(item);
    const said=evidence.find(e=>['correction','regression','verification-failure'].includes(e.kind));
    if(said)io.write(field(said.kind==='verification-failure'?'What failed':'What you said',said.excerpt.slice(0,600)));
    if(done&&item.data.nextAction===standingWish) {
      io.write(field('How you like it',item.data.failure)+field('When it applies',item.data.preventionMechanism));
      try {
        const key=await ask('Remember this? [y] yes  [n] no, drop it  [q] quit  Enter to skip:','ynq');
        if(key==='q'){stopped=true;break;}
        if(key==='y'){keep(learning,item,done,'confirmed in terminal review');result.kept++;io.write('Kept. Your agent will be reminded when a prompt touches this.\n');}
        else if(key==='n'){learning.change(item.id,'dismiss',item.digest,'Dropped in terminal review');result.dismissed++;}
        else result.skipped++;
      } catch(e){io.write(`Could not save that: ${safe(e instanceof Error?e.message:e)}\n`);result.skipped++;}
      continue;
    }
    io.write(field('What went wrong',item.data.failure)+field('What should happen',item.data.expectedBehaviour)+(done&&item.data.nextAction===finishedAlready?'':field('Suggested change',step(item)))+field('How it stays fixed',item.data.preventionMechanism)+field('Not certain',item.data.uncertainty));
    const act=(action:string,reason:string,hours?:number):unknown=>learning.change(item.id,action,item.digest,reason,hours);
    const hand=(lead:string):void=>{const task=request(item),copied=io.copy?.(task);io.write(`\n${lead}${copied?'Copied. Paste this to your agent.':'Paste this to your agent.'} ALL does not send it or change any code:\n\n${task}\n`);};
    try {
      if(done) {
        const useful=['improved','already-addressed'].includes(done.data.result);
        io.write(`${field('What your agent reports',done.data.summary)}${field('Not covered',done.data.limitations)}`);
        for(const e of evidence.filter(e=>done.data.evidenceIds.includes(e.id)))io.write(field('Evidence it gave',e.excerpt.slice(0,600)));
        io.write('ALL has not run this itself, so check it as you would any change.\n');
        if(!useful){io.write(`Your agent says this is not solved (${safe(done.data.result)}).\n`);const key=await ask('[r] try again  [n] drop it  [q] quit  Enter to skip:','rnq');if(key==='q'){stopped=true;break;}if(key==='r'){act('reopen','Reported unresolved; reopened in terminal review');result.reopened++;hand('Reopened. ');}else if(key==='n'){act('dismiss','Dropped in terminal review');result.dismissed++;}else result.skipped++;continue;}
        const key=await ask('Is it fixed? [y] yes, keep the lesson  [n] no, reopen it  [q] quit  Enter to skip:','ynq');
        if(key==='q'){stopped=true;break;}
        if(key==='y') {
          keep(learning,item,done,'confirmed in terminal review');
          result.kept++;io.write('Kept. Your agent will be reminded when a prompt touches this.\n');
        } else if(key==='n'){act('reopen','Result rejected in terminal review');result.reopened++;hand('Not kept. ');}
        else result.skipped++;
        continue;
      }
      const accepted=item.resolution==='accepted';
      const key=await ask(accepted?'No result reported yet. [t] show the task again  [n] drop it  [q] quit  Enter to skip:':'[y] do it  [n] not useful  [l] later  [q] quit  Enter to skip:',accepted?'tnq':'ynlq');
      if(key==='q'){stopped=true;break;}
      if(key==='y'||key==='t') {
        if(key==='y'){act('accept','Accepted in terminal review');result.accepted++;}else result.skipped++;
        hand('');
      } else if(key==='n'){act('dismiss','Marked not useful in terminal review');result.dismissed++;}
      else if(key==='l'){act('defer','Put off in terminal review',24);result.later++;io.write('It will come back tomorrow.\n');}
      else result.skipped++;
    } catch(e) {
      // One stale or expired suggestion must not end the whole review.
      io.write(`Could not save that: ${safe(e instanceof Error?e.message:e)}\n`);result.skipped++;
    }
  }
  if(!stopped)for(const one of learning.unread()) {
    io.write(`\n\nYour agent has made no suggestion for this yet\n\n${field('What you said',one.said.slice(0,600))}`);
    const key=await ask('[n] not a correction, drop it  [q] quit  Enter to leave it for your agent:','nq');
    if(key==='q')break;
    if(key!=='n')continue;
    try{learning.engine.move(one.id,'dismissed','Not a correction, says the person in terminal review');result.dismissed++;}
    catch(e){io.write(`Could not save that: ${safe(e instanceof Error?e.message:e)}\n`);result.skipped++;}
  }
  return result;
}

/** Drops a kept lesson. Only a person at a terminal can, and only after seeing it. */
export async function forget(learning:Learning,which:string,io?:ReviewIO):Promise<void> {
  if(!io&&(!stdin.isTTY||!stdout.isTTY))throw new Error('Forgetting a lesson needs a real terminal');
  const all=learning.lessons(),lesson=/^\d+$/.test(which)?all[Number(which)-1]:all.find(l=>l.id===which);
  if(!lesson)throw new Error('No such lesson. Run bstack-all lessons to see them');
  const reader=io?undefined:createInterface({input:stdin,output:stdout});
  const talk=io??{write:(text:string)=>{stdout.write(text);},ask:(prompt:string)=>reader!.question(prompt)};
  try {
    talk.write(`\n${field('Lesson',lesson.failure)}${field(lesson.wish?'When it applies':'How it stays fixed',lesson.prevention)}`);
    if((await talk.ask('\nStop reminding your agent of this? [y] yes  Enter to keep it: ')).trim().toLowerCase()[0]!=='y'){talk.write('Kept.\n');return;}
    learning.change(lesson.id,'dismiss',lesson.digest,'Forgotten in the terminal');talk.write('Dropped. Your agent will not be reminded of it.\n');
  } finally {reader?.close();}
}

export function reviewSentence(r:ReviewSummary):string {
  const parts=[r.kept&&`${plural(r.kept,'lesson')} kept`,r.accepted&&`${r.accepted} to do`,r.reopened&&`${r.reopened} reopened`,r.later&&`${r.later} for tomorrow`,r.dismissed&&`${r.dismissed} dropped`,r.skipped&&`${r.skipped} skipped`].filter(Boolean);
  return parts.length?`Done: ${parts.join(', ')}.`:'Nothing changed.';
}

export async function terminalReview(learning:Learning):Promise<ReviewSummary> {
  if(!stdin.isTTY||!stdout.isTTY)throw new Error('Interactive review requires a human terminal. Use review --json for inspection; piped input never grants approval.');
  const reader=createInterface({input:stdin,output:stdout});
  try{return await reviewSuggestions(learning,{write:text=>stdout.write(text),ask:prompt=>reader.question(prompt),copy});}finally{reader.close();}
}
