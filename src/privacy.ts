import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Repository } from './repository.js';
import { Store } from './storage.js';
import { uninstall } from './installer.js';
import { atomicWrite, privateDir, boundedRead, noSymlinks } from './security.js';
import { deleteQueuedRepository } from './queue.js';
import { hash } from './domain.js';
export function deleteRepositoryData(store:Store,repo:Repository):unknown {
  atomicWrite(join(privateDir(join(store.home,'deleted')),repo.id),JSON.stringify({deletedAt:new Date().toISOString(),scope:'repository'}));
  const enrolments=store.all<{root:string;worktree:string}>('SELECT root,worktree FROM enrolments WHERE repo_id=?',repo.id);
  const proposals=new Set(store.all<{id:string}>('SELECT id FROM proposals WHERE repo_id=?',repo.id).map(p=>p.id));
  const results:unknown[]=[];
  for(const enrol of enrolments) {
    const workspace:Repository={...repo,root:enrol.root,worktree:enrol.worktree,branch:null};
    if(existsSync(enrol.root))results.push({root:enrol.root,result:uninstall(store,workspace)});
    else {
      rmSync(join(store.home,'enrolled',`${hash(enrol.root)}.json`),{force:true});
      rmSync(join(store.home,'installations',`${enrol.worktree}.json`),{force:true});
      results.push({root:enrol.root,missingWorktree:true,captureDisabled:true});
    }
    rmSync(join(store.home,'control',`${enrol.worktree}.json`),{force:true});
  }
  for(const proposalId of proposals)rmSync(join(store.home,`apply-${proposalId}.json`),{force:true});
  const health=join(store.home,'health');
  if(existsSync(health))for(const name of readdirSync(health).filter(n=>n.endsWith('.json'))) {
    const path=join(health,name);
    try{if((JSON.parse(boundedRead(path,2048)) as {repoId?:string}).repoId===repo.id)rmSync(path);}catch{/* Preserve unknown diagnostics. */}
  }
  deleteQueuedRepository(store.home,repo.id);
  const dir=join(store.home,'verification');let unidentified=0;
  if(existsSync(dir)) {
    noSymlinks(dir);
    for(const name of readdirSync(dir)) {
      const target=join(dir,name);noSymlinks(target);
      let proposalId:string|undefined;
      try{proposalId=(JSON.parse(boundedRead(join(target,'owner.json'),4096)) as {proposalId?:string}).proposalId;}
      catch{try{proposalId=(JSON.parse(boundedRead(join(target,'result.json'),64*1048576)) as {plan?:{proposalId?:string}}).plan?.proposalId;}catch{/* counted below */}}
      if(!proposalId)unidentified++;
      else if(proposals.has(proposalId))rmSync(target,{recursive:true});
    }
  }
  store.tx(()=>{
    store.run('DELETE FROM deliveries WHERE repo_id=?',repo.id);store.run('DELETE FROM retrieval_index WHERE repo_id=?',repo.id);
    store.run('DELETE FROM enforcement WHERE proposal_id IN (SELECT id FROM proposals WHERE repo_id=?)',repo.id);
    store.run('DELETE FROM work_claims WHERE candidate_id IN (SELECT id FROM incidents WHERE repo_id=?)',repo.id);
    for(const table of ['learning_notifications','learning_outcomes','recommendations','staged_history','context_usage','outcomes','proposals'])store.run(`DELETE FROM ${table} WHERE repo_id=?`,repo.id);
    store.run('DELETE FROM incident_evidence WHERE incident_id IN (SELECT id FROM incidents WHERE repo_id=?)',repo.id);
    store.run('UPDATE incidents SET merged_into=NULL WHERE repo_id=?',repo.id);
    for(const table of ['incidents','evidence','observations','batches','audit','metrics','enrolments'])store.run(`DELETE FROM ${table} WHERE repo_id=?`,repo.id);
    store.run('DELETE FROM repositories WHERE id=?',repo.id);
  });
  return {deleted:true,repository:repo.id,scope:'all enrolled worktrees of this physical repository',worktrees:results,safeguardsRetained:true,...(unidentified?{unidentifiedVerificationFolders:`${unidentified} in ${dir} could not be matched to a project and were left. Look at them and delete them yourself if they are not needed.`}:{}),warning:'Logical deletion, not forensic erasure: SQLite free pages/WAL, OS backups and unrecognised artifacts may retain bytes. Original host settings remain in their workspaces.'};
}
