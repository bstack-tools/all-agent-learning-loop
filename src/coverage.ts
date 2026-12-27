import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {hash} from './domain.js';
import { boundedRead, inside } from './security.js';
interface Range {startOffset:number;endOffset:number;count:number}
type Trace=Range[];
function traces(directory:string,root:string):Map<string,Trace[]> {
 const result=new Map<string,Trace[]>(),files=readdirSync(directory);if(!files.length)throw new Error('Missing runner coverage');
 for(const name of files){const data=JSON.parse(boundedRead(join(directory,name),8*1048576)) as {result:{url:string;functions:{ranges:Range[]}[]}[]};
  for(const script of data.result){if(!script.url.startsWith('file:'))continue;const path=fileURLToPath(script.url);if(!inside(root,path))continue;const local=relative(root,path);if(local.startsWith('node_modules/'))continue;
   const ranges=script.functions.flatMap(fn=>fn.ranges);if(ranges.length>5000)throw new Error('Existing check coverage exceeds supported comparison bounds');
   for(const range of ranges)if(!Number.isSafeInteger(range.startOffset)||!Number.isSafeInteger(range.endOffset)||range.endOffset<=range.startOffset||!Number.isFinite(range.count)||range.count<0)throw new Error('Invalid runner range');
   ranges.sort((a,b)=>(a.endOffset-a.startOffset)-(b.endOffset-b.startOffset));
   result.set(local,[...(result.get(local)??[]),ranges]);
  }
 }return result;
}
function executed(traces:Trace[],offset:number):boolean {
 return traces.some(trace=>(trace.find(range=>range.startOffset<=offset&&range.endOffset>offset)?.count??0)>0);
}
// A controlled execution comparison, not a proof of arbitrary program semantics.
// Only previously exercised source ranges are protected. Separate test processes
// and input inventories provide independent evidence; malicious same-user code
// can forge files and is outside this execution provider's security boundary.
export function coveragePreserved(beforeDirectory:string,afterDirectory:string,root:string):boolean {
 try {
  const before=traces(beforeDirectory,root),after=traces(afterDirectory,root);
  for(const [path,oldTraces]of before){const newTraces=after.get(path);if(!newTraces)return false;
   const offsets=new Set([...oldTraces,...newTraces].flatMap(trace=>trace.flatMap(range=>[range.startOffset,range.endOffset])));
   for(const offset of offsets)if(executed(oldTraces,offset)&&!executed(newTraces,offset))return false;
  }return true;
 }catch{return false;}
}

export function coverageEvidence(directory:string,root:string):Record<string,Trace[]> {return Object.fromEntries(traces(directory,root));}
export function evidenceMatches(result:{artifactDir:string;executionEvidenceDigest?:string}):boolean {try{return !!result.executionEvidenceDigest&&hash(boundedRead(join(result.artifactDir,'execution-evidence.json'),16*1048576))===result.executionEvidenceDigest;}catch{return false;}}
