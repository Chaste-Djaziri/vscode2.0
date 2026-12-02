// src/CanvasContextMenu.tsx
import {useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown,ArrowUp,ArrowUpLeft,Box,ChevronRight,ChevronsDown,ChevronsUp,Clipboard,ClipboardPaste,Code2,Copy,CopyPlus,Layers,Scissors,Trash2} from 'lucide-react';
import './canvas-menu.css';

export type CanvasMenuItem={id:string;label?:string;enabled?:boolean;separator?:boolean;children?:CanvasMenuItem[]};
export type CanvasMenuData={token:string;items:CanvasMenuItem[];x:number;y:number;label:string};
const icons={arrange:Layers,'front':ChevronsUp,'forward':ArrowUp,'backward':ArrowDown,'back':ChevronsDown,copy:Copy,cut:Scissors,'paste-after':Clipboard,'paste-inside':ClipboardPaste,duplicate:CopyPlus,delete:Trash2,parent:ArrowUpLeft,source:Code2};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const itemsIn=(el:HTMLElement|null)=>Array.from(el?.querySelectorAll<HTMLButtonElement>(':scope > button[role=menuitem]:not(:disabled)')??[]);
export default function CanvasContextMenu({menu,onChoose,onDismiss}:{menu:CanvasMenuData;onChoose:(id:string)=>void;onDismiss:()=>void}){
 const root=useRef<HTMLDivElement>(null),sub=useRef<HTMLDivElement>(null),anchor=useRef<HTMLButtonElement|null>(null);
 const [expanded,setExpanded]=useState<string|null>(null),[position,setPosition]=useState({left:menu.x,top:menu.y}),[subPosition,setSubPosition]=useState({left:menu.x,top:menu.y});
 const branch=menu.items.find(item=>item.id===expanded);
 const dismissRef=useRef(onDismiss);dismissRef.current=onDismiss;
 useLayoutEffect(()=>{
  const el=root.current;if(!el)return;
  setPosition({left:clamp(menu.x,8,window.innerWidth-el.offsetWidth-8),top:clamp(menu.y,8,window.innerHeight-el.offsetHeight-8)});
  (itemsIn(el)[0]??el).focus({preventScroll:true});
 },[menu.token,menu.x,menu.y]);
 useLayoutEffect(()=>{
  if(!branch||!sub.current||!anchor.current)return;
  const r=anchor.current.getBoundingClientRect(),el=sub.current;
  const left=r.right+el.offsetWidth+8<=window.innerWidth?r.right:r.left-el.offsetWidth;
  setSubPosition({left:clamp(left,8,window.innerWidth-el.offsetWidth-8),top:clamp(r.top-5,8,window.innerHeight-el.offsetHeight-8)});
 },[branch,position]);
 useEffect(()=>{
  const close=()=>dismissRef.current();
  window.addEventListener('resize',close);window.addEventListener('blur',close);
  return()=>{window.removeEventListener('resize',close);window.removeEventListener('blur',close);};
 },[]);
 function activate(item:CanvasMenuItem,button:HTMLButtonElement){
  if(item.enabled===false)return;
  if(item.children){anchor.current=button;setExpanded(item.id);return;}
  onChoose(item.id);
 }
 function keyboard(e:ReactKeyboardEvent<HTMLDivElement>,nested=false){
  const key=e.key;
  if(key==='Escape'||key==='Tab'){e.preventDefault();e.stopPropagation();if(key==='Escape'&&nested){setExpanded(null);anchor.current?.focus();}else onDismiss();return;}
  if(key==='ArrowLeft'&&nested){e.preventDefault();e.stopPropagation();setExpanded(null);anchor.current?.focus();return;}
  if(key==='ArrowRight'&&!nested){
   const b=document.activeElement as HTMLButtonElement|null,item=menu.items.find(v=>v.id===b?.dataset.menuAction);
   if(item?.children&&item.enabled!==false&&b){e.preventDefault();e.stopPropagation();activate(item,b);requestAnimationFrame(()=>itemsIn(sub.current)[0]?.focus());}return;
  }
  if(key==='Enter'&&!nested){const b=document.activeElement as HTMLButtonElement|null,item=menu.items.find(v=>v.id===b?.dataset.menuAction);if(item?.children&&item.enabled!==false&&b){e.preventDefault();e.stopPropagation();activate(item,b);requestAnimationFrame(()=>itemsIn(sub.current)[0]?.focus());return;}}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return;
  e.preventDefault();e.stopPropagation();
  const buttons=itemsIn(nested?sub.current:root.current);if(!buttons.length)return;
  const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next=key==='Home'?0:key==='End'?buttons.length-1:key==='ArrowDown'?(index+1)%buttons.length:(index<=0?buttons.length-1:index-1);
  buttons[next].focus({preventScroll:true});
 }
 function row(item:CanvasMenuItem,nested=false){
  if(item.separator)return <div key={item.id} role="separator" className="canvas-context-separator"/>;
  const Icon=icons[item.id as keyof typeof icons]??Box;
  return <button key={item.id} type="button" role="menuitem" data-menu-action={item.id} disabled={item.enabled===false} className={item.id==='delete'?'canvas-context-danger':undefined} aria-haspopup={item.children?'menu':undefined} aria-expanded={item.children?expanded===item.id:undefined}
   onPointerEnter={e=>{if(nested)return;if(item.children&&item.enabled!==false){anchor.current=e.currentTarget;setExpanded(item.id);}else setExpanded(null);}}
   onClick={e=>activate(item,e.currentTarget)}>
   <Icon/><span>{item.label}</span>{item.children&&<ChevronRight/>}
  </button>;
 }
 return createPortal(<div className="canvas-menu-shield" onPointerDown={e=>{e.stopPropagation();if(e.target===e.currentTarget)onDismiss();}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();if(e.target===e.currentTarget)onDismiss();}} onWheel={e=>{if(e.target===e.currentTarget)onDismiss();}}>
  <div ref={root} className="canvas-context-menu" role="menu" aria-label="Component actions" tabIndex={-1} style={{...position,maxHeight:Math.max(80,window.innerHeight-16)}} onKeyDown={e=>keyboard(e)}>
   <div className="canvas-context-heading"><Box size={14}/><span title={menu.label}>{menu.label}</span></div>
   {menu.items.map(item=>row(item))}
  </div>
  {branch?.children&&<div ref={sub} className="canvas-context-menu canvas-context-submenu" role="menu" aria-label={branch.label} style={{...subPosition,maxHeight:Math.max(80,window.innerHeight-16)}} onKeyDown={e=>keyboard(e,true)}>{branch.children.map(item=>row(item,true))}</div>}
 </div>,document.body);
}
