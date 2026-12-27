#!/usr/bin/env node
// Private stdio protocol for the bundled native UI. No shell and no generic CLI
// forwarding. Read-only views are human inspection; agent handoff is bounded.
import { repository } from './repository.js';
import { Store } from './storage.js';
import { Engine } from './engine.js';
import { Learning } from './learning.js';
import { dataDirectory, inside, redact } from './security.js';
import { boundedJSON } from './context.js';
import { installationHealth } from './installer.js';
import { healthReport } from './health.js';
import { drainQueue } from './capture.js';
import { z } from 'zod';

const Request=z.object({action:z.enum(['status','review','detail','task','change','pause','resume','notification','ack']),root:z.string().min(1),home:z.string().optional(),id:z.string().optional(),digest:z.string().optional(),change:z.enum(['review','accept','dismiss','defer','reopen','complete','no-change']).optional(),reason:z.string().max(1200).optional(),offset:z.number().int().min(0).default(0)}).strict();
let store:Store|undefined;
try {
  let input='';for await(const chunk of process.stdin){input+=String(chunk);if(Buffer.byteLength(input)>16384)throw new Error('UI request too large');}
  const request=Request.parse(JSON.parse(input));const repo=repository(request.root);const home=dataDirectory(request.home);
  if(inside(repo.root,home))throw new Error('Private data directory must be outside repository');
  store=new Store(home);const engine=new Engine(store,repo),learning=new Learning(engine);
  let config;try{config=store.config(repo);}catch{process.stdout.write(JSON.stringify({enrolled:false,message:'Use ALL init through the normal installation workflow'})+'\n');process.exit(0);}
  const limit=config.contextChars;
  const required=(value:string|undefined):string=>{if(!value)throw new Error('Missing UI argument');return value;};
  const page=(value:unknown):unknown=>{
    const source=typeof value==='string'?value:JSON.stringify(value,null,2);let end=Math.min(source.length,request.offset+limit-200);
    while(end>request.offset&&JSON.stringify({text:source.slice(request.offset,end),nextOffset:end<source.length?end:null}).length+1>limit)end--;
    return {text:source.slice(request.offset,end),nextOffset:end<source.length?end:null};
  };
  let result:unknown;
  switch(request.action){
    case 'status':{
      if(!config.paused){drainQueue(store,repo,25,20);engine.process(100);}
      const review=learning.review(0,1) as {pendingRecommendations:number};
      result={enrolled:true,paused:config.paused,pendingRecommendations:review.pendingRecommendations,installation:installationHealth(store,repo),captureHealth:healthReport(home),receivedPayloads:store.all("SELECT json_extract(data,'$.agent') agent,COUNT(*) count,MAX(created_at) lastSeen FROM observations WHERE repo_id=? AND worktree=? AND json_extract(data,'$.source') LIKE 'hook:%' GROUP BY agent",repo.id,repo.worktree),hostDispatch:'Hook-shaped records do not authenticate native dispatch; use the documented extension procedure',applicationSupported:false};
      result=page(result);break;
    }
    case 'review':result=learning.review(request.offset,1);break;
    case 'detail':{
      const recordId=required(request.id);
      if(recordId.startsWith('rec_')){const row=learning.row(recordId);result=page({recommendation:learning.inspect(recordId),evidence:engine.evidence(row.incident_id)});}
      else if(recordId.startsWith('inc_')){const incident=store.incident(repo,recordId);engine.assertWorktree(incident.worktree);result=page(engine.hasRestrictedHistory(recordId)?{id:recordId,status:incident.status,restriction:'Historical analysis restricted'}:{incident,evidence:engine.evidence(recordId)});}
      else {const proposal=store.proposal(repo,recordId);engine.assertWorktree(proposal.worktree);result=page(engine.hasRestrictedHistory(proposal.incident_id)?{id:recordId,restriction:'Historical verification restricted'}:{id:proposal.id,status:proposal.status,verification:proposal.verification?JSON.parse(proposal.verification):null,applicationSupported:false});}
      break;
    }
    case 'task':result=page(learning.task(required(request.id)).text);break;
    case 'change':result=learning.change(required(request.id),required(request.change),required(request.digest),required(request.reason));break;
    case 'pause':case 'resume':store.setConfig(repo,{...config,paused:request.action==='pause'});result={paused:request.action==='pause'};break;
    case 'notification':result={notification:learning.notification('vscode')};break;
    case 'ack':learning.acknowledge('vscode',required(request.digest));result={acknowledged:true};break;
  }
  process.stdout.write(boundedJSON(result,limit));
}catch(error){process.stdout.write(boundedJSON({error:redact(error instanceof Error?error.message:String(error),1000)},1500));process.exitCode=1;}
finally{store?.close();}
