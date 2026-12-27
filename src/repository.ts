import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, lstatSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { inside } from './security.js';
import { hash } from './domain.js';
export interface Repository { id: string; root: string; commonDir: string | null; branch: string | null; worktree: string }
function git(cwd: string, args: string[]): string { return execFileSync('git', ['-C', cwd, ...args], { encoding:'utf8', timeout: 5000, maxBuffer:65536, stdio:['ignore','pipe','ignore'] }).trim(); }
/** Git passes over a folder that is only called `.git`, so do the same. Any trace of a real one counts. */
export const gitFolder=(path:string):boolean=>['HEAD','objects','refs'].some(name=>existsSync(join(path,name)));
export function repository(cwd: string): Repository {
  const dir = realpathSync(cwd);
  try {
    const root = realpathSync(git(dir, ['rev-parse','--show-toplevel']));
    const commonDir = realpathSync(resolve(dir, git(dir, ['rev-parse','--git-common-dir'])));
    let branch: string | null = null;
    try { branch = git(dir, ['symbolic-ref','--short','HEAD']); } catch { /* detached */ }
    return { id:hash(`git:${commonDir}`), root, commonDir, branch, worktree:hash(root) };
  } catch (error) {
    // A busy/unavailable Git process must not silently turn the same checkout
    // into a second non-Git identity and enrolment. Existing Git markers mean
    // uncertainty: fail closed rather than inventing another repository.
    // A missing git program is ENOENT too, so look for the marker first and only then decide.
    for(let path=dir;;path=dirname(path)){
      let marker=false;try{marker=!lstatSync(join(path,'.git')).isDirectory()||gitFolder(join(path,'.git'));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
      if(marker)throw (error as NodeJS.ErrnoException).code==='ENOENT'?new Error('This is a Git repository, but the git command was not found. Install Git or add it to your PATH'):error;
      if(dirname(path)===path)break;
    }
    if((error as NodeJS.ErrnoException).code==='ETIMEDOUT')throw error;
    return { id:hash(`directory:${dir}`), root:dir, commonDir:null, branch:null, worktree:hash(dir) };
  }
}

export function assertSourceScope(repo:Repository,cwd:string):void {
 if(!inside(repo.root,cwd))throw new Error('Source cwd is outside enrolled worktree');
 // Nested Git/worktree markers are a separate (or uncertain) source boundary.
 // Ordinary subdirectories of Git and non-Git enrolments remain supported.
 for(let path=cwd;path!==repo.root;path=dirname(path)){
  let marker=false;try{lstatSync(join(path,'.git'));marker=true;}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  if(marker)throw new Error('Source cwd belongs to a nested repository/worktree; enrol that scope separately');
 }
}
