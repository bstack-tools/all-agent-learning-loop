// Builds the files for a GitHub release and prints the command that publishes it.
// It never publishes, tags or pushes anything itself.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const stop=text=>{console.error(`Not ready: ${text}`);process.exit(1);};
const {version}=JSON.parse(readFileSync('package.json','utf8')),tag=`v${version}`,notes=`docs/releases/${tag}.md`;
if(git('status','--porcelain'))stop('there are uncommitted changes.');
if(!existsSync(notes))stop(`${notes} is missing.`);
if(!readFileSync('CHANGELOG.md','utf8').includes(`## ${version}`))stop(`CHANGELOG.md has no section for ${version}.`);
execFileSync('git',['fetch','-q','origin','main']);
const commit=git('rev-parse','HEAD');
if(commit!==git('rev-parse','origin/main'))console.error('Trial run: this is not the latest main on GitHub. Merge, switch to main and pull before you publish.\n');
mkdirSync('release',{recursive:true});
execFileSync('npm',['pack','--pack-destination','release'],{stdio:['ignore','ignore','inherit']});
const file=`bstack-all-${version}.tgz`,sum=createHash('sha256').update(readFileSync(join('release',file))).digest('hex');
writeFileSync(join('release','SHA256SUMS'),`${sum}  ${file}\n`);
console.log(`Ready in release/: ${file} and SHA256SUMS\n\nTo publish it:\n\n  gh release create ${tag} release/${file} release/SHA256SUMS --target ${commit} --title "ALL ${version}" --notes-file ${notes}\n`);
