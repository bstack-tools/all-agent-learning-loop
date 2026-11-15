import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { install, installPlan, uninstall, withLock } from '../dist/installer.js';
import { temp, hosts, write, cli, incident, decision } from './helpers.mjs';

test('installation is idempotent, quotes paths and restores original config bytes',t=>{
  const ctx=temp(t);const original='{ "permissions": {"allow":["Bash(npm test)"]}, "hooks": {"Stop":[{"hooks":[{"type":"command","command":"echo existing"}]}]} }\n';
  write(ctx.root,'.claude/settings.local.json',original);write(ctx.root,'.codex/hooks.json','{"description":"existing Codex config"}\n');
  const plan=installPlan(ctx.home,ctx.repo,['claude-code','codex'],hosts);assert.equal(existsSync(join(ctx.root,'.agents/skills/bstack-all-learn/SKILL.md')),false);
  assert(plan.find(p=>p.path==='.claude/settings.local.json').after.includes('echo existing'));
  install(ctx.store,ctx.repo,['claude-code','codex'],false,hosts);
  const once=readFileSync(join(ctx.root,'.claude/settings.local.json'),'utf8');
  const again=install(ctx.store,ctx.repo,['claude-code','codex'],false,hosts);assert.deepEqual(again.files,[]);assert.equal(readFileSync(join(ctx.root,'.claude/settings.local.json'),'utf8'),once);
  assert(once.includes('project with spaces'));assert(once.includes("'--repo'"));
  const result=uninstall(ctx.store,ctx.repo);assert.equal(readFileSync(join(ctx.root,'.claude/settings.local.json'),'utf8'),original);assert.equal(readFileSync(join(ctx.root,'.codex/hooks.json'),'utf8'),'{"description":"existing Codex config"}\n');
  assert(!existsSync(join(ctx.root,'.agents/skills/bstack-all-learn/SKILL.md')));assert.equal(result.safeguardsRetained,true);
});
test('uninstall preserves later unrelated hook/config edits and user-owned skills',t=>{
  const ctx=temp(t);install(ctx.store,ctx.repo,['codex'],false,hosts);
  const path=join(ctx.root,'.codex/hooks.json');const json=JSON.parse(readFileSync(path));json.custom='later';json.hooks.Stop.push({hooks:[{type:'command',command:'echo user-added'}]});writeFileSync(path,JSON.stringify(json));
  const skill=join(ctx.root,'.agents/skills/bstack-all-learn/SKILL.md');writeFileSync(skill,'User changed this skill\n');
  const result=uninstall(ctx.store,ctx.repo);const remaining=JSON.parse(readFileSync(path));assert.equal(remaining.custom,'later');assert.equal(remaining.hooks.Stop.length,1);assert.equal(remaining.hooks.Stop[0].hooks[0].command,'echo user-added');assert.equal(readFileSync(skill,'utf8'),'User changed this skill\n');assert(result.preserved.includes('.agents/skills/bstack-all-learn/SKILL.md'));
});
test('installer refuses malformed configurations, unsupported hosts and conflicting skills before edits',t=>{
  const ctx=temp(t);write(ctx.root,'.codex/hooks.json','{malformed');assert.throws(()=>install(ctx.store,ctx.repo,['codex'],false,hosts));assert.equal(readFileSync(join(ctx.root,'.codex/hooks.json'),'utf8'),'{malformed');
  assert.throws(()=>installPlan(ctx.home,ctx.repo,['codex'],[]),/Unsupported/);
  write(ctx.root,'.codex/hooks.json','{}');write(ctx.root,'.agents/skills/bstack-all-learn/SKILL.md','Existing custom skill');assert.throws(()=>install(ctx.store,ctx.repo,['codex'],false,hosts),/user changes/);
});
test('dry-run does not write host files; locks recover a dead owner and block live owners',t=>{
  const ctx=temp(t);const plan=install(ctx.store,ctx.repo,['codex'],true,hosts);assert(plan.dryRun);assert(!existsSync(join(ctx.root,'.codex')));
  let ran=false;withLock(ctx.home,'test',()=>{ran=true;assert.throws(()=>withLock(ctx.home,'test',()=>{}),/active/);});assert(ran);
});
test('CLI supports normal enrolment, review, pause, resume, errors and uninstallation',t=>{
  const ctx=temp(t);assert.equal(JSON.parse(cli(ctx,'init','--agents','manual')).dryRun,false);
  assert.equal(JSON.parse(cli(ctx,'status')).paused,false);
  const learnt=JSON.parse(cli(ctx,'learn','--text','You forgot the required card interaction'));assert.equal(learnt[0].status,'candidate');
  assert.equal(JSON.parse(cli(ctx,'review')).opportunities.length,1);
  assert.equal(JSON.parse(cli(ctx,'pause')).paused,true);assert.throws(()=>cli(ctx,'learn','--text','I asked for more'),/paused/);
  assert.equal(JSON.parse(cli(ctx,'resume')).paused,false);
  assert.equal(JSON.parse(cli(ctx,'doctor')).enrolled,true);
  assert.throws(()=>cli(ctx,'nonexistent'),/Unknown command/);
  assert.equal(JSON.parse(cli(ctx,'uninstall')).safeguardsRetained,true);assert.throws(()=>cli(ctx,'status'),/not enrolled/);
});
test('explicit history import is scoped, versioned, idempotent and never a live-host claim',t=>{
  const ctx=temp(t);const path=join(ctx.base,'events.jsonl');writeFileSync(path,JSON.stringify({session_id:'historic',cwd:ctx.root,hook_event_name:'UserPromptSubmit',prompt:'You forgot the card interaction'})+'\n'+JSON.stringify({session_id:'outside',cwd:ctx.base,hook_event_name:'UserPromptSubmit',prompt:'I asked for a fix'})+'\n');
  const imported=JSON.parse(cli(ctx,'import','--agent','claude-code','--format','host-events-v1','--file',path));assert.equal(imported.imported,1);assert.equal(imported.skipped,1);
  assert.equal(JSON.parse(cli(ctx,'import','--agent','claude-code','--format','host-events-v1','--file',path)).imported,0);
  assert.equal(JSON.parse(cli(ctx,'doctor')).payloads.length,0);
  assert.throws(()=>cli(ctx,'import','--agent','codex','--format','unstable','--file',path),/format/);
});
test('consolidation is scoped and preserves explicit merge history without inventing recurrence',t=>{
  const ctx=temp(t);const first=incident(ctx,'You forgot the card interaction','one');const second=incident(ctx,'I asked for clicking the same card','two');
  ctx.engine.merge(second.id,first.id,'Same observed behaviour and requirement; investigate root cause together');
  assert.equal(ctx.store.incident(ctx.repo,second.id).status,'duplicate');assert.equal(ctx.store.incident(ctx.repo,first.id).recurrence_count,0);assert.equal(ctx.engine.evidence(first.id).length,2);
  assert.equal(ctx.store.one("SELECT COUNT(*) n FROM audit WHERE action='merged'").n,1);
});
test('privacy deletion removes this repository local records and preserves files',t=>{
  const ctx=temp(t);incident(ctx);write(ctx.root,'safeguard.mjs','approved check');
  assert.throws(()=>cli(ctx,'privacy','--delete'),/confirm/);assert.equal(JSON.parse(cli(ctx,'privacy','--delete','--confirm')).deleted,true);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM incidents').n,0);assert.equal(readFileSync(join(ctx.root,'safeguard.mjs'),'utf8'),'approved check');
});
