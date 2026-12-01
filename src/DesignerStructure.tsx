// src/DesignerStructure.tsx
import {useEffect,useMemo,useState} from 'react';
import {ArrowDown,ArrowUp,Box,ChevronDown,ChevronRight,Component,GripVertical,Image,LayoutGrid,Layers,MousePointer2,Type} from 'lucide-react';
import {designerName,designerType,designerLayout,designerOutline,type DesignerNode} from './designer-model';

type Props={nodes:DesignerNode[];selected:string;pageLabel:string;file:string;editable:boolean;scope?:string;onSelect:(id:string)=>void;onReorder:(id:string,targetId:string,placement:'before'|'after')=>void};
function elementIcon(n:DesignerNode){
 const t=designerType(n);
 return t==='Image'||t==='Video'?Image:t==='Component'?Component:t==='Button'||t==='Link'?MousePointer2:['Heading','Text','Bold text','Emphasized text','Code text','Caption','Field label'].includes(t)?Type:t==='Vector'?LayoutGrid:Box;
}
export default function DesignerStructure({nodes,selected,pageLabel,file,editable,scope,onSelect,onReorder}:Props){
 const visible=useMemo(()=>designerOutline(nodes,pageLabel),[nodes,pageLabel]);
 const [collapsed,setCollapsed]=useState<Set<string>>(new Set()),[dragged,setDragged]=useState<string|null>(null),[drop,setDrop]=useState<{id:string;placement:'before'|'after'}|null>(null);
 useEffect(()=>{setCollapsed(new Set());setDragged(null);setDrop(null);},[file]);
 useEffect(()=>{setCollapsed(old=>{const next=new Set(old);let n=visible.find(v=>v.id===selected);while(n?.parentId){next.delete(n.parentId);n=visible.find(v=>v.id===n?.parentId);}return next;});},[selected,visible]);
 const children=useMemo(()=>{const map=new Map<string|null,DesignerNode[]>();for(const n of visible)map.set(n.parentId,[...(map.get(n.parentId)??[]),n]);return map;},[visible]);
 const siblings=(id:string)=>{const n=nodes.find(v=>v.id===id);return n?.reorderGroup?nodes.filter(v=>v.reorderGroup===n.reorderGroup&&v.parentId===n.parentId):[];};
 const canDrop=(id:string)=>editable&&!!dragged&&dragged!==id&&siblings(dragged).some(n=>n.id===id);
 const toggle=(id:string)=>setCollapsed(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
 function card(n:DesignerNode):React.ReactNode{
  const nested=children.get(n.id)??[],open=!collapsed.has(n.id),layout=designerLayout(n,scope),Icon=elementIcon(n),type=designerType(n),name=designerName(n),peers=siblings(n.id),index=peers.findIndex(p=>p.id===n.id),movable=editable&&peers.length>1;
  return <div key={n.id} className={'structure-node designer-card '+(n.id===selected?'structure-selected':'')+(drop?.id===n.id?' designer-drop-'+drop.placement:'')}>
   <div className="designer-card-header" onDragOver={e=>{if(!canDrop(n.id))return;e.preventDefault();e.dataTransfer.dropEffect='move';const r=e.currentTarget.getBoundingClientRect();setDrop({id:n.id,placement:e.clientY<r.top+r.height/2?'before':'after'});}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setDrop(null);}} onDrop={e=>{e.preventDefault();if(dragged&&canDrop(n.id)&&drop?.id===n.id)onReorder(dragged,n.id,drop.placement);setDragged(null);setDrop(null);}}>
    <button className="designer-collapse" title={open?'Collapse '+name:'Expand '+name} disabled={!nested.length} onClick={()=>toggle(n.id)}>{nested.length?(open?<ChevronDown size={14}/>:<ChevronRight size={14}/>):null}</button>
    <button className="structure-node-title" data-tag={n.tag} title={name} onClick={()=>onSelect(n.id)} draggable={movable} onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',n.id);setDragged(n.id);}} onDragEnd={()=>{setDragged(null);setDrop(null);}}>
     {movable&&<GripVertical size={13} className="designer-grip"/>}<Icon size={16}/><div className="designer-name"><strong>{name}</strong><small>{type==='Group'&&nested.length?layout:type}{nested.length?' · '+nested.length+' layers':''}</small></div>
    </button>
    {n.id===selected&&movable&&<div className="designer-card-actions"><button title="Move selected layer earlier" disabled={index<=0} onClick={()=>onReorder(n.id,peers[index-1].id,'before')}><ArrowUp size={14}/></button><button title="Move selected layer later" disabled={index<0||index>=peers.length-1} onClick={()=>onReorder(n.id,peers[index+1].id,'after')}><ArrowDown size={14}/></button></div>}
   </div>
   {open&&nested.length>0&&<div className={'structure-children designer-children '+(layout==='Horizontal stack'?'designer-horizontal':layout==='Grid'?'designer-grid':'')}>{nested.map(card)}</div>}
  </div>;
 }
 return <div className="structure-workbench designer-workbench"><div className="designer-structure-heading"><div><h2>Page structure</h2><p>{pageLabel} · {visible.length} layers</p></div><Layers size={22}/></div><p className="designer-hint">Select a layer to edit it. Drag sibling layers or use the arrows to rearrange their order.</p>{(children.get(null)??[]).map(card)}</div>;
}
