import { z } from 'zod';
import { hash, Observation, type Agent } from './domain.js';
import type { Repository } from './repository.js';
import { inside, redact, shellQuote } from './security.js';
import { realpathSync } from 'node:fs';
const Payload=z.object({
  session_id:z.string().min(1).max(300), cwd:z.string().min(1).max(4096), hook_event_name:z.string().min(1).max(100),
  turn_id:z.string().max(300).optional(), tool_use_id:z.string().max(300).optional(), prompt:z.string().max(262144).optional(),
  tool_name:z.string().max(100).optional(), tool_input:z.unknown().optional(), tool_response:z.unknown().optional(),
  error:z.string().max(262144).optional(), stop_hook_active:z.boolean().optional(), agent_version:z.string().max(100).optional(),
  is_interrupt:z.boolean().optional()
}).passthrough();
export const supportedEvents:Record<Exclude<Agent,'manual'>,readonly string[]>={
  'claude-code':['SessionStart','UserPromptSubmit','PostToolUse','PostToolUseFailure','Stop','SessionEnd','PreCompact','SubagentStop'],
  codex:['SessionStart','UserPromptSubmit','PostToolUse','Stop','SessionEnd','PreCompact','PostCompact','SubagentStop']
};
const eventMap:Record<string,Observation['type']>={SessionStart:'session-start',UserPromptSubmit:'prompt',PostToolUse:'tool-result',PostToolUseFailure:'tool-failure',Stop:'turn-end',SessionEnd:'session-end',PreCompact:'compact',PostCompact:'compact',SubagentStop:'subagent'};
export function correctionSignal(prompt:string):Observation['signal'] {
  if (/^(?:what (?:is|does)|explain|document the example|quote the message)\b/i.test(prompt))return 'none';
  if (/\b(?:example (?:phrase|message)|detect the phrase|quote the (?:text|message))\b/i.test(prompt)) return 'none';
  if (/\b(?:previous version (?:worked|was working)|worked (?:before|yesterday)|used to (?:work|open|respond))\b/i.test(prompt))return 'regression';
  if (/\b(?:this is still broken|nothing happens when i (?:click|tap)|why did you (?:remove|delete|change) that|this (?:isn't|is not) what i meant|still not working|you removed (?:the|required))\b/i.test(prompt))return 'correction';
  if (/\b(regression|regressed|broke (?:the |an? )?(?:existing|working)|used to work)\b/i.test(prompt)) return 'regression';
  if (/\b(i (?:asked|explicitly required|said)|you (?:forgot|missed|broke|ignored)|still (?:doesn't|does not|fails|broken)|doesn't (?:work|respond|click)|does not (?:work|respond|click)|not what i (?:asked|requested)|missing (?:the |required )?(?:click|interaction|behavio[u]?r))\b/i.test(prompt)) return 'correction';
  return 'none';
}
export function normalise(agent:Exclude<Agent,'manual'>,input:unknown,repo:Repository,timestamp=new Date().toISOString()):Observation {
  const p=Payload.parse(input);
  if (!supportedEvents[agent].includes(p.hook_event_name)) throw new Error(`Unsupported ${agent} event ${p.hook_event_name}`);
  const cwd=realpathSync(p.cwd);
  if (!inside(repo.root,cwd)) throw new Error('Hook cwd is outside enrolled worktree');
  const prompt=p.prompt??'';
  let signal:Observation['signal']='none'; let excerpt='';let capturedCommand:string|undefined,exitCode:number|null|undefined; let type=eventMap[p.hook_event_name]!;
  if (type==='prompt') {signal=correctionSignal(prompt);if(signal!=='none') excerpt=redact(prompt,2048);}
  if (type==='tool-result'||type==='tool-failure') {
    const toolInput=typeof p.tool_input==='object'&&p.tool_input!==null ? p.tool_input as Record<string,unknown>:{};
    let command=typeof toolInput.command==='string'? toolInput.command:'';
    for(const prefix of [`cd ${shellQuote(repo.root)} && `,`cd ${repo.root} && `,`cd ${JSON.stringify(repo.root)} && `])if(command.startsWith(prefix)){command=command.slice(prefix.length);break;}
    const response=typeof p.tool_response==='string'?p.tool_response:JSON.stringify(p.tool_response??{});
    const body=p.error??response;
    const result=typeof p.tool_response==='object'&&p.tool_response!==null?p.tool_response as Record<string,unknown>:{};
    const code=result.exit_code??result.exitCode;
    const matched=/\b(?:exit(?:ed with)? code|process exited with code)[: ]+(\d+)\b/i.exec(body);
    exitCode=typeof code==='number'?code:matched?Number(matched[1]):undefined;
    if(exitCode===undefined&&typeof result.stderr==='string'&&typeof result.stdout==='string'&&result.interrupted===false&&!p.error)exitCode=0;
    if(p.is_interrupt||result.interrupted===true||result.is_error===true)exitCode=null;
    if(/^(?:npm (?:test|run (?:test|verify|check)(?::[\w-]+)?)|node --test(?: [\w./*-]+)?)$/.test(command))capturedCommand=redact(command,1000);
    const failed=!p.is_interrupt&&(type==='tool-failure'||(typeof code==='number'&&code!==0)||/\b(?:exit(?:ed with)? code|process exited with code)[: ]+[1-9]\d*\b/i.test(body));
    if (failed) type='tool-failure';
    // ALL's own commands never feed its analysis loop. Do not save arbitrary shell output.
    if (failed && /\b(test|vitest|jest|pytest|tsc|lint|build|check|verify)\b/i.test(command) && !/\bbstack(?:\s+all|-all)\b|dist\/(?:cli|hook|standalone)\.js/.test(command)) {
      signal='verification-failure'; excerpt=redact(`${command.slice(0,500)}\n${body.slice(0,16000)}`,2048);
    }
  }
  const source=p.tool_use_id?`hook:${p.hook_event_name}:${p.tool_use_id}`:`hook:${p.hook_event_name}`;
  const fingerprint=hash(JSON.stringify([agent,repo.id,repo.worktree,p.session_id,p.turn_id??null,p.hook_event_name,p.tool_use_id??null,hash(redact(prompt||excerpt)),p.hook_event_name==='Stop'?p.stop_hook_active??false:null]));
  return Observation.parse({schemaVersion:1,adapterVersion:'2',id:`obs_${fingerprint.slice(0,32)}`,agent,agentVersion:p.agent_version??null,
    repoId:repo.id,worktree:repo.worktree,cwd,branch:repo.branch,session:p.session_id,turn:p.turn_id??null,timestamp,type,hostEvent:p.hook_event_name,
    fingerprint,excerpt,signal,source,...(capturedCommand?{command:capturedCommand}:{}),...(exitCode===undefined?{}:{exitCode}),sensitivity:'redacted-local',stopActive:p.stop_hook_active??false,tool:p.tool_name??null});
}
