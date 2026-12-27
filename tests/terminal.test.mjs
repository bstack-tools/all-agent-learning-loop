import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {render,safe,shortHelp,waiting} from '../dist/human.js';
import {reviewSentence,reviewSuggestions} from '../dist/suggestions.js';
import {Learning} from '../dist/learning.js';
import {Engine} from '../dist/engine.js';
import {repository} from '../dist/repository.js';
import {temp,incident,cli} from './helpers.mjs';

function suggestion(ctx,extra={},session='s') {
  const i=incident(ctx,'You forgot the click handler on the card',session),learning=new Learning(ctx.engine);
  const r=learning.recommend({incidentId:i.id,failure:'The card no longer opens',evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),expectedBehaviour:'A click opens it',scope:{kind:'repository',target:ctx.repo.id},rootCauseHypotheses:[],preventionMechanism:'A click test',rationale:'None covers it',uncertainty:'Keyboard use',maintenanceBurden:'One test',nextAction:'Put the handler back',...extra});
  return {i,r,learning};
}
/** Answer the prompts in order, and keep everything that was shown. */
function person(...keys){const io={shown:'',write:t=>{io.shown+=t;},ask:async p=>{io.shown+=p;assert(keys.length,`unexpected question: ${p}`);return keys.shift();}};return io;}
function report(ctx,{i,r,learning},result='improved') {
  const ev=ctx.engine.addEvidence(i.id,'review','card.test.mjs: 1 passed','file:result.txt');
  return learning.recordOutcome({recommendationId:r.id,summary:'Handler is back',evidenceIds:[ev],result,limitations:'No keyboard test'});
}

test('review: yes, then a confirmed result, keeps a lesson that a related prompt brings back',async t=>{
  const ctx=temp(t),s=suggestion(ctx);
  let io=person('y');assert.equal((await reviewSuggestions(s.learning,io)).accepted,1);
  assert.match(io.shown,/You forgot the click handler/);assert.match(io.shown,/I have read it and I want it done/);assert.match(io.shown,new RegExp(s.r.id));
  assert.equal(s.learning.row(s.r.id).resolution,'accepted');assert.deepEqual(s.learning.retrieve('restyle the card'),[]);
  report(ctx,s);io=person('y');assert.equal((await reviewSuggestions(s.learning,io)).kept,1);
  assert.match(io.shown,/card\.test\.mjs: 1 passed/);assert.match(io.shown,/ALL has not run this itself/);
  assert.equal(s.learning.row(s.r.id).resolution,'completed');assert.equal(s.learning.retrieve('restyle the card').length,1);
  assert.equal((await reviewSuggestions(s.learning,person())).kept,0,'nothing is asked twice');
});
test('review: no, later, skip and quit change only what they say',async t=>{
  const ctx=temp(t),a=suggestion(ctx,{},'a');
  await reviewSuggestions(a.learning,person(''));assert.equal(a.learning.row(a.r.id).resolution,'open');
  await reviewSuggestions(a.learning,person('q'));assert.equal(a.learning.row(a.r.id).resolution,'open');
  const io=person('what','l');await reviewSuggestions(a.learning,io);assert.match(io.shown,/Type one of/);assert.equal(a.learning.row(a.r.id).resolution,'deferred');
  assert.deepEqual(a.learning.open(),[],'put off until tomorrow');
  const b=suggestion(ctx,{},'b');await reviewSuggestions(b.learning,person('n'));assert.equal(b.learning.row(b.r.id).resolution,'dismissed');
});
test('review: a result that did not work cannot be kept as a lesson',async t=>{
  const ctx=temp(t),s=suggestion(ctx);await reviewSuggestions(s.learning,person('y'));report(ctx,s,'unsuccessful');
  const io=person('y','r');const done=await reviewSuggestions(s.learning,io);
  assert.match(io.shown,/not solved/);assert.equal(done.kept,0);assert.equal(done.reopened,1);assert.equal(s.learning.row(s.r.id).resolution,'open');
});
test('review: a suggestion that changes while it is on screen is not accepted',async t=>{
  const ctx=temp(t),s=suggestion(ctx);
  const io=person();io.ask=async()=>{s.learning.recommend({...JSON.parse(s.learning.row(s.r.id).data),nextAction:'Something else entirely'});return 'y';};
  assert.equal((await reviewSuggestions(s.learning,io)).accepted,0);assert.match(io.shown,/Could not save that/);assert.equal(s.learning.row(s.r.id).resolution,'open');
});
test('quoted text cannot send control codes to the terminal',t=>{
  assert.equal(safe('a\u001b[2Jb\u0007c\u202ed\r\ne\tf'),'a[2Jbcd\ne\tf');
  const ctx=temp(t);assert.throws(()=>suggestion(ctx,{failure:'Card \u001b]0;owned\u0007 closed'}),/terminal control/,'and it is never stored');
});
test('waiting separates what needs the person from what needs the agent',async t=>{
  const ctx=temp(t),s=suggestion(ctx);const view=()=>waiting({...s.learning.review(0,1),waitingOnAgent:s.learning.open().filter(r=>r.waitingOnAgent).length}).join('\n');
  assert.match(view(),/^1 suggestion for you to look at/);await reviewSuggestions(s.learning,person('y'));
  assert.match(view(),/^1 suggestion you said yes to/);assert.doesNotMatch(view(),/look at\./);
  report(ctx,s);assert.match(view(),/^1 suggestion for you to look at/);
  assert.deepEqual(waiting({}),['Nothing waiting.']);
});
test('agents and scripts still get JSON; help is a sentence unless JSON is asked for',t=>{
  const ctx=temp(t);const piped=(...args)=>execFileSync(process.execPath,[resolve('dist/standalone.js'),...args,'--repo',ctx.root,'--data',ctx.home],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.equal(JSON.parse(piped('status')).paused,false);assert.equal(JSON.parse(cli(ctx,'--help')),shortHelp);
  assert.equal(piped('--help'),shortHelp);assert.match(piped('help'),/bstack-all review/);
  const release=path=>JSON.parse(readFileSync(path,'utf8')).version;assert.equal(piped('--version'),`bstack ALL ${release('package.json')}\n`);assert.equal(release('extension/package.json'),release('package.json'));
  assert(JSON.stringify(shortHelp).length<1500,'help fits the smallest context budget');
});
test('the installed command prints no Node SQLite warning',t=>{
  const ctx=temp(t);
  const err=execFileSync('/bin/sh',['-c',`"$0" "$@" 2>&1 >/dev/null`,process.execPath,resolve('dist/standalone.js'),'status','--repo',ctx.root,'--data',ctx.home],{encoding:'utf8'});
  assert.equal(err,'');
});
test('init, doctor and unknown shapes read as sentences',()=>{
  const init=render({command:'init',value:{root:'/x/shop',agents:['claude-code','codex'],files:['.codex/hooks.json'],privateState:'/p',dryRun:false}});
  assert.match(init,/connected to Claude Code and Codex in shop/);assert.match(init,/\/hooks/);
  assert.doesNotMatch(render({command:'init',value:{root:'/x/shop',agents:['claude-code'],files:[],privateState:'/p',dryRun:false}}),/Codex/);
  const doctor=render({command:'doctor',value:{enrolled:false,hosts:[{agent:'codex',version:null}],payloads:[],installation:{files:[]}}});
  assert.match(doctor,/!!\s+ALL is not set up here/);assert.match(doctor,/Codex is not installed/);
  assert.equal(render({command:'metrics',value:{recurrenceRate:null,items:[],on:true}}),'recurrence rate: none\nitems: none\non: yes');
  assert.equal(reviewSentence({accepted:0,dismissed:0,later:0,kept:0,reopened:0,skipped:0}),'Nothing changed.');
});

test('the request to the agent fits the smallest limit with long paths, or leaves the correction waiting',t=>{
  for(const [folders,sent] of [[5,true],[40,false]]) {
    const ctx=temp(t),root=join(ctx.root,'nested-folder-name/'.repeat(folders));mkdirSync(root,{recursive:true});execFileSync('git',['init','-q',root]);
    const repo=repository(root),here={repo,store:ctx.store,engine:new Engine(ctx.store,repo)};ctx.store.enrol(repo);ctx.store.setConfig(repo,{...ctx.store.config(repo),contextChars:1500});
    incident(here,'You forgot the click handler');
    const batch=here.engine.claimBatch('agent');
    assert.equal(Boolean(batch),sent,`${repo.root.length} character path`);
    if(batch){assert(batch.context.length<=1500);assert.equal(batch.context.split(repo.root).length,2,'the path appears once');}
    assert.equal(ctx.store.all('SELECT id FROM batches').length,sent?1:0);
    assert.equal(ctx.store.all('SELECT candidate_id FROM work_claims').length,sent?1:0);
  }
});
