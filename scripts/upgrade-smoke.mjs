import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import{join,resolve}from'node:path';import{execFileSync}from'node:child_process';
const base=mkdtempSync(join(tmpdir(),'all-upgrade-'));const prefix=join(base,'install'),root=join(base,'repo'),home=join(base,'private');mkdirSync(prefix);mkdirSync(root);mkdirSync(home,{mode:0o700});
const install=artifact=>execFileSync('npm',['install','--prefix',prefix,'--ignore-scripts','--no-audit','--no-fund','--cache','/tmp/bstack-all-npm-cache',...(process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?['--offline',process.env.BSTACK_ALL_SMOKE_ZOD_TGZ]:[]),artifact],{stdio:['ignore','pipe','pipe'],timeout:60000});
const path=join(prefix,'node_modules','.bin');
const version=JSON.parse(readFileSync('package.json','utf8')).version;
const reportPath=process.argv[2]??'reports/upgrade-020.json';
function command(binary,args){return JSON.parse(execFileSync(join(path,binary),[...args,'--repo',root,'--data',home,'--json'],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe'],timeout:10000}));}
try {
 install(resolve('bstack-all-0.1.0.tgz'));command('bstack',['all','init','--agents','codex']);command('bstack',['all','pause']);
 const config=join(root,'.codex/hooks.json'),json=JSON.parse(readFileSync(config));json.customUserSetting='preserve across upgrade';writeFileSync(config,JSON.stringify(json));
 install(resolve(`bstack-all-${version}.tgz`));const oldBinRemoved=!existsSync(join(path,'bstack'));command('bstack-all',['init','--agents','codex']);
 const preservedPause=command('bstack-all',['status']).paused;command('bstack-all',['resume']);
 const healthy=command('bstack-all',['doctor']);
 command('bstack-all',['namespace','install','--bin-dir',path]);const namespaceWorks=!!command('bstack',['all','status']);
 command('bstack-all',['uninstall']);const customPreserved=JSON.parse(readFileSync(config)).customUserSetting==='preserve across upgrade';
 execFileSync('npm',['uninstall','--prefix',prefix,'--ignore-scripts','--no-audit','--no-fund','--cache','/tmp/bstack-all-npm-cache','@bstack/all'],{stdio:['ignore','pipe','pipe'],timeout:30000});
 const dispatcherRemains=existsSync(join(path,'bstack'));
 if(!preservedPause||!customPreserved||!namespaceWorks||!dispatcherRemains)throw new Error('Upgrade preservation failed');
 const report={dependencyProvisioning:process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?'Explicit offline local tarball of already installed pinned zod; registry access was unavailable':'registry/cache',date:new Date().toISOString(),from:'0.1.0 actual tarball',to:`${version} actual tarball`,preservedPause,customPreserved,oldOwnedNpmBinRemoved:oldBinRemoved,uniqueBinInstalled:true,namespaceWorks,dispatcherRemainsAfterProductRemoval:dispatcherRemains,database:healthy.database};writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{rmSync(base,{recursive:true,force:true});}
