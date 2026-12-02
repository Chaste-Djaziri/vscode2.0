// src/InsertPanel.tsx
import {createElement,useState,useRef,useLayoutEffect,type CSSProperties,type ReactNode} from 'react';
import {Search,X,Plus,LayoutGrid,Layers,Type,MousePointer2,Image,TextCursorInput,PanelTop,Square,Box} from 'lucide-react';

type PreviewTree={tag:string;props?:{style?:CSSProperties;src?:string;poster?:string;type?:string;placeholder?:string;defaultChecked?:boolean};children:string|PreviewTree[]};
type Item={id:string;label:string;description?:string;tree?:PreviewTree;previewHeight?:number;category?:string};
// Numbered category files are shared with the Electron source engine.
const files=import.meta.glob<Item[]>('./component-library/*.json',{eager:true,import:'default'});
const catalog=Object.keys(files).sort().flatMap(file=>{
 const match=file.match(/\/(\d{2})[a-z0-9]*-[a-z-]+\.json$/);
 return match?files[file].map(item=>({stage:Number(match[1]),item})):[];
});
const items=(pairs:string[][]):Item[]=>pairs.map(([id,label])=>({id,label}));
const headerLibrary=catalog.filter(entry=>entry.stage===1).map(entry=>entry.item);
const sectionItems=catalog.filter(entry=>entry.stage===2).map(entry=>entry.item);
const sectionCategories=[...new Set(sectionItems.map(item=>item.category!))];
const libraryItems=catalog.filter(entry=>entry.stage>=3).map(entry=>entry.item);
const layoutCategory='Containers & layout tools';
const libraryGroups=[
 {name:layoutCategory,Icon:LayoutGrid,primitives:[]},
 {name:'Buttons & links',Icon:MousePointer2,primitives:items([['primary','Primary button'],['secondary','Secondary button'],['link','Text link']])},
 {name:'Typography',Icon:Type,primitives:items([['heading','Heading'],['paragraph','Paragraph']])},
 {name:'Forms & inputs',Icon:TextCursorInput,primitives:items([['input','Text input']])},
 {name:'Cards',Icon:Square,primitives:items([['card','Card']])},
 {name:'Images & media',Icon:Image,primitives:items([['image','Placeholder image']])}
].map(({name,Icon,primitives})=>({name,Icon,items:[...libraryItems.filter(item=>item.category===name),...primitives]}));
const groups=[
 {name:'Headers & navigation',Icon:PanelTop,items:[...headerLibrary,...items([['navigation','Basic navigation']])]},
 ...sectionCategories.map(name=>({name,Icon:Box,items:sectionItems.filter(item=>item.category===name)})),
 {name:'Sections',Icon:Layers,items:items([['section','Section']])},
 {name:'Layout',Icon:LayoutGrid,items:items([['row','Row'],['column','Column'],['grid','Grid']])},
 {name:'Containers',Icon:Layers,items:items([['container','Container']])},
 ...libraryGroups
];
// The preview sits inside an insertion button, so never nest interactive controls.
function previewNode(tree:PreviewTree,key=0):ReactNode{
 const props=tree.props,style=props?.style;
 const children=typeof tree.children==='string'?tree.children:tree.children.map((n,i)=>previewNode(n,i));
 if(tree.tag==='img'&&props?.src)return <img key={key} style={style} src={props.src} alt="" draggable={false}/>;
 if(tree.tag==='video'&&props?.poster)return <img key={key} style={style} src={props.poster} alt="" draggable={false}/>;
 if(tree.tag==='input'){
  if(props?.type==='checkbox'||props?.type==='radio')return <span key={key} style={style}>{props.defaultChecked?'✓':''}</span>;
  return <div key={key} style={style}>{props?.placeholder??''}</div>;
 }
 if(tree.tag==='textarea')return <div key={key} style={style}>{props?.placeholder??children}</div>;
 if(tree.tag==='select')return <div key={key} style={style}>{Array.isArray(children)?children[0]:children} ▾</div>;
 const inline=['a','span','strong','em','mark','small','code','kbd','button'].includes(tree.tag);
 return createElement(inline?'span':'div',{key,style},children);
}
function PresetPreview({item}:{item:Item}){
 const width=item.category===layoutCategory?680:libraryGroups.some(g=>g.name===item.category)?440:960;
 const content=useRef<HTMLDivElement>(null),[height,setHeight]=useState(item.previewHeight??100);
 useLayoutEffect(()=>{const el=content.current;if(!el)return;const measure=()=>setHeight(Math.max(1,Math.ceil(el.scrollHeight)));measure();const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();},[item.id,width]);
 if(!item.tree)return null;
 const compact=width<960;
 return <svg className="insert-header-preview" viewBox={'0 0 '+width+' '+height} width="100%" aria-hidden="true">
  <foreignObject x={0} y={0} width={width} height={height}>
   <div ref={content} className="insert-preview-document" style={{width,height:'auto',...(compact?{boxSizing:'border-box',padding:16,display:'flex',justifyContent:'center',alignItems:'center',minHeight:70}:null)}}>{item.id==='layoutspacer'?<div style={{width:'100%',height:42,border:'1px dashed #8295bd',borderRadius:8,backgroundColor:'#edf2fb'}}/>:previewNode(item.tree)}</div>
  </foreignObject>
 </svg>;
}
export default function InsertPanel({onClose,onInsert,disabled,target,dragEnabled=false}:{onClose:()=>void;onInsert:(id:string)=>void;disabled:boolean;target:string;dragEnabled?:boolean}){
 const [category,setCategory]=useState('All elements'),[query,setQuery]=useState('');
 const filtered=groups.filter(g=>category==='All elements'||g.name===category||category==='Sections & layouts'&&(sectionCategories.includes(g.name)||g.name==='Sections'||g.name==='Layout')||category===layoutCategory&&['Layout','Containers'].includes(g.name)).map(g=>({...g,items:g.items.filter(i=>(i.label+' '+(i.description??'')+' '+g.name).toLowerCase().includes(query.trim().toLowerCase()))})).filter(g=>g.items.length);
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
    {g.name===layoutCategory&&<p className="insert-library-note">Reusable stacks, grids and frames with independently editable layers.</p>}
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
