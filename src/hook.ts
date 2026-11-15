#!/usr/bin/env node
import { recordHealth } from './health.js';
import { realpathSync } from 'node:fs';
import { capture, readEnrolment } from './capture.js';
import { dataDirectory, inside } from './security.js';
import { Agent } from './domain.js';
let healthHome:string|undefined;let repoId:string|undefined;
// Fail-open, including unknown payloads. Drain input even when disabled to avoid a broken host pipe.
try {
  const timer=setTimeout(()=>process.exit(0),1800);timer.unref();
  const chunks:Buffer[]=[];let bytes=0,oversize=false;
  for await(const chunk of process.stdin) {
    const b=Buffer.from(chunk as Buffer);bytes+=b.length;
    if(bytes>262144){oversize=true;chunks.length=0;}else if(!oversize)chunks.push(b);
  }
  {
    const args=process.argv.slice(2);
    const get=(name:string):string|undefined=>{const i=args.indexOf(name);return i<0?undefined:args[i+1];};
    const root=realpathSync(get('--repo')??process.cwd());const home=dataDirectory(get('--data'));healthHome=home;
    if(inside(root,home))throw new Error('State directory must be outside repository');
    const repo=readEnrolment(home,root);const agent=Agent.parse(get('--agent'));
    repoId=repo?.id;
    if(oversize){recordHealth(home,'oversize',repoId);}
    else if(repo&&agent!=='manual') {
      const result=capture(home,repo,agent,JSON.parse(Buffer.concat(chunks).toString('utf8')));
      if(result.skipped==='inbox-full-or-busy')recordHealth(home,'inbox-full-or-busy',repo.id);
      if(result.output)process.stdout.write(JSON.stringify(result.output)+'\n');
    }
  }
  clearTimeout(timer);
} catch(e) {
  if(healthHome)recordHealth(healthHome,'capture-rejected',repoId);
  if(process.env.BSTACK_ALL_DEBUG==='1')process.stderr.write(`ALL capture skipped: ${e instanceof Error?e.message:'invalid payload'}\n`);
}
process.exitCode=0;
