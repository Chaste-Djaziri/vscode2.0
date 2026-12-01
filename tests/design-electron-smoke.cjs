// tests/design-electron-smoke.cjs
// Real Chromium input events against the isolated design overlay.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const {descriptors}=require('../electron/design-mapping.cjs');
const {script}=require('../electron/design-runtime.cjs');
const {edit}=require('../electron/source-engine.cjs');
if(process.env.STUDIO_DESIGN_SMOKE_DATA)app.setPath('userData',process.env.STUDIO_DESIGN_SMOKE_DATA);
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:800,height:600,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 const wc=win.webContents;
 try{
  const source='const App=()=> <main className="cards"><div className="first">First</div><div className="second">Second</div></main>';
  const data=descriptors(source),config={enabled:true,version:1,selected:'',...data};
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<style>body{margin:0}.cards{padding:30px}.first,.second{display:block;width:220px;height:60px;margin-bottom:12px;background:#eee;color:#222}</style><main class="cards"><div class="first">First</div><div class="second">Second</div></main>'));
  const update=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(config)}]);
  assert.deepEqual(await update(),[]);
  const rects=await wc.executeJavaScript('[".first",".second"].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,bottom:r.bottom-5}})');
  wc.debugger.attach('1.3');
  const input=(type,x,y,extra={})=>wc.debugger.sendCommand('Input.dispatchMouseEvent',{type,x,y,...extra});
  await input('mousePressed',rects[0].x,rects[0].y,{button:'left',buttons:1,clickCount:1});
  await input('mouseReleased',rects[0].x,rects[0].y,{button:'left',buttons:0,clickCount:1});
  const selected=await update();assert.equal(selected[0]?.kind,'select');assert.equal(selected[0]?.id,data.nodes[1].id);assert.equal(selected[0]?.computed?.width,'220px');
  await input('mousePressed',rects[0].x,rects[0].y,{button:'left',buttons:1,clickCount:1});
  await input('mouseMoved',rects[1].x,rects[1].bottom,{button:'left',buttons:1});
  await input('mouseReleased',rects[1].x,rects[1].bottom,{button:'left',buttons:0,clickCount:1});
  const dropped=await update();assert.equal(dropped[0]?.kind,'reorder');assert.equal(dropped[0]?.targetId,data.nodes[2].id);assert.equal(dropped[0]?.placement,'after');
  const reordered=edit(source,{...dropped[0],revision:data.revision,kind:'reorder'});assert.ok(reordered.indexOf('Second')<reordered.indexOf('First'));
  const styled=edit(source,{revision:data.revision,id:selected[0].id,kind:'style',key:'color',value:'red'});assert.ok(styled.includes('style={{color: "red"}}'));
  const dragData={items:[{mimeType:'application/x-studio-component',data:'heading'}],dragOperationsMask:1};
  await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragEnter',x:rects[0].x,y:rects[0].y,data:dragData});
  await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'dragOver',x:rects[0].x,y:rects[0].y,data:dragData});
  await wc.debugger.sendCommand('Input.dispatchDragEvent',{type:'drop',x:rects[0].x,y:rects[0].y,data:dragData});
  const inserted=(await update()).find(e=>e.kind==='insert');assert.equal(inserted?.id,data.nodes[0].id);assert.equal(inserted?.value,'heading');assert.match(edit(source,{...inserted,revision:data.revision}),/<h2>New heading<\/h2>/);
  // The selected element's corner is an interactive resize handle.
  config.version=2;config.selected=data.nodes[1].id;await update();
  const corner=await wc.executeJavaScript('(()=>{const r=document.querySelector(".first").getBoundingClientRect();return {x:r.right,y:r.bottom}})()');
  await input('mousePressed',corner.x,corner.y,{button:'left',buttons:1,clickCount:1});
  await input('mouseMoved',corner.x+40,corner.y+20,{button:'left',buttons:1});
  await input('mouseReleased',corner.x+40,corner.y+20,{button:'left',buttons:0,clickCount:1});
  const resized=await update();assert.equal(resized[0]?.kind,'resize');assert.equal(resized[0]?.width,260);assert.equal(resized[0]?.height,80);
  const resizedSource=edit(source,{...resized[0],revision:data.revision});assert.ok(resizedSource.includes('width: "260px"')&&resizedSource.includes('height: "80px"'));
  // Shift constrains the original aspect ratio during a corner resize.
  await update();
  await input('mousePressed',corner.x,corner.y,{button:'left',buttons:1,clickCount:1});
  await input('mouseMoved',corner.x+44,corner.y+2,{button:'left',buttons:1,modifiers:8});
  await input('mouseReleased',corner.x+44,corner.y+2,{button:'left',buttons:0,clickCount:1,modifiers:8});
  const proportional=(await update()).find(e=>e.kind==='resize');assert.equal(proportional?.width,264);assert.equal(proportional?.height,72);
  config.version=3;await update();
  for(const count of [1,2]){await input('mousePressed',rects[0].x,rects[0].y,{button:'left',buttons:1,clickCount:count});await input('mouseReleased',rects[0].x,rects[0].y,{button:'left',buttons:0,clickCount:count});}
  await update();
  assert.equal(await wc.executeJavaScript('document.querySelector(".first").getAttribute("contenteditable")'),'plaintext-only');
  await wc.debugger.sendCommand('Input.insertText',{text:'New & better'});
  assert.equal(await wc.executeJavaScript('document.querySelector(".first").textContent'),'New & better');
  const tree=await wc.debugger.sendCommand('DOM.getDocument',{depth:-1,pierce:true});
  function findBold(n){const a=n.attributes??[];if(n.nodeName==='BUTTON'&&a[a.indexOf('title')+1]==='Bold')return n;for(const c of [...(n.children??[]),...(n.shadowRoots??[])]){const result=findBold(c);if(result)return result;}}
  const bold=findBold(tree.root);assert.ok(bold,'floating formatting toolbar');
  const model=await wc.debugger.sendCommand('DOM.getBoxModel',{nodeId:bold.nodeId});const q=model.model.border,bx=(q[0]+q[4])/2,by=(q[1]+q[5])/2;
  await input('mousePressed',bx,by,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',bx,by,{button:'left',buttons:0,clickCount:1});

  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  const textEdit=(await update()).find(e=>e.kind==='text-edit');assert.equal(textEdit?.value,'New & better');assert.equal(textEdit?.styles?.fontWeight,'700');
  assert.ok(edit(source,{...textEdit,revision:data.revision,kind:'text'}).includes('{"New & better"}'));
  await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]);
  await input('mousePressed',rects[0].x,rects[0].y,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',rects[0].x,rects[0].y,{button:'left',buttons:0,clickCount:1});
  assert.deepEqual(await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]),[]);
  const mixed='const A=()=> <h1 className="title">Edit the <code>page.tsx</code> file.</h1>';
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<h1 class="title">Edit the <code>page.tsx</code> file.</h1>'));
  const mix={enabled:true,version:4,selected:'',...descriptors(mixed)};
  const mixUpdate=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(mix)}]);
  await mixUpdate();
  const point=await wc.executeJavaScript('(()=>{const range=document.createRange();range.selectNodeContents(document.querySelector("h1").firstChild);const r=range.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  for(const count of [1,2]){await input('mousePressed',point.x,point.y,{button:'left',buttons:1,clickCount:count});await input('mouseReleased',point.x,point.y,{button:'left',buttons:0,clickCount:count});}
  await mixUpdate();await wc.debugger.sendCommand('Input.insertText',{text:'Change the'});assert.equal(await wc.executeJavaScript('document.querySelector("h1").textContent'), 'Change the page.tsx file.');assert.equal(await wc.executeJavaScript('document.querySelector("h1 code").textContent'), 'page.tsx');await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  const segment=(await mixUpdate()).find(e=>e.kind==='text-edit');assert.equal(segment?.segment,0);assert.equal(segment?.value,'Change the');assert.ok(edit(mixed,{...segment,kind:'text-segment',revision:mix.revision}).includes('{"Change the "}<code>page.tsx</code>'));
  console.log('PASS: isolated Chromium selection, computed styles, drag, JSX mutation and interaction mode');
  wc.debugger.detach();win.destroy();app.exit(0);
 }catch(e){console.error(e);win.destroy();app.exit(1);}
}).catch(e=>{console.error(e);app.exit(1);});
