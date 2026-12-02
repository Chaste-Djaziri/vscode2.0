// electron/main.cjs
const {app,BrowserWindow,dialog,ipcMain,shell,Menu,clipboard}=require('electron');
const fs=require('node:fs/promises');
const {applicationMenu}=require('./application-menu.cjs');
const path=require('node:path');
const engine=require('./source-engine.cjs');
const {importImage,readChosenImage,MAX_IMAGE_BYTES,importVideo,readChosenVideo}=require('./image-assets.cjs');
const {resolveComponent}=require('./component-definition.cjs');
const {descriptors}=require('./design-mapping.cjs');
const {createProject}=require('./project-templates.cjs');
const explorer=require('./explorer.cjs');
const pages=require('./pages.cjs');
const {contextActions,copiedPath}=require('./explorer-menu.cjs');
const {LivePreview}=require('./live-preview.cjs');
const {Worker}=require('node:worker_threads');
const {LocalTerminal}=require('./terminal.cjs');
let root,win,chosenParent,preview,diagnosticWorker,terminal;let queue=Promise.resolve();
const serial=fn=>{const task=queue.then(fn);queue=task.catch(()=>{});return task;};
async function resolveFile(rel){
 const file=await explorer.resolve(root,rel);
 const stat=await fs.stat(file);
 if(!stat.isFile()||!explorer.editable(path.basename(file))||stat.size>5*1024*1024)throw Error('This file cannot be opened in the text editor.');
 return file;
}
async function list(dir=root,prefix=''){
 if(!dir)return [];
 const out=[];
 for(const item of await fs.readdir(dir,{withFileTypes:true})){
  if(item.name.startsWith('.')||['node_modules','dist','build'].includes(item.name)||item.isSymbolicLink())continue;
  const rel=prefix+item.name;
  if(item.isDirectory())out.push(...await list(path.join(dir,item.name),rel+'/'));
  else if(/\.(tsx|jsx|ts|js|css|json|md|html)$/.test(item.name))out.push(rel);
  if(out.length>=1000)break;
 }return out.slice(0,1000);
}
async function recents(){try{const data=JSON.parse(await fs.readFile(path.join(app.getPath('userData'),'recent-projects.json'),'utf8'));return Array.isArray(data)?data.filter(x=>typeof x==='string').slice(0,12):[];}catch{return [];}}
async function tailwindMajor(folder){try{const pkg=JSON.parse(await fs.readFile(path.join(folder,'package.json'),'utf8'));const value=pkg.devDependencies?.tailwindcss??pkg.dependencies?.tailwindcss;const match=typeof value==='string'&&value.match(/^[~^]?([34])(?:\.|$)/);return match?Number(match[1]):null;}catch{return null;}}
async function activateProject(folder){const actual=await fs.realpath(folder);const files=await list(actual);preview?.stop();terminal?.stop();root=actual;const previous=await recents();try{await fs.writeFile(path.join(app.getPath('userData'),'recent-projects.json'),JSON.stringify([root,...previous.filter(x=>x!==root)].slice(0,12)));}catch{}return {root,files,tailwind:await tailwindMajor(root)};}
function analyze(source,rel){let result={revision:engine.hash(source),nodes:[]};if(/\.(tsx|jsx|js)$/.test(rel)){try{result=engine.inspect(source);}catch(e){result.error=e.message;}}return {source,...result};}
function handle(name,fn){ipcMain.handle(name,(event,...args)=>{if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Untrusted sender');return serial(()=>fn(...args));});}
async function save(file,source){const temp=file+'.studio-'+require('node:crypto').randomUUID()+'.tmp';try{await fs.writeFile(temp,source,{flag:'wx',mode:(await fs.stat(file)).mode&0o777});await fs.rename(temp,file);}finally{await fs.rm(temp,{force:true});}}
let layerClipboard=null,canvasMenu=null,canvasMenuRequest=0;
async function openCanvasMenu(event){
 const request=++canvasMenuRequest;
 canvasMenu=null;
 const activeRoot=root,config=preview.design;
 if(!activeRoot||!config||config.file!==event.file||config.revision!==event.revision||config.version!==event.version)return;
 const source=await fs.readFile(await resolveFile(event.file),'utf8');
 if(request!==canvasMenuRequest||root!==activeRoot||preview.design?.version!==event.version||engine.hash(source)!==event.revision)return;
 const {nodes}=engine.inspect(source),n=nodes.find(n=>n.id===event.id);
 if(!n||win.isDestroyed())return;
 const stillActive=()=>root===activeRoot&&preview.design?.version===event.version&&preview.design?.file===event.file&&preview.design?.revision===event.revision&&preview.design?.viewport===event.viewport&&preview.design?.scope===event.scope&&!win.isDestroyed();
 const send=(action,extra={})=>{if(stillActive())win.webContents.send('preview:design-event',{...event,kind:'context-action',action,...extra});};
 const copy=()=>{if(!stillActive()||!n.canCopy)return false;const markup=source.slice(n.start,n.end);layerClipboard={root:activeRoot,file:event.file,markup};clipboard.writeText(markup);return true;};
 const scope=event.scope??'base',peers=n.stackable&&n.reorderGroup?nodes.filter(p=>p.stackable&&p.parentId===n.parentId&&p.reorderGroup===n.reorderGroup).sort((a,b)=>(b.stackOrder?.[scope]??0)-(a.stackOrder?.[scope]??0)||Number(b.id)-Number(a.id)):[];
 const index=peers.findIndex(p=>p.id===n.id),actions=new Map();
 const item=(id,label,enabled,click)=>{if(enabled)actions.set(id,click);return {id,label,enabled:!!enabled};};
 const stack=(id,label,enabled,target,placement)=>item(id,label,enabled,()=>send('stack',{targetId:target?.id,placement}));
 const canPaste=!!layerClipboard&&layerClipboard.root===activeRoot&&layerClipboard.file===event.file&&(n.canInsert||n.canRemove)&&!['page'].includes(n.attributes?.['data-studio-paper'])&&!/^(run|track)-/.test(n.attributes?.['data-studio-paper']??'');
 const items=[
  {id:'arrange',label:'Arrange',enabled:peers.length>1,children:[
   stack('front','Bring to Front',index>0,peers[0],'before'),
   stack('forward','Bring Forward',index>0,peers[index-1],'before'),
   stack('backward','Send Backward',index>=0&&index<peers.length-1,peers[index+1],'after'),
   stack('back','Send to Back',index>=0&&index<peers.length-1,peers.at(-1),'after')
  ]},
  {id:'separator-edit',separator:true},
  item('copy','Copy',n.canCopy,()=>{if(copy())send('copied');}),
  item('cut','Cut',n.canCopy&&n.canRemove,()=>{if(copy())send('delete-layer');}),
  item('paste-after','Paste After',canPaste&&n.canRemove&&!n.canResetRoot,()=>{if(layerClipboard)send('paste-layer',{value:layerClipboard.markup,placement:'after'});}),
  item('paste-inside','Paste Inside',canPaste&&n.canInsert,()=>{if(layerClipboard)send('paste-layer',{value:layerClipboard.markup});}),
  item('duplicate','Duplicate',n.canCopy,()=>send('duplicate-layer')),
  item('delete',n.canResetRoot?'Delete / Reset Page':'Delete',n.canRemove,()=>send('delete-layer')),
  {id:'separator-navigation',separator:true},
  item('parent','Select Parent',!!n.parentId,()=>send('select-parent',{targetId:n.parentId})),
  item('source','Reveal in Code',true,()=>send('reveal-source'))
 ];
 const token=require('node:crypto').randomUUID();
 canvasMenu={token,actions,stillActive};
 win.webContents.send('preview:design-event',{...event,kind:'context-menu-open',token,items});
}
function chooseCanvasMenu({token,action}={}){
 const pending=canvasMenu;
 if(!pending||pending.token!==token)return false;
 canvasMenu=null;
 if(action===null)return true;
 if(!pending.stillActive()||typeof action!=='string'||!pending.actions.has(action))return false;
 pending.actions.get(action)();return true;
}
app.whenReady().then(()=>{
 win=new BrowserWindow({width:1440,height:900,minWidth:900,minHeight:600,title:'Visual Studio Code 2.0',...(process.platform==='darwin'?{titleBarStyle:'hidden',trafficLightPosition:{x:16,y:20}}:{}),backgroundColor:'#151619',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webviewTag:true}});
 Menu.setApplicationMenu(Menu.buildFromTemplate(applicationMenu(action=>{
  if(!win.isDestroyed()&&!win.webContents.isDestroyed()&&!win.webContents.isLoadingMainFrame())win.webContents.send('menu:project-command',action);
 })));
 preview=new LivePreview(win,event=>{if(!win.isDestroyed())win.webContents.send('preview:state',event);},event=>{if(win.isDestroyed())return;if(event.kind==='context-menu'){void openCanvasMenu(event).catch(e=>{if(!win.isDestroyed())win.webContents.send('preview:design-event',{...event,kind:'error',message:String(e)});});return;}win.webContents.send('preview:design-event',event);});
 win.webContents.on('will-attach-webview',(event,prefs,params)=>preview.allowGuest(event,prefs,params));
 win.webContents.on('did-attach-webview',(_event,guest)=>preview.attachGuest(guest));
 terminal=new LocalTerminal(event=>{if(!win.isDestroyed())win.webContents.send('terminal:event',event);});
 win.on('close',()=>{preview.stop(false);terminal.stop();void diagnosticWorker?.terminate();});
 handle('terminal:start',({id,cols,rows})=>terminal.start(root,id,cols,rows));
 handle('terminal:input',({id,data})=>terminal.input(id,data));
 handle('terminal:resize',({id,cols,rows})=>terminal.resize(id,cols,rows));
 handle('terminal:stop',id=>terminal.stop(id));
 win.webContents.on('did-start-loading',()=>preview.show(false));
 ipcMain.handle('project:diagnostics',async(event,{rel,source})=>{
  if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)throw Error('Untrusted sender');
  if(typeof source!=='string'||source.length>5*1024*1024||! /\.(tsx|jsx|ts|js|mjs|cjs)$/.test(rel))return [];
  const activeRoot=root;const file=await resolveFile(rel);
  if(root!==activeRoot)return [];
  if(diagnosticWorker)void diagnosticWorker.terminate();
  return new Promise((resolve,reject)=>{
   const worker=new Worker(path.join(__dirname,'diagnostics-worker.cjs'),{workerData:{root:activeRoot,file,source},resourceLimits:{maxOldGenerationSizeMb:512}});diagnosticWorker=worker;
   const timer=setTimeout(()=>{void worker.terminate();reject(Error('TypeScript check timed out.'));},30000);
   worker.once('message',result=>{clearTimeout(timer);if(result.error)reject(Error(result.error));else resolve(result.problems);});
   worker.once('error',e=>{clearTimeout(timer);reject(e);});
   worker.once('exit',()=>{clearTimeout(timer);if(diagnosticWorker===worker)diagnosticWorker=undefined;resolve([]);});
  });
 });
 handle('preview:start',async(route='/')=>{if(!root)throw Error('Open a project first.');try{return await preview.start(root,route);}catch(e){preview.send('error',{message:e.message});throw e;}});
 handle('preview:canvas-menu',chooseCanvasMenu);
 handle('preview:stop',()=>preview.stop());
 handle('preview:motion',options=>preview.motion(options));
 handle('preview:metrics',()=>preview.metrics());
 handle('preview:focus-paper',name=>preview.focusPaper(name));
 handle('preview:cover',open=>preview.cover(open===true));
 handle('preview:bounds',rect=>preview.setBounds(rect));
 handle('preview:comparison',rects=>preview.setComparison(rects));
 handle('preview:theme',theme=>preview.setTheme(theme));
 handle('preview:paper',enabled=>preview.paper(enabled===true));
 handle('preview:show',visible=>preview.show(visible));
 handle('preview:reload',()=>preview.reload());
 handle('preview:navigate',route=>preview.navigate(route));
 handle('preview:browser',()=>shell.openExternal(preview.browserURL()));
 let designRequest=0;
 handle('preview:design',async options=>{
  const request=++designRequest,requestRoot=root;
  if(!options?.enabled){preview.setDesign(null);return 0;}
  if(typeof options.file!=='string'||! /\.(tsx|jsx|js)$/.test(options.file))throw Error('Select a JSX source file for Design mode.');
  explorer.mutable(options.file);
  const source=await fs.readFile(await resolveFile(options.file),'utf8');
  if(request!==designRequest||root!==requestRoot)return 0;
  const data=descriptors(source);
  if(data.revision!==options.revision){preview.setDesign(null);throw Error('Source changed on disk; reload the file before designing.');}
  preview.setDesign({file:options.file,revision:data.revision,nodes:data.nodes,responsiveLayout:true,tool:['move','hand','scale','frame','section','rectangle','line','arrow','ellipse','polygon','star','heading','paragraph','image','measure','pen','pencil','comment','annotation','motion','dev'].includes(options.tool)?options.tool:'move',viewport:[1440,768,390].includes(options.viewport)?options.viewport:undefined,scope:['desktop','tablet','mobile'].includes(options.scope)?options.scope:undefined,dragMode:options.dragMode==='free'?'free':'reorder',cropId:data.nodes.some(n=>n.id===options.cropId&&n.image)?options.cropId:null,lockImageRatio:options.lockImageRatio!==false,selected:typeof options.selected==='string'?options.selected:''});return data.nodes.length;
 });
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 handle('project:open',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(r.canceled)return null;return activateProject(r.filePaths[0]);});
 handle('project:recent',()=>recents());
 handle('project:open-recent',async folder=>{if(!(await recents()).includes(folder))throw Error('Project is not in recent history.');return activateProject(folder);});
 handle('project:destination',async()=>{const r=await dialog.showOpenDialog(win,{title:'Choose a parent folder',properties:['openDirectory','createDirectory']});if(r.canceled)return null;chosenParent=await fs.realpath(r.filePaths[0]);return chosenParent;});
 handle('project:create',async options=>{if(!options||!chosenParent||options.parent!==chosenParent)throw Error('Select a destination folder first.');const cache=path.join(app.getPath('userData'),'npm-cache');await fs.mkdir(cache,{recursive:true});return activateProject(await createProject(chosenParent,options,{cache,emit:event=>{if(!win.isDestroyed())win.webContents.send('project:setup-progress',event);}}));});
 handle('project:close',()=>{preview.stop();terminal.stop();root=undefined;chosenParent=undefined;return true;});
 handle('project:demo',async()=>{const dest=path.join(app.getPath('userData'),'demo');await fs.mkdir(dest,{recursive:true});try{await fs.copyFile(path.join(__dirname,'../examples/demo/App.tsx'),path.join(dest,'App.tsx'),require('node:fs').constants.COPYFILE_EXCL);}catch(e){if(e.code!=='EEXIST')throw e;}preview.stop();terminal.stop();root=await fs.realpath(dest);return {root,files:await list()};});
 handle('project:list',()=>list());
 handle('pages:list',async()=>pages.discover(root,await list()));
 handle('pages:create',async options=>pages.createPage(root,await list(),options));
 handle('explorer:entries',rel=>explorer.entries(root,rel));
 handle('explorer:context-menu',async({rel,allowEdit})=>{
  if(!root||typeof rel!=='string')throw Error('Open a project first.');
  const target=rel?await explorer.resolve(root,rel):root;
  const isDirectory=(await fs.stat(target)).isDirectory();
  return new Promise(resolve=>{
   let action=null;
   const menu=Menu.buildFromTemplate(contextActions(rel,isDirectory,allowEdit===true,value=>{action=value;}));
   menu.popup({window:win,callback:()=>{
    if(action==='copy-path'||action==='copy-relative-path'){
     clipboard.writeText(copiedPath(root,target,action));resolve(null);
    }else resolve(action);
   }});
  });
 });
 handle('explorer:create',async({parent,name,type})=>{if(!root)throw Error('Open a project first.');return explorer.create(root,parent,name,type);});
 handle('explorer:rename',async({rel,name})=>explorer.rename(root,rel,name));
 handle('explorer:trash',async rel=>{const target=await explorer.resolve(root,explorer.mutable(rel));const result=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Move to Trash'],defaultId:0,cancelId:0,message:'Move '+path.basename(target)+' to Trash?',detail:'You can recover the item from the macOS Trash.'});if(result.response!==1)return false;await shell.trashItem(target);return true;});
 handle('explorer:reveal',async rel=>{const target=rel?await explorer.resolve(root,rel):root;if(!target)throw Error('Open a project first.');shell.showItemInFolder(target);});
 handle('project:definition',async({rel,id,revision})=>{const file=await resolveFile(rel),source=await fs.readFile(file,'utf8');if(engine.hash(source)!==revision)throw Error('Source changed on disk; reload first.');const node=engine.inspect(source).nodes.find(n=>n.id===id);if(!node?.reference)throw Error('No static component definition.');return resolveComponent(root,file,node.reference);});
 handle('project:read',async rel=>analyze(await fs.readFile(await resolveFile(rel),'utf8'),rel));
 handle('project:write',async({path:rel,source,revision})=>{const file=await resolveFile(rel);const old=await fs.readFile(file,'utf8');if(engine.hash(old)!==revision)throw Error('Source changed on disk; reload first.');await save(file,source);return analyze(source,rel);});
 handle('project:image-import',async({rel,id,revision,upload})=>{
  const activeRoot=root,file=await resolveFile(rel),old=await fs.readFile(file,'utf8');
  // Validate source target before showing a dialog or creating an asset.
  engine.edit(old,{revision,id,kind:'image-source',value:'/images/validation.png'});
  let name,bytes;
  if(upload!==undefined){if(typeof upload.name!=='string'||!(upload.bytes instanceof Uint8Array)||upload.bytes.byteLength>MAX_IMAGE_BYTES)throw Error('Invalid image upload.');name=upload.name;bytes=upload.bytes;}
  else {const result=await dialog.showOpenDialog(win,{title:'Replace image',properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','gif','webp','avif']}]});if(result.canceled||!result.filePaths[0])return null;name=path.basename(result.filePaths[0]);bytes=await readChosenImage(result.filePaths[0]);}
  if(root!==activeRoot||await fs.readFile(file,'utf8')!==old)throw Error('Source changed while choosing the image.');
  const asset=await importImage(activeRoot,name,bytes);
  try{const source=engine.edit(old,{revision,id,kind:'image-source',value:asset.url});await save(file,source);return {document:analyze(source,rel),asset:asset.relative};}
  catch(e){if(asset.created)await fs.rm(asset.file,{force:true});throw e;}
 });
 handle('project:insert-media',async({rel,id,revision,width})=>{
  const activeRoot=root,file=await resolveFile(rel),old=await fs.readFile(file,'utf8');
  const operation=value=>({revision,id,kind:'insert-media',value,styles:width===undefined?undefined:{width:width+'px'}});
  engine.edit(old,operation('/images/validation.png'));
  const picked=await dialog.showOpenDialog(win,{title:'Insert image or video',properties:['openFile'],filters:[{name:'Images and videos',extensions:['png','jpg','jpeg','gif','webp','avif','mp4','webm']}]});
  if(picked.canceled||!picked.filePaths[0])return null;
  const chosen=picked.filePaths[0],video=/\.(mp4|webm)$/i.test(chosen),bytes=await (video?readChosenVideo:readChosenImage)(chosen);
  if(root!==activeRoot||await fs.readFile(file,'utf8')!==old)throw Error('Source changed while choosing media.');
  const asset=await (video?importVideo:importImage)(activeRoot,path.basename(chosen),bytes);
  try{const source=engine.edit(old,operation(asset.url));await save(file,source);return {document:analyze(source,rel),asset:asset.relative};}
  catch(e){if(asset.created)await fs.rm(asset.file,{force:true});throw e;}
 });
 handle('project:background-video',async({rel,id,revision,position})=>{
  const activeRoot=root,file=await resolveFile(rel),old=await fs.readFile(file,'utf8');
  const operation=value=>({revision,id,kind:'background-video',key:position,value});
  engine.edit(old,operation('/videos/validation.mp4'));
  const picked=await dialog.showOpenDialog(win,{title:'Choose video background',properties:['openFile'],filters:[{name:'Video',extensions:['mp4','webm']}]});
  if(picked.canceled||!picked.filePaths[0])return null;
  const chosen=picked.filePaths[0],bytes=await readChosenVideo(chosen);
  if(root!==activeRoot||await fs.readFile(file,'utf8')!==old)throw Error('Source changed while choosing the video.');
  const asset=await importVideo(activeRoot,path.basename(chosen),bytes);
  try{const source=engine.edit(old,operation(asset.url));await save(file,source);return {document:analyze(source,rel),asset:asset.relative};}
  catch(e){if(asset.created)await fs.rm(asset.file,{force:true});throw e;}
 });
 handle('project:appearance-image',async({rel,id,revision,scope,styles,theme})=>{
  const activeRoot=root,file=await resolveFile(rel),old=await fs.readFile(file,'utf8');
  const placeholder='__STUDIO_IMAGE_ASSET__';
  const keys=['backgroundImage','borderImageSource'];
  if(!styles||typeof styles!=='object'||Array.isArray(styles)||!keys.some(k=>typeof styles[k]==='string'&&styles[k].includes(placeholder))||Object.entries(styles).some(([k,v])=>typeof v!=='string'||(!keys.includes(k)&&v.includes(placeholder))))throw Error('Choose an image fill or stroke.');
  const tailwind=scope||theme?await tailwindMajor(root):undefined;
  const operation=url=>({revision,id,kind:theme?'theme-style-group':'style-group',scope,theme,tailwind,styles:Object.fromEntries(Object.entries(styles).map(([k,v])=>[k,v.replaceAll(placeholder,url)]))});
  engine.edit(old,operation('/images/validation.png'));
  const picked=await dialog.showOpenDialog(win,{title:'Choose appearance image',properties:['openFile'],filters:[{name:'Images',extensions:['png','jpg','jpeg','gif','webp','avif']}]});
  if(picked.canceled||!picked.filePaths[0])return null;
  const chosen=picked.filePaths[0],bytes=await readChosenImage(chosen);
  if(root!==activeRoot||await fs.readFile(file,'utf8')!==old)throw Error('Source changed while choosing the image.');
  const asset=await importImage(activeRoot,path.basename(chosen),bytes);
  try{const source=engine.edit(old,operation(asset.url));await save(file,source);return {document:analyze(source,rel),asset:asset.relative};}
  catch(e){if(asset.created)await fs.rm(asset.file,{force:true});throw e;}
 });
 handle('project:edit',async({path:rel,operation})=>{const file=await resolveFile(rel);const old=await fs.readFile(file,'utf8');if(operation.kind==='responsive-style'||operation.scope||['theme-style','theme-style-group'].includes(operation.kind))operation={...operation,tailwind:await tailwindMajor(root)};const source=engine.edit(old,operation);await save(file,source);return analyze(source,rel);});
 const dev=process.env.STUDIO_DEV==='1';
 if(dev)win.loadURL('http://127.0.0.1:5173');else win.loadFile(path.join(__dirname,'../dist/index.html'));
});
app.on('window-all-closed',()=>app.quit());
