import { z } from 'zod';
import { hash, Observation, type Agent } from './domain.js';
import { assertSourceScope, type Repository } from './repository.js';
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
// How someone likes things done, said without anything being wrong: "I prefer…", "Always…", "Don't use…".
// These words are common in ordinary requests too, so most rules only look at how a sentence starts.
const makes='(?:use|add|put|create|write|make|include|import|install|name|call|wrap|mock|commit|push|merge|mention|say|explain|start|end|leave|keep|run|rewrite|rename|edit|touch|format|import|sort|deploy|ask|check|show|test)';
const wishes=[
  new RegExp(`^(?:always|never)\\s+(?!(?:mind|again|seen|been|had|heard|happen\\w*|(?!need|embed|feed|bring|string)\\w+(?:ing|ed))\\b)[a-z]+\\s+\\S`,'i'),
  /^i(?:'d| would)? (?:much |really )?prefer (?!(?:it|this|that|these|those|both|neither|option\b|the (?:first|second|third|last|other|old|new|former|latter|left|right|top|bottom)\b|\w+ for th(?:is|at)\b|#?\d|[a-z]\b(?! )))(?!.*\b(?:now|this time)$)/i,
  /^i (?:really )?like (?:to\b|my\b|it when\b|when\b|you to\b)/i,
  /^i (?:really )?(?:don't|do not) like (?:it when|when|how you)\b|^i hate (?:it when|when)\b/i,
  /^i(?:'ve| have)? (?:already )?told you\b/i,
  /^i (?:always|never) (?:use|want|write|like|commit|put|add|name|keep)\b/i,
  /^i (?:want|need|like) you to (?:always|never)\b|^you (?:should|must) (?:always|never)\b/i,
  new RegExp(`^(?:in this (?:project|repo|repository|codebase),? )?we (?:always|never) ${makes}\\b`,'i'),
  /\bfrom now on\b|^going forward\b|\bgoing forward,/i,
  new RegExp(`^(?:next time|in (?:the )?future),? (?:please )?(?:you (?:should|must)|always|never|don't|do not|${makes})\\b`,'i'),
  /^remember (?:that|,)? ?(?:i|we|this (?:project|repo)) (?!(?:had|saw|did|was|were|talked|discussed)\b)/i,
];
const forbids=new RegExp(`^(?:don't|do not|stop) (?:ever )?${makes}\\b|^stop (?!(?:work|runn|try|look|wait)ing\\b)(?:always )?[a-z]+ing\\s+\\S`,'i');
const onlyNow=/\b(?:yet|for now|right now|this time|this one|until|just|first|before i|i want to|let me)\b/i;
const standing=/\b(?:ever|again|any ?more|every time|in this (?:project|repo|repository|codebase))\b/i;
export function wish(prompt:string):boolean {
  const text=prompt.slice(0,8192).replace(/```[\s\S]*?(?:```|$)|"[^"\n]*"|“[^”\n]*”|`[^`\n]*`/g,'x').replace(/’/g,"'");
  const sentences=text.split(/(?<=[.!?;])\s+|\n+/).map(s=>s.trim().replace(/^(?:[-*]\s+|\d+[.)]\s+)/,'')).filter(Boolean);
  return sentences.some((sentence,index)=>{
    if(sentence.length>400||/\?["')]*$/.test(sentence))return false;
    const s=sentence.replace(/^(?:(?:and|but|also|so|ok|okay|yes|no|hey|well)\b,?\s+)*(?:please,?\s+)?/i,'').replace(/[.!;,]+$/,'');
    if(wishes.some(rule=>rule.test(s)))return true;
    // "Build a form. Don't use a library" limits one task. On its own, or marked as lasting, it is a habit.
    return forbids.test(s)&&!onlyNow.test(s)&&(index===0||standing.test(s));
  });
}
export function correctionSignal(prompt:string):Observation['signal'] {
  const signal=mistake(prompt);return signal==='none'&&wish(prompt)?'correction':signal;
}
function mistake(prompt:string):Observation['signal'] {
  // Exclusions apply only to requests containing no independent correction.
  const feedback=prompt.replace(/```[\s\S]*?```|"[^"\n]*"|“[^”\n]*”/g,'');
  if(/(?:你(?:漏掉|忘了|弄错)|请修复|仍然(?:错误|不工作)|还是不行|不应该|corrige|no funciona|ça ne marche|funktioniert nicht)/iu.test(feedback))return 'correction';
  // "No, use the other one" corrects something. "No, that's fine" and "No, thanks" do not.
  if(/^\s*no[,!.]\s+(?:use|put|make|keep|move|change|leave|do|don't|not|it (?:should|needs|must)|i (?:want|meant|need)|that(?:'s| is) (?:not|wrong)|the\b.*\b(?:should|must|needs))\b/i.test(feedback))return 'correction';
  if(/\b(?:that is wrong|please fix (?:it|this)|must (?:still |include |return )|backward compatib|should (?:still|have)|you changed|needs to (?:still|include)|expected .+ (?:but|instead))\b/i.test(feedback))return 'correction';
  if (/^(?:what (?:is|does)|document the example|quote the message)\b/i.test(prompt)&&! /\b(?:i asked|you forgot|please fix|still broken)\b/i.test(feedback))return 'none';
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
  assertSourceScope(repo,cwd);
  const prompt=p.prompt??'';
  let signal:Observation['signal']='none'; let excerpt='';let capturedCommand:string|undefined,exitCode:number|null|undefined; let executionStatus:Observation['executionStatus']='unknown',executionProvenance:Observation['executionProvenance']='none'; let type=eventMap[p.hook_event_name]!;
  if (type==='prompt') {signal=correctionSignal(prompt);if(signal!=='none') excerpt=redact(prompt,2048);}
  if (type==='tool-result'||type==='tool-failure') {
    const toolInput=typeof p.tool_input==='object'&&p.tool_input!==null ? p.tool_input as Record<string,unknown>:{};
    let command=typeof toolInput.command==='string'? toolInput.command:'';
    for(const prefix of [`cd ${shellQuote(repo.root)} && `,`cd ${repo.root} && `,`cd ${JSON.stringify(repo.root)} && `])if(command.startsWith(prefix)){command=command.slice(prefix.length);break;}
    const response=typeof p.tool_response==='string'?p.tool_response:JSON.stringify(p.tool_response??{});
    const body=p.error??response;
    const result=typeof p.tool_response==='object'&&p.tool_response!==null?p.tool_response as Record<string,unknown>:{};
    const code=result.exit_code??result.exitCode;
    // The response body is evidence, never a completion-status envelope.
    const interrupted=p.is_interrupt||result.interrupted===true;
    const codes=[result.exit_code,result.exitCode].filter(c=>c!==undefined);
    const contradictory=codes.some(c=>typeof c!=='number'||!Number.isInteger(c))||codes.length>1&&codes[0]!==codes[1];
    const knownCode=typeof code==='number'&&Number.isInteger(code);
    const failed=type==='tool-failure'||!!p.error||result.is_error===true||codes.some(c=>typeof c==='number'&&c!==0);
    executionStatus=interrupted?'interrupted':contradictory?'ambiguous':failed?'host-failure':knownCode&&code===0?'host-success':'unknown';
    executionProvenance=knownCode||failed||interrupted?'structured-host-report':typeof p.tool_response==='string'?'untrusted-body':'none';
    exitCode=interrupted||contradictory?null:failed?(knownCode&&code!==0?code:null):knownCode?code:undefined;
    if(/^(?:npm (?:test|run (?:test|verify|check)(?::[\w-]+)?)|node --test(?: [\w./*-]+)?)$/.test(command))capturedCommand=redact(command,1000);
    if(failed)type='tool-failure';
    // ALL's own commands never feed its analysis loop. Do not save arbitrary shell output.
    if (failed && /\b(test|vitest|jest|pytest|tsc|lint|build|check|verify)\b/i.test(command) && !/\bbstack(?:\s+all|-all)\b|dist\/(?:cli|hook|standalone)\.js/.test(command)) {
      signal='verification-failure'; excerpt=redact(`${command.slice(0,500)}\n${body.slice(0,16000)}`,2048);
    }
  }
  const source=p.tool_use_id?`hook:${p.hook_event_name}:${p.tool_use_id}`:`hook:${p.hook_event_name}`;
  const fingerprint=hash(JSON.stringify([agent,repo.id,repo.worktree,p.session_id,p.turn_id??null,p.hook_event_name,p.tool_use_id??null,hash(redact(prompt||excerpt)),p.hook_event_name==='Stop'?p.stop_hook_active??false:null]));
  return Observation.parse({schemaVersion:1,adapterVersion:'2',id:`obs_${fingerprint.slice(0,32)}`,agent,agentVersion:p.agent_version??null,
    repoId:repo.id,worktree:repo.worktree,cwd,branch:repo.branch,session:p.session_id,turn:p.turn_id??null,timestamp,type,hostEvent:p.hook_event_name,
    fingerprint,excerpt,signal,source,executionStatus,executionProvenance,...(capturedCommand?{command:capturedCommand}:{}),...(exitCode===undefined?{}:{exitCode}),sensitivity:'redacted-local',stopActive:p.stop_hook_active??false,tool:p.tool_name??null});
}
