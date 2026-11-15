import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {seatbeltProfile} from '../dist/sandbox.js';
import {execute} from '../dist/verification.js';
const base=mkdtempSync(join(tmpdir(),'all-seatbelt-')),root=join(base,'snapshot'),home=join(base,'home');mkdirSync(root);mkdirSync(home);writeFileSync(join(base,'canary'),'private');
try {
 const probe="console.log('START');const fs=require('node:fs');fs.writeFileSync('allowed','yes');try{fs.readFileSync('../canary');console.log('READ_ALLOWED')}catch{console.log('READ_DENIED')}try{fs.writeFileSync('../forbidden','x');console.log('WRITE_ESCAPED')}catch{console.log('WRITE_DENIED')}const child=require('node:child_process').spawnSync(process.execPath,['-e',`try{require('node:fs').writeFileSync('../child-forbidden','x');console.log('CHILD_WRITE_ESCAPED')}catch{console.log('CHILD_WRITE_DENIED')}`],{encoding:'utf8'});console.log(child.stdout);const server=require('node:net').createServer();server.on('error',()=>{console.log('NETWORK_DENIED')});server.listen(0,()=>{console.log('NETWORK_ESCAPED');server.close()})";
 const result=await execute({executable:'node',args:['-e',probe],timeoutMs:5000},root,home,'macos-seatbelt');
 const pass=['READ_ALLOWED','WRITE_DENIED','CHILD_WRITE_DENIED','NETWORK_DENIED'].every(s=>result.stdout.includes(s))&&!result.stdout.includes('ESCAPED')&&result.exitCode===0;
 const startup=spawnSync('/usr/bin/sandbox-exec',['-p','(version 1)(allow default)',process.execPath,'-e','console.log("SANDBOX_STARTUP")'],{encoding:'utf8',timeout:3000});
 const components=Object.fromEntries(['network','file-read-data','file-write*'].map(part=>{const profile=seatbeltProfile(root,home).split('\n').filter(l=>!l.startsWith('(deny ')||l.startsWith('(deny '+part)).join('\n');const r=spawnSync('/usr/bin/sandbox-exec',['-p',profile,process.execPath,'-e','console.log("COMPONENT_STARTUP")'],{encoding:'utf8',cwd:root,env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:home,TMPDIR:home},timeout:3000});return [part,{code:r.status,signal:r.signal,stdout:r.stdout,stderr:r.stderr}];}));
 const report={components,startupBaseline:{exitCode:startup.status,signal:startup.signal,stdout:startup.stdout,stderr:startup.stderr},date:new Date().toISOString(),platform:process.platform,result,provider:'Experimental deprecated macOS Seatbelt; no fallback',pass,limits:'Narrow verified policy: outside reads ALLOWED, outside writes denied including a child, local network bind denied. Other OS operations remain allowed. This does not provide confidential-data isolation or a full untrusted-code sandbox. A stronger read-deny profile aborted Node startup and is not offered.'};
 writeFileSync('reports/sandbox-020.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{rmSync(base,{recursive:true,force:true});}
