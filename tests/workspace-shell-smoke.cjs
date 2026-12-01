// tests/workspace-shell-smoke.cjs
// Exercise the real packaged renderer and native preview with isolated user data.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const data=process.env.STUDIO_SHELL_SMOKE_DATA;
if(!data)throw Error('Use the isolated smoke-test runner.');
app.setPath('userData',data);
app.on('browser-window-created',(_event,win)=>win.hide());
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=12000){
 const start=Date.now();while(Date.now()-start<timeout){const value=await fn();if(value)return value;await delay(80);}throw Error('Timed out: '+label);
}
(async()=>{
 const root=path.join(data,'fixture');await fs.mkdir(path.join(root,'src'),{recursive:true});
 await fs.writeFile(path.join(root,'package.json'),JSON.stringify({name:'studio-shell-fixture',private:true,scripts:{dev:'vite'},dependencies:{react:'19','react-dom':'19'},devDependencies:{vite:'6'}}));
 await fs.symlink(path.join(__dirname,'../node_modules'),path.join(root,'node_modules'),'dir');
 await fs.writeFile(path.join(root,'index.html'),'<html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
 await fs.writeFile(path.join(root,'src/main.jsx'),'import React from "react";import {createRoot} from "react-dom/client";import App from "./App";createRoot(document.getElementById("root")).render(<App/>);');
 const sourceFile=path.join(root,'src/App.tsx');await fs.writeFile(sourceFile,'import React from "react";export default function App(){return <main className="hero"><h1>Workspace fixture</h1><p>Editable words</p></main>}');
 await fs.writeFile(path.join(data,'recent-projects.json'),JSON.stringify([root]));
 require('../electron/main.cjs');
 await app.whenReady();
 const win=await until(()=>BrowserWindow.getAllWindows()[0],'application window');
 const wc=win.webContents;
 const js=code=>wc.executeJavaScript(code);
 await until(()=>js('!!document.querySelector(".recent-item")'),'recent project');
 await js('document.querySelector(".recent-item").click()');
 await until(()=>js('!!document.querySelector(".layer-row")'),'layers');
 assert.equal(await js('document.querySelector(".studio-header .canvas-modes button").textContent'),'Canvas');
 assert.equal(await js('!!document.querySelector(".explorer-section .file-explorer")&&!!document.querySelector(".layers-panel")'),true);
 assert.equal(await js('getComputedStyle(document.querySelector(".code")).display'),'none');
 await js('document.querySelector(".inspector-tabs button:nth-child(2)").click()');
 await until(()=>js('!!document.querySelector(".source-details")'),'Source tab');
 await js('document.querySelector(".inspector-tabs button:first-child").click()');
 await js('document.querySelector(".layout-segment button:nth-child(2)").click()');
 await until(async()=> (await fs.readFile(sourceFile,'utf8')).includes('display: "flex"'),'source-backed display change');
 await until(()=>js('!document.querySelector(".header-history button:first-child").disabled'),'undo available');
 await js('document.querySelector(".header-history button:first-child").click()');
 await until(async()=> !(await fs.readFile(sourceFile,'utf8')).includes('display: "flex"'),'undo');
 await until(()=>js('!document.querySelector(".header-history button:nth-child(2)").disabled'),'redo available');
 await js('document.querySelector(".header-history button:nth-child(2)").click()');
 await until(async()=> (await fs.readFile(sourceFile,'utf8')).includes('display: "flex"'),'redo');
 await until(()=>js('!document.querySelector(".header-history button:first-child").disabled'),'edit complete');
 await js('document.querySelector(".live-primary").click()');
 const view=await until(()=>win.contentView.children.find(v=>v.webContents&&v.webContents!==wc&&v.webContents.getURL().startsWith('http://127.0.0.1:')),'native browser view',25000);
 await until(()=>view.webContents.executeJavaScript('document.body?.textContent?.includes("Workspace fixture")').catch(()=>false),'rendered Vite website',20000);
 await until(()=>js('!!document.querySelector(".canvas-dock")&&document.querySelector(".live-frame").getBoundingClientRect().width>100'),'framed artboard');
 await js('document.querySelector(".dock-devices button:nth-child(3)").click()');
 await until(()=>view.webContents.executeJavaScript('Math.abs(innerWidth-390)<12').catch(()=>false),'mobile viewport');
 await js('document.querySelector(".studio-header .canvas-modes button:nth-child(3)").click()');
 await until(()=>js('getComputedStyle(document.querySelector(".code")).display!=="none"&&getComputedStyle(document.querySelector(".studio-inspector")).display==="none"'),'code workspace');
 console.log('PASS: real workspace shell, stacked trees, inspector, undo/redo, Vite artboard and mobile viewport');
 win.close();app.exit(0);
})().catch(error=>{console.error(error);for(const win of BrowserWindow.getAllWindows())win.close();app.exit(1);});
