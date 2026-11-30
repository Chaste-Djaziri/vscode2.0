// src/FileExplorer.tsx
import {useEffect,useRef,useState} from 'react';
import {ChevronRight,ChevronDown,Folder,FolderOpen,File,FileCode,FileJson,FileText,Image,Braces,RefreshCw,ChevronsDownUp,Atom,GitBranch,Settings,FilePlus,FolderPlus,MoreHorizontal} from 'lucide-react';
export type ExplorerEntry={name:string;path:string;type:'directory'|'file';generated:boolean;editable:boolean};
export function FileIcon({name}:{name:string}){
 const n=name.toLowerCase();
 const [Icon,color]=n.endsWith('.tsx')||n.endsWith('.jsx')?[Atom,'#66c7e9']:n.endsWith('.ts')?[FileCode,'#659de8']: /\.(js|mjs|cjs)$/.test(n)?[FileCode,'#e5c76d']:/\.(css|scss|sass|less)$/.test(n)?[Braces,'#75b9df']:/\.(json|jsonc)$/.test(n)?[FileJson,'#d7c66e']:/\.(png|jpe?g|svg|webp|gif|ico|avif)$/.test(n)?[Image,'#ad91e2']:n.endsWith('.md')?[FileText,'#81a9e3']:n==='.gitignore'?[GitBranch,'#eb886d']:/\.(html|htm)$/.test(n)?[FileCode,'#e79168']:/config|\.ya?ml$/.test(n)?[Settings,'#a4a8ba']:[File,'#9b9fad'];
 return <Icon size={15} strokeWidth={1.7} style={{color,flexShrink:0}}/>;
}
type Props={root:string;activeFile:string;dirty:boolean;busy:boolean;onOpen:(path:string)=>void};
export default function FileExplorer({root,activeFile,dirty,busy,onOpen}:Props){
 const [expanded,setExpanded]=useState<Set<string>>(new Set([''])),[entries,setEntries]=useState<Record<string,ExplorerEntry[]>>({}),[error,setError]=useState(''),[loading,setLoading]=useState<Set<string>>(new Set()),[focus,setFocus]=useState('');
 const generation=useRef(0);const tree=useRef<HTMLDivElement>(null);
 async function load(folder:string,token=generation.current){
  setLoading(old=>new Set(old).add(folder));
  try{const items=await window.studio.entries(folder);if(token===generation.current)setEntries(old=>({...old,[folder]:items}));}
  catch(e){if(token===generation.current)setError(String(e));}
  finally{if(token===generation.current)setLoading(old=>{const n=new Set(old);n.delete(folder);return n;});}
 }
 useEffect(()=>{generation.current++;setEntries({});setError('');setFocus('');setLoading(new Set());setExpanded(new Set(['']));void load('');return()=>{generation.current++;};},[root]);
 useEffect(()=>{if(!activeFile)return;const parts=activeFile.split('/');const ancestors=parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));setExpanded(old=>new Set([...old,'',...ancestors]));for(const p of ancestors)if(!entries[p])void load(p);},[root,activeFile]);
 function toggle(p:string){const open=expanded.has(p);setExpanded(old=>{const next=new Set(old);if(open)next.delete(p);else next.add(p);return next;});if(!open&&!entries[p])void load(p);}
 function refresh(){setError('');for(const p of new Set(['',...expanded]))void load(p);}
 function collapse(){setExpanded(new Set(['']));}
 function row(e:ExplorerEntry,depth:number):React.ReactNode{
 const folder=e.type==='directory',open=expanded.has(e.path),active=activeFile===e.path;
 return <div key={e.path} role="none"><button role="treeitem" aria-expanded={folder?open:undefined} aria-selected={active} className={'explorer-row '+(active?'selected-file ':'')+(e.generated?'generated-entry ':'')+(focus===e.path?'focused-entry':'')} title={e.path+(e.editable||folder?'':' — binary or unsupported file')} style={{paddingLeft:8+depth*15}} disabled={busy} onFocus={()=>setFocus(e.path)} onClick={()=>{setFocus(e.path);if(folder)toggle(e.path);else if(e.editable)onOpen(e.path);else setError('This asset is not supported by the text editor: '+e.name);}}><span className="tree-chevron">{folder?(open?<ChevronDown size={13}/>:<ChevronRight size={13}/>):null}</span>{folder?(open?<FolderOpen size={16} className="tree-folder"/>:<Folder size={16} className="tree-folder"/>):<FileIcon name={e.name}/>}<span className="tree-label">{e.name}</span>{active&&dirty&&<span className="tree-dirty" title="Unsaved changes"/>}</button>{folder&&open&&<div role="group" className="tree-children">{loading.has(e.path)&&!entries[e.path]?<div className="tree-hint" style={{paddingLeft:30+depth*15}}>Loading…</div>:entries[e.path]?.length?entries[e.path].map(child=>row(child,depth+1)):<div className="tree-hint" style={{paddingLeft:30+depth*15}}>Empty folder</div>}</div>}</div>;
 }
 return <div className="file-explorer"><div className="explorer-title">Explorer</div><div className="explorer-root"><button className="explorer-root-name" onClick={()=>toggle('')} title={root}>{expanded.has('')?<ChevronDown size={15}/>:<ChevronRight size={15}/>}<strong>{root.split('/').pop()}</strong></button><div className="explorer-tools"><button title="Refresh explorer" aria-label="Refresh explorer" onClick={refresh}><RefreshCw size={15}/></button><button title="Collapse folders" aria-label="Collapse folders" onClick={collapse}><ChevronsDownUp size={15}/></button></div></div>{error&&<div className="explorer-error" role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}<div ref={tree} className="explorer-tree" role="tree" aria-label="Project files">{expanded.has('')&&(entries['']?.length?entries[''].map(e=>row(e,0)):<div className="tree-hint">{loading.has('')?'Loading…':'No files'}</div>)}</div></div>;
}
