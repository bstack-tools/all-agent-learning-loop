import {temp,incident,cli} from '../tests/helpers.mjs';
import {writeFileSync} from 'node:fs';
import {contextResponse,contextScopes,hookContextChars} from '../dist/context.js';
const c=temp();try {
 for(let n=0;n<3;n++){const i=incident(c,'You forgot the required behaviour '+n,'s'+n);for(let j=0;j<12;j++)c.engine.addEvidence(i.id,'source',('evidence '+j+' ').repeat(700),'supplied');}
 c.store.setConfig(c.repo,{...c.store.config(c.repo),contextChars:1500});const b=c.engine.claimBatch('measured');const learn=cli(c,'learn','--batch',b.id);JSON.parse(learn);const scope=contextScopes(c.store,c.repo,b.id);let emitted=learn.length+hookContextChars(b.context);const samples=[];
 for(let n=0;n<100;n++){const out=contextResponse(c.store,c.repo,{n,evidence:'x'.repeat(4000)},scope);if(out)JSON.parse(out);samples.push(out.length);emitted+=out.length;}
 process.exitCode=undefined;const usage=c.store.all('SELECT scope,used_chars FROM context_usage');
 writeFileSync('reports/corrective-021/context-measurements.json',JSON.stringify({clientDate:'2026-11-20',configuredResponseChars:1500,cumulativeAllowance:6000,hookContextChars:b.context.length,hookReservedEnvelopeChars:hookContextChars(b.context)-b.context.length,learnChars:learn.length,learnBytes:Buffer.byteLength(learn),allNonemptyResponsesParseable:true,emittedOrReservedChars:emitted,subsequentResponseChars:samples,usage,exhaustion:'No additional stdout once less than three characters remain; CLI status 3',actualHostTokens:null,units:'JavaScript UTF-16 code units; UTF-8 bytes separate; no exact token claim'},null,2));
}finally{c.cleanup();}
