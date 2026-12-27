import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const base=mkdtempSync(join(tmpdir(),'all-030-upgrade-')),prefix=join(base,'install'),root=join(base,'project'),home=join(base,'private');mkdirSync(prefix);mkdirSync(root);mkdirSync(home,{mode:0o700});
const artifact=resolve('bstack-all-1.1.0.tgz');
const install=path=>execFileSync('npm',['install','--prefix',prefix,'--ignore-scripts','--no-audit','--no-fund','--cache','/private/tmp/all-030-pack-cache',...(process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?['--offline',process.env.BSTACK_ALL_SMOKE_ZOD_TGZ]:[]),path],{stdio:['ignore','pipe','pipe'],timeout:60000});
const cli=(...args)=>JSON.parse(execFileSync(join(prefix,'node_modules','.bin','bstack-all'),[...args,'--repo',root,'--data',home,'--json'],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'},stdio:['ignore','pipe','pipe']}));
try{
 install(resolve('bstack-all-0.2.1-rc.1.tgz'));cli('init','--agents','manual');cli('learn','--text','You forgot the required card interaction');cli('pause');
 let db=new DatabaseSync(join(home,'all.sqlite'));assert.equal(db.prepare('PRAGMA user_version').get().user_version,5);const incidents=db.prepare('SELECT * FROM incidents').all(),observations=db.prepare('SELECT * FROM observations').all(),audits=db.prepare('SELECT * FROM audit').all();db.close();
 install(artifact);assert.equal(cli('--version'),'bstack ALL 1.1.0');assert.equal(cli('status').paused,true);
 db=new DatabaseSync(join(home,'all.sqlite'));assert.equal(db.prepare('PRAGMA user_version').get().user_version,6);assert.deepEqual(db.prepare('SELECT * FROM incidents').all(),incidents);assert.deepEqual(db.prepare('SELECT * FROM observations').all(),observations);assert.deepEqual(db.prepare('SELECT * FROM audit').all(),audits);db.close();
 cli('resume');const review=cli('review');const incident=review.items[0].id;const evidence=cli('incident',incident).evidence[0].id;const repoId=cli('learn').repositoryId;
 const input={incidentId:incident,failure:'Required card interaction omitted',evidenceIds:[evidence],expectedBehaviour:'Click opens evidence',scope:{kind:'repository',target:repoId},rootCauseHypotheses:[],preventionMechanism:'Review existing interaction coverage',rationale:'Public behaviour was corrected',uncertainty:'Synthetic supplied evidence only',maintenanceBurden:'Small check if missing',nextAction:'Separately authorise ordinary engineering if useful'};
 const path=join(base,'recommendation.json');writeFileSync(path,JSON.stringify(input));const r=cli('recommend','--input',path);assert.equal(r.reviewStatus,'provisional');assert.equal(cli('review').pendingRecommendations,1);assert.match(cli('recommendation',r.id,'task').text,/separately authorise/);
 cli('pause');assert.equal(cli('notifications').notification,null);cli('resume');assert(cli('notifications').notification);cli('uninstall');
 const report={date:'2026-11-20',timezone:'Asia/Singapore',from:'0.2.1-rc.1 actual local tarball/schema 5',to:'1.1.0 actual local tarball/schema 6',artifact:'bstack-all-1.1.0.tgz',sha256:createHash('sha256').update(readFileSync(artifact)).digest('hex'),privateFixtureOnly:true,originalIncidentBytesPreserved:true,originalObservationBytesPreserved:true,originalAuditRowsPreserved:true,pausePreserved:true,installedRecommendationWorkflow:true,applicationExecuted:false,dependencyProvisioning:process.env.BSTACK_ALL_SMOKE_ZOD_TGZ?'explicit offline installed Zod 4.1.12 tarball':'registry/cache',hostDispatch:'Not exercised; core installation/upgrade only'};
 writeFileSync(process.argv[2]??'reports/learning-030/upgrade-corrective.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{rmSync(base,{recursive:true,force:true});}
