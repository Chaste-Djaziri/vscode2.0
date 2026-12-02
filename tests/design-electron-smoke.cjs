// tests/design-electron-smoke.cjs
// Real Chromium input events against the isolated design overlay.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const {descriptors}=require('../electron/design-mapping.cjs');
const {script}=require('../electron/design-runtime.cjs');
const {edit,inspect}=require('../electron/source-engine.cjs');
const {headerLibrary:headers,sectionLibrary:sections}=require('../electron/component-library.cjs');
const {verifyCatalog}=require('./component-catalog-chromium.cjs');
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
  // Free movement snaps to the container center without changing the source order.
  config.version=4;config.dragMode='free';config.selected=data.nodes[1].id;await update();
  const geometry=await wc.executeJavaScript('(()=>{const a=document.querySelector(".first").getBoundingClientRect(),p=document.querySelector(".cards");const b=p.getBoundingClientRect();return {x:a.left+a.width/2,y:a.top+a.height/2,cx:b.left+p.clientWidth/2,cy:b.top+p.clientHeight/2,right:b.left+p.clientWidth,bottom:b.top+p.clientHeight,left:a.left,top:a.top,width:a.width,height:a.height}})()');
  await input('mousePressed',geometry.x,geometry.y,{button:'left',buttons:1,clickCount:1});
  await input('mouseMoved',geometry.cx+3,geometry.cy+2,{button:'left',buttons:1});
  const moved=await wc.executeJavaScript('(()=>{const r=document.querySelector(".first").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
  assert.ok(Math.abs(moved.x-geometry.cx)<1,'free drag snaps horizontally to parent center');
  assert.ok(Math.abs(moved.y-geometry.cy)<1,'free drag snaps vertically to parent center');
  await input('mouseReleased',geometry.cx+3,geometry.cy+2,{button:'left',buttons:0,clickCount:1});
  const move=(await update()).find(e=>e.kind==='move');assert.ok(move,'free drag emits a source operation');assert.equal(move.parentId,data.nodes[0].id);
  assert.equal(move.x,geometry.cx-geometry.x);assert.equal(move.y,geometry.cy-geometry.y);
  const movedSource=edit(source,{...move,revision:data.revision});
  assert.match(movedSource,/position: "relative"/);assert.ok(movedSource.indexOf('First')<movedSource.indexOf('Second'));
  assert.equal(await wc.executeJavaScript('document.querySelector(".first").style.translate'),'');
  await input('mousePressed',geometry.x,geometry.y,{button:'left',buttons:1,clickCount:1});
  await input('mouseMoved',geometry.right-2,geometry.bottom+80,{button:'left',buttons:1});
  const clamped=await wc.executeJavaScript('(()=>{const r=document.querySelector(".first").getBoundingClientRect();return {right:r.right,bottom:r.bottom}})()');
  assert.ok(clamped.right<=geometry.right+.1);assert.ok(clamped.bottom<=geometry.bottom+.1);
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await input('mouseReleased',geometry.right-2,geometry.bottom+80,{button:'left',buttons:0,clickCount:1});
  assert.ok(!(await update()).some(e=>e.kind==='move'),'Escape cancels the drag');
  assert.equal(await wc.executeJavaScript('document.querySelector(".first").style.translate'),'');
  await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]);
  await input('mousePressed',rects[0].x,rects[0].y,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',rects[0].x,rects[0].y,{button:'left',buttons:0,clickCount:1});
  assert.deepEqual(await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]),[]);
  const mixed='const A=()=> <h1 className="title">Edit the <code>page.tsx</code> file.</h1>';
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<h1 class="title">Edit the <code>page.tsx</code> file.</h1>'));
  const mix={enabled:true,version:5,selected:'',...descriptors(mixed)};
  const mixUpdate=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(mix)}]);
  await mixUpdate();
  const point=await wc.executeJavaScript('(()=>{const range=document.createRange();range.selectNodeContents(document.querySelector("h1").firstChild);const r=range.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  for(const count of [1,2]){await input('mousePressed',point.x,point.y,{button:'left',buttons:1,clickCount:count});await input('mouseReleased',point.x,point.y,{button:'left',buttons:0,clickCount:count});}
  await mixUpdate();
  // Select across inline elements in one editing session, keeping original code
  // and surrounding text available until the entire range is replaced.
  assert.equal(await wc.executeJavaScript('document.querySelector("h1").getAttribute("contenteditable")'),'plaintext-only');
  assert.equal(await wc.executeJavaScript('getSelection().toString()'),'Edit the page.tsx file.');
  await wc.executeJavaScript('(()=>{const h=document.querySelector("h1"),r=document.createRange();r.setStart(h.firstChild,0);r.setEnd(h.firstChild,8);const s=getSelection();s.removeAllRanges();s.addRange(r)})()');
  await wc.debugger.sendCommand('Input.insertText',{text:'Change the'});
  assert.equal(await wc.executeJavaScript('document.querySelector("h1").textContent'),'Change the page.tsx file.');
  assert.equal(await wc.executeJavaScript('document.querySelector("h1 code").textContent'),'page.tsx');
  // Select only the code run and use the actual floating toolbar.
  await wc.executeJavaScript('(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector("h1 code"));const s=getSelection();s.removeAllRanges();s.addRange(r)})()');
  const richTree=await wc.debugger.sendCommand('DOM.getDocument',{depth:-1,pierce:true});
  const richBold=findBold(richTree.root);assert.ok(richBold);
  const richModel=await wc.debugger.sendCommand('DOM.getBoxModel',{nodeId:richBold.nodeId});const rq=richModel.model.border,rx=(rq[0]+rq[4])/2,ry=(rq[1]+rq[5])/2;
  await input('mousePressed',rx,ry,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',rx,ry,{button:'left',buttons:0,clickCount:1});
  assert.ok(await wc.executeJavaScript('!!document.querySelector("h1 code span")'));
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  const richEdit=(await mixUpdate()).find(e=>e.kind==='rich-text-edit');assert.ok(richEdit);
  assert.equal(richEdit.runs.map(r=>r.text).join(''),'Change the page.tsx file.');
  assert.equal(richEdit.runs.find(r=>r.text==='page.tsx').styles.fontWeight,'400');
  assert.match(edit(mixed,{...richEdit,kind:'rich-text',revision:mix.revision}),/<code><span style=/);
  assert.equal(await wc.executeJavaScript('document.querySelector("h1").textContent'),'Edit the page.tsx file.');
  for(const count of [1,2]){await input('mousePressed',point.x,point.y,{button:'left',buttons:1,clickCount:count});await input('mouseReleased',point.x,point.y,{button:'left',buttons:0,clickCount:count});}
  await mixUpdate();await wc.debugger.sendCommand('Input.insertText',{text:'Entire heading replaced'});
  assert.equal(await wc.executeJavaScript('document.querySelector("h1").textContent'),'Entire heading replaced');
  assert.equal(await wc.executeJavaScript('document.querySelector("h1 code")'),null);
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  const whole=(await mixUpdate()).find(e=>e.kind==='rich-text-edit');assert.ok(whole);assert.equal(whole.runs.length,1);assert.deepEqual(whole.runs[0].marks,[]);
  assert.doesNotMatch(edit(mixed,{...whole,kind:'rich-text',revision:mix.revision}),/<code>/);
  // A normal click on an inline run selects its parent text block; Option
  // click selects only the inline node, for source-specific properties.
  const groups='const A=()=> <main className="container"><h1 className="headline">A <code>special</code> word</h1><p>Other text</p></main>';
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<style>body{margin:0}.container{width:700px;height:400px}.headline{width:240px;margin:0}</style><main class="container"><h1 class="headline">A <code>special</code> word</h1><p>Other text</p></main>'));
  const gd=descriptors(groups),gc={enabled:true,version:6,dragMode:'free',selected:'',...gd},gu=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(gc)}]);
  await gu();
  const gp=await wc.executeJavaScript('(()=>{const r=document.querySelector("code").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await input('mousePressed',gp.x,gp.y,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',gp.x,gp.y,{button:'left',buttons:0,clickCount:1});
  assert.equal((await gu()).find(e=>e.kind==='select').id,gd.nodes[1].id);
  await input('mousePressed',gp.x,gp.y,{button:'left',buttons:1,clickCount:1,modifiers:1});await input('mouseReleased',gp.x,gp.y,{button:'left',buttons:0,clickCount:1,modifiers:1});
  assert.equal((await gu()).find(e=>e.kind==='select').id,gd.nodes[2].id);
  await input('mousePressed',gp.x,gp.y,{button:'left',buttons:1,clickCount:1});await input('mouseMoved',gp.x+50,gp.y+80,{button:'left',buttons:1});await input('mouseReleased',gp.x+50,gp.y+80,{button:'left',buttons:0,clickCount:1});
  assert.equal((await gu()).find(e=>e.kind==='move').id,gd.nodes[1].id);
  for(const count of [1,2]){await input('mousePressed',gp.x,gp.y,{button:'left',buttons:1,clickCount:count});await input('mouseReleased',gp.x,gp.y,{button:'left',buttons:0,clickCount:count});}
  await gu();
  await wc.executeJavaScript('(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector("h1 code"));const s=getSelection();s.removeAllRanges();s.addRange(r)})()');
  const controls=await wc.debugger.sendCommand('DOM.getDocument',{depth:-1,pierce:true});
  function titled(n,title){const a=n.attributes??[];if(n.nodeName==='BUTTON'&&a[a.indexOf('title')+1]===title)return n;for(const c of [...(n.children??[]),...(n.shadowRoots??[])]){const result=titled(c,title);if(result)return result;}}
  const linkControl=titled(controls.root,'Link selected text');assert.ok(linkControl);
  const linkBox=await wc.debugger.sendCommand('DOM.getBoxModel',{nodeId:linkControl.nodeId});const lq=linkBox.model.border,lx=(lq[0]+lq[4])/2,ly=(lq[1]+lq[5])/2;
  await input('mousePressed',lx,ly,{button:'left',buttons:1,clickCount:1});await input('mouseReleased',lx,ly,{button:'left',buttons:0,clickCount:1});
  await wc.debugger.sendCommand('Input.insertText',{text:'/special'});
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  assert.equal(await wc.executeJavaScript('document.querySelector("h1 code a")?.getAttribute("href")'),'/special');
  await wc.debugger.sendCommand('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  const action=(await gu()).find(e=>e.kind==='rich-text-edit');assert.ok(action);
  const actionSource=edit(groups,{...action,kind:'rich-text',revision:gd.revision});assert.match(actionSource,/<code><a href=\{"\/special"\}>/);
  assert.match(actionSource,/<p>Other text<\/p>/);
  // A snapped flex child is centered using alignment, not an absolute offset.
  const flex='const A=()=> <main className="flexframe"><p className="child">Center me</p><p className="other">Other</p></main>';
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<style>body{margin:0}.flexframe{display:flex;flex-direction:column;align-items:flex-start;width:600px;height:300px}.child{width:120px;height:40px;margin:0}.other{margin:0}</style><main class="flexframe"><p class="child">Center me</p><p class="other">Other</p></main>'));
  const fd=descriptors(flex),fc={enabled:true,version:7,dragMode:'free',responsiveLayout:true,selected:'',...fd},fu=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(fc)}]);
  await fu();
  const fp=await wc.executeJavaScript('(()=>{const r=document.querySelector(".child").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
  await input('mousePressed',fp.x,fp.y,{button:'left',buttons:1,clickCount:1});await input('mouseMoved',300,fp.y,{button:'left',buttons:1});await input('mouseReleased',300,fp.y,{button:'left',buttons:0,clickCount:1});
  const fm=(await fu()).find(e=>e.kind==='move');assert.ok(fm);assert.deepEqual(fm.alignment,{axis:'x',value:'center'});assert.equal(fm.x,0);
  const updated=inspect(edit(flex,{...fm,revision:fd.revision})).nodes[1];assert.equal(updated.style.alignSelf,'center');
  await wc.executeJavaScript('void Object.assign(document.querySelector(".child").style,'+JSON.stringify(updated.style)+')');
  assert.equal(await wc.executeJavaScript('document.querySelector(".child").getBoundingClientRect().left'),240);
  await wc.executeJavaScript('document.querySelector(".flexframe").style.width="320px"');
  assert.equal(await wc.executeJavaScript('document.querySelector(".child").getBoundingClientRect().left'),100);
  // Drawn shapes remain draggable when a breakpoint changes their containing
  // block, and responsive moves preserve all the other device coordinates.
  let drawing='const A=()=> <main className="responsive-frame"><div className="drawing-parent"><div data-studio-drawn="test-shape" style={{position:"absolute",left:"clamp(0px, 24%, 300px)",top:"clamp(0px, 20%, 200px)",width:"400px",height:"100px",margin:"0"}}/></div></main>';
  const drawingHTML='<style>body{margin:0}.responsive-frame{position:relative;width:100%;height:520px}.drawing-parent{position:relative;margin-left:20px;width:calc(100% - 40px);height:500px}.drawing-parent>div{position:absolute;left:clamp(0px,24%,300px);top:clamp(0px,20%,200px);width:400px;height:100px;margin:0;background:#a9bbff}@media(max-width:1023px){.drawing-parent{position:static}}@media(max-width:767px){.drawing-parent>div{width:121px}}</style><main class="responsive-frame"><div class="drawing-parent"><div data-studio-drawn="test-shape"></div></div></main>';
  const savedMoves={};
  for(const [width,height,scope] of [[1440,900,'desktop'],[768,1024,'tablet'],[390,844,'mobile']]){
   await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(drawingHTML));
   // The emitted responsive class names are also present on the real host.
   const d=descriptors(drawing),shape=d.nodes.find(n=>n.attrs['data-studio-drawn']==='test-shape');
   if(shape.attrs.class)await wc.executeJavaScript('document.querySelector("[data-studio-drawn]").className='+JSON.stringify(shape.attrs.class));
   const c={enabled:true,version:8,dragMode:'free',selected:shape.id,...d};
   const u=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(c)}]);
   await u();
   const before=await wc.executeJavaScript('(()=>{const e=document.querySelector("[data-studio-drawn]"),r=e.getBoundingClientRect();return {width:innerWidth,x:r.left+r.width/2,y:r.top+r.height/2,left:r.left,top:r.top,offsetParent:e.offsetParent.className}})()');
   assert.equal(before.width,width);assert.equal(before.offsetParent,scope==='desktop'?'drawing-parent':'responsive-frame');
   await input('mousePressed',before.x,before.y,{button:'left',buttons:1,clickCount:1});
   await input('mouseMoved',before.x+37,before.y+41,{button:'left',buttons:1,modifiers:1});
   const preview=await wc.executeJavaScript('(()=>{const r=document.querySelector("[data-studio-drawn]").getBoundingClientRect();return {left:r.left,top:r.top}})()');
   assert.ok(Math.abs(preview.left-before.left-37)<1&&Math.abs(preview.top-before.top-41)<1,scope+' follows pointer');
   await input('mouseReleased',before.x+37,before.y+41,{button:'left',buttons:0,clickCount:1,modifiers:1});
   const events=await u(),move=events.find(e=>e.kind==='move');assert.ok(move,scope+' emits move: '+JSON.stringify(events));
   assert.equal(move.id,shape.id);assert.equal(move.parentId,shape.parentId);
   drawing=edit(drawing,{...move,revision:d.revision,scope,tailwind:4});
   const saved=inspect(drawing).nodes.find(n=>n.attributes['data-studio-drawn']==='test-shape');
   savedMoves[scope]=[saved.responsive[scope].left,saved.responsive[scope].top];
   for(const [device,coords] of Object.entries(savedMoves))assert.deepEqual([saved.responsive[device].left,saved.responsive[device].top],coords,device+' placement preserved');
   assert.equal(saved.style.left,'clamp(0px, 24%, 300px)');
   await wc.executeJavaScript('void Object.assign(document.querySelector("[data-studio-drawn]").style,'+JSON.stringify({left:saved.responsive[scope].left,top:saved.responsive[scope].top})+')');
   const final=await wc.executeJavaScript('(()=>{const r=document.querySelector("[data-studio-drawn]").getBoundingClientRect();return {left:r.left,top:r.top}})()');
   assert.ok(Math.abs(final.left-preview.left)<1&&Math.abs(final.top-preview.top)<1,scope+' saved coordinates match drag preview');
  }
  await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  // A copied layer must remain independently mapped, even when its visual
  // attributes and text exactly match the original.
  const base='const A=()=> <main className="menu-frame"><div className="tile">Tile</div></main>',bd=inspect(base);
  const copied=edit(base,{revision:bd.revision,id:bd.nodes[1].id,kind:'duplicate-layer'}),cd=descriptors(copied);
  const cloned=cd.nodes.find(n=>n.attrs['data-studio-item']),original=cd.nodes.find(n=>n.attrs.class==='tile'&&!n.attrs['data-studio-item']);
  assert.ok(cloned&&original);
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<style>body{margin:0}.menu-frame{padding:30px}.tile{width:160px;height:60px;background:#a9bbff;margin-bottom:20px}</style><main class="menu-frame"><div class="tile">Tile</div><div class="tile" data-studio-item="'+cloned.attrs['data-studio-item']+'">Tile</div></main>'));
  const mc={enabled:true,version:9,dragMode:'free',tool:'move',selected:'',...cd};
  const mu=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(mc)}]);
  await mu();
  const tiles=await wc.executeJavaScript('Array.from(document.querySelectorAll(".tile")).map(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})');
  for(const [i,tile] of tiles.entries()){
   await input('mousePressed',tile.x,tile.y,{button:'right',buttons:2,clickCount:1});
   await input('mouseReleased',tile.x,tile.y,{button:'right',buttons:0,clickCount:1});
   const events=await mu(),menu=events.find(e=>e.kind==='context-menu');
   assert.ok(menu,'trusted right click opens a layer menu: '+JSON.stringify(events));
   assert.equal(menu.id,i===0?original.id:cloned.id);
  }
  await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]);
  await input('mousePressed',tiles[0].x,tiles[0].y,{button:'right',buttons:2,clickCount:1});
  await input('mouseReleased',tiles[0].x,tiles[0].y,{button:'right',buttons:0,clickCount:1});
  assert.deepEqual(await wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(null)}]),[],'Interact mode does not intercept right clicks');

  // Compile the actual generated JSX and render it in real Chromium.
  const ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
  const {matchElements}=require('../electron/design-runtime.cjs');
  const headerBase='export default function App(){return <main className="header-fixture" style={{minHeight:"100vh",width:"100%"}}></main>}';
  const baseDoc=inspect(headerBase);
  function htmlFor(source){
   const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,exports={};
   new Function('require','exports',code)(require,exports);
   return '<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font:16px Arial,sans-serif}</style>'+renderToStaticMarkup(React.createElement(exports.default));
  }
  for(const preset of headers){
   const source=edit(headerBase,{revision:baseDoc.revision,id:baseDoc.nodes[0].id,kind:'insert',value:preset.id}),d=descriptors(source);
   await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(source)));
   for(const width of [1440,960,768,390,320]){
    await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    const result=await wc.executeJavaScript('(()=>{const h=document.querySelector("header"),r=h.getBoundingClientRect();return {width:innerWidth,scroll:document.documentElement.scrollWidth,height:r.height,overflow:Array.from(h.querySelectorAll("*")).filter(e=>{const b=e.getBoundingClientRect();return b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1}).map(e=>e.textContent)}})()');
    assert.equal(result.width,width);
    assert.ok(result.scroll<=width+1&&result.overflow.length===0,preset.id+' at '+width+': '+JSON.stringify(result));
    if(width===960)assert.ok(result.height<=preset.previewHeight+1,preset.id+' fits its preview height');
   }
   const mapped=await wc.executeJavaScript('Array.from(('+matchElements.toString()+')('+JSON.stringify(d.nodes)+',document).keys())');
   assert.equal(mapped.length,d.nodes.length,preset.id+' all children mapped');
  }
  // Real trusted HTML drag/drop from a component palette into the canvas.
  await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:600,deviceScaleFactor:1,mobile:false});
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(headerBase)));
  const hd=descriptors(headerBase),hc={enabled:true,version:10,tool:'move',selected:'',...hd},hu=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:script(hc)}]);
  await hu();
  const headerDragData={items:[{mimeType:'application/x-studio-component',data:'headerclassic'}],dragOperationsMask:1};
  for(const type of ['dragEnter','dragOver','drop'])await wc.debugger.sendCommand('Input.dispatchDragEvent',{type,x:120,y:80,data:headerDragData});
  const dropEvents=await hu(),drop=dropEvents.find(e=>e.kind==='insert');
  assert.ok(drop,'header palette drop produces a source insertion: '+JSON.stringify(dropEvents));
  assert.equal(drop.id,hd.nodes[0].id);assert.equal(drop.value,'headerclassic');
  const droppedHeader=edit(headerBase,{...drop,revision:hd.revision});
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(droppedHeader)));
  assert.equal(await wc.executeJavaScript('document.querySelector("header").getAttribute("data-studio-name")'),'Classic header');
  // Check every section against real viewport geometry, not only its JSX tree.
  for(const preset of sections){
   const source=edit(headerBase,{revision:baseDoc.revision,id:baseDoc.nodes[0].id,kind:'insert',value:preset.id}),d=descriptors(source);
   await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(source)));
   for(const width of [1440,960,768,390,320]){
    await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    const result=await wc.executeJavaScript('(()=>{const h=document.querySelector("main > section, main > footer"),r=h.getBoundingClientRect();return {width:innerWidth,scroll:document.documentElement.scrollWidth,height:r.height,overflow:Array.from(h.querySelectorAll("*")).filter(e=>{const b=e.getBoundingClientRect();return b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1}).map(e=>e.getAttribute("data-studio-name"))}})()');
    assert.equal(result.width,width);
    assert.ok(result.height>0&&result.scroll<=width+1&&result.overflow.length===0,preset.id+' at '+width+': '+JSON.stringify(result));
   }
   const mapped=await wc.executeJavaScript('Array.from(('+matchElements.toString()+')('+JSON.stringify(d.nodes)+',document).keys())');
   assert.equal(mapped.length,d.nodes.length,preset.id+' all children mapped');
  }
  await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:600,deviceScaleFactor:1,mobile:false});
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(headerBase)));
  await hu();
  const sectionDragData={items:[{mimeType:'application/x-studio-component',data:'sectionherosplit'}],dragOperationsMask:1};
  for(const type of ['dragEnter','dragOver','drop'])await wc.debugger.sendCommand('Input.dispatchDragEvent',{type,x:120,y:80,data:sectionDragData});
  const sectionDrop=(await hu()).find(e=>e.kind==='insert');
  assert.ok(sectionDrop,'section palette drop creates a source insertion');
  assert.equal(sectionDrop.id,hd.nodes[0].id);assert.equal(sectionDrop.value,'sectionherosplit');
  const sectionSource=edit(headerBase,{...sectionDrop,revision:hd.revision});
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(sectionSource)));
  assert.equal(await wc.executeJavaScript('document.querySelector("section").getAttribute("data-studio-name")'),'Split product hero');
  console.log('PASS: 24 section designs at five viewport widths, unique mapping, and trusted palette drop');
  await verifyCatalog(wc,headerBase,htmlFor,hu);
  await wc.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  console.log('PASS: ten editable headers at five viewport widths, unique mapping, and trusted palette drop');
  console.log('PASS: isolated Chromium selection, computed styles, drag, JSX mutation and responsive drawn movement');
  wc.debugger.detach();win.destroy();app.exit(0);
 }catch(e){console.error(e);win.destroy();app.exit(1);}
}).catch(e=>{console.error(e);app.exit(1);});
