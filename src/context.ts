import {Config} from './domain.js';
import type { Store } from './storage.js';
import type { Repository } from './repository.js';
// Counts JavaScript string characters (UTF-16 code units), separately from UTF-8
// bytes and approximate tokens. No claim about host/model token consumption.
export function boundedJSON(value:unknown,chars:number):string {
 const full=JSON.stringify(value);if(full.length+1<=chars)return full+'\n';
 const object=value&&typeof value==='object'?value as Record<string,unknown>:{};
 const candidates=[...(Array.isArray(object.candidates)?object.candidates as {id?:string}[]:[]),...(Array.isArray(object.items)?object.items as {id?:string}[]:[])];
 const handles=[...(typeof object.id==='string'?[object.id]:[]),...candidates.map(c=>c.id).filter((v):v is string=>typeof v==='string')].slice(0,5).map(id=>id.slice(0,100));
 const compact=JSON.stringify({status:'context-budget-limited',handles,nextOffset:object.nextOffset??null,next:'Use handles/pagination within the remaining budget, or explicitly request --diagnostic-export for human inspection.'});
 if(compact.length+1<=chars)return compact+'\n';
 return chars>=4?'{}\n':'0\n';
}
export function contextScopes(store:Store,repo:Repository,batch?:string,session?:string):string[] {
 if(batch){const row=store.one<{session:string}>('SELECT session FROM batches WHERE repo_id=? AND worktree=? AND id=?',repo.id,repo.worktree,batch);if(!row)throw new Error('Unknown context batch');return [`batch:${batch}`,`session:${row.session}`];}
 return [`session:${session??`unspecified-${new Date().toISOString().slice(0,10)}`}`];
}
export function availableContext(store:Store,repo:Repository,scopes:string[]):number {
 const config=(()=>{try{return store.config(repo);}catch{return Config.parse({});}})();return Math.max(0,Math.min(config.contextChars,...scopes.map(scope=>config.contextChars*4-(store.one<{used_chars:number}>('SELECT used_chars FROM context_usage WHERE repo_id=? AND worktree=? AND scope=?',repo.id,repo.worktree,scope)?.used_chars??0))));
}
export function chargeContext(store:Store,repo:Repository,scopes:string[],chars:number):void {
 for(const scope of scopes)store.run('INSERT INTO context_usage VALUES(?,?,?,?) ON CONFLICT(repo_id,worktree,scope) DO UPDATE SET used_chars=used_chars+excluded.used_chars',repo.id,repo.worktree,scope,chars);
}
/** `fixed` is one short, constant line for a command that has already changed something.
 * Silence there would read as failure, so it is printed even when nothing else may be. */
export function contextResponse(store:Store,repo:Repository,value:unknown,scopes:string[],fixed?:string):string {
 return store.tx(()=>{
  const available=availableContext(store,repo,scopes);
  // Reserve a small terminal status response; exhaustion returns no further data.
  if(fixed&&JSON.stringify(value).length+1>available){chargeContext(store,repo,scopes,fixed.length+1);return fixed+'\n';}
  if(available<3){process.exitCode=3;return '';}
  const response=boundedJSON(value,available);
  chargeContext(store,repo,scopes,response.length);
  return response;
 });
}

export function hookContextChars(context:string):number {return Math.max(JSON.stringify({decision:'block',reason:context}).length,JSON.stringify({hookSpecificOutput:{hookEventName:'UserPromptSubmit',additionalContext:context}}).length)+1;}
