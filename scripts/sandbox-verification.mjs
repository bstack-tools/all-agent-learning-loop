import {writeFileSync} from 'node:fs';
import {temp,write,fixture,confirmed,proposal} from '../tests/helpers.mjs';
import {verificationPlan,verify} from '../dist/verification.js';
const ctx=temp(null);
try {
 write(ctx.root,'package.json','{"scripts":{"test":"node --test"}}');const refs=fixture(ctx),i=confirmed(ctx),input=proposal(ctx,i,refs);input.verification.provider='macos-seatbelt';input.verification.integrationCommand={executable:'node',args:['--test'],timeoutMs:5000};const p=ctx.engine.propose(input);
 const result=await verify(ctx.engine,p.id,verificationPlan(ctx.engine,p.id).digest);writeFileSync('reports/sandbox-verification-020.json',JSON.stringify({date:new Date().toISOString(),fixture:'Synthetic software-verification fixture; not the pending user live proposal',result},null,2));console.log(JSON.stringify({passed:result.passed,integrationPassed:result.integrationPassed,provider:result.plan.provider}));
}finally{ctx.cleanup();}
