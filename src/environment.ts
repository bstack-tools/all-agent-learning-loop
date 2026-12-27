import { existsSync, lstatSync, readdirSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { builtinModules } from 'node:module';
import { hash } from './domain.js';
import { boundedRead, safePath } from './security.js';
export interface Environment {provider:'node-installed-copy-v1';supported:boolean;reason:string;node:string;inputs:Record<string,string>;dependencyFiles:Record<string,string>;identity:string}
function tree(root:string,prefix:string,result:Record<string,string>,stats:{bytes:number;files:number}):void {
  for(const entry of readdirSync(safePath(root,prefix),{withFileTypes:true})) {
    const path=`${prefix}/${entry.name}`,full=safePath(root,path),stat=lstatSync(full);
    if(stat.isSymbolicLink())throw new Error('Linked dependencies/workspaces require an external environment provider');
    if(stat.isDirectory()){if(entry.name!=='.bin')tree(root,path,result,stats);continue;}
    if(!stat.isFile()||path.endsWith('.node'))throw new Error('Native/nonregular dependency artifacts are unsupported');
    stats.bytes+=stat.size;stats.files++;
    if(stats.bytes>100*1048576||stats.files>20000||stat.size>5*1048576)throw new Error('Dependency snapshot exceeds bounded provider capacity');
    result[path]=hash(readFileSync(full));
  }
}
export function preflight(root:string,sources:string[]):Environment {
  const base={provider:'node-installed-copy-v1' as const,node:process.version,inputs:{} as Record<string,string>,dependencyFiles:{} as Record<string,string>};
  try {
    let manifest:Record<string,unknown>={};
    if(existsSync(join(root,'package.json'))) {
      manifest=JSON.parse(boundedRead(safePath(root,'package.json'),1048576)) as Record<string,unknown>;
      // Descriptive metadata does not affect the provider identity.
      base.inputs['package-requirements']=hash(JSON.stringify({dependencies:manifest.dependencies,devDependencies:manifest.devDependencies,engines:manifest.engines,type:manifest.type,workspaces:manifest.workspaces}));
    }
    if(manifest.workspaces)throw new Error('Workspace layout is unsupported by this provider; reviewed external provisioning required');
    const deps={...manifest.dependencies as object,...manifest.devDependencies as object} as Record<string,string>;
    const bare=new Set(sources.flatMap(s=>[...s.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]!)).filter(x=>!x.startsWith('.')&&!x.startsWith('/')&&!x.startsWith('node:')&&!builtinModules.includes(x)));
    for(const spec of bare){const name=spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0]!;if(!deps[name])throw new Error(`Undeclared dependency ${name}; no automatic installation`);}
    if(Object.keys(deps).length) {
      if(!existsSync(join(root,'package-lock.json')))throw new Error('Locked npm dependencies require package-lock.json');
      const lockText=boundedRead(safePath(root,'package-lock.json'),5*1048576),lock=JSON.parse(lockText) as {lockfileVersion?:number;packages?:Record<string,{version?:string;dependencies?:Record<string,string>;devDependencies?:Record<string,string>;link?:boolean;optional?:boolean}>};
      if(![2,3].includes(lock.lockfileVersion??0)||!lock.packages)throw new Error('Only npm lockfile versions 2/3 are supported');
      const declared={...lock.packages['']?.dependencies,...lock.packages['']?.devDependencies};
      for(const [name,range]of Object.entries(deps))if(declared[name]!==range)throw new Error('Manifest and lockfile disagree');
      base.inputs['package-lock.json']=hash(lockText);
      for(const [path,item]of Object.entries(lock.packages)) {
        if(!path)continue;
        if(item.link||!path.startsWith('node_modules/'))throw new Error('Workspace/linked package lock entry is unsupported');
        const packagePath=safePath(root,`${path}/package.json`);
        // npm leaves out optional packages made for another operating system.
        if(!existsSync(packagePath)){if(item.optional)continue;throw new Error(`Missing installed dependency ${path}`);}
        const installed=JSON.parse(boundedRead(packagePath,1048576)) as {version?:string};
        if(item.version!==installed.version)throw new Error(`Installed dependency version differs from lockfile: ${path}`);
      }
      if(!existsSync(join(root,'node_modules')))throw new Error('Missing installed dependencies');
      tree(root,'node_modules',base.dependencyFiles,{bytes:0,files:0});
    }
    return {...base,supported:true,reason:'Independent immutable-content copies of installed locked Node dependencies; no install or lifecycle provisioning. Browser, service, build and dynamic environment requirements remain unsupported.',identity:hash(JSON.stringify(base))};
  }catch(e){return {...base,supported:false,reason:e instanceof Error?e.message:String(e),identity:hash(JSON.stringify(base))};}
}
export function provision(root:string,target:string,environment:Environment):void {
  if(!environment.supported)throw new Error(environment.reason);
  for(const [path,digest]of Object.entries(environment.dependencyFiles)) {
    const source=safePath(root,path);if(hash(readFileSync(source))!==digest)throw new Error('Dependency contents changed after plan authorisation');
    const destination=safePath(target,path);mkdirSync(dirname(destination),{recursive:true,mode:0o700});copyFileSync(source,destination);
    if(hash(readFileSync(destination))!==digest)throw new Error('Dependency snapshot copy failed integrity check');
  }
}
