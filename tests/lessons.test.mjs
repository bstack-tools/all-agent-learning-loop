import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {render} from '../dist/human.js';
import {capture} from '../dist/capture.js';
import {Learning,finishedAlready} from '../dist/learning.js';
import {relevance,words} from '../dist/relevance.js';
import {forget,reviewSuggestions} from '../dist/suggestions.js';
import {temp,incident,cliPath} from './helpers.mjs';

const lesson={failure:'The card was rebuilt without its click handler',expectedBehaviour:'Clicking a card opens the details panel',preventionMechanism:'A test that clicks a card and checks that the panel opens',uncertainty:'Other cards were not checked'};
const done={summary:'Handler is back, with a test',evidence:'npm test: 4 passed, 0 failed',limitations:'No keyboard test',result:'improved'};
function person(...keys){const io={shown:'',write:t=>{io.shown+=t;},ask:async p=>{io.shown+=p;assert(keys.length,`unexpected question: ${p}`);return keys.shift();}};return io;}
async function kept(ctx){const i=incident(ctx,'You forgot the click handler on the card','s'),learning=new Learning(ctx.engine),r=learning.lesson(i.id,{...lesson,done});await reviewSuggestions(learning,person('y'));return {i,learning,r};}
const prompt=(ctx,session,text)=>JSON.stringify(capture(ctx.home,ctx.repo,'claude-code',{session_id:session,cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:text}).output??'');

test('a problem the agent fixed at once still becomes a lesson, after one yes',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler on the card','s'),learning=new Learning(ctx.engine);
  const r=learning.lesson(i.id,{...lesson,done});assert.equal(r.finished,true);assert.match(r.tellTheUser,/bstack-all review/);
  assert.deepEqual(learning.lessons(),[],'nothing is kept before the person says so');assert.deepEqual(learning.retrieve('restyle the card'),[]);
  const io=person('y');assert.equal((await reviewSuggestions(learning,io)).kept,1);
  assert.match(io.shown,/npm test: 4 passed/);assert(!io.shown.includes('Suggested change'));assert(!io.shown.includes(finishedAlready));
  assert.equal(learning.lessons().length,1);assert.equal(learning.retrieve('restyle the card').length,1);
});

test('unfinished work needs a next step, and its result can be reported later',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler on the card','s'),learning=new Learning(ctx.engine);
  assert.throws(()=>learning.lesson(i.id,lesson),/nextAction/);
  const r=learning.lesson(i.id,{...lesson,nextAction:'Put the handler back'});
  const io=Object.assign(person('y'),{copy:text=>{io.copied=text;return true;}});await reviewSuggestions(learning,io);
  assert.match(io.shown,/Copied\. Paste this to your agent/);assert.match(io.copied,new RegExp(r.id));
  assert.match(learning.report(r.id,done).tellTheUser,/review/);
  assert.equal((await reviewSuggestions(learning,person('y'))).kept,1);
  assert.throws(()=>learning.report(r.id,done),/already closed/);
});

test('a lesson is saved whole or not at all, and never with a secret in it',t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler on the card','s'),learning=new Learning(ctx.engine);
  assert.throws(()=>learning.lesson(i.id,{...lesson,done:{...done,evidence:'\u0000 '}}));
  assert.throws(()=>learning.lesson(i.id,{...lesson,failure:'Used key ghp_'+'a1B2'.repeat(9),nextAction:'x'}));
  assert.deepEqual(learning.open(),[]);assert.equal(ctx.store.all('SELECT id FROM recommendations').length,0);
});

test('reminders come back for the same thing and stay quiet otherwise',async t=>{
  const ctx=temp(t),{learning}=await kept(ctx);
  for(const p of ['Restyle the product card and make its corners round','Add keyboard support to the details panel when a card is clicked','the click handlers need to be debounced'])assert.equal(learning.retrieve(p).length,1,p);
  for(const p of ['Update the README with install steps','Why is the build failing on Linux?','Rename the repository and fix the kind of scope we use','fix the login page so that it opens faster','write a test for the tax calculator','thanks, now commit that','','the and for with'])assert.equal(learning.retrieve(p).length,0,p);
  assert(relevance('修改卡片的颜色','点击卡片没有反应','')>0,'Chinese has no spaces between words');assert.equal(relevance('更新说明文件','点击卡片没有反应',''),0);
  assert.deepEqual([...words('clicks clicked clicking')],['click']);
});

test('a reminder arrives with the prompt it is about, even while other work is waiting',async t=>{
  const ctx=temp(t);await kept(ctx);incident(ctx,'You forgot the tax rate on the invoice','other');
  assert.match(prompt(ctx,'new','Restyle the card'),/click handler/);
  assert(!prompt(ctx,'new','Restyle the card again').includes('Reviewed engineering lesson'),'once per session');
});

test('forget shows the lesson, asks, and stops the reminder',async t=>{
  const ctx=temp(t),{learning}=await kept(ctx);
  let io=person('');await forget(learning,'1',io);assert.match(io.shown,/click handler/);assert.equal(learning.lessons().length,1);
  io=person('y');await forget(learning,'1',io);assert.equal(learning.lessons().length,0);assert.deepEqual(learning.retrieve('restyle the card'),[]);
  await assert.rejects(forget(learning,'1',person('y')),/No such lesson/);await assert.rejects(forget(learning,'1'),/real terminal/);
});

test('the person can drop something that was never a correction',async t=>{
  const ctx=temp(t);incident(ctx,'You forgot nothing, great work','s');const learning=new Learning(ctx.engine);
  assert.equal(learning.unread().length,1);
  const quiet=person('');await reviewSuggestions(learning,quiet);assert.equal(learning.unread().length,1,'Enter leaves it');
  assert.equal((await reviewSuggestions(learning,person('n'))).dismissed,1);assert.equal(learning.unread().length,0);
});

test('the commands work from a pipe, as an agent uses them',t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler on the card','s'),file=join(ctx.base,'lesson.json');ctx.store.close();
  const run=(args,input)=>spawnSync(process.execPath,['--disable-warning=ExperimentalWarning',cliPath,'all',...args,'--repo',ctx.root,'--data',ctx.home,'--json'],{encoding:'utf8',input});
  writeFileSync(file,JSON.stringify({...lesson,nextAction:'Put it back'}));
  const r=JSON.parse(run(['lesson',i.id,'--input',file]).stdout);assert.match(r.id,/^rec_/);
  assert.match(JSON.parse(run(['report',r.id,'--input','-'],JSON.stringify(done)).stdout).tellTheUser,/review/);
  assert.deepEqual(JSON.parse(run(['lessons']).stdout),{lessons:[],nextOffset:null});
  const refused=run(['forget','1']);assert.notEqual(refused.status,0);assert.match(refused.stderr,/real terminal/);
});

test('the lessons list reads as sentences',()=>{
  assert.match(render({command:'lessons',value:[]}),/No lessons kept yet/);
  const text=render({command:'lessons',value:[{failure:'It broke',prevention:'A test',kept:'2026-12-27T04:00:00.000Z'}]});
  assert.match(text,/1\. It broke/);assert.match(text,/27 December 2026/);assert.match(text,/forget NUMBER/);
});
