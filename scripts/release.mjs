// A release in three steps, the same way ContextLens is released:
//   prepare   build the package once and record where it came from (publishes nothing)
//   publish   put those exact files on a GitHub release, and check them before it is public
//   formula   write the Homebrew formula from the published file
// The release workflow runs the first two. docs/releasing.md has the whole procedure.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const repo='bstack-tools/all-agent-learning-loop',tool='bstack-all',title='ALL';
const {version}=JSON.parse(readFileSync('package.json','utf8')),tag=`v${version}`,file=`${tool}-${version}.tgz`,notes=`docs/releases/${tag}.md`;
const out=(command,...args)=>execFileSync(command,args,{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim();
const stop=text=>{console.error(`Not ready: ${text}`);process.exit(1);};
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const [step,argument]=process.argv.slice(2);

/** The files must match their checksums and the version and repository they claim. */
function verified(dir) {
  const receipt=JSON.parse(readFileSync(join(dir,'provenance.json'),'utf8'));
  const sums=readFileSync(join(dir,'SHA256SUMS'),'utf8');
  if(receipt.repository!==`https://github.com/${repo}`||receipt.version!==version)stop('these files are for another version or repository.');
  if(receipt.sha256!==sha(join(dir,file)))stop(`${file} is not the file that was built.`);
  if(sums!==[file,'provenance.json'].map(name=>`${sha(join(dir,name))}  ${name}\n`).join(''))stop('SHA256SUMS does not match.');
  return receipt;
}
function released() {try{return Boolean(execFileSync('gh',['release','view',tag,'--repo',repo],{stdio:['ignore','pipe','ignore']}));}catch{return false;}}

if(step==='prepare') {
  if(out('git','status','--porcelain'))stop('there are uncommitted changes.');
  if(!existsSync(notes))stop(`${notes} is missing.`);
  if(!readFileSync('CHANGELOG.md','utf8').includes(`## ${version}\n`))stop(`CHANGELOG.md has no section for ${version}.`);
  const dir=resolve(argument??'release');mkdirSync(dir,{recursive:true});
  out('npm','pack','--pack-destination',dir);
  const run=process.env.GITHUB_RUN_ID;
  writeFileSync(join(dir,'provenance.json'),JSON.stringify({repository:`https://github.com/${repo}`,version,commit:out('git','rev-parse','HEAD'),tree:out('git','rev-parse','HEAD^{tree}'),node:process.version,npm:out('npm','--version'),builtBy:run?`https://github.com/${repo}/actions/runs/${run}`:'a local trial run',file,sha256:sha(join(dir,file))},null,2)+'\n');
  writeFileSync(join(dir,'SHA256SUMS'),[file,'provenance.json'].map(name=>`${sha(join(dir,name))}  ${name}\n`).join(''));
  verified(dir);console.log(`Built, not published: ${join(dir,file)}`);
} else if(step==='publish') {
  if(!process.env.GITHUB_ACTIONS)stop('publish runs in the release workflow. See docs/releasing.md.');
  const dir=resolve(argument??'release'),receipt=verified(dir);
  if(out('gh','api',`repos/${repo}`,'--jq','.private')!=='false')stop('the repository is private, so nobody could download the release.');
  if(out('gh','api',`repos/${repo}/commits/main`,'--jq','.sha')!==receipt.commit)stop('main has moved since these files were built. Prepare again.');
  if(released()||out('git','ls-remote','--tags',`https://github.com/${repo}`,tag))stop(`${tag} already exists. Published files are never replaced; use a new version.`);
  const files=[file,'SHA256SUMS','provenance.json'].map(name=>join(dir,name));
  out('gh','release','create',tag,...files,'--repo',repo,'--draft','--target',receipt.commit,'--title',`${title} ${version}`,'--notes-file',notes);
  const check=mkdtempSync(join(tmpdir(),'release-check-'));
  try{out('gh','release','download',tag,'--repo',repo,'--dir',check);if(verified(check).commit!==receipt.commit)stop('the uploaded files differ. The release is still a draft.');}
  finally{rmSync(check,{recursive:true,force:true});}
  out('gh','release','edit',tag,'--repo',repo,'--draft=false','--latest');
  console.log(`Published: https://github.com/${repo}/releases/tag/${tag}`);
} else if(step==='formula') {
  // Given a folder of prepared files, the formula installs those: a trial before release.
  let url=`https://github.com/${repo}/releases/download/${tag}/${file}`,sum;
  const trial=process.argv[4];
  if(trial){sum=verified(resolve(trial)).sha256;url=`file://${join(resolve(trial),file)}`;}
  else {
    const dir=mkdtempSync(join(tmpdir(),'release-formula-'));
    try{out('gh','release','download',tag,'--repo',repo,'--dir',dir);sum=verified(dir).sha256;}finally{rmSync(dir,{recursive:true,force:true});}
  }
  const target=join(resolve(argument??stop('give the folder of the Homebrew tap.')),'Formula',`${tool}.rb`);
  mkdirSync(join(target,'..'),{recursive:true});
  writeFileSync(target,readFileSync(`packaging/${tool}.rb.in`,'utf8').replace('__URL__',url).replace('__SHA256__',sum));
  console.log(`Wrote ${target}`);
} else stop('use prepare, publish or formula. See docs/releasing.md.');
