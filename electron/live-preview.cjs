// electron/live-preview.cjs
const {WebContentsView,View}=require('electron');
const {spawn}=require('node:child_process');
const net=require('node:net');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {script:designScript}=require('./design-runtime.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function devCommand(pkg,port){
 if(!pkg||typeof pkg.scripts?.dev!=='string')throw Error('This project has no npm dev script.');
 const deps={...pkg.dependencies,...pkg.devDependencies};
 if(deps.next)return ['run','dev','--','--hostname','127.0.0.1','--port',String(port)];
 if(deps.vite)return ['run','dev','--','--host','127.0.0.1','--port',String(port),'--strictPort'];
 throw Error('Live preview currently supports Next.js and Vite projects.');
}
function freePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});}
function listening(port){return new Promise(resolve=>{const s=net.connect({host:'127.0.0.1',port});let done=false;const finish=v=>{if(done)return;done=true;s.destroy();resolve(v);};s.setTimeout(500);s.once('connect',()=>finish(true));s.once('error',()=>finish(false));s.once('timeout',()=>finish(false));});}
function cleanOutput(s){return String(s).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\r/g,'\n');}
function localRoute(origin,route){
 if(typeof route!=='string'||route.length>4096||!route.startsWith('/')||route.startsWith('//')||/[\\\x00-\x20\x7f]/.test(route))throw Error('Enter a local route beginning with /.');
 const url=new URL(route,origin);if(url.origin!==origin)throw Error('Only local preview routes are supported.');return url.href;
}
// Editor-only isolation: keep each panel at the real device viewport, not at
// the width of the entire drawing. Never write these styles into user source.
function paperPanel(name){
 const id='__studio_paper_panel_css';
 let style=document.getElementById(id);
 if(!name){style?.remove();for(const sheet of document.querySelectorAll('style[data-studio-paper-css][data-studio-preview-muted]')){sheet.removeAttribute('data-studio-preview-muted');if(sheet.sheet)sheet.sheet.disabled=false;}return true;}
 // The generated scroll track is for the website, never the isolated design board.
 for(const sheet of document.querySelectorAll('style[data-studio-paper-css]'))if(sheet.sheet&&!sheet.sheet.disabled){sheet.sheet.disabled=true;sheet.setAttribute('data-studio-preview-muted','');}
 const panel='[data-studio-paper="'+name+'"]';
 if(!style){style=document.createElement('style');style.id=id;document.head.appendChild(style);}
 style.textContent=`
 [data-studio-paper="page"] > :not(${panel}):not(:has(${panel})){display:none!important}
 [data-studio-paper="page"] [data-studio-paper^="run-"],
 [data-studio-paper="page"] [data-studio-paper^="track-"]{position:static!important;display:block!important;padding:0!important;height:auto!important;min-height:0!important;overflow:visible!important}
 [data-studio-paper^="track-"] > :not(${panel}){display:none!important}
 ${panel}{animation:none!important;translate:none!important;visibility:visible!important}
 `;
 window.scrollTo({top:0,left:0,behavior:'instant'});
 return !!document.querySelector(panel);
}
const paperName=name=>typeof name==='string'&&/^(original|section-[a-z0-9-]+|space)$/.test(name);
const paperCode=name=>'('+paperPanel.toString()+')('+JSON.stringify(name)+')';
class LivePreview{
 constructor(win,emit,emitDesign=()=>{}){this.win=win;this.emit=emit;this.emitDesign=emitDesign;this.current=null;this.bounds=null;this.enabled=true;this.paperMode=false;this.paperFocus=null;this.covered=false;this.coverGeneration=0;this.design=null;this.designVersion=0;this.comparison=[];this.clipHost=null;this.theme=null;this.themeGuest=null;this.themeDebuggers=new WeakSet();this.themeQueue=Promise.resolve();}
 send(state,extra={}){if(!this.win.isDestroyed())this.emit({state,consoleLogs:this.current?.consoleLogs??'',route:this.current?.route??'/',partition:this.current?.partition,...extra});}
 async start(root,route='/'){
  this.stop(false);this.enabled=true;
  const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
  const port=await freePort(),args=devCommand(pkg,port);
  const local=path.join(root,'node_modules','.bin',pkg.dependencies?.next||pkg.devDependencies?.next?'next':'vite');
  try{await fs.access(local);}catch{throw Error('Project dependencies are missing. Run npm install in this project first.');}
  const origin='http://127.0.0.1:'+port;
  const initialRoute=new URL(localRoute(origin,route));
  const env={...process.env,PATH:[process.env.PATH,'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].filter(Boolean).join(path.delimiter),NEXT_TELEMETRY_DISABLED:'1',FORCE_COLOR:'0'};
  delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn('npm',args,{cwd:root,env,detached:process.platform!=='win32',shell:false,stdio:['ignore','pipe','pipe']});
  const run={child,origin,port,partition:'preview-'+crypto.randomUUID(),view:null,ready:false,route:initialRoute.pathname+initialRoute.search+initialRoute.hash,logs:'',consoleLogs:'',consoleTimer:null};this.current=run;
  this.send('starting',{url:origin,logs:'$ npm '+args.join(' ')+'\n'});
  const output=chunk=>{if(this.current!==run)return;run.logs=(run.logs+cleanOutput(chunk)).slice(-24000);this.send(run.ready?'ready':'starting',{url:origin,logs:run.logs});};
  child.stdout.on('data',output);child.stderr.on('data',output);
  child.once('error',e=>{if(this.current===run){this.stop(false);this.send('error',{message:e.message,logs:run.logs});}});
  child.once('exit',(code,signal)=>{if(this.current===run){this.stop(false);this.send('error',{message:'Development server stopped ('+(code??signal)+').',logs:run.logs});}});
  void this.wait(run);return origin;
 }
 async wait(run){
  for(let i=0;i<240;i++){
   if(this.current!==run)return;
   if(await listening(run.port)){
    if(this.current!==run)return;
    try{this.attach(run);}catch(e){this.stop(false);this.send('error',{message:e.message,logs:run.logs});}return;
   }
   await delay(500);
  }
  if(this.current===run){this.stop(false);this.send('error',{message:'Development server did not become ready.',logs:run.logs});}
 }
 attach(run){run.ready=true;this.send('ready',{url:run.origin,logs:run.logs});}
 allowGuest(event,prefs,params){
  const run=this.current;
  if(!run?.ready||(![run.partition,run.partition+'-theme',...[0,1,2].map(i=>run.partition+'-compare-'+i)].includes(params.partition)&&!(params.partition?.startsWith(run.partition+'-paper-')&&paperName(params.partition.slice((run.partition+'-paper-').length))))){event.preventDefault();return;}
  try{if(new URL(params.src).origin!==run.origin)throw Error('origin');}catch{event.preventDefault();return;}
  if(params.partition.startsWith(run.partition+'-paper-')){
   const name=params.partition.slice((run.partition+'-paper-').length);
   run.paperPartitions??=[];if(!run.paperPartitions.includes(name))run.paperPartitions.push(name);
  }
  delete prefs.preload;delete prefs.preloadURL;Object.assign(prefs,{partition:params.partition,contextIsolation:true,sandbox:true,nodeIntegration:false,nodeIntegrationInSubFrames:false,webSecurity:true,webviewTag:false,allowRunningInsecureContent:false});
  delete params.allowpopups;
 }
 attachGuest(wc){
  const run=this.current;if(!run?.ready){wc.close();return;}
  const ses=require('electron').session;
  const themeGuest=wc.session===ses.fromPartition(run.partition+'-theme');
  const comparisonIndex=[0,1,2].find(i=>wc.session===ses.fromPartition(run.partition+'-compare-'+i));
  const passive=typeof wc.session.getPartition==='function'?wc.session.getPartition():null;
  // Session identity is also available on Electron versions without getPartition().
  const passiveName=passive?.startsWith(run.partition+'-paper-')?passive.slice((run.partition+'-paper-').length):null;
  const paper=paperName(passiveName)?passiveName:run.paperPartitions?.find(n=>wc.session===ses.fromPartition(run.partition+'-paper-'+n));
  if(comparisonIndex!==undefined||paper||themeGuest){
   wc.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));wc.session.setPermissionCheckHandler(()=>false);wc.session.on('will-download',e=>e.preventDefault());wc.setWindowOpenHandler(()=>({action:'deny'}));
   const guard=(e,details)=>{try{if(new URL(typeof details==='string'?details:details?.url??e.url).origin!==run.origin)e.preventDefault();}catch{e.preventDefault();}};
   wc.on('will-navigate',guard);wc.on('will-redirect',guard);wc.on('will-frame-navigate',guard);
   if(themeGuest){
    this.themeGuest=wc;
    wc.once('destroyed',()=>{if(this.themeGuest===wc)this.themeGuest=null;});
    const sync=()=>this.refreshThemes();wc.on('dom-ready',sync);wc.on('did-finish-load',sync);sync();
   }
   if(paper){const sync=()=>{if(!wc.isDestroyed())void wc.executeJavaScriptInIsolatedWorld(1002,[{code:paperCode(paper)}]).catch(()=>{});};wc.on('dom-ready',sync);wc.on('did-finish-load',sync);if(!wc.isLoadingMainFrame()&&wc.getURL())sync();}
   return;
  }
  if(wc.session!==ses.fromPartition(run.partition)){wc.close();return;}
  if(run.designTimer)clearInterval(run.designTimer);
  const view={webContents:wc};run.view=view;run.pageReady=false;
  wc.once('destroyed',()=>{if(this.current===run&&run.view===view){clearInterval(run.designTimer);run.view=null;run.designInstalled=false;}});
  wc.on('dom-ready',()=>{if(this.current===run&&run.view===view)this.applyBounds();});
  wc.on('did-finish-load',()=>{if(this.current===run&&run.view===view){run.pageReady=true;this.applyBounds();this.refreshThemes();if(this.paperMode&&this.paperFocus)void this.applyPaperFocus(wc,this.paperFocus);}});
  wc.session.setPermissionRequestHandler((_w,_permission,callback)=>callback(false));
  wc.session.setPermissionCheckHandler(()=>false);
  wc.session.on('will-download',event=>event.preventDefault());
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  const guard=(event,details)=>{const url=typeof details==='string'?details:details?.url??event.url;try{if(new URL(url).origin!==run.origin)event.preventDefault();}catch{event.preventDefault();}};
  wc.on('will-navigate',guard);wc.on('will-redirect',guard);wc.on('will-frame-navigate',guard);
  const trackRoute=()=>{if(this.current!==run||wc.isDestroyed())return;try{const u=new URL(wc.getURL());if(u.origin!==run.origin)return;const next=u.pathname+u.search+u.hash;if(run.route.split('#')[0]!==next.split('#')[0])this.setDesign(null);run.route=next;for(const item of this.comparison){const wc=item.view.webContents;if(!wc.isDestroyed()&&wc.getURL()!==localRoute(run.origin,next))void wc.loadURL(localRoute(run.origin,next)).catch(()=>{});}this.send('ready',{url:run.origin,logs:run.logs});}catch{}};
  wc.on('did-navigate',trackRoute);wc.on('did-navigate-in-page',trackRoute);
  wc.on('console-message',details=>{
   if(this.current!==run||typeof details.message!=='string')return;
   const source=String(details.sourceId??'').slice(0,300);
   run.consoleLogs=(run.consoleLogs+'['+details.level+'] '+details.message.slice(0,4000)+(source?' ('+source+':'+details.lineNumber+')':'')+'\n').slice(-40000);
   if(!run.consoleTimer)run.consoleTimer=setTimeout(()=>{run.consoleTimer=null;if(this.current===run)this.send('ready',{url:run.origin,logs:run.logs});},120);
  });
  wc.on('render-process-gone',()=>{if(this.current===run){this.stop(false);this.send('error',{message:'Preview renderer exited.',logs:run.logs});}});
  run.designInstalled=false;this.applyBounds();this.refreshThemes();
  run.designTimer=setInterval(()=>void this.designTick(run),150);
  this.send('ready',{url:run.origin,logs:run.logs});
  if(!wc.isLoadingMainFrame()&&wc.getURL())run.pageReady=true;
 }
 // Emulate the browser media feature per guest; never change the IDE or OS theme.
 async emulateTheme(wc,theme){
  if(!wc||wc.isDestroyed())return;
  if(!theme&&!this.themeDebuggers.has(wc))return;
  if(!wc.debugger.isAttached()){if(!theme)return;wc.debugger.attach('1.3');this.themeDebuggers.add(wc);}
  try{await wc.debugger.sendCommand('Emulation.setEmulatedMedia',{media:'',features:theme?[{name:'prefers-color-scheme',value:theme}]:[]});}
  finally{if(!theme&&this.themeDebuggers.has(wc)){this.themeDebuggers.delete(wc);if(!wc.isDestroyed()&&wc.debugger.isAttached())wc.debugger.detach();}}
 }
 refreshThemes(){
  this.themeQueue=this.themeQueue.catch(()=>{}).then(async()=>{
   const theme=this.theme,primary=this.current?.view?.webContents,secondary=this.themeGuest;
   await this.emulateTheme(primary,theme);
   await this.emulateTheme(secondary,theme?(theme==='light'?'dark':'light'):null);
  });
  // An IPC caller receives errors; event-driven refreshes must not reject unhandled.
  void this.themeQueue.catch(()=>{});
  return this.themeQueue;
 }
 setTheme(theme){if(theme!==null&&!['light','dark'].includes(theme))throw Error('Invalid preview theme.');this.theme=theme;return this.refreshThemes();}
 setDesign(config){
  const same=config&&this.design&&config.file===this.design.file&&config.revision===this.design.revision&&config.tool===this.design.tool&&config.dragMode===this.design.dragMode&&config.cropId===this.design.cropId&&config.lockImageRatio===this.design.lockImageRatio&&config.viewport===this.design.viewport&&config.scope===this.design.scope;
  if(!same)this.designVersion++;
  this.design=config?{...config,enabled:true,version:this.designVersion}:null;
  if(this.current?.view)void this.designTick(this.current);
 }
 async designTick(run){
  if(this.current!==run||!run.view||run.designPending)return;
  const wc=run.view.webContents;
  if(wc.isDestroyed()||wc.isLoadingMainFrame())return;
  const config=this.design,version=this.designVersion,paper=this.paperMode;
  if(!config&&!paper&&!run.designInstalled)return;
  run.designPending=true;
  try{
   const events=await wc.executeJavaScriptInIsolatedWorld(1001,[{code:designScript(config,paper)}]);
   run.designInstalled=!!config||paper;
   // The design configuration, not the legacy native-view visibility flag,
   // authorizes events from the active DOM-backed guest.
   if(this.current!==run||run.view?.webContents!==wc||!Array.isArray(events))return;
   if(paper&&this.paperMode)for(const e of events.filter(v=>v?.kind==='canvas-wheel').slice(0,20)){if([e.x,e.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=32768)&&typeof e.zoom==='boolean')this.emitDesign({kind:'canvas-wheel',x:e.x,y:e.y,zoom:e.zoom,file:config?.file??'',revision:config?.revision??''});}
   if(this.designVersion!==version||!config)return;
   const ids=new Set(config.nodes.map(n=>n.id));
   for(const event of events.filter(v=>v?.kind!=='canvas-wheel').slice(0,20)){
    if(!event||event.version!==config.version)continue;
    if(event.kind==='canvas-pan'&&config.tool==='hand'&&[event.x,event.y].every(v=>Number.isFinite(v)&&Math.abs(v)<=32768)||event.kind==='tool'&&['move','hand','scale','frame','section','rectangle','line','arrow','ellipse','polygon','star','heading','paragraph','image','measure','pen','pencil','comment','annotation'].includes(event.tool)||event.kind==='measure'&&ids.has(event.id)&&[event.width,event.height].every(v=>Number.isFinite(v)&&v>=0&&v<=100000)||event.kind==='image-crop'&&event.id===config.cropId&&config.nodes.some(n=>n.id===event.id&&n.image)&&[event.x,event.y].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100)||event.kind==='image-replace'&&config.nodes.some(n=>n.id===event.id&&n.image?.replaceable)||event.kind==='rich-text-edit'&&require('./source-engine.cjs').validRichRuns(config.nodes.find(n=>n.id===event.id)?.richText,event.runs)&&(!event.styles||typeof event.styles==='object'&&!Array.isArray(event.styles)&&Object.entries(event.styles).every(([k,v])=>['fontFamily','fontSize','fontWeight','fontStyle','textDecoration','textAlign','color','backgroundColor'].includes(k)&&typeof v==='string'&&v.length<=300))||event.kind==='move'&&config.dragMode==='free'&&config.nodes.some(n=>n.id===event.id&&n.canMove&&n.parentId===event.parentId)&&ids.has(event.parentId)&&[event.x,event.y].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=32768)&&(event.alignment===undefined||event.alignment&&['x','y'].includes(event.alignment.axis)&&['flex-start','center','flex-end'].includes(event.alignment.value)&&event[event.alignment.axis]===0)||event.kind==='insert'&&(!event.drawBox||require('./source-engine.cjs').validDrawBox(event.drawBox))&&config.nodes.some(n=>n.id===event.id&&n.canInsert)&&((['pen','pencil'].includes(event.value)&&require('./source-engine.cjs').validVectorPoints(event.points))||['frame','rectangle','line','arrow','ellipse','polygon','star','row','column','grid','container','heading','paragraph','primary','secondary','link','image','input','navigation','card','section'].includes(event.value)||require('./source-engine.cjs').isLibraryPreset(event.value)||typeof event.value==='string'&&/^component:\d+$/.test(event.value))||(event.kind==='select'||event.kind==='context-menu'&&[event.x,event.y].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))&&ids.has(event.id)||event.kind==='reorder'&&ids.has(event.id)&&ids.has(event.targetId)&&['before','after'].includes(event.placement)||event.kind==='resize'&&ids.has(event.id)&&[event.width,event.height].every(v=>Number.isInteger(v)&&v>=1&&v<=8192)||event.kind==='text-edit'&&ids.has(event.id)&&typeof event.value==='string'&&event.value.length<=10000&&(!event.styles||typeof event.styles==='object'&&!Array.isArray(event.styles)&&Object.entries(event.styles).every(([k,v])=>['fontFamily','fontSize','fontWeight','fontStyle','textDecoration','textAlign','color'].includes(k)&&typeof v==='string'&&v.length<=300))&&(event.segment===undefined||config.nodes.find(n=>n.id===event.id)?.textParts?.some(part=>part.index===event.segment))||['unmapped','invalid-drop','text-unavailable','move-unavailable','crop-unavailable','image-unavailable'].includes(event.kind)){
     this.emitDesign({...event,...(event.kind==='canvas-pan'||event.kind==='canvas-wheel'?{x:event.x,y:event.y}:{}),file:config.file,revision:config.revision,viewport:config.viewport,scope:config.scope});
    }
   }
  }catch(e){if(this.current===run&&this.designVersion===version&&config&&!run.designError){run.designError=true;this.emitDesign({kind:'error',file:config.file,revision:config.revision,message:String(e)});}}
  finally{run.designPending=false;}
 }
 clearComparison(){for(const item of this.comparison){try{if(!this.win.isDestroyed())this.win.contentView.removeChildView(item.view);if(!item.view.webContents.isDestroyed())item.view.webContents.close();}catch{}}this.comparison=[];}
 setComparison(rects){
  if(!Array.isArray(rects)||rects.length===0){this.clearComparison();this.applyBounds();return;}
  const run=this.current;if(!run?.ready||rects.length!==3||!rects.every((r,i)=>r&&['x','y','width','height','viewport'].every(k=>Number.isFinite(r[k]))&&r.viewport===[1440,768,390][i]))throw Error('Invalid comparison bounds.');
  this.clipHost?.setVisible(false);const [ww,wh]=this.win.getContentSize();
  if(!this.comparison.length){
   try{for(const r of rects){
    const view=new WebContentsView({webPreferences:{partition:'compare-'+crypto.randomUUID(),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,webviewTag:false,allowRunningInsecureContent:false}});
    const wc=view.webContents;wc.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false));wc.session.setPermissionCheckHandler(()=>false);wc.session.on('will-download',e=>e.preventDefault());wc.setWindowOpenHandler(()=>({action:'deny'}));
    const guard=(e,details)=>{try{if(new URL(typeof details==='string'?details:details?.url??e.url).origin!==run.origin)e.preventDefault();}catch{e.preventDefault();}};
    wc.on('will-navigate',guard);wc.on('will-redirect',guard);wc.on('will-frame-navigate',guard);
    const item={view,zoom:1};this.win.contentView.addChildView(view);this.comparison.push(item);wc.on('did-finish-load',()=>{if(!wc.isDestroyed())wc.setZoomFactor(item.zoom);});void wc.loadURL(localRoute(run.origin,run.route)).catch(()=>{});
   }}catch(e){this.clearComparison();throw e;}
  }
  rects.forEach((r,i)=>{const view=this.comparison[i].view,x=Math.max(0,Math.round(r.x)),y=Math.max(0,Math.round(r.y)),width=Math.max(0,Math.min(ww-x,Math.floor(r.width))),height=Math.max(0,Math.min(wh-y,Math.floor(r.height)));if(!width||!height){view.setVisible(false);return;}view.setBounds({x,y,width,height});this.comparison[i].zoom=Math.max(.05,Math.min(1,width/r.viewport));view.webContents.setZoomFactor(this.comparison[i].zoom);view.setVisible(true);});
 }
 async motion(options){
  const run=this.current,wc=run?.view?.webContents;
  if(!wc||wc.isDestroyed())return;
  let payload=null;
  if(options?.settings){const {validMotion,keyframes}=require('./motion.cjs'),s=options.settings;if(this.design?.tool!=='motion'||!this.design.nodes.some(n=>n.id===options.id)||!validMotion(s)||!Number.isFinite(options.time)||options.time<0||options.time>s.duration+s.delay||typeof options.playing!=='boolean')throw Error('Select a rendered element and valid motion settings.');payload={id:options.id,frames:keyframes(s),duration:s.duration,delay:s.delay,easing:s.easing,loop:s.loop,time:options.time,playing:options.playing};}
  await wc.executeJavaScriptInIsolatedWorld(1001,[{code:'globalThis.__studioDesign?.motion('+JSON.stringify(payload)+')'}]);
 }
 async cover(open){const generation=++this.coverGeneration;if(!open){this.covered=false;this.applyBounds();return null;}const run=this.current,wc=run?.view?.webContents;if(!wc||wc.isDestroyed()||!run.pageReady||this.comparison.length)return null;const image=await wc.capturePage();if(generation!==this.coverGeneration||this.current!==run||image.isEmpty()||this.comparison.length||!this.enabled)return null;this.covered=true;this.applyBounds();return image.toDataURL();}
 async applyPaperFocus(wc,name){try{return !!await wc.executeJavaScriptInIsolatedWorld(1002,[{code:paperCode(name)}]);}catch{return false;}}
 async focusPaper(name){
  if(name!==null&&!paperName(name))throw Error('Invalid section identifier.');
  const wc=this.current?.view?.webContents;if(!wc||wc.isDestroyed()||!this.current.pageReady)return false;
  if(name===null||this.paperMode){this.paperFocus=name;return this.applyPaperFocus(wc,name);}
  const code='('+function(name){
   const el=document.querySelector('[data-studio-paper="'+name+'"]');
   if(!el){if(name==='original'&&!document.querySelector('[data-studio-paper="page"]')){window.scrollTo(0,0);return true;}return false;}
   const track=el.parentElement,run=track?.parentElement;
   if(run?.getAttribute('data-studio-paper')?.startsWith('run-')&&track?.getAttribute('data-studio-paper')?.startsWith('track-')&&getComputedStyle(track).position==='sticky'){
    const panels=Array.from(track.children).filter(n=>n.matches('[data-studio-paper]')),index=panels.indexOf(el);
    if(index<0||panels.length<2)return false;
    const top=window.scrollY+run.getBoundingClientRect().top,range=Math.max(0,run.offsetHeight-innerHeight);
    window.scrollTo({top:top+range*index/(panels.length-1),behavior:'instant'});
   }else el.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
   return true;
  }.toString()+')('+JSON.stringify(name)+')';
  return !!await wc.executeJavaScriptInIsolatedWorld(1002,[{code}]);
 }
 async metrics(){const wc=this.current?.view?.webContents;if(!wc||wc.isDestroyed()||!this.current.pageReady)throw Error('Preview is not ready.');const height=await wc.executeJavaScriptInIsolatedWorld(1002,[{code:'Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0,innerHeight)'}]);if(!Number.isFinite(height)||height<1)throw Error('Could not measure the page.');return {height};}
 setBounds(rect){
  if(!rect||!['x','y','width','height','viewport'].every(k=>Number.isFinite(rect[k]))||rect.width>8192||rect.height>8192||rect.viewport<1||rect.viewport>8192||rect.clip&&(!['x','y','width','height'].every(k=>Number.isFinite(rect.clip[k]))||rect.clip.width<0||rect.clip.height<0))return;
  this.bounds=rect;this.applyBounds();
 }
 // The guest is a renderer DOM element: CSS owns clipping and zoom.
 applyBounds(){const wc=this.current?.view?.webContents;if(wc&&!wc.isDestroyed()&&wc.getZoomFactor()!==1)wc.setZoomFactor(1);}
 paper(enabled){this.paperMode=enabled===true;const wc=this.current?.view?.webContents;if(wc&&!wc.isDestroyed()){if(!this.paperMode)void this.applyPaperFocus(wc,null);else if(this.paperFocus)void this.applyPaperFocus(wc,this.paperFocus);void this.designTick(this.current);}if(!this.paperMode)this.paperFocus=null;}
 show(enabled){this.enabled=enabled===true;}
 async navigate(route){const run=this.current,wc=run?.view?.webContents;if(!run?.ready||!wc||wc.isDestroyed())throw Error('Start preview first.');const url=localRoute(run.origin,route);await wc.loadURL(url);}
 browserURL(){const run=this.current;if(!run?.ready)throw Error('Start preview first.');return localRoute(run.origin,run.route);}
 reload(){const wc=this.current?.view?.webContents;if(wc&&!wc.isDestroyed())wc.reload();for(const {view} of this.comparison)if(!view.webContents.isDestroyed())view.webContents.reload();}
 stop(notify=true){
  this.clearComparison();this.theme=null;this.themeGuest=null;this.coverGeneration++;this.covered=false;const run=this.current;this.current=null;this.bounds=null;this.paperMode=false;this.paperFocus=null;this.design=null;this.designVersion++;if(run?.designTimer)clearInterval(run.designTimer);if(run?.consoleTimer)clearTimeout(run.consoleTimer);
  if(run?.view){try{if(!run.view.webContents.isDestroyed())run.view.webContents.close();}catch{}}
  if(run?.child?.pid){try{if(process.platform!=='win32')process.kill(-run.child.pid,'SIGTERM');else run.child.kill();}catch{}}
  if(notify)this.send('idle');
 }
}
module.exports={LivePreview,devCommand,localRoute};
