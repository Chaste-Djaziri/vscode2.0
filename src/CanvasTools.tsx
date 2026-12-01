// src/CanvasTools.tsx
import {useEffect,useRef,useState} from 'react';
import {MousePointer2,Hand,Scale,Frame,Square,LayoutPanelTop,Minus,ArrowUpRight,Circle,Triangle,Star,Type,Image as ImageIcon,Braces,Ruler,Component,ChevronDown,Check,AlignLeft,PenTool,Pencil,MessageCircle,StickyNote,Diamond} from 'lucide-react';
export type CanvasTool='move'|'hand'|'scale'|'frame'|'section'|'rectangle'|'line'|'arrow'|'ellipse'|'polygon'|'star'|'heading'|'paragraph'|'image'|'measure'|'pen'|'pencil'|'comment'|'annotation'|'motion'|'dev';
const groups=[
 [{id:'move',label:'Move',key:'V',Icon:MousePointer2},{id:'hand',label:'Hand tool',key:'H',Icon:Hand},{id:'scale',label:'Scale',key:'K',Icon:Scale}],
 [{id:'frame',label:'Frame',key:'F',Icon:Frame},{id:'section',label:'Section',key:'Shift+S',Icon:LayoutPanelTop}],
 [{id:'rectangle',label:'Rectangle',key:'R',Icon:Square},{id:'line',label:'Line',key:'L',Icon:Minus},{id:'arrow',label:'Arrow',key:'Shift+L',Icon:ArrowUpRight},{id:'ellipse',label:'Ellipse',key:'O',Icon:Circle},{id:'polygon',label:'Polygon',key:'',Icon:Triangle},{id:'star',label:'Star',key:'',Icon:Star},{id:'image',label:'Image / video…',key:'',Icon:ImageIcon}],
 [{id:'pen',label:'Pen',key:'P',Icon:PenTool},{id:'pencil',label:'Pencil',key:'Shift+P',Icon:Pencil}],
 [{id:'heading',label:'Text heading',key:'T',Icon:Type},{id:'paragraph',label:'Paragraph',key:'',Icon:AlignLeft}],
 [{id:'comment',label:'Comment',key:'C',Icon:MessageCircle},{id:'annotation',label:'Annotation',key:'Y',Icon:StickyNote},{id:'measure',label:'Measure',key:'Shift+M',Icon:Ruler}]
] as const;
export default function CanvasTools({tool,onTool,disabled,onComponents,onCode,onSpec,onMenuChange}:{tool:CanvasTool;onTool:(tool:CanvasTool)=>void;disabled:boolean;onComponents:()=>void;onCode:()=>void;onSpec:()=>void;onMenuChange:(open:boolean)=>void}){
 const root=useRef<HTMLDivElement>(null);
 const [menu,setMenu]=useState<number|null>(null),[last,setLast]=useState<Record<number,CanvasTool>>({});
 useEffect(()=>{if(disabled)setMenu(null);},[disabled]);
 useEffect(()=>{onMenuChange(menu!==null);},[menu,onMenuChange]);
 useEffect(()=>{if(menu===null)return;const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setMenu(null);};window.addEventListener('pointerdown',close,true);return()=>window.removeEventListener('pointerdown',close,true);},[menu]);
 useEffect(()=>{const handle=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMenu(null);return;}if(disabled||e.metaKey||e.ctrlKey||e.altKey||e.repeat||(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.closest('input,textarea,select,.monaco-editor'))))return;const key=(e.shiftKey?'Shift+':'')+e.key.toUpperCase();const found=groups.flat().find(t=>t.key===key);if(found){e.preventDefault();onTool(found.id);setMenu(null);}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);},[disabled,onTool]);
 const choose=(i:number,id:CanvasTool)=>{setLast(old=>({...old,[i]:id}));onTool(id);setMenu(null);};
 return <div ref={root} className="canvas-tools" aria-label="Canvas tools">
 {menu!==null&&<div className="canvas-tool-menu" role="menu" aria-label="Tool options">{groups[menu].map(({id,label,key,Icon})=><button key={id} role="menuitem" className={tool===id?'active':''} onClick={()=>choose(menu,id)}>{tool===id?<Check size={14}/>:<span className="tool-check-space"/>}<Icon size={16}/><span>{label}</span><kbd>{key}</kbd></button>)}</div>}
 <div className="canvas-tool-bar">{groups.map((group,i)=>{const entry=group.find(t=>t.id===tool)??group.find(t=>t.id===last[i])??group[0];const Icon=entry.Icon;return <div key={i} className="canvas-tool-group"><button title={entry.label+(entry.key?' ('+entry.key+')':'')} aria-pressed={tool===entry.id} disabled={disabled} className={group.some(t=>t.id===tool)?'active':''} onClick={()=>choose(i,entry.id)}><Icon size={19}/></button>{group.length>1&&<button className="tool-chevron" aria-label={group[0].label+' tools'} aria-expanded={menu===i} disabled={disabled} onClick={()=>setMenu(menu===i?null:i)}><ChevronDown size={11}/></button>}</div>;})}<span className="dock-divider"/><button title="Motion timeline" aria-pressed={tool==='motion'} className={tool==='motion'?'active':''} disabled={disabled} onClick={()=>onTool('motion')}><Diamond size={18}/></button><button title="Insert components" disabled={disabled} onClick={onComponents}><Component size={19}/></button><button title="Developer inspection" aria-pressed={tool==='dev'} className={tool==='dev'?'active dev-tool':''} disabled={disabled} onClick={()=>{onTool('dev');onSpec();}}><Braces size={18}/></button><button title="Reveal in code" disabled={disabled} onClick={onCode}><span className="tool-code">&lt;/&gt;</span></button></div>
 </div>;
}
