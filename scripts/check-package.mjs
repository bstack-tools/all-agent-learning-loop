import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const cache=mkdtempSync(join(tmpdir(),'all-pack-cache-'));
let p;
try { [p]=JSON.parse(execFileSync('npm',['pack','--dry-run','--ignore-scripts','--cache',cache,'--json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']})); } finally {rmSync(cache,{recursive:true,force:true});}
const files=p.files.map(f=>f.path);
for(const path of ['dist/cli.js','dist/hook.js','dist/standalone.js','skills/bstack-all-learn/SKILL.md','skills/bstack-all-verify/SKILL.md','README.md','LICENSE','THIRD_PARTY_NOTICES.md']) assert(files.includes(path),`Missing package file ${path}`);
assert(!files.some(f=>/sqlite|node_modules|reports\/|fixtures\/|\.env$/.test(f)),'Private/dev artifacts entered package');
console.log(`Package manifest checked: ${files.length} files, ${p.unpackedSize} unpacked bytes`);
