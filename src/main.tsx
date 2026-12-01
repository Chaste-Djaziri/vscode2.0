// src/main.tsx
import React,{useState,useEffect,useRef,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import Editor from '@monaco-editor/react';
import {loader} from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import {FolderOpen,Layers,Code2,Monitor,Tablet,Smartphone,PanelRight,Save,RefreshCw,FileCode,Box,Home,Play,Square,PanelBottom,ChevronRight,MousePointer2,Hand,Move,ChevronDown,ExternalLink,Undo2,Redo2} from 'lucide-react';
import './style.css';
import './welcome.css';
import './explorer.css';
import './panel.css';
import './workspace.css';
import LayersPanel from './LayersPanel';
import WorkspaceDivider from './WorkspaceDivider';
import BottomPanel,{type PanelTab} from './BottomPanel';
import TerminalPane,{type TerminalEvent} from './TerminalPane';
import FileExplorer,{FileIcon,type ExplorerEntry} from './FileExplorer';
import LiveCanvas,{type PreviewState,type PreviewBounds} from './LiveCanvas';
import Welcome,{type NewProject,type SetupEvent} from './Welcome';
if(/Macintosh|Mac OS X/.test(navigator.userAgent))document.documentElement.classList.add('macos-window');
loader.config({monaco});
// Monaco's browser worker cannot resolve the real project's node_modules.
// Project-aware diagnostics are provided by the native TypeScript worker instead.
for(const defaults of [monaco.languages.typescript.typescriptDefaults,monaco.languages.typescript.javascriptDefaults]){
 defaults.setCompilerOptions({target:monaco.languages.typescript.ScriptTarget.ESNext,jsx:monaco.languages.typescript.JsxEmit.Preserve,moduleResolution:monaco.languages.typescript.ModuleResolutionKind.NodeJs,allowJs:true,allowNonTsExtensions:true});
 defaults.setDiagnosticsOptions({noSemanticValidation:true,noSyntaxValidation:true,noSuggestionDiagnostics:true});
}
(globalThis as any).MonacoEnvironment={getWorker:(_:string,label:string)=>label==='typescript'||label==='javascript'?new TsWorker():new EditorWorker()};
type Destination={kind:'link'|'button'|'convert'|'readonly';value:string|null};
type Node={attributes?:Record<string,string|number|boolean>;destination?:Destination|null;id:string;parentId:string|null;tag:string;line:number;text:string|null;style:Record<string,string|number>};
export type Problem={message:string;code:string;severity:'error'|'warning'|'info';line:number;column:number;endLine:number;endColumn:number;source:string};
type DocumentData={source:string;revision:string;nodes:Node[];error?:string};
type Operation={revision:string;id:string;kind:'text'|'style'|'destination'|'convert-link'|'text-segment';key?:string;value:string;segment?:number}|{revision:string;id:string;kind:'reorder';targetId:string;placement:'before'|'after'}|{revision:string;id:string;kind:'resize';width:number;height:number};
type DesignEvent={kind:'select'|'reorder'|'resize'|'text-edit'|'text-unavailable'|'unmapped'|'invalid-drop'|'error';file:string;revision:string;id?:string;targetId?:string;placement?:'before'|'after';computed?:Record<string,string>;width?:number;height?:number;value?:string;segment?:number;message?:string};
type DesignOptions={enabled:false}|{enabled:true;file:string;revision:string;selected:string};
type Project={root:string;files:string[]};
type ProjectCommand='new'|'open'|'demo';
declare global {interface Window{studio:{onProjectCommand:(f:(action:ProjectCommand)=>void)=>()=>void;previewDesign:(o:DesignOptions)=>Promise<number>;onDesign:(f:(e:DesignEvent)=>void)=>()=>void;terminalStart:(id:string,cols:number,rows:number)=>Promise<string>;terminalInput:(id:string,data:string)=>Promise<void>;terminalResize:(id:string,cols:number,rows:number)=>Promise<void>;terminalStop:(id:string)=>Promise<void>;onTerminal:(f:(e:TerminalEvent)=>void)=>()=>void;diagnostics:(rel:string,source:string)=>Promise<Problem[]>;explorerMenu:(o:{rel:string;allowEdit:boolean})=>Promise<'file'|'directory'|'rename'|'trash'|'reveal'|null>;createEntry:(o:{parent:string;name:string;type:'file'|'directory'})=>Promise<string>;renameEntry:(o:{rel:string;name:string})=>Promise<string>;trashEntry:(p:string)=>Promise<boolean>;revealEntry:(p:string)=>Promise<void>;entries:(folder:string)=>Promise<ExplorerEntry[]>;previewStart:()=>Promise<string>;previewStop:()=>Promise<void>;previewBounds:(r:PreviewBounds)=>Promise<void>;previewShow:(v:boolean)=>Promise<void>;previewNavigate:(route:string)=>Promise<void>;previewBrowser:()=>Promise<void>;previewReload:()=>Promise<void>;onPreview:(f:(p:PreviewState)=>void)=>()=>void;onSetup:(callback:(event:SetupEvent)=>void)=>()=>void;recent:()=>Promise<string[]>;openRecent:(p:string)=>Promise<Project>;destination:()=>Promise<string|null>;create:(o:NewProject)=>Promise<Project>;close:()=>Promise<boolean>;open:()=>Promise<Project|null>;demo:()=>Promise<Project>;list:()=>Promise<string[]>;read:(p:string)=>Promise<DocumentData>;write:(p:string,s:string,r:string)=>Promise<DocumentData>;edit:(p:string,o:Operation)=>Promise<DocumentData>}}}
type CanvasMode='live'|'structure'|'code';
function editorLanguage(file:string){
 const name=file.toLowerCase();
 if(/\.(tsx|ts|mts|cts)$/.test(name))return 'typescript';
 if(/\.(jsx|js|mjs|cjs)$/.test(name))return 'javascript';
 if(/\.jsonc?$/.test(name))return 'json';
 if(/\.css$/.test(name))return 'css';
 if(/\.scss$/.test(name))return 'scss';
 if(/\.less$/.test(name))return 'less';
 if(/\.html?$/.test(name))return 'html';
 if(/\.mdx?$/.test(name))return 'markdown';
 if(/\.ya?ml$/.test(name))return 'yaml';
 if(/\.svg$|\.xml$/.test(name))return 'xml';
 if(/\.py$/.test(name))return 'python';
 if(/\.sql$/.test(name))return 'sql';
 if(/\.sh$/.test(name))return 'shell';
 return 'plaintext';
}
const allowed=new Set(['main','section','article','header','footer','nav','div','span','p','h1','h2','h3','h4','button','a','ul','ol','li','strong','em','aside','label']);
function DestinationEditor({destination,tag,disabled,onApply}:{destination:Destination;tag:string;disabled:boolean;onApply:(v:string)=>void}){
 const [value,setValue]=useState(destination.value??'');
 const readonly=destination.kind==='readonly';
 return <section className="destination-section"><div className="group">LINK / ACTION</div><div className="destination-content"><label htmlFor="design-destination">Destination <small>{tag}</small></label>{readonly?<p>Dynamic navigation or existing action. Edit it in Code mode.</p>:<form onSubmit={e=>{e.preventDefault();if(value.trim())onApply(value);}}><input id="design-destination" value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setValue(destination.value??'');e.currentTarget.blur();}}} placeholder="/about or https://..." disabled={disabled} spellCheck={false} autoComplete="off"/><p>{destination.kind==='convert'?'Convert this plain button to a navigation link.':'Use a page route, anchor, or URL.'}</p><button disabled={disabled||!value.trim()||value===destination.value} type="submit">{destination.kind==='convert'?'Convert to link':'Apply destination'}</button></form>}</div></section>;
}
function CanvasRoute({route,ready,onNavigate}:{route:string;ready:boolean;onNavigate:(r:string)=>void}){
 const [value,setValue]=useState(route);useEffect(()=>setValue(route),[route]);
 return <form className="canvas-route" onSubmit={e=>{e.preventDefault();onNavigate(value);}}><Code2 size={14}/><input aria-label="Preview route" title="Enter a local route and press Enter" disabled={!ready} value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setValue(route);e.currentTarget.blur();}}} placeholder="/"/><button title="Navigate to route" disabled={!ready||value===route} type="submit"><ChevronRight size={14}/></button></form>;
}
function App(){
 const [project,setProject]=useState<Project|null>(null),[file,setFile]=useState(''),[doc,setDoc]=useState<DocumentData|null>(null),[draft,setDraft]=useState(''),[selected,setSelected]=useState(''),[error,setError]=useState(''),[width,setWidth]=useState(1440),[busy,setBusy]=useState(false),[showCode,setShowCode]=useState(true),[mode,setMode]=useState<'files'|'layers'>('files');
 const [creating,setCreating]=useState(false);
 const [history,setHistory]=useState<{past:string[];future:string[]}>({past:[],future:[]});
 const [inspectorTab,setInspectorTab]=useState<'design'|'source'>('design');
 const [leftWidth,setLeftWidth]=useState(238),[rightWidth,setRightWidth]=useState(254),[explorerRatio,setExplorerRatio]=useState(50),[inspectorVisible,setInspectorVisible]=useState(true);
 const [design,setDesign]=useState(true),[designCount,setDesignCount]=useState(0),[designMessage,setDesignMessage]=useState(''),[computed,setComputed]=useState<Record<string,string>>({});
 const [preview,setPreview]=useState<PreviewState>({state:'idle'}),[canvasMode,setCanvasMode]=useState<CanvasMode>('live');
 const lastPreviewRoute=useRef<{url?:string;route:string}>({route:'/'});
 useEffect(()=>window.studio.onPreview(next=>{
  const before=lastPreviewRoute.current,route=next.route??'/';
  if(next.url&&next.url===before.url&&route.split('#')[0]!==before.route.split('#')[0]){
   setDesign(false);setComputed({});setDesignMessage('Route changed. Select the corresponding JSX file before enabling Design.');
  }
  lastPreviewRoute.current={url:next.url,route};setPreview(next);
 }),[]);
 function startPreview(){setCanvasMode('live');setPreview({state:'starting'});void window.studio.previewStart().catch(e=>setPreview({state:'error',message:String(e)}));}
 function stopPreview(){void window.studio.previewStop();}
 function changeCanvas(mode:CanvasMode){setCanvasMode(mode);if(mode!=='live')void window.studio.previewShow(false);}

 const node=doc?.nodes.find(n=>n.id===selected),dirty=!!doc&&draft!==doc.source;
 let destinationNode=node;
 while(destinationNode&&!destinationNode.destination&&destinationNode.parentId)destinationNode=doc?.nodes.find(n=>n.id===destinationNode?.parentId);
 const linkNode=destinationNode?.destination?destinationNode:undefined;
 function changeDestination(value:string){
  if(!doc||!linkNode?.destination||dirty||busy)return;
  const target=linkNode,kind=target.destination!.kind;
  if(kind==='readonly')return;
  if(kind==='convert'&&!window.confirm('Convert this plain button into a navigation link? Its classes and content will be preserved, but button-specific CSS may change.'))return;
  void run(async()=>{const result=await window.studio.edit(file,{revision:doc.revision,id:target.id,kind:kind==='convert'?'convert-link':'destination',value});acceptEdit(result);setSelected(target.id);setDesignMessage('Destination saved to JSX: '+value);});
 }
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');try{await fn();}catch(e){setError(String(e));}finally{setBusy(false);}}
 function accept(d:DocumentData,previous?:Node){setDoc(d);setDraft(d.source);const match=previous&&d.nodes.find(n=>n.id===previous.id&&n.tag===previous.tag);setSelected(match?.id??d.nodes[0]?.id??'');}
 function acceptEdit(d:DocumentData,previous?:Node){if(doc&&doc.source!==d.source)setHistory(h=>({past:[...h.past,doc.source].slice(-20).filter((_,i,a)=>a.slice(i).reduce((n,v)=>n+v.length,0)<=5_000_000),future:[]}));accept(d,previous);}
 function stepHistory(direction:'undo'|'redo'){
  if(!doc||busy||dirty)return;
  const stack=direction==='undo'?history.past:history.future,target=stack.at(-1);
  if(target===undefined)return;
  void run(async()=>{
   const result=await window.studio.write(file,target,doc.revision);
   setHistory(h=>direction==='undo'?{past:h.past.slice(0,-1),future:[...h.future,doc.source]}:{past:[...h.past,doc.source],future:h.future.slice(0,-1)});
   accept(result,node);setComputed({});setDesignMessage(direction==='undo'?'Edit undone.':'Edit restored.');
  });
 }
 async function openFile(p:string){const d=await window.studio.read(p);setFile(p);setHistory({past:[],future:[]});accept(d);}
 function canLeave(){return !dirty||window.confirm('Discard unsaved code changes?');}
 async function activate(p:Project){setProject(p);setHistory({past:[],future:[]});setCreating(false);setFile('');setDoc(null);setDraft('');setSelected('');setMode('files');setDesign(true);setDesignMessage('');setComputed({});setPanelOpen(false);setPreview({state:'idle'});setCanvasMode('live');const f=p.files.find(x=>/^(?:src\/)?(?:app\/page|pages\/index|App)\.(tsx|jsx|js|ts)$/.test(x))??p.files.find(x=>/\.(tsx|jsx)$/.test(x))??p.files[0];if(f)await openFile(f);}
 function open(demo:boolean){if(!canLeave())return;void run(async()=>{const p=await (demo?window.studio.demo():window.studio.open());if(p)await activate(p);});}
 function close(newProject=false){if(!canLeave())return;void run(async()=>{await window.studio.close();setProject(null);setHistory({past:[],future:[]});setFile('');setDoc(null);setDraft('');setSelected('');setCreating(newProject);});}
 function newProject(){if(busy)return;if(project)close(true);else if(!creating){setError('');setCreating(true);}}
 const projectCommandRef=useRef<(action:ProjectCommand)=>void>(()=>{});
 projectCommandRef.current=action=>{
  if(busy)return;
  if(action==='new')newProject();
  else if(action==='open')open(false);
  else if(action==='demo')open(true);
 };
 useEffect(()=>window.studio.onProjectCommand(action=>projectCommandRef.current(action)),[]);
 async function create(options:NewProject){await run(async()=>{await activate(await window.studio.create(options));if(options.install)startPreview();});}
 function recent(p:string){void run(async()=>activate(await window.studio.openRecent(p)));}
 function visual(kind:'text'|'style',value:string,key?:string){if(!doc||!node||dirty)return;void run(async()=>acceptEdit(await window.studio.edit(file,{revision:doc.revision,id:node.id,kind,value,key}),node));}
 function save(){if(!doc||!dirty||busy)return;void run(async()=>acceptEdit(await window.studio.write(file,draft,doc.revision),node));}
 const designActive=design&&canvasMode==='live'&&preview.state==='ready'&&!!doc&&!dirty&&!busy&&/\.(tsx|jsx|js)$/.test(file);
 useEffect(()=>{
  let current=true;
  const options:DesignOptions=designActive&&doc?{enabled:true,file,revision:doc.revision,selected}:{enabled:false};
  void window.studio.previewDesign(options).then(count=>{if(current)setDesignCount(count);}).catch(e=>{if(current){setDesignCount(0);setDesignMessage(String(e));}});
  return()=>{current=false;};
 },[designActive,file,doc?.revision,selected,project?.root]);
 useEffect(()=>{setComputed({});},[file,doc?.revision,canvasMode]);
 useEffect(()=>window.studio.onDesign(event=>{
  if(!designActive||!doc||event.file!==file||event.revision!==doc.revision)return;
  if(event.kind==='select'&&event.id&&doc.nodes.some(n=>n.id===event.id)){setSelected(event.id);setComputed(event.computed??{});setMode('layers');setDesignMessage('Selected in live canvas. Double-click text to edit. Drag to reorder, resize, or use Inspector.');}
  else if(event.kind==='reorder'&&event.id&&event.targetId&&event.placement){const sourceId=event.id,targetId=event.targetId,placement=event.placement;void run(async()=>{const result=await window.studio.edit(file,{revision:doc.revision,id:sourceId,kind:'reorder',targetId,placement});acceptEdit(result);setSelected('');setComputed({});setDesignMessage('Component reordered in source. Select it again after hot reload.');});}
  else if(event.kind==='resize'&&event.id&&event.width!==undefined&&event.height!==undefined){const id=event.id,width=event.width,height=event.height;void run(async()=>{const result=await window.studio.edit(file,{revision:doc.revision,id,kind:'resize',width,height});acceptEdit(result,doc.nodes.find(n=>n.id===id));setDesignMessage('Resized to '+width+' × '+height+' px.');});}
  else if(event.kind==='text-edit'&&event.id&&typeof event.value==='string'){const id=event.id,value=event.value;void run(async()=>{const result=await window.studio.edit(file,{revision:doc.revision,id,kind:event.segment===undefined?'text':'text-segment',value,segment:event.segment});acceptEdit(result,doc.nodes.find(n=>n.id===id));setDesignMessage('Text saved to JSX.');});}
  else if(event.kind==='text-unavailable')setDesignMessage('Double-click literal words or an inline text element. Dynamic text is editable in Code mode.');
  else if(event.kind==='unmapped')setDesignMessage('No unique source match here. Open the corresponding JSX file or select a mapped element.');
  else if(event.kind==='invalid-drop')setDesignMessage('Drop before or after a direct sibling in the same JSX parent.');
  else if(event.kind==='error')setDesignMessage(event.message??'Design overlay unavailable.');
 }),[designActive,file,doc,selected,busy,dirty]);
 function selectLayer(id:string){setSelected(id);setComputed({});}
 function chooseDesign(enabled:boolean){setDesign(enabled);setDesignMessage('');setComputed({});}
 const editorRef=useRef<monaco.editor.IStandaloneCodeEditor|null>(null);
 const saveRef=useRef(save);
 saveRef.current=save;
 useEffect(()=>{const handle=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='s'&&!(event.target instanceof Element&&event.target.closest('.terminal-pane')&&!event.metaKey)){event.preventDefault();saveRef.current();}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[]);
 const mountEditor=useCallback((editor:monaco.editor.IStandaloneCodeEditor)=>{editorRef.current=editor;editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,()=>saveRef.current());},[]);
 const editorPath=project&&file?monaco.Uri.file(project.root+'/'+file).toString():undefined;
 const [problems,setProblems]=useState<Problem[]>([]),[checking,setChecking]=useState(false),[diagnosticError,setDiagnosticError]=useState('');
 useEffect(()=>{
  setProblems([]);setDiagnosticError('');
  if(!project||!file||!doc||!editorPath||! /\.(tsx|jsx|ts|js|mjs|cjs)$/.test(file)){setChecking(false);return;}
  const uri=monaco.Uri.parse(editorPath);let current=true;
  const clear=()=>{const model=monaco.editor.getModel(uri);if(model)monaco.editor.setModelMarkers(model,'project-typescript',[]);};
  clear();setChecking(true);
  const timer=setTimeout(()=>{void window.studio.diagnostics(file,draft).then(items=>{if(!current)return;setProblems(items);const model=monaco.editor.getModel(uri);if(model)monaco.editor.setModelMarkers(model,'project-typescript',items.filter(p=>p.source==='TypeScript').map(p=>({message:p.message,code:p.code,source:p.source,severity:p.severity==='error'?monaco.MarkerSeverity.Error:p.severity==='warning'?monaco.MarkerSeverity.Warning:monaco.MarkerSeverity.Info,startLineNumber:p.line,startColumn:p.column,endLineNumber:p.endLine,endColumn:p.endColumn})));}).catch(e=>{if(current)setDiagnosticError(String(e));}).finally(()=>{if(current)setChecking(false);});},650);
  return()=>{current=false;clearTimeout(timer);clear();};
 },[project?.root,file,doc?.revision,draft,editorPath]);
 const [panelOpen,setPanelOpen]=useState(false),[panelTab,setPanelTab]=useState<PanelTab>('problems');
 function openPanel(tab:PanelTab){setPanelTab(tab);setPanelOpen(true);}
 function jumpToProblem(p:Problem){changeCanvas('code');requestAnimationFrame(()=>{const e=editorRef.current;if(e){e.setPosition({lineNumber:p.line,column:p.column});e.revealLineInCenter(p.line);e.focus();}});}
 useEffect(()=>{const handle=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='j'&&!(event.target instanceof Element&&event.target.closest('.terminal-pane')&&!event.metaKey)){event.preventDefault();setPanelOpen(v=>!v);}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[]);
 useEffect(()=>{if(!project)return;const handler=(event:KeyboardEvent)=>{if(event.ctrlKey&&event.key==='`'){event.preventDefault();setPanelTab('terminal');setPanelOpen(true);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[project?.root]);
 const showEditor=canvasMode==='code'||(canvasMode==='structure'&&showCode);
 function openFromExplorer(p:string){if(p===file){changeCanvas('code');return;}if(!canLeave())return;void run(async()=>{await openFile(p);changeCanvas('code');});}

 function renderNode(n:Node):React.ReactNode{
 const children=doc?.nodes.filter(x=>x.parentId===n.id)??[];
 const label=String(n.attributes?.className??'');
 return <div key={n.id} className={'structure-node '+(selected===n.id?'structure-selected':'')}><button className="structure-node-title" onClick={()=>selectLayer(n.id)}><Box size={14}/><strong>{'<'+n.tag+' />'}</strong><span>{file.split('/').pop()}:{n.line}</span></button>{label&&<code className="structure-classes" title={label}>{label}</code>}{n.text!==null&&<div className="structure-text">{n.text}</div>}{children.length>0&&<div className={'structure-children '+(n.style.flexDirection==='row'||label.split(' ').includes('flex-row')?'structure-row':'')}>{children.map(renderNode)}</div>}</div>;
 }
 function selectRelative(which:'parent'|'child'){const next=which==='parent'?node?.parentId:doc?.nodes.find(n=>n.parentId===selected)?.id;if(next)selectLayer(next);}
 function styleValue(key:string){return String(node?.style[key]??(designActive?computed[key]??'':''));}
 function field(label:string,key:string,options?:string[]){
  const value=styleValue(key),disabled=busy||dirty;
  const title=node?.style[key]===undefined&&value?'Computed style; edits write an inline JSX override':label;
  return <label className="studio-field" key={selected+':'+doc?.revision+':'+key+':'+value}><span>{label}</span>{options?<select disabled={disabled} value={value} title={title} onChange={e=>{if(e.target.value)visual('style',e.target.value,key);}}><option value="">Not set</option>{value&&!options.includes(value)&&<option value={value}>{value}</option>}{options.map(v=><option key={v} value={v}>{v}</option>)}</select>:<input disabled={disabled} defaultValue={value} placeholder="Not set" title={title} onBlur={e=>{if(e.target.value!==value&&e.target.value)visual('style',e.target.value,key);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=value;e.currentTarget.blur();}}}/>}</label>;
 }
 function revealSource(){if(!node)return;const line=node.line;changeCanvas('code');requestAnimationFrame(()=>{const e=editorRef.current;if(e){e.setPosition({lineNumber:line,column:1});e.revealLineInCenter(line);e.focus();}});}

 if(!project)return <Welcome key={creating?'new-project':'welcome'} busy={busy} error={error} creating={creating} onNew={newProject} onCancel={()=>{setError('');setCreating(false)}} onOpen={()=>open(false)} onDemo={()=>open(true)} onRecent={recent} onCreate={create}/>;
 return <div className="app"><header className="studio-header"><div className="header-identity"><div className="brand" title="Visual Studio Code 2.0"><Box size={18}/><b>Visual Studio Code <em>2.0</em></b></div><span className="header-divider"/><button className="project-home" title="Return to welcome screen" disabled={busy} onClick={()=>close()}><Home size={13}/><span>{project.root.split('/').pop()}</span></button><div className="header-history"><button title="Undo saved edit in current file" disabled={busy||dirty||!history.past.length} onClick={()=>stepHistory('undo')}><Undo2 size={15}/></button><button title="Redo saved edit in current file" disabled={busy||dirty||!history.future.length} onClick={()=>stepHistory('redo')}><Redo2 size={15}/></button></div></div><div className="canvas-modes" role="tablist" aria-label="Workspace views">{(['live','structure','code'] as const).map(view=><button key={view} role="tab" aria-selected={canvasMode===view} className={canvasMode===view?'active':''} onClick={()=>changeCanvas(view)}>{view==='live'?'Canvas':view==='structure'?'Structure':'Code'}</button>)}</div><div className="actions"><button className="save-status" title="Save current file (⌘S)" disabled={!dirty||busy} onClick={save}><Save size={14}/><span>{busy?'Working…':dirty?'Save changes':'All changes saved'}</span></button><button className="header-icon" title="Toggle Inspector" aria-pressed={inspectorVisible&&canvasMode!=='code'} disabled={canvasMode==='code'} onClick={()=>setInspectorVisible(v=>!v)}><PanelRight size={16}/></button><button className="header-icon" title="Toggle bottom panel (⌘J)" aria-pressed={panelOpen} onClick={()=>setPanelOpen(v=>!v)}><PanelBottom size={16}/></button><button className="header-icon" title="Open Canvas preview" onClick={()=>{changeCanvas('live');chooseDesign(false);if(preview.state==='idle'||preview.state==='error')startPreview();}}><Play size={14}/><span>Preview</span></button></div></header>
 <div className="workspace" style={{'--left-width':leftWidth+'px','--right-width':rightWidth+'px','--explorer-ratio':explorerRatio+'%'} as React.CSSProperties}><aside className="rail"><button title="Files" onClick={()=>{setMode('files');if(canvasMode!=='code')setExplorerRatio(58);}} className={mode==='files'?'active':''}><FolderOpen/></button><button title="Layers" onClick={()=>{setMode('layers');setExplorerRatio(38);if(canvasMode==='code')changeCanvas('live');}} className={mode==='layers'?'active':''}><Layers/></button><button title="Toggle bottom panel (⌘J)" className={panelOpen?'active':''} onClick={()=>setPanelOpen(v=>!v)}><PanelBottom/></button><button title="Open code workspace" className={canvasMode==='code'?'active':''} onClick={()=>changeCanvas('code')}><Code2/></button></aside>
 <aside className={'sidebar studio-sidebar '+(canvasMode!=='code'?'stacked-sidebar':'')+' focus-'+mode}><div className="explorer-section"><FileExplorer key={project.root} root={project.root} activeFile={file} dirty={dirty} busy={busy} onOpen={openFromExplorer} onChanged={async(oldPath,newPath)=>{if(file===oldPath||file.startsWith(oldPath+'/')){if(newPath){try{await openFile(newPath+file.slice(oldPath.length));}catch{setFile('');setDoc(null);setDraft('');setSelected('');}}else{setFile('');setDoc(null);setDraft('');setSelected('');}}}}/></div>{canvasMode!=='code'&&<><WorkspaceDivider axis="y" label="Resize Explorer and Layers" value={explorerRatio} min={25} max={75} onChange={setExplorerRatio}/><LayersPanel key={project.root} nodes={doc?.nodes??[]} selected={selected} file={file} busy={busy} onSelect={selectLayer} onReload={()=>{if(canLeave())void run(()=>openFile(file));}}/></>}</aside><WorkspaceDivider axis="x" label="Resize left sidebar" value={leftWidth} min={175} max={360} onChange={setLeftWidth}/>
 <main className="center"><div className={'toolbar studio-toolbar '+(canvasMode==='live'?'canvas-toolbar':'')}>{canvasMode==='live'?<><div className="design-mode-switch" role="group" aria-label="Canvas interaction mode"><button className={'design-toggle '+(design?'design-on':'')} title="Select, drag and resize live JSX elements" aria-pressed={design} onClick={()=>chooseDesign(true)}><MousePointer2 size={14}/> Design</button><button className={'design-toggle '+(!design?'design-on':'')} title="Use the website normally" aria-pressed={!design} onClick={()=>chooseDesign(false)}><Hand size={14}/> Interact</button></div><CanvasRoute route={preview.route??'/'} ready={preview.state==='ready'} onNavigate={route=>{setError('');void window.studio.previewNavigate(route).catch(e=>setError(String(e)));}}/><div className="preview-tools"><span className={'server-indicator '+preview.state} title={preview.url??'Local server stopped'}><i/>{preview.url?new URL(preview.url).host:preview.state==='starting'?'Starting…':'Offline'}</span>{preview.state==='ready'?<><button title="Reload website" onClick={()=>void window.studio.previewReload()}><RefreshCw size={15}/></button><button title="Open local preview in browser" onClick={()=>void window.studio.previewBrowser().catch(e=>setError(String(e)))}><ExternalLink size={15}/></button><button title="Stop development server" onClick={stopPreview}><Square size={13}/></button></>:preview.state==='starting'?<button title="Stop development server" onClick={stopPreview}><Square size={13}/></button>:<button title="Start preview" onClick={startPreview}><Play size={14}/></button>}</div></>:canvasMode==='structure'?<><span className="structure-breadcrumb">{file} {node&&' › '+node.tag}</span><div className="devices">{[[1440,Monitor],[768,Tablet],[390,Smartphone]].map(([w,Icon])=>{const I=Icon as typeof Monitor;return <button key={Number(w)} className={width===w?'active':''} onClick={()=>setWidth(Number(w))}><I size={16}/></button>})}</div><div className="preview-tools"><button disabled={!node?.parentId} onClick={()=>selectRelative('parent')}>← Parent</button><button disabled={!doc?.nodes.some(n=>n.parentId===selected)} onClick={()=>selectRelative('child')}>Child →</button><button title={showCode?'Hide split code editor':'Show split code editor'} aria-pressed={showCode} onClick={()=>setShowCode(!showCode)}><PanelBottom size={15}/></button></div></>:<><span>Source editor</span><div className="preview-tools"><span>{doc?(dirty?'Unsaved changes':'Saved'):''}</span><button title="Save file (⌘S)" disabled={!dirty||busy} onClick={save}><Save size={14}/> Save</button></div></>}</div>
 {canvasMode!=='code'&&<div className={'canvas '+(canvasMode==='live'?'live-canvas':'structure-canvas')}>{canvasMode==='live'?<LiveCanvas width={width} onWidth={setWidth} preview={preview} onStart={startPreview} onStop={stopPreview}/>:doc?.nodes.length?<div className="structure-workbench"><h4>Component structure</h4><p>Inspect the source hierarchy without changing the live page.</p>{doc.nodes.filter(n=>!n.parentId).map(renderNode)}</div>:<div className="welcome"><Box size={42}/><h1>Build something visual.</h1><p>Open your source or try the sample workspace.</p><button onClick={()=>open(true)} disabled={busy}>Open demo</button></div>}</div>}
 <div className={'code '+(canvasMode==='code'?'code-full':'code-split')} style={{display:showEditor?undefined:'none'}}>{doc&&file?<><div className="code-tabbar"><div className="code-file-tab"><FileIcon name={file.split('/').pop()||file}/><span>{file.split('/').pop()}</span>{dirty&&<span className="code-dirty" title="Unsaved changes"/>}</div><span className="code-file-state">{doc.error?'Syntax error':dirty?'Unsaved':'Saved'}</span></div><div className="code-breadcrumb">{file.split('/').map((part,i,parts)=><React.Fragment key={i}>{i>0&&<ChevronRight size={12}/>}<span className={i===parts.length-1?'last':''}>{part}</span></React.Fragment>)}</div><div className="monaco-container"><Editor path={editorPath} height="100%" language={editorLanguage(file)} theme="vs-dark" value={draft} onMount={mountEditor} onChange={v=>setDraft(v??'')} options={{minimap:{enabled:canvasMode==='code'},fontSize:13,readOnly:busy,automaticLayout:true,scrollBeyondLastLine:false,wordWrap:'off',lineNumbers:'on',padding:{top:8},tabSize:2,renderLineHighlight:'line'}}/></div></>:<div className="code-empty"><Code2 size={32}/><h2>No file open</h2><p>Select a file in the Explorer to start editing.</p></div>}</div>{<BottomPanel key={project.root} visible={panelOpen} tab={panelTab} onTab={setPanelTab} onClose={()=>setPanelOpen(false)} problems={problems} checking={checking} diagnosticError={diagnosticError} file={file} preview={preview} onProblem={jumpToProblem} onReload={()=>void window.studio.previewReload()} terminal={<TerminalPane visible={panelOpen&&panelTab==='terminal'}/>}/>}</main>
 {canvasMode!=='code'&&inspectorVisible&&<WorkspaceDivider axis="x" label="Resize inspector" value={rightWidth} min={210} max={360} onChange={setRightWidth} reverse/>}<aside className="inspector studio-inspector" hidden={canvasMode==='code'||!inspectorVisible}><div className="inspector-tabs" role="tablist" aria-label="Inspector views">{(['design','source'] as const).map(tab=><button key={tab} role="tab" aria-selected={inspectorTab===tab} className={inspectorTab===tab?'active':''} onClick={()=>setInspectorTab(tab)}>{tab==='design'?'Design':'Source'}</button>)}<PanelRight size={14}/></div>{node?<><div className="selection-summary"><div className="selection-name"><Box size={17}/><strong>{node.tag}</strong></div><div className="selection-path" title={file}>{file} : {node.line}</div><div className="selection-scope"><span>{width===390?'Mobile':width===768?'Tablet':'Desktop'} preview</span><small>{Object.keys(computed).length?'Computed + inline':'Source styles'}</small></div></div>{canvasMode==='structure'?<div className="inspector-fields source-details"><span className="source-label">Relationships</span><div className="source-property"><span>Parent</span><code>{doc?.nodes.find(n=>n.id===node.parentId)?.tag??'Root'}</code></div><div className="source-property"><span>Children</span><code>{doc?.nodes.filter(n=>n.parentId===node.id).length??0}</code></div><span className="source-label">Literal JSX properties</span>{Object.entries(node.attributes??{}).map(([k,v])=><div className="source-property" key={k}><code>{k}</code><span>{String(v)}</span></div>)}<span className="source-label">Source location</span><span className="source-path">{file}:{node.line}</span><button className="reveal-source" onClick={revealSource}>Reveal in code</button><button className="reveal-source" onClick={()=>{changeCanvas('live');chooseDesign(true);}}>Show on canvas</button></div>:inspectorTab==='design'?<>{canvasMode==='live'&&design&&<div className="studio-design-note" title={designMessage||'Click a mapped element to inspect its computed properties.'}>{dirty?'Save code before visual edits.':busy?'Applying source edit…':preview.state!=='ready'?'Start preview to inspect computed styles.':designMessage|| (designCount?designCount+' source candidates · Select an element':'Select a JSX file with literal attributes or text.')}</div>}{dirty&&<div className="studio-design-note">Visual edits are disabled until code is saved.</div>}<details className="inspector-section" open><summary>Layout<ChevronDown size={14}/></summary><div className="inspector-fields"><div className="layout-segment" role="group" aria-label="Display mode">{['block','flex','grid'].map(v=><button key={v} disabled={busy||dirty} aria-pressed={styleValue('display')===v} onClick={()=>visual('style',v,'display')}>{v==='block'?'Block':v==='flex'?'Flex':'Grid'}</button>)}</div><div className="property-grid">{field('Direction','flexDirection',['row','column','row-reverse','column-reverse'])}{field('Align','alignItems',['start','center','end','stretch','baseline','flex-start','flex-end'])}{field('Width','width')}{field('Height','height')}{field('Gap','gap')}{field('Justify','justifyContent',['start','center','end','space-between','space-around','space-evenly','flex-start','flex-end'])}{field('Position','position',['static','relative','absolute','fixed','sticky'])}{field('Columns','gridTemplateColumns')}</div><details className="dimension-constraints"><summary>Size constraints <ChevronDown size={12}/></summary><div className="property-grid">{field('Min width','minWidth')}{field('Max width','maxWidth')}{field('Min height','minHeight')}{field('Max height','maxHeight')}</div></details><div className="spacing-editor"><span>Spacing</span><div className="spacing-outer"><div className="spacing-margin">{field('Margin','margin')}</div><div className="spacing-inner">{field('Padding','padding')}<div>Content</div></div></div></div></div></details><details className="inspector-section" open><summary>Appearance<ChevronDown size={14}/></summary><div className="inspector-fields"><div className="property-grid">{field('Fill','backgroundColor')}{field('Opacity','opacity')}{field('Radius','borderRadius')}{field('Overflow','overflow',['visible','hidden','clip','auto','scroll'])}</div>{field('Border','border')}{field('Shadow','boxShadow')}<div className="style-sample" style={{backgroundColor:styleValue('backgroundColor')||'transparent'}} title="Current background color"/></div></details><details className="inspector-section"><summary>Typography<ChevronDown size={14}/></summary><div className="inspector-fields"><div className="property-grid">{field('Color','color')}{field('Size','fontSize')}{field('Line height','lineHeight')}{field('Letter spacing','letterSpacing')}{field('Weight','fontWeight',['normal','bold','100','200','300','400','500','600','700','800','900'])}{field('Align','textAlign',['left','center','right','justify','start','end'])}</div>{field('Font family','fontFamily')}{node.text!==null&&<label className="studio-field">Text<textarea disabled={busy||dirty} key={node.id+'text'+doc?.revision} defaultValue={node.text} onBlur={e=>{if(e.target.value!==node.text)visual('text',e.target.value);}}/></label>}</div></details>{linkNode?.destination&&<details className="inspector-section" open><summary>Link / Action<ChevronDown size={14}/></summary><DestinationEditor key={linkNode.id+':'+doc?.revision} destination={linkNode.destination} tag={linkNode.tag} disabled={busy||dirty} onApply={changeDestination}/></details>}<details className="inspector-section" open><summary>Source<ChevronDown size={14}/></summary><div className="inspector-fields"><code className="source-tag">{'<'+node.tag+' />'}</code><span className="source-path">{file}:{node.line}</span><button className="reveal-source" onClick={revealSource}>Reveal in code <ExternalLink size={13}/></button></div></details></>:<div className="inspector-fields source-details"><span className="source-label">Selected JSX</span><code className="source-tag">{'<'+node.tag+' />'}</code><span className="source-path">{file}:{node.line}</span><button className="reveal-source" onClick={revealSource}>Reveal in code <ExternalLink size={13}/></button><span className="source-label">Inline style properties</span>{Object.keys(node.style).length?Object.entries(node.style).map(([k,v])=><div key={k} className="source-property"><code>{k}</code><span>{String(v)}</span></div>):<p className="source-path">No literal inline styles.</p>}<span className="source-label">Computed styles</span>{Object.keys(computed).length?Object.entries(computed).map(([k,v])=><div key={k} className="source-property"><code>{k}</code><span>{v}</span></div>):<p className="source-path">Select an element in the running Canvas.</p>}</div>}</>:<div className="inspector-empty"><Box size={22}/><p>Select a JSX element.</p></div>}</aside></div>
 <footer><button className="status-problems" title="Show Problems" onClick={()=>openPanel('problems')}>⊗ {problems.filter(p=>p.severity==='error').length}　△ {problems.filter(p=>p.severity==='warning').length}</button><span>{error||diagnosticError||doc?.error||(checking?'Checking TypeScript…':problems.length?problems.length+' TypeScript problem(s)':'Source-first • Local workspace')}</span><span>{busy?'Working…':'v0.1.0 · '+(canvasMode==='live'?'Canvas':canvasMode==='structure'?'Structure preview':'Code editor')}</span></footer></div>
}
createRoot(document.getElementById('root')!).render(<App/>);
