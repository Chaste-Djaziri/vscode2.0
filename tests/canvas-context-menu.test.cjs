// tests/canvas-context-menu.test.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {existsSync}=require('node:fs');

if(!process.versions.electron){
 const {test}=require('node:test');
 const {spawn}=require('node:child_process');
 test('custom canvas menu opens in the renderer and performs real source actions',{skip:process.platform!=='darwin'||!existsSync(path.join(__dirname,'../dist/index.html')),timeout:65000},async()=>{
  const data=await fs.mkdtemp(path.join(os.tmpdir(),'studio-context-menu-'));
  try{
   const output=await new Promise((resolve,reject)=>{
    const env={...process.env,STUDIO_CONTEXT_MENU_DATA:data};delete env.ELECTRON_RUN_AS_NODE;delete env.STUDIO_DEV;
    const child=spawn(require('electron'),[__filename],{env,stdio:['ignore','pipe','pipe']});
    let out='';const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Context menu timeout: '+out));},58000);
    child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);
    child.once('error',e=>{clearTimeout(timer);reject(e);});
    child.once('close',code=>{clearTimeout(timer);if(code===0)resolve(out);else reject(Error(out));});
   });
   assert.match(output,/PASS: custom canvas context menu/);
  }finally{await fs.rm(data,{recursive:true,force:true});}
 });
}else{
 const {app,BrowserWindow,webContents}=require('electron');
 const {inspect}=require('../electron/source-engine.cjs');
 const data=process.env.STUDIO_CONTEXT_MENU_DATA;
 if(!data)throw Error('Use isolated context menu runner.');
 app.setPath('userData',data);
 app.on('browser-window-created',(_e,win)=>win.hide());
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn,label,timeout=10000){
  const start=Date.now();
  while(Date.now()-start<timeout){const result=await fn();if(result)return result;await delay(90);}
  throw Error('Timed out: '+label);
 }
 (async()=>{
  const root=path.join(data,'fixture');await fs.mkdir(path.join(root,'src'),{recursive:true});
  await fs.writeFile(path.join(root,'package.json'),JSON.stringify({name:'studio-menu-fixture',private:true,scripts:{dev:'vite'},dependencies:{react:'19','react-dom':'19'},devDependencies:{vite:'6'}}));
  await fs.symlink(path.join(__dirname,'../node_modules'),path.join(root,'node_modules'),'dir');
  await fs.writeFile(path.join(root,'index.html'),'<html><body style="margin:0"><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
  await fs.writeFile(path.join(root,'src/main.jsx'),'import React from "react";import {createRoot} from "react-dom/client";import App from "./App";createRoot(document.getElementById("root")).render(<App/>);');
  const sourceFile=path.join(root,'src/App.tsx');
  const source='import React from "react";export default function App(){return <main className="menu-stage" style={{position:"relative",height:"100vh"}}><div className="tile-a" style={{position:"absolute",left:"100px",top:"100px",width:"180px",height:"100px",backgroundColor:"#7890ee"}}>First tile</div><div className="tile-b" style={{position:"absolute",left:"400px",top:"100px",width:"180px",height:"100px",backgroundColor:"#eabb77"}}>Second tile</div></main>}';
  await fs.writeFile(sourceFile,source);
  await fs.writeFile(path.join(data,'recent-projects.json'),JSON.stringify([root]));
  require('../electron/main.cjs');
  await app.whenReady();
  const win=await until(()=>BrowserWindow.getAllWindows()[0],'workspace window'),wc=win.webContents;
  const js=code=>wc.executeJavaScript(code);
  await until(()=>js('!!document.querySelector(".recent-item")'),'fixture project');
  await js('document.querySelector(".recent-item").click()');
  await until(()=>js('!!document.querySelector(".live-primary")'),'canvas start control');
  await js('document.querySelector(".live-primary").click()');
  const live=await until(()=>webContents.getAllWebContents().find(v=>v.getType()==='webview'&&v.getURL().startsWith('http://127.0.0.1:')),'website guest',25000);
  await until(()=>live.executeJavaScript('!!document.querySelector(".tile-a")').catch(()=>false),'rendered tiles',15000);
  await until(()=>live.executeJavaScriptInIsolatedWorld(1001,[{code:'!!globalThis.__studioDesign'}]).catch(()=>false),'design runtime');
  await js('window.__menuEvents=[];window.studio.onDesign(e=>window.__menuEvents.push({kind:e.kind,id:e.id,message:e.message,x:e.x,y:e.y,viewport:e.viewport,scope:e.scope}));window.__menuBlur=0;window.addEventListener("blur",()=>window.__menuBlur++)');
  await live.executeJavaScript('window.__contextEvents=[];window.addEventListener("contextmenu",e=>window.__contextEvents.push({x:e.clientX,y:e.clientY,trusted:e.isTrusted}),true)');
  live.debugger.attach('1.3');
  const opened=()=>js('!!document.querySelector(".canvas-context-menu[aria-label=\\"Component actions\\"]")');
  async function rightClick(selector){
   try{await until(async()=>{if(await opened())return true;const point=await live.executeJavaScript('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()').catch(()=>null);
    if(!point)return false;
    for(const type of ['mousePressed','mouseReleased'])await live.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'right',buttons:type==='mousePressed'?2:0,clickCount:1});
    await delay(350);return opened();
   },'custom menu for '+selector);}catch(e){console.error('HOST',await js('JSON.stringify({events:window.__menuEvents,blur:window.__menuBlur,body:document.body.innerText.slice(-2500),guest:document.querySelector(".canvas-guest")?.getBoundingClientRect().toJSON()})'));console.error('GUEST',await live.executeJavaScript('JSON.stringify({width:innerWidth,height:innerHeight,events:window.__contextEvents,point:document.querySelector(".tile-a")?.getBoundingClientRect().toJSON(),shadow:Array.from(document.querySelectorAll("body>*")).map(e=>[e.tagName,e.id,e.className])})'));throw e;}
  }
  async function action(id){await js('document.querySelector(\'[data-menu-action="'+id+'"]\').click()');await until(async()=>!await opened(),'menu closes after '+id);}
  await rightClick('.tile-a');
  const bounds=await js('(()=>{const m=document.querySelector(".canvas-context-menu"),r=m.getBoundingClientRect(),g=document.querySelector(".canvas-guest").getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:innerWidth,height:innerHeight,x:g.left+g.width*190/1440,y:g.top+g.height*150/900}})()');
  assert.ok(bounds.left>=0&&bounds.top>=0&&bounds.right<=bounds.width&&bounds.bottom<=bounds.height,'menu stays inside the app');
  assert.ok(Math.abs(bounds.left-bounds.x)<5&&Math.abs(bounds.top-bounds.y)<5,'menu anchored to zoomed cursor: '+JSON.stringify(bounds));
  assert.equal(await js('document.querySelector(".canvas-context-heading span").textContent'),'Group');
  await js('document.querySelector(\'[data-menu-action="arrange"]\').click()');
  await until(()=>js('!!document.querySelector(".canvas-context-submenu")'),'Arrange submenu');
  await action('front');
  await until(async()=>inspect(await fs.readFile(sourceFile,'utf8')).nodes.find(n=>n.attributes.className==='tile-a').stackOrder.base>0,'z-index saved');
  const read=async()=>inspect(await fs.readFile(sourceFile,'utf8'));
  assert.deepEqual((await read()).nodes.map(n=>n.attributes.className),['menu-stage','tile-a','tile-b']);
  await delay(350);
  await rightClick('.tile-a');await action('copy');
  await rightClick('.tile-b');assert.equal(await js('document.querySelector(\'[data-menu-action="paste-after"]\').disabled'),false);
  await action('paste-after');
  await until(async()=> (await read()).nodes.filter(n=>n.attributes['data-studio-item']).length===1,'copy pasted in source');
  await until(()=>live.executeJavaScript('!!document.querySelector("[data-studio-item]")').catch(()=>false),'pasted tile rendered');
  await delay(250);
  await rightClick('[data-studio-item]');await action('delete');
  await until(async()=>!(await read()).nodes.some(n=>n.attributes['data-studio-item']),'pasted tile deleted');
  await delay(350);
  await rightClick('.tile-b');
  await js('document.querySelector(".canvas-context-menu").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
  await until(async()=>!await opened(),'Escape dismisses custom menu');
  assert.equal((await read()).nodes.length,3);
  live.debugger.detach();
  console.log('PASS: custom canvas context menu');
  app.exit(0);
 })().catch(e=>{console.error(e);app.exit(1);});
}
