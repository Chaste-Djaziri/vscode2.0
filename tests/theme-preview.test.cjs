// tests/theme-preview.test.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {existsSync}=require('node:fs');
if(!process.versions.electron){
 const {test}=require('node:test');
 const {spawn}=require('node:child_process');
 test('paired theme artboards render shared edits and independent appearance',{skip:process.platform!=='darwin'||!existsSync(path.join(__dirname,'../dist/index.html')),timeout:65000},async()=>{
  const data=await fs.mkdtemp(path.join(os.tmpdir(),'studio-theme-preview-'));
  try{
   const output=await new Promise((resolve,reject)=>{
    const env={...process.env,STUDIO_THEME_TEST_DATA:data};delete env.ELECTRON_RUN_AS_NODE;delete env.STUDIO_DEV;
    const child=spawn(require('electron'),[__filename],{env,stdio:['ignore','pipe','pipe']});
    let out='';const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Theme preview timeout: '+out));},58000);
    child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);
    child.once('error',e=>{clearTimeout(timer);reject(e);});
    child.once('close',code=>{clearTimeout(timer);if(code===0)resolve(out);else reject(Error(out));});
   });
   assert.match(output,/PASS: paired theme artboards/);
  }finally{await fs.rm(data,{recursive:true,force:true});}
 });
}else{
 const {app,BrowserWindow,webContents}=require('electron');
 const {inspect}=require('../electron/source-engine.cjs');
 const data=process.env.STUDIO_THEME_TEST_DATA;
 if(!data)throw Error('Use isolated theme test runner.');
 app.setPath('userData',data);
 app.on('browser-window-created',(_e,win)=>win.hide());
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(fn,label,timeout=10000){const start=Date.now();while(Date.now()-start<timeout){try{const result=await fn();if(result)return result;}catch{}await delay(100);}throw Error('Timed out: '+label);}
 (async()=>{
  const root=path.join(data,'fixture');await fs.mkdir(path.join(root,'src'),{recursive:true});
  await fs.writeFile(path.join(root,'package.json'),JSON.stringify({name:'studio-theme-fixture',private:true,scripts:{dev:'vite'},dependencies:{react:'19','react-dom':'19'},devDependencies:{vite:'6',tailwindcss:'^4.0.0'}}));
  await fs.symlink(path.join(__dirname,'../node_modules'),path.join(root,'node_modules'),'dir');
  await fs.writeFile(path.join(root,'index.html'),'<html><body style="margin:0"><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
  await fs.writeFile(path.join(root,'src/main.jsx'),'import React from "react";import {createRoot} from "react-dom/client";import App from "./App";createRoot(document.getElementById("root")).render(<App/>);');
  // Compile real Tailwind utilities on each source change without adding a test-only dependency.
  await fs.writeFile(path.join(root,'vite.config.mjs'),[
   'import {defineConfig} from "vite";import {compile} from "tailwindcss";',
   'export default defineConfig({plugins:[{name:"fixture-utilities",enforce:"pre",async transform(code,id){',
   'if(!id.endsWith("/src/App.tsx"))return;',
   'const classes=Array.from(code.matchAll(/className=(?:\\{("[^"]*")\\}|("[^"]*"))/g)).flatMap(m=>JSON.parse(m[1]??m[2]).split(/\\s+/));',
   'const css=(await compile("@tailwind utilities;")).build(classes);',
   'return "const themeCss=document.createElement(\\"style\\");themeCss.textContent="+JSON.stringify(css)+";document.head.append(themeCss);\\n"+code;',
   '}}]});'
  ].join('\n'));
  const sourceFile=path.join(root,'src/App.tsx');
  await fs.writeFile(sourceFile,'import React from "react";export default function App(){return <main className="theme-root" style={{minHeight:"100vh",backgroundColor:"#ffffff"}}></main>}');
  await fs.writeFile(path.join(data,'recent-projects.json'),JSON.stringify([root]));
  require('../electron/main.cjs');await app.whenReady();
  const win=await until(()=>BrowserWindow.getAllWindows()[0],'workspace window'),wc=win.webContents;
  const js=code=>wc.executeJavaScript(code);
  const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()');
  await until(()=>js('!!document.querySelector(".recent-item")'),'fixture project');
  await click('.recent-item');
  await until(()=>js('!!document.querySelector(".live-primary")'),'canvas start control');
  await click('.live-primary');
  await until(()=>js('!!document.querySelector("[aria-label=\\"Compare light and dark themes\\"]")'),'theme comparison control',25000);
  await click('[aria-label="Compare light and dark themes"]');
  async function guest(selector){
   const id=await js('document.querySelector('+JSON.stringify(selector)+').getWebContentsId()');
   return webContents.fromId(id);
  }
  async function state(){
   const primary=await guest('.theme-active-board webview'),secondary=await guest('.theme-companion-board webview');
   const read=w=>w.executeJavaScript('({dark:matchMedia("(prefers-color-scheme: dark)").matches,color:getComputedStyle(document.querySelector("main")).backgroundColor,buttons:document.querySelectorAll("main button").length,width:innerWidth})');
   return Promise.all([read(primary),read(secondary)]);
  }
  await until(async()=>{const [a,b]=await state();return !a.dark&&b.dark&&a.width===1440&&b.width===1440;},'independent light and dark media emulation',18000);
  assert.ok(await js('document.querySelector(".theme-active-board").getBoundingClientRect().right<document.querySelector(".theme-companion-board").getBoundingClientRect().left'),'light is left of dark');
  await until(()=>js('document.querySelector("[aria-label=\\"Theme style scope\\"] button:first-child").getAttribute("aria-pressed")==="true"'),'initial shared scope');
  await click('.theme-focus-surface');
  await until(async()=>{const [a,b]=await state();return a.dark&&!b.dark;},'activate dark artboard');
  assert.ok(await js('document.querySelector(".theme-companion-board").getBoundingClientRect().right<document.querySelector(".theme-active-board").getBoundingClientRect().left'),'light remains left after switching');
  await until(()=>js('document.querySelector("[aria-label=\\"Theme style scope\\"] button:last-child").getAttribute("aria-pressed")==="true"'),'dark override scope');
  await click('[title="Edit solid fill"]');
  await until(()=>js('!!document.querySelector("[aria-label=\\"Color #17181B\\"]")'),'paint picker');
  await click('[aria-label="Color #17181B"]');await click('.paint-apply');
  await until(async()=>inspect(await fs.readFile(sourceFile,'utf8')).nodes[0].themes.dark.backgroundColor==='#17181B','dark source override saved');
  await until(async()=>{const [a,b]=await state();return a.dark&&a.color==='rgb(23, 24, 27)'&&!b.dark&&b.color==='rgb(255, 255, 255)';},'different real computed colors');
  await click('[title="Insert components"]');
  await until(()=>js('!!document.querySelector("[data-template=primary]")'),'component library');
  await click('[data-template=primary]');
  await until(async()=>{const [a,b]=await state();return a.buttons===1&&b.buttons===1&&a.dark&&!b.dark;},'shared JSX insertion updates both previews');
  await click('[aria-label="Compare light and dark themes"]');
  await until(()=>js('!document.querySelector(".theme-companion-board")'),'exit theme comparison');
  console.log('PASS: paired theme artboards share structure and render independent colors');
  app.exit(0);
 })().catch(e=>{console.error(e);app.exit(1);});
}
