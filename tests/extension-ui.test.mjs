import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {temp,incident} from './helpers.mjs';
import {Learning} from '../dist/learning.js';
const require=createRequire(import.meta.url);
// Native API-shaped mocks + actual core worker processes. This does not run the
// VS Code extension host or establish compatibility with official coding agents.
test('U01: native UI mock exercises notification, task copy, pause and workspace trust with actual core protocol',async t=>{
 const ctx=temp(t),i=incident(ctx),learning=new Learning(ctx.engine);learning.recommend({incidentId:i.id,failure:'Missing card interaction',evidenceIds:ctx.engine.evidence(i.id).map(e=>e.id),expectedBehaviour:'Click opens panel',scope:{kind:'repository',target:ctx.repo.id},rootCauseHypotheses:[],preventionMechanism:'Inspect interaction coverage',rationale:'Observable contract',uncertainty:'Need review',maintenanceBurden:'Small check',nextAction:'Review coverage in the normal agent task'});
 const bundle=join(ctx.base,'extension');mkdirSync(join(bundle,'core'),{recursive:true});cpSync('dist',join(bundle,'core','dist'),{recursive:true});cpSync('package.json',join(bundle,'core','package.json'));mkdirSync(join(bundle,'core','node_modules'));cpSync('node_modules/zod',join(bundle,'core','node_modules','zod'),{recursive:true});
 const commands=new Map(),notices=[],errors=[],documents=[],status={show(){},dispose(){}},workspace={uri:{scheme:'file',fsPath:ctx.root}},listeners={};let copied='',calls=0,finished=0;const subscriptions=[];
 const dispose=()=>({dispose(){}});
 const mock={StatusBarAlignment:{Right:1},workspace:{isTrusted:true,workspaceFolders:[workspace],getConfiguration:()=>({inspect:key=>({globalValue:key==='nodePath'?process.execPath:key==='dataDirectory'?ctx.home:undefined,workspaceValue:key==='nodePath'?'/tmp/SHOULD_NOT_RUN':undefined}),get:()=>true}),onDidSaveTextDocument:cb=>(listeners.save=cb,dispose()),openTextDocument:async doc=>(documents.push(doc),doc)},window:{createStatusBarItem:()=>status,onDidChangeWindowState:cb=>(listeners.focus=cb,dispose()),showWorkspaceFolderPick:async()=>workspace,showInformationMessage:async text=>(notices.push(text),undefined),showErrorMessage:async text=>errors.push(text),showQuickPick:async items=>typeof items[0]==='string'?'Copy suggested task':items[0],showTextDocument:async()=>{},setStatusBarMessage:()=>{},showInputBox:async()=>{throw new Error('Copy must not request authorisation')}},commands:{registerCommand:(name,callback)=>(commands.set(name,callback),dispose())},env:{clipboard:{writeText:async value=>{copied=value;}}}};
 const wrappedRequire=name=>name==='vscode'?mock:name==='node:child_process'?{execFile(...args){calls++;const done=args.pop();return require(name).execFile(...args,(...result)=>{finished++;done(...result);});}}:require(name);
 const sandbox={require:wrappedRequire,module:{exports:{}},process,setTimeout,clearTimeout};vm.runInNewContext(readFileSync('extension/extension.cjs','utf8'),sandbox,{filename:resolve('extension/extension.cjs')});sandbox.module.exports.activate({extensionPath:bundle,subscriptions});t.after(()=>subscriptions.forEach(d=>d.dispose()));
 // Wait for the core processes to finish, however busy the computer is.
 const settled=async more=>{const target=calls+more,end=Date.now()+60000;for(let quiet=0;quiet<3;){assert(Date.now()<end,'the core processes did not finish');await delay(50);quiet=calls>=target&&finished===calls?quiet+1:0;}};
 await settled(3);assert.equal(errors.length,0);assert.equal(notices.length,1);assert.match(status.text,/1 pending/);listeners.save();await settled(2);assert.equal(notices.length,1);
 await commands.get('bstackAll.review')();assert.match(copied,/grants no authority/);assert.match(copied,/separately authorise/);assert.equal(ctx.store.one('SELECT COUNT(*) n FROM proposals').n,0);assert.equal(errors.length,0);
 await commands.get('bstackAll.pause')();assert.match(status.text,/paused/);assert.equal(learning.notification('vscode'),null);await commands.get('bstackAll.resume')();assert.match(status.text,/1 pending/);assert.equal(notices.length,1);
 const before=calls;mock.workspace.isTrusted=false;await commands.get('bstackAll.review')();assert.equal(calls,before);assert.match(errors.at(-1),/trusted workspace/);assert.equal(documents[0].language,'plaintext');
});
