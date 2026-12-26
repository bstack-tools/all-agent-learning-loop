'use strict';
const vscode=require('vscode');
const {execFile}=require('node:child_process');
const {isAbsolute,join}=require('node:path');
let statusItem,activeContext,busy=false;
// Executable/state settings are taken only from user/machine settings, never
// workspace-controlled settings. No terminal, shell, agent command or private state API.
function userSetting(key,fallback){const setting=vscode.workspace.getConfiguration('bstackAll').inspect(key);return setting?.globalValue??setting?.defaultValue??fallback;}
async function folder(){
  if(!vscode.workspace.isTrusted)throw new Error('ALL requires a trusted workspace');
  const folders=(vscode.workspace.workspaceFolders??[]).filter(f=>f.uri.scheme==='file');
  if(folders.length===1)return folders[0];
  return vscode.window.showWorkspaceFolderPick({placeHolder:'Choose the ALL repository/worktree'});
}
function invoke(workspace,action,args={}){
  if(!vscode.workspace.isTrusted)throw new Error('ALL requires a trusted workspace');
  const node=userSetting('nodePath','/usr/local/bin/node'),home=userSetting('dataDirectory','');
  if(!isAbsolute(node)||home&&!isAbsolute(home))throw new Error('ALL requires absolute Node/state paths in User Settings');
  const worker=join(activeContext.extensionPath,'core','dist','companion.js');
  const request={action,root:workspace.uri.fsPath,...(home?{home}:{}),...args};
  return new Promise((resolve,reject)=>{
    const child=execFile(node,['--disable-warning=ExperimentalWarning',worker],{cwd:workspace.uri.fsPath,timeout:15000,maxBuffer:65536,env:{...process.env,BSTACK_ALL_HOME:home||process.env.BSTACK_ALL_HOME}},(error,stdout)=>{
      try{const result=JSON.parse(stdout);if(result.error)reject(new Error(result.error));else if(error)reject(new Error('ALL core did not complete'));else if(result.status==='context-budget-limited')reject(new Error('ALL response budget reached; inspect a smaller page'));else resolve(result);}catch(e){reject(e);}
    });
    child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(request));
  });
}
async function textPages(workspace,action,args={}){
  let offset=0,text='';
  do{const result=await invoke(workspace,action,{...args,offset});if(typeof result.text!=='string')return JSON.stringify(result,null,2);text+=result.text;offset=result.nextOffset;if(text.length>200000)throw new Error('Inspection limit reached');}while(offset!==null&&offset!==undefined);
  return text;
}
async function showText(content){const doc=await vscode.workspace.openTextDocument({content,language:'plaintext'});await vscode.window.showTextDocument(doc,{preview:true});}
async function inspect(workspace,item){
  await showText(await textPages(workspace,'detail',{id:item.id}));
  if(!item.id.startsWith('rec_'))return;
  const selection=await vscode.window.showQuickPick(['Copy suggested task','Open suggested task','Review recommendation','Accept as separately authorised task','Dismiss','Defer 24 hours','Reopen','Complete with reviewed evidence','No new intervention needed'],{placeHolder:'ALL suggestion: no verified safeguard or execution authority'});
  if(!selection)return;
  if(selection==='Copy suggested task'||selection==='Open suggested task'){
    const text=await textPages(workspace,'task',{id:item.id});
    if(selection.startsWith('Copy')){await vscode.env.clipboard.writeText(text);vscode.window.setStatusBarMessage('ALL task copied. Authorise work in your coding agent normally.',6000);}else await showText(text);
    return;
  }
  const actions={'Review recommendation':'review','Accept as separately authorised task':'accept','Dismiss':'dismiss','Defer 24 hours':'defer','Reopen':'reopen','Complete with reviewed evidence':'complete','No new intervention needed':'no-change'};
  const reason=await vscode.window.showInputBox({prompt:selection==='Accept as separately authorised task'?'Record your separate engineering authorisation. ALL will execute nothing.':'Reason for this learning decision',ignoreFocusOut:true});
  if(!reason?.trim())return;
  await invoke(workspace,'change',{id:item.id,digest:item.digest,change:actions[selection],reason});
}
async function review(workspace){
  let offset=0;
  while(true){
    const page=await invoke(workspace,'review',{offset});
    const choices=(page.items??[]).map(item=>({label:item.description,description:`${item.kind}: ${item.status}`,detail:item.nextAction,item}));
    for(const item of page.advancedHistoricalEvidence??[])choices.push({label:`Advanced historical evidence: ${item.id}`,description:item.status,item});
    if(page.nextOffset!==null)choices.push({label:'Next page',next:page.nextOffset});
    choices.push({label:'Workspace/hook health and unsupported operations',health:true});
    const choice=await vscode.window.showQuickPick(choices,{placeHolder:`ALL learning — ${page.pendingRecommendations??0} pending. Suggestions grant no execution authority.`});
    if(!choice)return;
    if(choice.next!==undefined){offset=choice.next;continue;}
    if(choice.health){await showText(await textPages(workspace,'status')+'\nUnsupported: '+(page.unsupported??[]).join(', '));return;}
    await inspect(workspace,choice.item);return;
  }
}
async function boundary(){
  if(busy||!vscode.workspace.isTrusted)return;
  const folders=(vscode.workspace.workspaceFolders??[]).filter(f=>f.uri.scheme==='file');
  // Multi-root context is selected explicitly through commands; never guess.
  if(folders.length!==1)return;busy=true;
  try{
    const workspace=folders[0],snapshot=JSON.parse(await textPages(workspace,'status'));
    statusItem.text=!snapshot.enrolled?'ALL: not enrolled':snapshot.paused?'ALL: paused':`ALL: ${snapshot.pendingRecommendations??0} pending`;
    if(!snapshot.enrolled||snapshot.paused||!vscode.workspace.getConfiguration('bstackAll').get('notifications',true))return;
    const {notification}=await invoke(workspace,'notification');if(!notification)return;
    // Native API invocation is delivery. A dismiss leaves suggestions in review.
    const answer=vscode.window.showInformationMessage(notification.text,'Review Learning');
    await invoke(workspace,'ack',{digest:notification.digest});
    answer.then(selection=>selection==='Review Learning'?review(workspace):undefined).catch(error=>vscode.window.showErrorMessage(`ALL: ${error.message}`));
  }catch(error){statusItem.text='ALL: inspect setup';statusItem.tooltip=String(error.message);}
  finally{busy=false;}
}
function activate(context){
  activeContext=context;
  statusItem=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right,50);statusItem.text='ALL: inspect';statusItem.command='bstackAll.status';statusItem.tooltip='Local learning; native host dispatch requires manual evidence';statusItem.show();context.subscriptions.push(statusItem);
  const command=(name,fn)=>context.subscriptions.push(vscode.commands.registerCommand(name,async()=>{try{const workspace=await folder();if(workspace)await fn(workspace);}catch(error){await vscode.window.showErrorMessage(`ALL: ${error.message}`);}}));
  command('bstackAll.review',review);command('bstackAll.status',async w=>showText(await textPages(w,'status')));
  command('bstackAll.pause',async w=>{await invoke(w,'pause');await boundary();});command('bstackAll.resume',async w=>{await invoke(w,'resume');await boundary();});
  let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(boundary,1500);};
  context.subscriptions.push({dispose:()=>clearTimeout(timer)},vscode.workspace.onDidSaveTextDocument(schedule),vscode.window.onDidChangeWindowState(s=>{if(s.focused)schedule();}));
  schedule();
}
module.exports={activate};
