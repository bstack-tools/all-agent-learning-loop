import { z } from 'zod';
import { Observation, type Agent } from './domain.js';
import { normalise } from './adapters.js';
import { boundedRead } from './security.js';
import { Store } from './storage.js';
import type { Repository } from './repository.js';
export function importHistory(store:Store,repo:Repository,path:string,agent:Exclude<Agent,'manual'>,format:string):unknown {
  if(!['host-events-v1','claude-jsonl-v1','codex-rollout-v1'].includes(format))throw new Error('Explicit supported transcript format required');
  if((format==='claude-jsonl-v1'&&agent!=='claude-code')||(format==='codex-rollout-v1'&&agent!=='codex'))throw new Error('Format/agent mismatch');
  const lines=boundedRead(path,4*1048576).split('\n').filter(Boolean);if(lines.length>10000)throw new Error('Import exceeds 10000 records');
  let imported=0,skipped=0;let session:string|undefined,cwd:string|undefined;const parsed:Observation[]=[];
  for(const [index,line] of lines.entries()) {
    try {
      const row=JSON.parse(line) as Record<string,unknown>;let payload:unknown;
      if(format==='host-events-v1') payload=row;
      else if(format==='claude-jsonl-v1') {
        const r=z.object({type:z.literal('user'),sessionId:z.string(),cwd:z.string(),uuid:z.string(),message:z.object({role:z.literal('user'),content:z.union([z.string(),z.array(z.object({type:z.string(),text:z.string().optional()}).passthrough())])}).passthrough()}).passthrough().safeParse(row);
        if(!r.success){skipped++;continue;}
        const content=r.data.message.content;
        const prompt=typeof content==='string'?content:content.filter(c=>c.type==='text').map(c=>c.text??'').join('\n');
        payload={session_id:r.data.sessionId,cwd:r.data.cwd,hook_event_name:'UserPromptSubmit',turn_id:r.data.uuid,prompt};
      } else {
        if(row.type==='session_meta'){
          const meta=z.object({id:z.string(),cwd:z.string()}).passthrough().parse(row.payload);session=meta.id;cwd=meta.cwd;skipped++;continue;
        }
        if(row.type!=='response_item'||!session||!cwd){skipped++;continue;}
        const r=z.object({type:z.literal('message'),role:z.literal('user'),content:z.array(z.object({type:z.literal('input_text'),text:z.string()}))}).passthrough().safeParse(row.payload);
        if(!r.success){skipped++;continue;}
        payload={session_id:session,cwd,hook_event_name:'UserPromptSubmit',turn_id:`import-line-${index}`,prompt:r.data.content.map(c=>c.text).join('\n')};
      }
      const observation=normalise(agent,payload,repo);parsed.push({...observation,source:`import:${format}:${index+1}`});
    }catch {skipped++;}
  }
  if(!parsed.length)throw new Error(`No recognised events in ${format}; nothing imported (${skipped} skipped)`);
  store.tx(()=>{store.config(repo);for(const o of parsed)if(store.insertObservation(o))imported++;store.audit(repo.id,repo.worktree,'history-import',{format,imported,skipped,explicitFile:true});});
  return {imported,skipped,format,warning:'Transcript adapters are experimental; unknown records are skipped, and imports do not establish live host compatibility'};
}
