import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from './server.mjs';
const browser=process.env.ALL_BROWSER??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert(existsSync(browser),'Chrome not found; set ALL_BROWSER for the fixture harness');
const server=createApp();await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=mkdtempSync(join(tmpdir(),'all-card-chrome-'));
const chrome=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-renderer-backgrounding','--disable-background-timer-throttling','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',detached:true});
let socket,sequence=0;const pending=new Map();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function rpc(method,params={}){
  const id=++sequence;
  return await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{pending.delete(id);reject(new Error(`CDP timeout: ${method}`));},10000);
    pending.set(id,{resolve,reject,timeout});socket.send(JSON.stringify({id,method,params}));
  });
}
try {
  for(let n=0;n<200&&!existsSync(join(profile,'DevToolsActivePort'));n++){if(chrome.exitCode!==null)throw new Error(`Chrome exited ${chrome.exitCode}`);await sleep(25);}
  assert(existsSync(join(profile,'DevToolsActivePort')),'Chrome DevTools did not start');
  const [port]=readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n');
  const page=await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{const message=JSON.parse(event.data);const entry=pending.get(message.id);if(entry){clearTimeout(entry.timeout);pending.delete(message.id);message.error?entry.reject(new Error(JSON.stringify(message.error))):entry.resolve(message.result);}};
  await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Page.bringToFront');
  const html=await (await fetch(`http://127.0.0.1:${server.address().port}/`)).text();
  const frame=await rpc('Page.getFrameTree');
  await rpc('Page.setDocumentContent',{frameId:frame.frameTree.frame.id,html});
  let ready=false;
  for(let n=0;n<400;n++){const r=await rpc('Runtime.evaluate',{expression:"!!document.querySelector('#review-card')",returnByValue:true});if(r.result.value){ready=true;break;}await sleep(25);}
  assert(ready,'BROWSER_NOT_READY: card page did not finish loading');
  const initial=await rpc('Runtime.evaluate',{expression:"document.querySelector('#evidence').hidden",returnByValue:true});assert.equal(initial.result.value,true);
  const box=await rpc('Runtime.evaluate',{expression:"JSON.stringify((()=>{const r=document.querySelector('#review-card').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})())",returnByValue:true});
  const point=JSON.parse(box.result.value);
  await rpc('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await rpc('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  const state=await rpc('Runtime.evaluate',{expression:"({visible:!document.querySelector('#evidence').hidden,text:document.querySelector('#evidence').textContent})",returnByValue:true});
  assert.equal(state.result.value.visible,true,'CARD_CLICK_MUST_OPEN_EVIDENCE');assert.match(state.result.value.text,/Supporting evidence/);
  const shot=await rpc('Page.captureScreenshot',{format:'png'});writeFileSync('card-proof.png',Buffer.from(shot.data,'base64'));
  console.log('Card click opens supporting evidence; screenshot card-proof.png');
}finally{
  for(const entry of pending.values())clearTimeout(entry.timeout);socket?.close();
  try{if(chrome.pid)process.kill(-chrome.pid,'SIGKILL');}catch{}
  await new Promise(r=>server.close(r));
  for(let n=0;n<20;n++){try{rmSync(profile,{recursive:true,force:true});break;}catch{await sleep(50);}}
}
