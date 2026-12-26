import { readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWrite, boundedRead, privateDir } from './security.js';
import { id, now } from './domain.js';
export function recordHealth(home:string,kind:'capture-rejected'|'oversize'|'inbox-full-or-busy',repoId?:string):void {
  try {
    const dir=privateDir(join(home,'health'));const paths=readdirSync(dir).filter(n=>/^[\dT:.-]+Z-health_[a-f0-9-]+\.json$/.test(n)).sort();
    for(const old of paths.slice(0,Math.max(0,paths.length-127)))try{unlinkSync(join(dir,old));}catch{/* concurrent retention */}
    atomicWrite(join(dir,`${now()}-${id('health')}.json`),JSON.stringify({timestamp:now(),kind,repoId:repoId??null,missedEventPossible:true}));
  }catch{/* Diagnostics must fail open too. */}
}
export function healthReport(home:string):unknown {
  try {
    const dir=privateDir(join(home,'health'));
    return {recent:readdirSync(dir).filter(n=>n.endsWith('.json')).sort().slice(-128).map(n=>{try{return JSON.parse(boundedRead(join(dir,n),2048)) as unknown;}catch{return {kind:'unreadable-diagnostic'};}}),coverage:'Bounded best-effort diagnostics, not a total missed-event count. Events the host never dispatches are unobservable.'};
  }catch{return {recent:[],coverage:'Diagnostics unavailable'};}
}
