import {spawn,execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {install} from '../dist/installer.js';
import {temp,hosts} from '../tests/helpers.mjs';
const ctx=temp(null);let child;
try {
  install(ctx.store,ctx.repo,['claude-code'],false,hosts);
  const started=Date.now();
  const result=await new Promise((resolve,reject)=>{
    child=spawn('claude',['-p','Reply exactly ALL_HOST_SMOKE. Do not use any tools.','--setting-sources','local','--strict-mcp-config','--no-session-persistence','--tools','','--output-format','json'],{cwd:ctx.root,stdio:['ignore','pipe','pipe']});let out='',err='';
    const timeout=setTimeout(()=>{child.kill('SIGTERM');resolve({exitCode:null,timedOut:true,responseMarkerSeen:out.includes('ALL_HOST_SMOKE'),errorClass:'host timeout'});},45000);
    child.stdout.on('data',b=>{if(out.length<65536)out+=b.toString();});child.stderr.on('data',b=>{if(err.length<65536)err+=b.toString();});
    child.on('error',reject);child.on('close',code=>{clearTimeout(timeout);resolve({exitCode:code,timedOut:false,responseMarkerSeen:out.includes('ALL_HOST_SMOKE'),errorClass:code===0?null:/login|auth|api key|not logged/i.test(out+err)?'authentication unavailable':/permission|EPERM|sandbox/i.test(out+err)?'execution permission failure':'host execution failed; private raw logs not exported'});});
  });
  const events=ctx.store.all("SELECT json_extract(data,'$.hostEvent') event,COUNT(*) count FROM observations WHERE repo_id=? AND json_extract(data,'$.agent')='claude-code' GROUP BY event",ctx.repo.id);
  const report={date:new Date().toISOString(),version:execFileSync('claude',['--version'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(),method:'Actual installed Claude -p in a temporary enrolled repository with local-only settings, no tools/MCP/session persistence; normal host permissions retained. This one harmless prompt may consume existing subscription allowance.',...result,events,durationMs:Date.now()-started,limitation:'CLI smoke only. This does not exercise semantic learning, tool events, Stop continuation, or the actual VS Code extension.'};
  mkdirSync('reports',{recursive:true});writeFileSync('reports/claude-host-smoke.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{child?.kill('SIGTERM');ctx.cleanup();}
