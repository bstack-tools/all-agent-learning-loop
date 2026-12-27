import { constants, closeSync, existsSync, fsyncSync, linkSync, lstatSync, openSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Observation, hash } from './domain.js';
import { boundedRead, privateDir, noSymlinks } from './security.js';
import { recordHealth } from './health.js';
import type { Repository } from './repository.js';
import type { Store } from './storage.js';
const maxEventBytes=32768;
function directory(home:string,repoId:string,worktree:string):string{return privateDir(join(privateDir(join(privateDir(join(home,'spool')),hash(repoId))),hash(worktree)));}
function syncDir(path:string):void {const fd=openSync(path,constants.O_RDONLY);try{fsyncSync(fd);}finally{closeSync(fd);}}
function ownedFile(path:string):void {noSymlinks(path);const stat=lstatSync(path);if(!stat.isFile()||stat.size>maxEventBytes||(process.getuid&&stat.uid!==process.getuid())||(stat.mode&0o077)!==0)throw new Error('Invalid private spool event');}
export function spoolObservation(home:string,event:Observation,limit:number):boolean {
 let temporary:string|undefined;
 try {
  if(existsSync(join(home,'deleted',event.repoId)))return false;
  const dir=directory(home,event.repoId,event.worktree),name=`${hash(event.id)}.json`,path=join(dir,name);
  if(existsSync(path)){ownedFile(path);return true;}
  // Count complete and in-flight unique events. Concurrent publishers check again
  // before linking and discard only their OWN unpublished temporary on overflow. There
  // are no reused slots and consumers never remove a different event's path.
  if(readdirSync(dir).length>=limit)throw new Error('Spool capacity exhausted');
  const data=JSON.stringify(event);if(Buffer.byteLength(data)>maxEventBytes)throw new Error('Spool event exceeds byte limit');
  temporary=join(dir,`.pending-${process.pid}-${randomUUID()}`);
  const fd=openSync(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
  if(readdirSync(dir).length>limit)throw new Error('Concurrent spool overflow before publication');
  try{linkSync(temporary,path);}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
  unlinkSync(temporary);temporary=undefined;syncDir(dir);
  if(existsSync(join(home,'deleted',event.repoId))){unlinkSync(path);syncDir(dir);return false;}
  return true;
 }catch{recordHealth(home,'inbox-full-or-busy',event.repoId);return false;}
 finally{if(temporary&&existsSync(temporary))try{unlinkSync(temporary);}catch{/* bounded orphan recovered by drain */}}
}
export function drainSpool(store:Store,repo:Repository,limit:number,budgetMs:number):number {
 const dir=directory(store.home,repo.id,repo.worktree);let count=0;const start=performance.now();
 for(const name of readdirSync(dir).sort()) {
  if(count>=limit||performance.now()-start>=budgetMs)break;
  if(!/^(?:[a-f0-9]{64}\.json|\.pending-\d+-[a-f0-9-]+)$/.test(name))continue;
  const path=join(dir,name);let deadTemporary=false;
  try {
   const pending=/^\.pending-(\d+)-/.exec(name);
   if(pending){try{process.kill(Number(pending[1]),0);continue;}catch(e){if((e as NodeJS.ErrnoException).code!=='ESRCH')continue;deadTemporary=true;}}
   ownedFile(path);const obs=Observation.parse(JSON.parse(boundedRead(path,maxEventBytes)));
   if(obs.repoId!==repo.id||obs.worktree!==repo.worktree)throw new Error('Spool scope mismatch');
   // Complete fsynced temp records are recoverable after abrupt producer death.
   // A live publisher can still link the same identity: primary uniqueness makes
   // replay safe. Do not remove a live producer's temporary name.
   store.tx(()=>store.insertObservation(obs));count++;
   unlinkSync(path);syncDir(dir);
  }catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')continue;if(/busy|locked/i.test(String(e)))break;recordHealth(store.home,'capture-rejected',repo.id);if(deadTemporary){try{ownedFile(path);unlinkSync(path);syncDir(dir);}catch{/* retain unsafe or inaccessible records for inspection */}}}
 }
 return count;
}
export function deleteSpooledRepository(home:string,repoId:string):number {
 const base=privateDir(join(privateDir(join(home,'spool')),hash(repoId)));
 // Repository identity is in the directory layout, so malformed/partial events
 // can be erased without reading them or touching another repository's spool.
 // Everything inside is ALL's own, apart from what the system leaves there (.DS_Store).
 const count=readdirSync(base,{withFileTypes:true}).filter(entry=>entry.isDirectory()).reduce((n,entry)=>n+readdirSync(join(base,entry.name)).length,0);
 rmSync(base,{recursive:true,force:true});syncDir(join(home,'spool'));return count;
}
