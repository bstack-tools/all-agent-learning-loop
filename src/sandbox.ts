import { existsSync, realpathSync } from 'node:fs';
import { hash, type Command } from './domain.js';
function literal(value:string):string {if(/[\n\r\x00]/.test(value))throw new Error('Invalid sandbox path');return JSON.stringify(value);}
function profileText(root:string,home:string):string {
  const writable=[root,home].map(p=>`(require-not (subpath ${literal(p)}))`).join(' ');
  // A read-deny profile aborted the installed Node before startup. This narrower
  // provider deliberately promises only network and outside-write restrictions.
  return `(version 1)\n(allow default)\n(deny network*)\n(deny file-write* (require-all ${writable} (require-not (literal "/dev/null"))))\n`;
}
export const seatbeltPolicyDigest=hash(profileText('/ALL_SNAPSHOT','/ALL_HOME'));
export function seatbeltProfile(root:string,home:string):string {return profileText(realpathSync(root),realpathSync(home));}
export function executionTarget(command:Command,cwd:string,home:string,provider='process'):{executable:string;args:string[]} {
  const executable=command.executable==='node'?process.execPath:command.executable;
  if(provider==='process')return {executable,args:command.args};
  if(provider!=='macos-seatbelt'||process.platform!=='darwin'||!existsSync('/usr/bin/sandbox-exec'))throw new Error('Requested macOS Seatbelt provider is unavailable; no unsandboxed fallback');
  if(!['node',process.execPath].includes(command.executable))throw new Error('Experimental Seatbelt provider supports direct Node commands only; wrap checks in a reviewed Node script');
  return {executable:'/usr/bin/sandbox-exec',args:['-p',seatbeltProfile(cwd,home),executable,...command.args]};
}
