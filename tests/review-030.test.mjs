// Each test here is a fault found in the full review before 0.3.0.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cliPath,temp,incident} from './helpers.mjs';
import {capture} from '../dist/capture.js';
import {correctionSignal} from '../dist/adapters.js';
import {Learning} from '../dist/learning.js';
import {words} from '../dist/relevance.js';
import {reviewSuggestions} from '../dist/suggestions.js';

const lesson={failure:'The card was rebuilt without its click handler',expectedBehaviour:'Clicking a card opens the details panel',preventionMechanism:'A test that clicks a card',uncertainty:'Other cards were not checked'};
const done={summary:'Handler is back',evidence:'npm test: 4 passed',limitations:'None known',result:'improved'};
function person(...keys){const io={shown:'',write:t=>{io.shown+=t;},ask:async p=>{io.shown+=p;assert(keys.length,`unexpected question: ${p}`);return keys.shift();}};return io;}
const run=(ctx,args,input)=>spawnSync(process.execPath,['--disable-warning=ExperimentalWarning',cliPath,'all',...args,'--repo',ctx.root,'--data',ctx.home],{encoding:'utf8',input});
const hook=(ctx,name,extra={})=>capture(ctx.home,ctx.repo,'claude-code',{session_id:'s',cwd:ctx.root,hook_event_name:name,...extra}).output;
const fail=(ctx,n,command='npm test')=>hook(ctx,'PostToolUseFailure',{tool_use_id:`t${n}`,tool_name:'Bash',tool_input:{command},error:`Exit code 1: failure ${n}`});

test('every form of a word counts as the same word',()=>{
  for(const forms of ['page pages','image images','save saved saving saves','cache cached caches','user users','class classes','copy copies copied copying','drop dropped dropping','filter filters filtered filtering','setting settings','process processes processing','status statuses'])assert.equal(words(forms).size,1,forms);
  assert.equal(words('fixing running making tests changes used needed the and').size,0);
});

test('a correction that starts with "No" is noticed, and a polite no is not',()=>{
  for(const p of ['No, use the other endpoint','No! Put the button on the left','No, the header should stay'])assert.equal(correctionSignal(p),'correction',p);
  for(const p of ['No, thanks',"No, that's fine",'no problem','There are no, or few, tests'])assert.equal(correctionSignal(p),'none',p);
});

test('learn without a batch leaves out corrections that already have a lesson',t=>{
  const ctx=temp(t),learning=new Learning(ctx.engine);
  for(const n of [1,2,3])learning.lesson(incident(ctx,`You forgot part ${n} of the card`,`s${n}`).id,{...lesson,done});
  const fresh=incident(ctx,'You forgot the tax rate','s4');
  assert.deepEqual(JSON.parse(run(ctx,['learn','--json']).stdout).candidates.map(c=>c.id),[fresh.id]);
});

test('a dismissed correction is not asked about again when the turn ends',t=>{
  const ctx=temp(t);assert.match(JSON.stringify(hook(ctx,'UserPromptSubmit',{prompt:'You forgot nothing, great work'})),/learning batch/);
  const i=ctx.store.one('SELECT id FROM incidents');ctx.engine.move(i.id,'dismissed','Not a correction');
  assert.equal(hook(ctx,'Stop'),null);assert.equal(ctx.store.one('SELECT status FROM batches').status,'completed');
});

test('a new failure is noticed after an earlier one was dealt with',t=>{
  const ctx=temp(t);for(const n of [1,2,3])fail(ctx,n);
  ctx.engine.process();const [first]=ctx.store.all('SELECT * FROM incidents');assert(first);new Learning(ctx.engine).lesson(first.id,{...lesson,done});
  for(const n of [4,5])fail(ctx,n,'npm run lint');ctx.engine.process();assert.equal(ctx.store.all('SELECT id FROM incidents').length,1,'two more failures are not yet a pattern');
  fail(ctx,6,'npm run lint');ctx.engine.process();const all=ctx.store.all('SELECT * FROM incidents ORDER BY created_at');assert.equal(all.length,2);
  const seen=ctx.engine.evidence(all[1].id).map(e=>e.excerpt).join('\n');assert.match(seen,/failure 6/);assert.doesNotMatch(seen,/failure 1\b/);
});

test('saying a result is not fixed gives you the task again, and the old result is gone',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler','s'),learning=new Learning(ctx.engine),r=learning.lesson(i.id,{...lesson,done});
  let io=person('n');assert.equal((await reviewSuggestions(learning,io)).reopened,1);
  assert.match(io.shown,/Not kept\. Paste this to your agent/);assert.match(io.shown,/The earlier fix did not hold/);
  io=person('');await reviewSuggestions(learning,io);assert.match(io.shown,/\[y\] do it/);assert.doesNotMatch(io.shown,/Is it fixed/);
  const old=learning.inspect(r.id).outcomes[0];learning.reviewOutcome(old.id,old.digest,'x');learning.change(r.id,'review',r.digest??old.data.recommendationDigest,'x');
  assert.throws(()=>learning.change(r.id,'complete',old.data.recommendationDigest,'x'),/reviewed engineering evidence/,'a rejected result cannot complete a lesson');
  learning.report(r.id,{...done,summary:'Fixed properly this time'});
  io=person('y');assert.equal((await reviewSuggestions(learning,io)).kept,1);assert.match(io.shown,/Fixed properly this time/);
});

test('a kept lesson outlives the quotes behind it, but not a change to them',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler','s'),learning=new Learning(ctx.engine);learning.lesson(i.id,{...lesson,done});
  await reviewSuggestions(learning,person('y'));assert.equal(learning.retrieve('restyle the card').length,1);
  ctx.store.run("UPDATE evidence SET created_at='2000-01-01T00:00:00.000Z'");assert(ctx.engine.retention()>0);
  assert.equal(learning.retrieve('restyle the card').length,1,'still reminded after the quotes were erased');
  ctx.store.run("UPDATE evidence SET excerpt='changed'");assert.equal(learning.retrieve('restyle the card').length,0);
});

test('a yes that cannot be saved leaves the result to review again',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler','s'),learning=new Learning(ctx.engine),r=learning.lesson(i.id,{...lesson,nextAction:'Put it back'});
  ctx.store.run("UPDATE evidence SET created_at='2000-01-01T00:00:00.000Z'");ctx.engine.retention();learning.report(r.id,done);
  const io=person('y');assert.equal((await reviewSuggestions(learning,io)).kept,0);assert.match(io.shown,/Could not save that/);
  assert.equal(learning.inspect(r.id).outcomes[0].reviewed,false);
});

test('a reopened correction can be dropped without ending the review',async t=>{
  const ctx=temp(t),i=incident(ctx,'You forgot the click handler','s'),learning=new Learning(ctx.engine);
  ctx.store.run("UPDATE incidents SET status='reopened' WHERE id=?",i.id);incident(ctx,'You forgot the tax','other');
  assert.equal((await reviewSuggestions(learning,person('n','n'))).dismissed,2);
});
