import { spawnSync } from 'node:child_process';

/** Puts text on the clipboard if this computer has a usual tool for it. */
export function copy(text:string):boolean {
  const tools:[string,string[]][]=process.platform==='darwin'?[['pbcopy',[]]]:process.platform==='win32'?[['clip',[]]]:
    process.env.WAYLAND_DISPLAY?[['wl-copy',[]]]:process.env.DISPLAY?[['xclip',['-selection','clipboard']],['xsel',['--clipboard','--input']]]:[];
  return tools.some(([tool,args])=>{const r=spawnSync(tool,args,{input:text,timeout:2000,stdio:['pipe','ignore','ignore']});return !r.error&&r.status===0;});
}
