// `setup` and the question a new project gets. Real settings are never touched: every run
// gets its own folders for Claude Code, Codex and ALL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliPath, hookPath, hosts, temp } from './helpers.mjs';
import { setup } from '../dist/offer.js';

function world(t) {
  const ctx=temp(t),claude=join(ctx.base,'claude'),codex=join(ctx.base,'codex'),data=join(ctx.base,'data');mkdirSync(claude);mkdirSync(codex);mkdirSync(data,{mode:0o700});
  // The test projects are in the temporary folder, where ALL stays quiet, so say it is elsewhere.
  const {CI,CLAUDE_CODE_ENTRYPOINT,...rest}=process.env,env={...rest,CLAUDE_CONFIG_DIR:claude,CODEX_HOME:codex,TMPDIR:join(ctx.base,'tmp')};
  const run=(cwd,...args)=>execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',cliPath,'all',...args,'--data',data],{cwd,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const start=(cwd=ctx.root,extra={},more={})=>{
    const out=execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',hookPath,'--offer','--agent','claude-code','--data',data],{cwd,env:{...env,...more},encoding:'utf8',input:JSON.stringify({hook_event_name:'SessionStart',source:'startup',session_id:'s',cwd,...extra})});
    return out?JSON.parse(out).hookSpecificOutput.additionalContext:null;
  };
  const withEnv=fn=>{const old={c:process.env.CLAUDE_CONFIG_DIR,x:process.env.CODEX_HOME};process.env.CLAUDE_CONFIG_DIR=claude;process.env.CODEX_HOME=codex;
    try{return fn();}finally{for(const [k,v] of [['CLAUDE_CONFIG_DIR',old.c],['CODEX_HOME',old.x]])if(v===undefined)delete process.env[k];else process.env[k]=v;}};
  return {...ctx,claude,codex,data,env,run,start,withEnv};
}

test('a new project is offered ALL, at most twice when nobody answers',t=>{
  const w=world(t),first=w.start();
  assert.match(first,/Want me to set up ALL here/);assert(first.includes(realpathSync(w.root)));assert(first.length<2000);
  assert(w.start());assert.equal(w.start(),null);
});
test('the commands in the offer work as they are given: no stops it, yes sets it up',t=>{
  const w=world(t),text=w.start(),command=name=>text.split('\n').find(line=>line.includes(`'all' '${name}'`)).replace(/^[^']*/,'');
  const sh=line=>execFileSync('/bin/sh',['-c',line],{env:w.env,encoding:'utf8'});
  sh(command('skip'));assert.equal(w.start(),null);
  // Setting it up later still works, and disconnecting counts as a no.
  sh(`${command('init')} --agents manual`);assert.equal(w.start(),null);
  w.run(w.root,'uninstall');assert.equal(w.start(),null);
});
test('after a yes, the agent is given the next step to pass on',t=>{
  const w=world(t),bin=join(w.base,'bin');mkdirSync(bin);
  for(const [name,version] of [['claude','2.1.353'],['codex','0.163.0']])writeFileSync(join(bin,name),`#!/bin/sh\necho ${version}\n`,{mode:0o755});
  w.env.PATH=`${bin}:${process.env.PATH}`;const result=JSON.parse(w.run(w.root,'init','--json'));
  assert.match(result.tellTheUser,/Restart this session.*\/hooks/);assert.equal(result.offerElsewhere,undefined);
});
test('ALL stays quiet where a question would be noise',t=>{
  const w=world(t);
  assert.equal(w.start(w.base),null,'not a project');
  assert.equal(w.start(w.root,{source:'resume'}),null);assert.equal(w.start(w.root,{source:'compact'}),null);
  assert.equal(w.start(w.root,{},{CLAUDE_CODE_ENTRYPOINT:'sdk-cli'}),null,'scripted run');assert.equal(w.start(w.root,{},{CI:'true'}),null);
  assert.equal(w.start(w.root,{agent_id:'a1'}),null,'an agent started by an agent');
  assert.equal(w.start(w.root,{},{HOME:realpathSync(w.root)}),null,'home folder kept in Git');
  assert.equal(w.start(w.root,{},{TMPDIR:w.base}),null,'temporary folder');
  const tree=join(w.base,'tree');mkdirSync(tree);writeFileSync(join(tree,'.git'),'gitdir: elsewhere\n');assert.equal(w.start(tree),null,'worktree');
  assert(!existsSync(join(w.data,'offers')),'a quiet run remembers nothing');
  const inner=join(w.root,'src');mkdirSync(inner);assert(w.start(inner),'a folder inside a project counts as the project');
  assert.deepEqual(readdirSync(w.root).sort(),['.git','src'],'nothing is written to the project');
});
test('setup keeps other hooks, a linked settings file and its permissions, and off puts it back',t=>{
  const w=world(t),real=join(w.base,'dotfiles.json'),link=join(w.claude,'settings.json');
  const original=JSON.stringify({model:'opus',hooks:{SessionStart:[{matcher:'startup',hooks:[{type:'command',command:'echo mine'}]}]}},null,2)+'\n';
  writeFileSync(real,original);chmodSync(real,0o644);symlinkSync(real,link);
  w.withEnv(()=>{
    assert.equal(setup(w.data,false,true,undefined,hosts).files.length,2);assert.equal(readFileSync(real,'utf8'),original,'dry run');
    setup(w.data,false,false,undefined,hosts);const once=readFileSync(real,'utf8'),parsed=JSON.parse(once);
    assert.equal(parsed.model,'opus');assert.equal(parsed.hooks.SessionStart.length,2);assert.equal(parsed.hooks.SessionStart[0].hooks[0].command,'echo mine');
    assert(lstatSync(link).isSymbolicLink());assert.equal(statSync(real).mode&0o777,0o644);
    assert(JSON.parse(readFileSync(join(w.codex,'hooks.json'),'utf8')).hooks.SessionStart);
    assert.deepEqual(setup(w.data,false,false,undefined,hosts).files,[]);assert.equal(readFileSync(real,'utf8'),once,'twice is the same as once');
    setup(w.data,true);assert.equal(readFileSync(real,'utf8'),original);assert.equal(readFileSync(join(w.codex,'hooks.json'),'utf8'),'{}\n');
    assert.deepEqual(setup(w.data,true).files,[]);
  });
});
test('the hook setup writes runs as written, and does nothing once ALL is gone',t=>{
  const w=world(t);w.withEnv(()=>setup(w.data,false,false,['claude-code'],hosts));
  const command=JSON.parse(readFileSync(join(w.claude,'settings.json'),'utf8')).hooks.SessionStart[0].hooks[0].command;
  const sh=line=>execFileSync('/bin/sh',['-c',line],{env:w.env,encoding:'utf8',input:JSON.stringify({hook_event_name:'SessionStart',source:'startup',cwd:w.root})});
  assert.match(sh(command),/Want me to set up ALL here/);
  assert.equal(sh(command.replaceAll('/hook.js','/removed.js')),'');
});
test('setup leaves a settings file it cannot read alone, and works outside a project',t=>{
  const w=world(t),path=join(w.claude,'settings.json');writeFileSync(path,'{ broken');
  w.withEnv(()=>assert.throws(()=>setup(w.data,false,false,['claude-code','codex'],hosts),/not valid JSON/));
  assert.equal(readFileSync(path,'utf8'),'{ broken');assert(!existsSync(join(w.codex,'hooks.json')),'neither file is changed');
  writeFileSync(path,'{}');assert.match(w.run(w.base,'setup','--off'),/"on":\s*false/);
});
test('a folder that is only called .git does not make a project, and never hides the version',t=>{
  const w=world(t),odd=join(w.base,'documents'),inner=join(odd,'notes');mkdirSync(join(odd,'.git','cloned here'),{recursive:true});mkdirSync(inner);
  assert.equal(w.start(inner),null);assert.match(w.run(inner,'--version'),/^bstack ALL /);
  w.run(inner,'init','--agents','manual');assert.match(w.run(inner,'status','--json'),/notes/);
  // A real one that git cannot read must still stop ALL from guessing.
  const broken=join(w.base,'broken');mkdirSync(join(broken,'.git','objects'),{recursive:true});
  assert.throws(()=>w.run(broken,'init','--agents','manual'));assert.match(w.run(broken,'--version'),/^bstack ALL /);
});
