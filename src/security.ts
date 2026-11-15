import { constants, closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';

export function redact(input: string, limit = 8192): string {
  // Redact before truncation: a cut credential must not evade a complete-token pattern.
  return input
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/g, '[REDACTED PRIVATE KEY]')
    .replace(/\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{10,})/g, '[REDACTED TOKEN]')
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9+/_.=-]{8,}/gi, 'Bearer [REDACTED]')
    .replace(/((?:[\w-]*(?:password|passwd|secret|token|api[_-]?key|credential)[\w-]*)["']?\s*[:=]\s*["']?)[^\s"',;}{]+/gi, '$1[REDACTED]')
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[REDACTED]@')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u001b]/g, '')
    .slice(0, limit);
}
export const inside = (root: string, target: string): boolean => {
  const r = relative(root, target); return r === '' || (!r.startsWith(`..${sep}`) && r !== '..' && !isAbsolute(r));
};
export function noSymlinks(path: string): void {
  const abs = resolve(path); let part: string = sep;
  for (const segment of abs.split(sep).filter(Boolean)) {
    part = join(part, segment);
    if (existsSync(part) && lstatSync(part).isSymbolicLink()) {
      // macOS /tmp and /var are OS aliases, not project-controlled links.
      if (part === '/tmp' || part === '/var') continue;
      throw new Error(`Symlink is not allowed: ${part}`);
    }
    try { if (lstatSync(part).isSymbolicLink()) throw new Error(`Symlink is not allowed: ${part}`); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  }
}
export function safePath(root: string, name: string): string {
  if (isAbsolute(name) || name.includes('\\') || name.split('/').some(s => s === '..' || s === '.' || s === '') || /[\x00-\x1f]/.test(name)) throw new Error('Invalid relative path');
  const target = resolve(root, name);
  if (!inside(root, target)) throw new Error('Path escapes root');
  noSymlinks(target); return target;
}
export function safeguardPath(root: string, name: string): string {
  if (name.split('/').some(s => s.startsWith('.') || ['node_modules','vendor','credentials'].includes(s)) || /(^|\/)(AGENTS\.md|CLAUDE\.md|package(?:-lock)?\.json|.*\.lock|node_modules|vendor|credentials|auth\.json)$/i.test(name)) throw new Error('Sensitive/configuration paths require manual review outside automatic apply');
  return safePath(root, name);
}
export function privateDir(path: string): string {
  noSymlinks(path); mkdirSync(path, { recursive: true, mode: 0o700 });
  const stat = lstatSync(path);
  if (!stat.isDirectory() || (process.getuid && stat.uid !== process.getuid()) || (stat.mode & 0o077) !== 0) throw new Error(`Private state directory must be owned by you with mode 700: ${path}`);
  return realpathSync(path);
}
export function dataDirectory(override?: string): string {
  const base = override ?? process.env.BSTACK_ALL_HOME ?? join(process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'bstack-all');
  if (!isAbsolute(base)) throw new Error('State directory must be absolute');
  return privateDir(base);
}
export function atomicWrite(path: string, value: string, mode = 0o600, expectedHash?:string): void {
  noSymlinks(path); mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = join(dirname(path), `.all-${randomUUID()}.tmp`);
  let fd: number | undefined;
  try {
    fd = openSync(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, mode);
    writeFileSync(fd, value); fsyncSync(fd); closeSync(fd); fd = undefined;
    noSymlinks(path);
    if(expectedHash!==undefined&&(!existsSync(path)||createHash('sha256').update(readFileSync(path)).digest('hex')!==expectedHash))throw new Error('File changed before atomic replacement; user work preserved');
    renameSync(tmp, path);
    const dir = openSync(dirname(path), constants.O_RDONLY); try { fsyncSync(dir); } finally { closeSync(dir); }
  } finally { if (fd !== undefined) closeSync(fd); if (existsSync(tmp)) unlinkSync(tmp); }
}
export function boundedRead(path: string, max = 1048576): string {
  noSymlinks(path); const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > max) throw new Error(`File is not regular or exceeds ${max} bytes`);
    return readFileSync(fd, 'utf8');
  } finally { closeSync(fd); }
}
export function shellQuote(value: string): string { return `'${value.replaceAll("'", "'\\''")}'`; }

export function rejectSensitive(value:unknown):void {
  if(typeof value==='string') {
    if(redact(value,1000000)!==value)throw new Error('Structured input contains a possible secret or terminal control; remove it before persistence');
  } else if(Array.isArray(value))for(const item of value)rejectSensitive(item);
  else if(value&&typeof value==='object')for(const item of Object.values(value))rejectSensitive(item);
}
