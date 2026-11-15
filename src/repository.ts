import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash } from './domain.js';
export interface Repository { id: string; root: string; commonDir: string | null; branch: string | null; worktree: string }
function git(cwd: string, args: string[]): string { return execFileSync('git', ['-C', cwd, ...args], { encoding:'utf8', timeout: 1000, maxBuffer:65536, stdio:['ignore','pipe','ignore'] }).trim(); }
export function repository(cwd: string): Repository {
  const dir = realpathSync(cwd);
  try {
    const root = realpathSync(git(dir, ['rev-parse','--show-toplevel']));
    const commonDir = realpathSync(resolve(dir, git(dir, ['rev-parse','--git-common-dir'])));
    let branch: string | null = null;
    try { branch = git(dir, ['symbolic-ref','--short','HEAD']); } catch { /* detached */ }
    return { id:hash(`git:${commonDir}`), root, commonDir, branch, worktree:hash(root) };
  } catch {
    return { id:hash(`directory:${dir}`), root:dir, commonDir:null, branch:null, worktree:hash(dir) };
  }
}
