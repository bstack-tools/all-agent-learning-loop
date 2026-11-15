import { existsSync, readFileSync, writeFileSync, unlinkSync, lstatSync, mkdirSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { noSymlinks, shellQuote } from './security.js';
// This dispatcher has no dependency on ALL after installation. Other products only
// need a unique bstack-<product> executable. Never replace another owner's command.
const marker='// bstack standalone namespace dispatcher v1';
export const dispatcher=`#!/usr/bin/env node
${marker}
(async()=>{const {spawnSync}=await import('node:child_process');const {existsSync}=await import('node:fs');const {join,dirname}=await import('node:path');
const [product,...args]=process.argv.slice(2);
if(!product||!/^[a-z][a-z0-9-]{0,40}$/.test(product)){console.error('Usage: bstack <product> [arguments]');process.exit(1);}
const name='bstack-'+product;const sibling=join(dirname(process.argv[1]),name);
const child=spawnSync(existsSync(sibling)?sibling:name,args,{stdio:'inherit',shell:false});
if(child.error){console.error('Product command unavailable: '+name);process.exit(1);}process.exit(child.status??1);})().catch(error=>{console.error(error.message);process.exitCode=1;});
`;
export function namespace(action:string,binDir:string):unknown {
  if(!isAbsolute(binDir))throw new Error('Namespace --bin-dir must be absolute');
  noSymlinks(binDir);const target=join(binDir,'bstack');let owned=false;
  if(existsSync(target)){if(lstatSync(target).isSymbolicLink())throw new Error('Existing bstack symlink belongs to another install; inspect/remove its owner explicitly');owned=readFileSync(target,'utf8')===dispatcher;}
  if(action==='inspect')return {target,exists:existsSync(target),owned,recommendation:`Use bstack-all directly, or explicitly install the non-overwriting dispatcher: bstack-all namespace install --bin-dir ${shellQuote(binDir)}`};
  if(action==='install') {
    if(existsSync(target)&&!owned)throw new Error('Refusing to overwrite an existing bstack executable');
    if(!owned){mkdirSync(binDir,{recursive:true,mode:0o755});writeFileSync(target,dispatcher,{flag:'wx',mode:0o755});}
    return {installed:true,target,products:'Dispatches bstack <name> to bstack-<name>; no shared product code or registry'};
  }
  if(action==='remove') {if(!owned)throw new Error('Refusing to remove an unowned namespace command');unlinkSync(target);return {removed:target};}
  throw new Error('namespace expects inspect, install or remove');
}
