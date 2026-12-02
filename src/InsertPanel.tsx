// src/InsertPanel.tsx
import {createElement,useState,useRef,useLayoutEffect,type CSSProperties,type ReactNode} from 'react';
import {Search,X,Plus,LayoutGrid,Layers,Type,MousePointer2,Image,TextCursorInput,PanelTop,Square,Box} from 'lucide-react';
import headerLibrary from './header-library.json';
import sectionLibrary from './section-library.json';

type PreviewTree={tag:string;props?:{style?:CSSProperties};children:string|PreviewTree[]};
type Item={id:string;label:string;description?:string;tree?:PreviewTree;previewHeight?:number;category?:string};
const items=(pairs:string[][]):Item[]=>pairs.map(([id,label])=>({id,label}));
const sectionItems=sectionLibrary as Item[];
const sectionCategories=[...new Set(sectionItems.map(item=>item.category!))];
const groups=[
 {name:'Headers & navigation',Icon:PanelTop,items:[...headerLibrary as Item[],...items([['navigation','Basic navigation']])]},
 ...sectionCategories.map(name=>({name,Icon:Box,items:sectionItems.filter(item=>item.category===name)})),
 {name:'Sections',Icon:Box,items:items([['section','Section']])},
 {name:'Layout',Icon:LayoutGrid,items:items([['row','Row'],['column','Column'],['grid','Grid']])},
 {name:'Containers',Icon:Layers,items:items([['container','Container']])},
 {name:'Buttons',Icon:MousePointer2,items:items([['primary','Primary button'],['secondary','Secondary button'],['link','Text link']])},
 {name:'Text',Icon:Type,items:items([['heading','Heading'],['paragraph','Paragraph']])},
 {name:'Forms & inputs',Icon:TextCursorInput,items:items([['input','Text input']])},
 {name:'Cards',Icon:Square,items:items([['card','Card']])},
 {name:'Images',Icon:Image,items:items([['image','Placeholder image']])}
];
// Render the same static design tree as the source engine, using noninteractive
// preview nodes so a palette drag never activates a link or form control.
function previewNode(tree:PreviewTree,key=0):ReactNode{
 const children=typeof tree.children==='string'?tree.children:tree.children.map((n,i)=>previewNode(n,i));
 return createElement(tree.tag==='a'?'span':'div',{key,style:tree.props?.style},children);
}
function PresetPreview({item}:{item:Item}){
 const content=useRef<HTMLDivElement>(null),[height,setHeight]=useState(item.previewHeight??100);
 useLayoutEffect(()=>{const el=content.current;if(!el)return;const measure=()=>setHeight(Math.max(1,Math.ceil(el.scrollHeight)));measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[item.id]);
 if(!item.tree)return null;
 return <svg className="insert-header-preview" viewBox={'0 0 960 '+height} width="100%" aria-hidden="true">
  <foreignObject x={0} y={0} width={960} height={height}>
   <div ref={content} className="insert-preview-document" style={{width:960,height:'auto'}}>{previewNode(item.tree)}</div>
  </foreignObject>
 </svg>;
}
export default function InsertPanel({onClose,onInsert,disabled,target,dragEnabled=false}:{onClose:()=>void;onInsert:(id:string)=>void;disabled:boolean;target:string;dragEnabled?:boolean}){
 const [category,setCategory]=useState('All elements'),[query,setQuery]=useState('');
 const filtered=groups.filter(g=>category==='All elements'||g.name===category||category==='Sections & layouts'&&(sectionCategories.includes(g.name)||g.name==='Sections'||g.name==='Layout')).map(g=>({...g,items:g.items.filter(i=>(i.label+' '+(i.description??'')+' '+g.name).toLowerCase().includes(query.trim().toLowerCase()))})).filter(g=>g.items.length);
 return <section className="insert-panel">
  <div className="layers-heading"><span>Components</span><button title="Close insert panel" onClick={onClose}><X size={15}/></button></div>
  <div className="insert-search"><Search size={14}/><input aria-label="Search components" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search components…"/></div>
  <div className="insert-library-filter"><label htmlFor="component-category">Category</label><select id="component-category" value={category} onChange={e=>setCategory(e.target.value)}>{['All elements','Headers & navigation','Sections & layouts',...groups.filter(g=>g.name!=='Headers & navigation').map(g=>g.name)].map(name=><option key={name}>{name}</option>)}</select></div>
  <div className="insert-target">{target?'Insert into '+target:'Select a container or drag a component onto Canvas.'}<small>Click to insert, or drag onto the canvas.</small></div>
  <div className="insert-items">
   {filtered.map(g=><div key={g.name} className="insert-library-group">
    <h5>{g.name}{g.items.some(i=>i.tree)&&<small>{g.items.filter(i=>i.tree).length} designs</small>}</h5>
    {g.name==='Headers & navigation'&&<p className="insert-library-note">Responsive, editable navigation layouts. All links and groups can be modified.</p>}
    {sectionCategories.includes(g.name)&&<p className="insert-library-note">Editable, responsive section designs.</p>}
    <div className={'insert-grid'+(g.items.some(i=>i.tree)?' insert-header-grid':'')}>
     {g.items.map(item=><button key={item.id} className={item.tree?'insert-header-card':undefined} data-template={item.id} disabled={disabled&&!dragEnabled} draggable={dragEnabled} onDragStart={e=>{e.dataTransfer.setData('application/x-studio-component',item.id);e.dataTransfer.effectAllowed='copy';}} title={'Insert '+item.label+' into selected container'} onClick={()=>{if(!disabled)onInsert(item.id);}}>
      {item.tree?<PresetPreview item={item}/>:<div className={'insert-sample sample-'+item.id}>{['primary','secondary','link'].includes(item.id)?<span>{item.id==='link'?'Link ↗':'Button →'}</span>:item.id==='heading'?<strong>Aa</strong>:<g.Icon size={23}/>}</div>}
      <span className="insert-card-caption"><strong>{item.label}</strong>{item.description&&<small>{item.description}</small>}</span><Plus size={12}/>
     </button>)}
    </div>
   </div>)}
   {!filtered.length&&<p className="insert-library-note">No components match your search.</p>}
  </div>
 </section>;
}
