// src/FileExplorer.tsx
import {Fragment,useEffect,useRef,useState} from 'react';
import {ChevronRight,ChevronDown,Folder,FolderOpen,File,FileCode,FileJson,FileText,Image,Braces,RefreshCw,ChevronsDownUp,Atom,GitBranch,Settings,FilePlus,FolderPlus,MoreHorizontal} from 'lucide-react';
export type ExplorerEntry={name:string;path:string;type:'directory'|'file';generated:boolean;editable:boolean};
export function FileIcon({name}:{name:string}){
 const n=name.toLowerCase();
 const [Icon,color]=n.endsWith('.tsx')||n.endsWith('.jsx')?[Atom,'#66c7e9']:n.endsWith('.ts')?[FileCode,'#659de8']: /\.(js|mjs|cjs)$/.test(n)?[FileCode,'#e5c76d']:/\.(css|scss|sass|less)$/.test(n)?[Braces,'#75b9df']:/\.(json|jsonc)$/.test(n)?[FileJson,'#d7c66e']:/\.(png|jpe?g|svg|webp|gif|ico|avif)$/.test(n)?[Image,'#ad91e2']:n.endsWith('.md')?[FileText,'#81a9e3']:n==='.gitignore'?[GitBranch,'#eb886d']:/\.(html|htm)$/.test(n)?[FileCode,'#e79168']:/config|\.ya?ml$/.test(n)?[Settings,'#a4a8ba']:[File,'#9b9fad'];
 return <Icon size={15} strokeWidth={1.7} style={{color,flexShrink:0}}/>;
}
type Props={refreshKey?:number;root:string;activeFile:string;dirty:boolean;busy:boolean;onOpen:(path:string)=>void;onChanged:(oldPath:string,newPath:string|null)=>Promise<void>};
export default function FileExplorer({root,activeFile,dirty,busy,onOpen,onChanged,refreshKey=0}:Props){
 const [expanded,setExpanded]=useState<Set<string>>(new Set([''])),[entries,setEntries]=useState<Record<string,ExplorerEntry[]>>({}),[error,setError]=useState(''),[loading,setLoading]=useState<Set<string>>(new Set()),[focus,setFocus]=useState('');
 const [form,setForm]=useState<{type:'file'|'directory'|'rename';parent:string;entry?:ExplorerEntry}|null>(null),[name,setName]=useState(''),[working,setWorking]=useState(false);
 const submissionPending=useRef(false),cancelled=useRef(false);
 const blocked=busy||working||dirty;
 function parentOf(p:string){return p.includes('/')?p.slice(0,p.lastIndexOf('/')):'';}
 function findEntry(p:string){return Object.values(entries).flat().find(e=>e.path===p);}
 function targetParent(){const e=findEntry(focus);return e?.type==='directory'?e.path:e?parentOf(e.path):'';}
 function begin(type:'file'|'directory'|'rename',entry?:ExplorerEntry,parentOverride?:string){
  if(blocked||submissionPending.current)return;
  cancelled.current=false;
  const parent=parentOverride??(entry?(entry.type==='directory'&&type!=='rename'?entry.path:parentOf(entry.path)):targetParent());
  const parts=parent?parent.split('/'):[];
  const ancestors=['',...parts.map((_,i)=>parts.slice(0,i+1).join('/'))];
  setExpanded(old=>new Set([...old,...ancestors]));
  for(const p of ancestors)if(!entries[p]&&!loading.has(p))void load(p);
  setError('');setName(type==='rename'?entry?.name??'':'');setForm({type,parent,entry});
 }
 function cancelInline(){if(submissionPending.current)return;cancelled.current=true;setForm(null);setName('');setError('');}
 async function submit(openCreatedFile=true){
  if(!form||cancelled.current||submissionPending.current)return;
  if(!name.trim()||(form.type==='rename'&&name===form.entry?.name)){cancelInline();return true;}
  if(blocked){setError('Finish the current operation or save code before changing a file or folder.');return false;}
  submissionPending.current=true;setWorking(true);setError('');
  try{
   let newPath:string;
   if(form.type==='rename'&&form.entry){
    newPath=await window.studio.renameEntry({rel:form.entry.path,name});await onChanged(form.entry.path,newPath);
    setEntries(old=>{const next={...old};for(const k of Object.keys(next))if(k===form.entry!.path||k.startsWith(form.entry!.path+'/'))delete next[k];return next;});
    setExpanded(old=>new Set([...old].filter(k=>k!==form.entry!.path&&!k.startsWith(form.entry!.path+'/'))));
   }else if(form.type!=='rename'){
    newPath=await window.studio.createEntry({parent:form.parent,name,type:form.type});
    if(form.type==='file'&&openCreatedFile)onOpen(newPath);
   }else return;
   if(openCreatedFile)setFocus(newPath);
   else if(form.type==='rename'&&form.entry)setFocus(old=>old===form.entry!.path?newPath:old);
   setExpanded(old=>new Set([...old,'',form.parent]));
   cancelled.current=true;setForm(null);setName('');
   await load(form.parent);return true;
  }catch(e){setError(String(e));return false;}
  finally{submissionPending.current=false;setWorking(false);}
 }
 function finishInlineOnBlur(){if(form&&!submissionPending.current&&!cancelled.current)void submit(false);}

 async function trash(e:ExplorerEntry){if(blocked)return;setWorking(true);setError('');try{if(await window.studio.trashEntry(e.path)){await onChanged(e.path,null);setFocus('');await load(parentOf(e.path));}}catch(err){setError(String(err));}finally{setWorking(false);}}
 async function reveal(p:string){try{await window.studio.revealEntry(p);}catch(e){setError(String(e));}}
 const generation=useRef(0);const tree=useRef<HTMLDivElement>(null);
 async function load(folder:string,token=generation.current){
  setLoading(old=>new Set(old).add(folder));
  try{const items=await window.studio.entries(folder);if(token===generation.current)setEntries(old=>({...old,[folder]:items}));}
  catch(e){if(token===generation.current)setError(String(e));}
  finally{if(token===generation.current)setLoading(old=>{const n=new Set(old);n.delete(folder);return n;});}
 }
 useEffect(()=>{generation.current++;setEntries({});setError('');setFocus('');setLoading(new Set());setExpanded(new Set(['']));void load('');return()=>{generation.current++;};},[root]);
 useEffect(()=>{if(!activeFile)return;const parts=activeFile.split('/');const ancestors=parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));setExpanded(old=>new Set([...old,'',...ancestors]));for(const p of ancestors)if(!entries[p])void load(p);},[root,activeFile]);
 function toggle(p:string){if(working||submissionPending.current)return;const open=expanded.has(p);if(open&&form&&(p===''||form.parent===p||form.parent.startsWith(p+'/')))setForm(null);setExpanded(old=>{const next=new Set(old);if(open)next.delete(p);else next.add(p);return next;});if(!open&&!entries[p])void load(p);}
 useEffect(()=>{if(refreshKey>0)refresh();},[refreshKey]);
 function refresh(){setError('');for(const p of new Set(['',...expanded]))void load(p);}
 function selectRoot(){setFocus('');}
 async function openContext(entry?:ExplorerEntry){
  if(busy||working||submissionPending.current)return;
  if(form&&!await submit(false))return;
  const rel=entry?.path??'';setFocus(rel);
  try{const action=await window.studio.explorerMenu({rel,allowEdit:!dirty});
   if(action==='file'||action==='directory')begin(action,entry,entry?undefined:'');
   else if(action==='rename'&&entry)begin('rename',entry);
   else if(action==='trash'&&entry)await trash(entry);
   else if(action==='reveal')await reveal(rel);
  }catch(e){setError(String(e));}
 }
 function collapse(){if(working||submissionPending.current)return;setForm(null);setExpanded(new Set(['']));}
 function inlineInput(depth:number){
  if(!form)return null;
  const folder=form.type==='directory'||(form.type==='rename'&&form.entry?.type==='directory');
  return <form key={form.type+':'+form.parent+':'+(form.entry?.path??'')} className="explorer-inline" style={{paddingLeft:8+depth*15}} onSubmit={e=>{e.preventDefault();void submit();}}><span className="tree-chevron">{folder&&<ChevronRight size={13}/>}</span>{folder?<Folder size={16} className="tree-folder"/>:<FileIcon name={name}/>}<input autoFocus aria-label={form.type==='rename'?'Rename item':folder?'New folder name':'New file name'} title={root+(form.parent?'/'+form.parent:'')+'/'} value={name} disabled={working} onFocus={e=>{if(form.type==='rename')e.target.select();}} onChange={e=>{setName(e.target.value);if(error)setError('');}} onBlur={finishInlineOnBlur} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();cancelInline();}}} spellCheck={false} autoComplete="off" autoCapitalize="off"/></form>;
 }
 function children(folder:string,depth:number):React.ReactNode{
  const items=entries[folder]??[];
  const creatingHere=form&&form.type!=='rename'&&form.parent===folder;
  const insertAt=creatingHere?(form.type==='directory'?0:items.findIndex(e=>e.type==='file')):-1;
  const position=insertAt===-1?items.length:insertAt;
  const rows=items.map(e=><Fragment key={'entry:'+e.path}>{row(e,depth)}</Fragment>);
  if(creatingHere)rows.splice(position,0,<Fragment key={'create:'+folder}>{inlineInput(depth)}</Fragment>);
  return <>{rows}{!items.length&&!creatingHere&&<div className="tree-hint" style={{paddingLeft:30+depth*15}}>{loading.has(folder)?'Loading…':folder?'Empty folder':'No files'}</div>}</>;
 }
 function row(e:ExplorerEntry,depth:number):React.ReactNode{
 const folder=e.type==='directory',open=expanded.has(e.path),active=activeFile===e.path;
 if(form?.type==='rename'&&form.entry?.path===e.path)return inlineInput(depth);
 return <div key={e.path} role="none"><button role="treeitem" aria-expanded={folder?open:undefined} aria-selected={active} className={'explorer-row '+(active?'selected-file ':'')+(e.generated?'generated-entry ':'')+(focus===e.path?'focused-entry':'')} title={e.path+(e.editable||folder?'':' — binary or unsupported file')} style={{paddingLeft:8+depth*15}} disabled={busy||working} onContextMenu={event=>{event.preventDefault();event.stopPropagation();void openContext(e);}} onKeyDown={event=>{if(event.key==='F2'){event.preventDefault();begin('rename',e);}if(event.key==='Delete'||(event.metaKey&&event.key==='Backspace')){event.preventDefault();void trash(e);}}} onFocus={()=>setFocus(e.path)} onClick={()=>{setFocus(e.path);if(folder)toggle(e.path);else if(e.editable)onOpen(e.path);else setError('This asset is not supported by the text editor: '+e.name);}}><span className="tree-chevron">{folder?(open?<ChevronDown size={13}/>:<ChevronRight size={13}/>):null}</span>{folder?(open?<FolderOpen size={16} className="tree-folder"/>:<Folder size={16} className="tree-folder"/>):<FileIcon name={e.name}/>}<span className="tree-label">{e.name}</span>{active&&dirty&&<span className="tree-dirty" title="Unsaved changes"/>}</button>{folder&&open&&<div role="group" className="tree-children">{children(e.path,depth+1)}</div>}</div>;
 }
 return <div className={'file-explorer '+(focus===''?'root-selected':'')}><div className="explorer-title" onClick={selectRoot} onContextMenu={e=>{e.preventDefault();void openContext();}}>Explorer</div><div className="explorer-root" onContextMenu={e=>{e.preventDefault();void openContext();}}><button className="explorer-root-name" onClick={()=>{selectRoot();toggle('');}} onDoubleClick={e=>{e.preventDefault();selectRoot();begin('file',undefined,'');}} title={root+' — Double-click to create a file'}>{expanded.has('')?<ChevronDown size={15}/>:<ChevronRight size={15}/>}<strong>{root.split('/').pop()}</strong></button><div className="explorer-tools"><button title="New file" aria-label="New file" disabled={blocked} onClick={()=>begin('file')}><FilePlus size={15}/></button><button title="New folder" aria-label="New folder" disabled={blocked} onClick={()=>begin('directory')}><FolderPlus size={15}/></button><button title="Refresh explorer" aria-label="Refresh explorer" onClick={refresh}><RefreshCw size={15}/></button><button title="Collapse folders" aria-label="Collapse folders" onClick={collapse}><ChevronsDownUp size={15}/></button></div></div>{dirty&&<div className="tree-hint">Save changes before file operations.</div>}{error&&<div className="explorer-error" role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}<div ref={tree} className="explorer-tree" role="tree" aria-label="Project files" tabIndex={-1} onContextMenu={e=>{if(e.target instanceof Element&&!e.target.closest(".explorer-row,.explorer-inline")){e.preventDefault();void openContext();}}} onClick={e=>{if(e.target===e.currentTarget){selectRoot();e.currentTarget.focus({preventScroll:true});}}} onDoubleClick={e=>{if(e.target===e.currentTarget){e.preventDefault();selectRoot();begin('file',undefined,'');}}}>{expanded.has('')&&children('',0)}</div></div>;
}
