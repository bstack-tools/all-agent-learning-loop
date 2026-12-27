import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { queueObservation, drainQueue } from './queue.js';
export { queueObservation, drainQueue } from './queue.js';
import { Config, Observation, hash, id, now, type Agent } from './domain.js';
import { normalise } from './adapters.js';
import { observeEnforcement } from './integration.js';
import { attended } from './attended.js';
import { approval, approveInChat } from './chat.js';
import { Learning } from './learning.js';
import { Engine } from './engine.js';
import type { Repository } from './repository.js';
import { Store } from './storage.js';
import { boundedRead, redact } from './security.js';
export interface CaptureResult { captured:boolean; queued:boolean; output:unknown|null;skipped?:'paused'|'inbox-full-or-busy' }
export function capture(home:string,repo:Repository,agent:Exclude<Agent,'manual'>,payload:unknown):CaptureResult {
  const start=performance.now();
  if(existsSync(join(home,'deleted',repo.id)))return {captured:false,queued:false,output:null,skipped:'paused'};
  const control=join(home,'control',`${repo.worktree}.json`);
  const offline=existsSync(control)?Config.parse(JSON.parse(boundedRead(control,16384))):Config.parse({});
  if(offline.paused)return {captured:false,queued:false,output:null,skipped:'paused'};
  const obs=normalise(agent,payload,repo);
  let store:Store|undefined;
  try {
    store=new Store(home,true);
    const config=store.config(repo);if(config.paused)return {captured:false,queued:false,output:null,skipped:'paused'};
    store.tx(()=>{if(!existsSync(join(home,'deleted',repo.id)))store!.insertObservation(obs);});
    const engine=new Engine(store,repo);if(obs.type==='session-end')engine.releaseSession(obs.session);observeEnforcement(engine,obs);let output:unknown|null=null;
    if(['session-start','prompt','turn-end'].includes(obs.type)) {
      drainQueue(store,repo,25,20);engine.process(100);
      const active=payload as Record<string,unknown>;
      const busy=Array.isArray(active.background_tasks)&&active.background_tasks.some(t=>typeof t==='object'&&t!==null&&(t as Record<string,unknown>).status==='running');
      const canAnalyse=obs.type!=='turn-end'||(config.stopContinuation&&!obs.stopActive&&!busy);
      // A reminder about what this prompt touches matters most now. Pending work can wait for the turn to end.
      const query=obs.type==='prompt'&&typeof active.prompt==='string'?active.prompt:'';
      const approved=query?approveInChat(new Learning(engine),query,obs.session,attended(agent,payload)):null;
      const lesson=query&&!approved?new Learning(engine).deliverKnowledge(query,obs.session,Math.min(config.contextChars,2000)):'';
      const batch=canAnalyse&&!lesson&&!approved?engine.claimBatch(obs.session,obs.type==='turn-end'):null;
      if(approved)output=approved;
      else if(batch) {
        output=obs.type==='turn-end'?{decision:'block',reason:batch.context}:{hookSpecificOutput:{hookEventName:obs.hostEvent,additionalContext:batch.context}};
      } else if(obs.type==='prompt') {
        const context=lesson||new Learning(engine).deliver(obs.session)||engine.deliver(query,obs.session,Math.min(config.contextChars,2000));
        if(context)output={hookSpecificOutput:{hookEventName:obs.hostEvent,additionalContext:context}};
      }
    }
    if(output&&JSON.stringify(output).length>config.contextChars)output=null;
    store.run('INSERT INTO metrics VALUES(?,?,?,?,?)',id('metric'),repo.id,'hook-ms',performance.now()-start,now());
    // Bound instrumentation growth; retention is explicit and also performed during audit.
    store.run("DELETE FROM metrics WHERE repo_id=? AND name='hook-ms' AND id NOT IN (SELECT id FROM metrics WHERE repo_id=? AND name='hook-ms' ORDER BY created_at DESC LIMIT 1000)",repo.id,repo.id);
    return {captured:true,queued:false,output};
  } catch(e) {
    const message=e instanceof Error?e.message:String(e);
    if(/busy|locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(message)){const queued=queueObservation(home,obs,offline.queueLimit);const missed=obs.type==='prompt'&&approval(String((payload as Record<string,unknown>).prompt??''))!==null;
      return {captured:false,queued,output:missed?{systemMessage:'ALL was busy, so it approved nothing. Please send that again.'}:null,...(!queued?{skipped:'inbox-full-or-busy' as const}:{})};}
    throw e;
  } finally {store?.close();}
}
export function manualObservation(repo:Repository,excerpt:string,session='manual'):Observation {
  const payload={session_id:session,cwd:repo.root,hook_event_name:'UserPromptSubmit',prompt:excerpt,turn_id:randomUUID()};
  const o=normalise('codex',payload,repo);
  // A prompt that is not a correction loses its text. Someone who notes one by hand has said that it is.
  return Observation.parse({...o,excerpt:o.excerpt||redact(excerpt,2048),agent:'manual',signal:o.signal==='none'?'correction':o.signal,source:'explicit supplied incident',type:'manual'});
}
export function readEnrolment(home:string,root:string):Repository|null {
  const path=join(home,'enrolled',`${hash(root)}.json`);
  if(!existsSync(path))return null;
  const parsed=JSON.parse(readFileSync(path,'utf8')) as Repository;
  if(parsed.root!==root)return null;return {...parsed,branch:null};
}
