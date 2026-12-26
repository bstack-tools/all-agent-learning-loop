// The everyday review: one suggestion at a time, in plain words, one key each.
// It only calls the same digest-checked operations as the individual commands,
// with the digest of exactly what was shown. It never runs or edits anything.
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import type { Learning } from './learning.js';
import type { ReviewIO } from './review.js';
import { plural, safe, wrap } from './human.js';

interface Outcome {id:string;digest:string;retained:boolean;reviewed:boolean;data:{summary:string;result:string;limitations:string;evidenceIds:string[]}}
interface Shown {id:string;digest:string;incident_id:string;resolution:string;data:{failure:string;expectedBehaviour:string;nextAction:string;preventionMechanism:string;uncertainty:string};outcomes:Outcome[]}
export interface ReviewSummary {accepted:number;dismissed:number;later:number;kept:number;reopened:number;skipped:number}

/** What to paste. The person has just read these exact words and chosen to go ahead. */
export const request=(item:Pick<Shown,'id'|'incident_id'|'data'>):string=>safe(`Please do this. I have read it and I want it done, with your usual permissions and checks.

Problem: ${item.data.failure}
Expected: ${item.data.expectedBehaviour}
Change: ${item.data.nextAction}
Keep it fixed: ${item.data.preventionMechanism}
Not certain: ${item.data.uncertainty}

Check first whether something already covers this. If so, say so and add nothing.
When you are done, use the bstack-all-learn skill to report the result to ALL: attach the test output or file as evidence to ${item.incident_id}, then record an engineering-outcome for ${item.id}. Say plainly if it did not work. I will confirm it myself.`);

const field=(label:string,text:string):string=>`${label}\n${wrap(safe(text).trim(),'  ')}\n`;

export async function reviewSuggestions(learning:Learning,io:ReviewIO):Promise<ReviewSummary> {
  const result:ReviewSummary={accepted:0,dismissed:0,later:0,kept:0,reopened:0,skipped:0};
  const queue=learning.open();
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
    const said=evidence.find(e=>['correction','regression','verification-failure'].includes(e.kind));
    if(said)io.write(field(said.kind==='verification-failure'?'What failed':'What you said',said.excerpt.slice(0,600)));
    io.write(field('What went wrong',item.data.failure)+field('What should happen',item.data.expectedBehaviour)+field('Suggested change',item.data.nextAction)+field('How it stays fixed',item.data.preventionMechanism)+field('Not certain',item.data.uncertainty));
    const act=(action:string,reason:string,hours?:number):unknown=>learning.change(item.id,action,item.digest,reason,hours);
    try {
      const done=item.outcomes.filter(o=>o.retained&&!o.reviewed).at(-1);
      if(done) {
        const useful=['improved','already-addressed'].includes(done.data.result);
        io.write(`${field('What your agent reports',done.data.summary)}${field('Not covered',done.data.limitations)}`);
        for(const e of evidence.filter(e=>done.data.evidenceIds.includes(e.id)))io.write(field('Evidence it gave',e.excerpt.slice(0,600)));
        io.write('ALL has not run this itself, so check it as you would any change.\n');
        if(!useful){io.write(`Your agent says this is not solved (${safe(done.data.result)}).\n`);const key=await ask('[r] try again  [n] drop it  [q] quit  Enter to skip:','rnq');if(key==='q')break;if(key==='r'){act('reopen','Reported unresolved; reopened in terminal review');result.reopened++;}else if(key==='n'){act('dismiss','Dropped in terminal review');result.dismissed++;}else result.skipped++;continue;}
        const key=await ask('Is it fixed? [y] yes, keep the lesson  [n] no, reopen it  [q] quit  Enter to skip:','ynq');
        if(key==='q')break;
        if(key==='y') {
          learning.reviewOutcome(done.id,done.digest,'Confirmed in terminal review');
          act('review','Read in terminal review');act(done.data.result==='improved'?'complete':'no-change','Result confirmed in terminal review');
          result.kept++;io.write('Kept. Your agent will be reminded when a prompt touches this.\n');
        } else if(key==='n'){act('reopen','Result rejected in terminal review');result.reopened++;io.write('Reopened.\n');}
        else result.skipped++;
        continue;
      }
      const accepted=item.resolution==='accepted';
      const key=await ask(accepted?'No result reported yet. [t] show the task again  [n] drop it  [q] quit  Enter to skip:':'[y] do it  [n] not useful  [l] later  [q] quit  Enter to skip:',accepted?'tnq':'ynlq');
      if(key==='q')break;
      if(key==='y'||key==='t') {
        if(key==='y'){act('accept','Accepted in terminal review');result.accepted++;}else result.skipped++;
        io.write(`\nPaste this to your agent. ALL does not send it or change any code:\n\n${request(item)}\n`);
      } else if(key==='n'){act('dismiss','Marked not useful in terminal review');result.dismissed++;}
      else if(key==='l'){act('defer','Put off in terminal review',24);result.later++;io.write('It will come back tomorrow.\n');}
      else result.skipped++;
    } catch(e) {
      // One stale or expired suggestion must not end the whole review.
      io.write(`Could not save that: ${safe(e instanceof Error?e.message:e)}\n`);result.skipped++;
    }
  }
  return result;
}

export function reviewSentence(r:ReviewSummary):string {
  const parts=[r.kept&&`${plural(r.kept,'lesson')} kept`,r.accepted&&`${r.accepted} to do`,r.reopened&&`${r.reopened} reopened`,r.later&&`${r.later} for tomorrow`,r.dismissed&&`${r.dismissed} dropped`,r.skipped&&`${r.skipped} skipped`].filter(Boolean);
  return parts.length?`Done: ${parts.join(', ')}.`:'Nothing changed.';
}

export async function terminalReview(learning:Learning):Promise<ReviewSummary> {
  if(!stdin.isTTY||!stdout.isTTY)throw new Error('Interactive review requires a human terminal. Use review --json for inspection; piped input never grants approval.');
  const reader=createInterface({input:stdin,output:stdout});
  try{return await reviewSuggestions(learning,{write:text=>stdout.write(text),ask:prompt=>reader.question(prompt)});}finally{reader.close();}
}
