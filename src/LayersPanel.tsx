// src/LayersPanel.tsx
import {useEffect,useMemo,useRef,useState} from 'react';
import {Box,ChevronDown,ChevronRight,Search,RefreshCw,Type,Image,Link,MousePointer2,Component} from 'lucide-react';
type Layer={id:string;parentId:string|null;tag:string;line:number;text:string|null};
export default function LayersPanel({nodes,selected,file,onSelect,onReload,busy}:{nodes:Layer[];selected:string;file:string;onSelect:(id:string)=>void;onReload:()=>void;busy:boolean}){
 const [closed,setClosed]=useState<Set<string>>(new Set()),[query,setQuery]=useState(''),[search,setSearch]=useState(false);
 const tree=useRef<HTMLDivElement>(null);
 const children=useMemo(()=>{const m=new Map<string|null,Layer[]>();for(const n of nodes){const p=n.parentId;m.set(p,[...(m.get(p)??[]),n]);}return m;},[nodes]);
 const byId=useMemo(()=>new Map(nodes.map(n=>[n.id,n])),[nodes]);
 useEffect(()=>{setClosed(new Set());setQuery('');},[file]);
 useEffect(()=>{if(!selected)return;setClosed(prev=>{const next=new Set(prev);let p=byId.get(selected)?.parentId;const seen=new Set<string>();while(p&&!seen.has(p)){seen.add(p);next.delete(p);p=byId.get(p)?.parentId;}return next;});},[selected,byId]);
 useEffect(()=>{tree.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});},[selected,closed]);
 const term=query.trim().toLowerCase();
 const matches=useMemo(()=>{if(!term)return null;const keep=new Set<string>();for(const n of nodes)if((n.tag+' '+(n.text??'')).toLowerCase().includes(term)){let p:Layer|undefined=n;while(p&&!keep.has(p.id)){keep.add(p.id);p=p.parentId?byId.get(p.parentId):undefined;}}return keep;},[nodes,byId,term]);
 function toggle(id:string){setClosed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});}
 function row(n:Layer,depth:number):React.ReactNode{if(matches&&!matches.has(n.id))return null;const nested=children.get(n.id)??[],open=!!term||!closed.has(n.id),Icon=/^h[1-6]$|^p$|^span$|^strong$|^em$|^code$/.test(n.tag)?Type:/^(img|Image|svg)$/.test(n.tag)?Image:n.tag==='a'||n.tag==='Link'?Link:n.tag==='button'?MousePointer2:/^[A-Z]/.test(n.tag)?Component:Box;
 return <div key={n.id} role="none"><div role="treeitem" aria-selected={n.id===selected} aria-expanded={nested.length?open:undefined} className={'layer-row '+(n.id===selected?'layer-selected':'')} style={{paddingLeft:8+depth*14}}><button className="layer-chevron" disabled={!nested.length} title={open?'Collapse':'Expand'} onClick={()=>toggle(n.id)}>{nested.length?(open?<ChevronDown size={12}/>:<ChevronRight size={12}/>):null}</button><button className="layer-name" title={n.tag+' · line '+n.line+(n.text?' · '+n.text:'')} onClick={()=>onSelect(n.id)}><Icon size={14}/><span>{n.tag}</span>{n.text&&<small>{n.text.trim()}</small>}</button></div>{open&&nested.length>0&&<div role="group">{nested.map(c=>row(c,depth+1))}</div>}</div>;}
 return <section className="layers-panel"><div className="layers-heading"><span>Layers</span><div><button title="Search layers" aria-pressed={search} onClick={()=>{setSearch(v=>!v);setQuery('');}}><Search size={14}/></button><button title="Reload source" disabled={busy||!file} onClick={onReload}><RefreshCw size={13}/></button></div></div>{search&&<div className="layer-search"><input autoFocus placeholder="Search layers…" value={query} onChange={e=>setQuery(e.target.value)}/></div>}<div className="layer-file" title={file}>{file||'No source file'}</div><div className="layer-tree" ref={tree} role="tree" aria-label="JSX layers">{nodes.length?(children.get(null)??[]).map(n=>row(n,0)):<p className="layer-empty">Open a JSX file to inspect its layers.</p>}{matches?.size===0&&<p className="layer-empty">No matching layers.</p>}</div></section>;
}
