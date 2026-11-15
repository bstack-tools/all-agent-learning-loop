import { existsSync, readFileSync, mkdirSync, writeFileSync, lstatSync } from 'node:fs';
import { dirname } from 'node:path';
import { FileChange, hash, type FileChange as Change } from './domain.js';
import { atomicWrite, safePath, safeguardPath } from './security.js';

export function changePath(root:string,change:Change):string {
  if(change.path==='package.json') {
    if(change.purpose!=='verification-integration'||change.originalContent===undefined)throw new Error('package.json requires an explicit reviewed integration edit');
    return safePath(root,change.path);
  }
  return safeguardPath(root,change.path);
}
function packageScripts(content:string):{document:Record<string,unknown>;scripts:Record<string,string>} {
  const document=JSON.parse(content) as Record<string,unknown>;
  if(!document||Array.isArray(document)||typeof document!=='object')throw new Error('Invalid package manifest');
  const scripts=document.scripts??{};
  if(!scripts||typeof scripts!=='object'||Array.isArray(scripts)||Object.values(scripts).some(v=>typeof v!=='string'))throw new Error('Invalid package scripts');
  return {document,scripts:scripts as Record<string,string>};
}
function safeExtension(command:string):boolean {
  return /^(?:node (?:--test(?: [A-Za-z0-9_./*-]+)*|[A-Za-z0-9_./-]+)|npm run (?:test|verify|check)(?::[a-z0-9-]+)?)$/.test(command);
}
export function validateChange(root:string,input:Change):void {
  const f=FileChange.parse(input),path=changePath(root,f);
  if(f.originalContent===undefined) {
    if(existsSync(path))throw new Error('Safeguards cannot replace existing files without original content/hash');return;
  }
  if(!existsSync(path)||hash(readFileSync(path))!==f.expectedOriginalHash)throw new Error(`Original file precondition failed: ${f.path}`);
  if(f.content===f.originalContent)throw new Error('Empty modification');
  if(f.path==='package.json') {
    const before=packageScripts(f.originalContent),after=packageScripts(f.content);
    const original={...before.document},next={...after.document};delete original.scripts;delete next.scripts;
    if(JSON.stringify(original)!==JSON.stringify(next))throw new Error('Integration edits may change package verification scripts only; dependencies and metadata stay intact');
    for(const [key,value] of Object.entries(before.scripts)) {
      const replacement=after.scripts[key];
      if(replacement!==value&&(!/^(?:test|verify|check)(?::[\w-]+)?$/.test(key)||(!replacement?.startsWith(`${value} && `)||!safeExtension(replacement.slice(value.length+4)))))throw new Error('Existing commands must be preserved and extended with &&');
    }
    for(const key of Object.keys(after.scripts))if(!(key in before.scripts)&&(!/^(?:test|verify|check)(?::[\w-]+)?$/.test(key)||!safeExtension(after.scripts[key]!)))throw new Error('Only test/verify/check script additions are supported');
  } else if(f.purpose==='regression-test'||f.purpose==='verification-integration'||/(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.[^.]+$/.test(f.path)) {
    if(!f.content.startsWith(f.originalContent))throw new Error('Existing safeguard bodies must be preserved; only additive append edits are supported');
  }
}
export function applyChanges(root:string,files:Change[],resume=false):void {
  // Preflight every precondition before touching any file.
  for(const f of files) {
    const path=changePath(root,f),exists=existsSync(path),current=exists?hash(readFileSync(path)):null;
    if((resume||f.originalContent===undefined)&&current===hash(f.content))continue;
    if(f.originalContent===undefined?exists:current!==f.expectedOriginalHash)throw new Error(`Existing user file conflicts with expected original: ${f.path}`);
  }
  for(const f of files) {
    const path=changePath(root,f);if((resume||f.originalContent===undefined)&&existsSync(path)&&hash(readFileSync(path))===hash(f.content))continue;
    mkdirSync(dirname(path),{recursive:true,mode:0o755});
    if(f.originalContent===undefined)writeFileSync(path,f.content,{flag:'wx',mode:0o644});else {
      if(hash(readFileSync(path))!==f.expectedOriginalHash)throw new Error(`File changed immediately before apply: ${f.path}`);
      atomicWrite(path,f.content,lstatSync(path).mode&0o777,f.expectedOriginalHash);
    }
  }
}
export function filesMatch(root:string,files:Change[]):boolean {
  try{return files.every(f=>{const path=changePath(root,f);return existsSync(path)&&hash(readFileSync(path))===hash(f.content);});}catch{return false;}
}
export function renderChanges(files:Change[]):string {
  return files.map(f=>`--- ${f.originalContent===undefined?'/dev/null':f.path}\n+++ ${f.path}\n${f.originalContent===undefined?'':f.originalContent.split('\n').map(l=>'-'+l).join('\n')+'\n'}${f.content.split('\n').map(l=>'+'+l).join('\n')}`).join('\n\n');
}

export function protectVerificationEdits(root:string,files:Change[],commands:{executable:string;args:string[]}[],knownPaths:string[]=[]):void {
  const protectedPaths=new Set(knownPaths);
  for(const command of commands)for(const arg of command.args)if(/^[\w./-]+\.(?:[cm]?js|ts|py|sh)$/.test(arg))protectedPaths.add(arg.replace(/^\.\//,''));
  const manifest=safePath(root,'package.json');
  if(existsSync(manifest)) {
    const scripts=(JSON.parse(readFileSync(manifest,'utf8')) as {scripts?:Record<string,string>}).scripts??{};
    for(const [name,command]of Object.entries(scripts))if(/^(?:test|verify|check)(?::|$)/.test(name)&&typeof command==='string')for(const path of command.match(/[\w./-]+\.(?:[cm]?js|ts|py|sh)\b/g)??[])protectedPaths.add(path.replace(/^\.\//,''));
  }
  for(const f of files)if(f.originalContent!==undefined&&protectedPaths.has(f.path)&&!f.content.startsWith(f.originalContent))throw new Error(`Known verification artifacts must be preserved regardless of declared purpose: ${f.path}`);
}
