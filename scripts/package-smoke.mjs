import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const base=mkdtempSync(join(tmpdir(),'bstack-all-package-'));
const reportPath=process.argv[2]??'reports/package-smoke-020.json';
const version=JSON.parse(readFileSync('package.json','utf8')).version;
try {
  const [pack]=JSON.parse(execFileSync('npm',['pack','--ignore-scripts','--cache','/tmp/bstack-all-npm-cache','--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));const artifact=resolve(pack.filename);
  const prefix=join(base,'install');mkdirSync(prefix);
  execFileSync('npm',['install','--prefix',prefix,'--ignore-scripts','--no-audit','--no-fund','--cache','/tmp/bstack-all-npm-cache',...(process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?['--offline',process.env.BSTACK_ALL_SMOKE_ZOD_TGZ]:[]),artifact],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60000});
  const binary=join(prefix,'node_modules','.bin','bstack-all'),repo=join(base,'target project with spaces'),home=join(base,'private');mkdirSync(repo);mkdirSync(home,{mode:0o700});
  const cli=(args)=>JSON.parse(execFileSync(binary,[...args,'--repo',repo,'--data',home,'--json'],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe'],timeout:10000}));
  const installedVersion=cli(['--version']);if(installedVersion!==`bstack ALL ${version}`)throw new Error('Installed CLI version does not match package');
  const initial=cli(['init','--agents','claude-code,codex']);
  const config=JSON.parse(readFileSync(join(repo,'.codex/hooks.json'),'utf8'));const hook=config.hooks.UserPromptSubmit[0].hooks[0].command;
  if(!hook.includes(prefix))throw new Error('Installed hook points outside installed package');
  execFileSync('/bin/sh',['-c',hook],{input:JSON.stringify({session_id:'installed-package',cwd:repo,hook_event_name:'UserPromptSubmit',prompt:'I explicitly required clicking the card. You forgot the interaction'}),encoding:'utf8',stdio:['pipe','pipe','pipe']});
  const review=cli(['review']);if(review.items.length!==1)throw new Error('Installed package failed native-shaped hook capture');
  cli(['pause']);if(!cli(['status']).paused)throw new Error('Installed pause failed');cli(['resume']);
  const removed=cli(['uninstall']);if(!removed.safeguardsRetained)throw new Error('Installed uninstall failed');
  const report={dependencyProvisioning:process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?'Explicit offline local tarball of already installed pinned zod; registry access was unavailable':'registry/cache',date:new Date().toISOString(),artifact:pack.filename,version,installedVersion,sha256:createHash('sha256').update(readFileSync(artifact)).digest('hex'),bytes:pack.size,installed:true,binExecuted:true,initialisedHosts:initial.agents,controlledHookCapture:true,reviewCandidates:review.items.length,pauseResume:true,uninstalled:true,limitation:'Local tarball installation and native-shaped direct hook invocation; does not establish real host trust or VS Code dispatch'};
  mkdirSync('reports',{recursive:true});writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{rmSync(base,{recursive:true,force:true});}
