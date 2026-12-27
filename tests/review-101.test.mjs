// Faults found after 1.0.0.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {temp,cliPath} from './helpers.mjs';
import {execFileSync} from 'node:child_process';
import {Learning} from '../dist/learning.js';
test('a correction noted by hand keeps its words, however it is phrased, and can become a lesson',t=>{
  const ctx=temp(t);const learn=text=>JSON.parse(execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',cliPath,'all','learn','--text',text,'--repo',ctx.root,'--data',ctx.home,'--json'],{encoding:'utf8',cwd:resolve('.')}))[0].id;
  for(const text of ['Always use British spelling in page copy','I prefer small commits']) {
    const id=learn(text);
    assert.deepEqual(ctx.engine.evidence(id).map(e=>e.excerpt),[text]);
    const saved=new Learning(ctx.engine).lesson(id,{failure:'Not how the developer likes it',expectedBehaviour:text,preventionMechanism:text,uncertainty:'None noted',nextAction:'Follow it'});
    assert.match(saved.tellTheUser,/suggestion for you/);
  }
  const secret=ctx.engine.evidence(learn('Never print ghp_abcdefghijklmnopqrstuvwxyz0123456789 in the logs')).map(e=>e.excerpt).join();
  assert.match(secret,/Never print/);assert.doesNotMatch(secret,/ghp_abcdefghij/);
});
test('when a save fails, the error names the cause and not the clean-up',t=>{
  const ctx=temp(t);
  // A full or failing disk makes SQLite end the transaction by itself.
  assert.throws(()=>ctx.store.tx(()=>{ctx.store.db.exec('ROLLBACK');throw new Error('disk I/O error');}),/disk I\/O error/);
  assert.equal(ctx.store.tx(()=>'works again'),'works again');
});
