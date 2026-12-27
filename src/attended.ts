import { closeSync, openSync, readSync } from 'node:fs';
// Whether a person typed this. Hosts do not say so directly, so use what they do tell a hook.
/** Codex names who started a session in the first line of its record. */
function codexSource(path:unknown):unknown {
  if(typeof path!=='string')return undefined;
  let fd:number|undefined;
  try {
    fd=openSync(path,'r');const buffer=Buffer.alloc(524288),text=buffer.toString('utf8',0,readSync(fd,buffer,0,buffer.length,0)),end=text.indexOf('\n');
    const first=JSON.parse(end<0?text:text.slice(0,end)) as {type?:unknown;payload?:{source?:unknown}};
    return first.type==='session_meta'?first.payload?.source:undefined;
  } catch{return undefined;} finally{if(fd!==undefined)closeSync(fd);}
}
/** `no` for scripts and for agents started by an agent, `unknown` when the host gives no sign. */
export function attended(agent:string,payload:unknown,env:NodeJS.ProcessEnv=process.env):'yes'|'no'|'unknown' {
  const p=(payload??{}) as {agent_id?:unknown;transcript_path?:unknown};
  if(p.agent_id!==undefined&&p.agent_id!==null)return 'no';
  if(agent!=='codex')return env.CLAUDE_CODE_ENTRYPOINT?.startsWith('sdk')?'no':'yes';
  const source=codexSource(p.transcript_path);
  return source===undefined?'unknown':source==='cli'||source==='vscode'?'yes':'no';
}
