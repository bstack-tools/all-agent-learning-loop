import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {install} from '../dist/installer.js';
import {temp,hosts} from '../tests/helpers.mjs';
const ctx=temp(null);let child;
try {
  install(ctx.store,ctx.repo,['codex'],false,hosts);
  child=spawn('codex',['app-server','--stdio'],{cwd:ctx.root,stdio:['pipe','pipe','pipe']});
  let sequence=0;const pending=new Map();let stderr='';child.stderr.on('data',b=>{if(stderr.length<4096)stderr+=b.toString();});
  const lines=createInterface({input:child.stdout});lines.on('line',line=>{try{const msg=JSON.parse(line);if(pending.has(msg.id)){const p=pending.get(msg.id);clearTimeout(p.timer);pending.delete(msg.id);msg.error?p.reject(new Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}catch{}});
  async function rpc(method,params){return await new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Timeout: ${method}`));},12000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});}
  await rpc('initialize',{clientInfo:{name:'bstack_all_host_discovery',version:'0.1.0'},capabilities:{experimentalApi:true}});child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'initialized',params:{}})+'\n');
  const response=await rpc('hooks/list',{cwds:[ctx.repo.root]});
  // Only the controlled fixture configuration is safe to publish; never dump user hook definitions.
  const seen=[];
  function walk(value,path=[]){if(value&&typeof value==='object'){if(JSON.stringify(value).includes(ctx.repo.root)&&!Array.isArray(value)&&Object.values(value).some(v=>typeof v==='string'&&v.includes('dist/hook.js')))seen.push({keys:Object.keys(value),event:value.event??value.hookEventName??value.eventName??null,trust:value.trust??value.trustStatus??null,enabled:value.enabled??null,source:'controlled fixture',definitionRecognised:true});for(const [k,v]of Object.entries(value))if(v&&typeof v==='object')walk(v,[...path,k]);}}
  walk(response);
  const report={date:new Date().toISOString(),version:execFileSync('codex',['--version'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(),method:'Installed app-server initialize + hooks/list on a controlled project; no turn/model invocation, trust change, or approval bypass',responseTopLevelKeys:Object.keys(response??{}),matchedFixtureDefinitions:seen,limitation:'Hook listing is discovery evidence, not actual hook execution or VS Code dispatch. Project trust may prevent local discovery until explicitly trusted.'};
  mkdirSync('reports',{recursive:true});writeFileSync('reports/codex-host-discovery.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  for(const p of pending.values())clearTimeout(p.timer);lines.close();
}finally{child?.kill('SIGTERM');ctx.cleanup();}
