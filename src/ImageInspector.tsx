// src/ImageInspector.tsx
import {useState} from 'react';
import {Image as ImageIcon,Upload,Crop,RotateCcw,Lock,Unlock,Maximize2,Link2} from 'lucide-react';

export type ImageInfo={next:boolean;src:string|null;alt:string;replaceable:boolean;altEditable:boolean;fill:boolean;dynamicFill:boolean};
type Props={image:ImageInfo;attributes:Record<string,string|number|boolean>;disabled:boolean;canvasReady:boolean;cropping:boolean;locked:boolean;value:(key:string)=>string;onReplace:(file?:File)=>void;onSource:(value:string)=>void;onAlt:(value:string)=>void;onStyles:(styles:Record<string,string>)=>void;onCrop:(value:boolean)=>void;onLock:(value:boolean)=>void};
const px=(v:string)=>/^\d+(?:\.\d+)?(?:px)?$/.test(v.trim())?Number.parseFloat(v):0;
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
const formatPosition=(v:string)=>{const a=v.trim().split(/\s+/);return [a[0]?.endsWith('%')?clamp(parseFloat(a[0])||0):50,a[1]?.endsWith('%')?clamp(parseFloat(a[1])||0):50];};
export default function ImageInspector({image,attributes,disabled,canvasReady,cropping,locked,value,onReplace,onSource,onAlt,onStyles,onCrop,onLock}:Props){
 const [dragOver,setDragOver]=useState(false),[source,setSource]=useState(image.src??''),[alt,setAlt]=useState(image.alt),[focus,setFocus]=useState(()=>formatPosition(value('objectPosition')));
 const width=value('width')||String(attributes.width??''),height=value('height')||String(attributes.height??''),fit=value('objectFit')||'fill';
 const fill=image.fill||image.dynamicFill;
 const currentPosition=formatPosition(value('objectPosition'));
 function dimension(key:'width'|'height',raw:string){
  const n=raw.trim();if(!n||!/^(?:\d+(?:\.\d+)?(?:px|%|rem|em|vw|vh)?|auto|fit-content)$/.test(n))return;
  const normalized=/^\d+(?:\.\d+)?$/.test(n)?n+'px':n;
  const w=px(width),h=px(height),size=px(normalized),other=key==='width'?'height':'width';
  if(locked&&w&&h&&size)onStyles({[key]:normalized,[other]:Math.max(1,Math.round(key==='width'?size*h/w:size*w/h))+'px'});
  else onStyles({[key]:normalized});
 }
 function ratio(w:number,h:number){const n=px(width);if(!n||fill)return;onStyles({height:Math.max(1,Math.round(n*h/w))+'px',objectFit:'cover',objectPosition:'50% 50%'});}
 function fitMode(mode:string){onStyles({objectFit:mode,...(mode==='cover'?{objectPosition:currentPosition.join('% ')+'%'}:{})});if(mode!=='cover'&&cropping)onCrop(false);}
 function reset(){onCrop(false);onStyles({objectFit:'contain',objectPosition:'50% 50%'});}
 return <section className="image-inspector" aria-label="Image controls">
  <div className="image-inspector-heading"><ImageIcon size={16}/><strong>Image</strong><small>{image.next?'Next.js':'Picture'}</small></div>
  <div className={'image-drop-zone '+(dragOver?'drag-over':'')} onDragOver={e=>{if(!disabled&&image.replaceable&&e.dataTransfer.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';setDragOver(true);}}} onDragLeave={()=>setDragOver(false)} onDrop={e=>{e.preventDefault();setDragOver(false);const file=e.dataTransfer.files[0];if(file&&!disabled&&image.replaceable)onReplace(file);}}>
   <ImageIcon size={24}/><span className="image-file-name" title={image.src??'Dynamic image'}>{image.src?.split('/').at(-1)?.split('?')[0]||'Dynamic image source'}</span>
   <button className="image-replace-button" disabled={disabled||!image.replaceable} onClick={()=>onReplace()}><Upload size={14}/> Replace image</button>
   <small>{image.replaceable?'Choose a file or drop an image here':'This source is controlled by code.'}</small>
  </div>
  {image.replaceable&&<form className="image-source-form" onSubmit={e=>{e.preventDefault();if(source.trim()&&source!==image.src)onSource(source.trim());}}><label>Image address</label><div><input aria-label="Image address" value={source} disabled={disabled} onChange={e=>setSource(e.target.value)} placeholder="/images/photo.png"/><button title="Apply image address" disabled={disabled||!source.trim()||source===image.src}><Link2 size={14}/></button></div><small>Local files are copied into public/images.</small></form>}
  <label className="studio-field image-alt"><span>Image description</span><input aria-label="Image description" value={alt} disabled={disabled||!image.altEditable} onChange={e=>setAlt(e.target.value)} onBlur={()=>{if(alt!==image.alt)onAlt(alt);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){setAlt(image.alt);}}} placeholder="Describe this image"/></label>
  <div className="image-section-label"><strong>Size</strong><button title={locked?'Unlock proportions':'Keep proportions'} aria-pressed={locked} disabled={disabled||fill} onClick={()=>onLock(!locked)}>{locked?<Lock size={13}/>:<Unlock size={13}/>} {locked?'Locked':'Unlocked'}</button></div>
  {fill?<small className="image-help">This image fills its container. Resize the parent frame.</small>:<div className="property-grid">{(['width','height'] as const).map(key=><label key={key} className="studio-field"><span>{key==='width'?'Width':'Height'}</span><input aria-label={'Image '+key} key={key+':'+(key==='width'?width:height)} disabled={disabled} defaultValue={key==='width'?width:height} onBlur={e=>{if(e.currentTarget.value!==(key==='width'?width:height))dimension(key,e.currentTarget.value);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){e.currentTarget.value=key==='width'?width:height;e.currentTarget.blur();}}} placeholder="Auto"/></label>)}</div>}
  <div className="image-section-label"><strong>Image fit</strong></div>
  <div className="image-fit-buttons" role="group" aria-label="Image fit">{[{mode:'contain',label:'Fit',Icon:Maximize2},{mode:'cover',label:'Crop',Icon:Crop},{mode:'fill',label:'Stretch',Icon:ImageIcon}].map(({mode,label,Icon})=><button key={mode} title={label+' image'} aria-pressed={fit===mode} disabled={disabled} onClick={()=>fitMode(mode)}><Icon size={15}/><span>{label}</span></button>)}</div>
  <div className="image-section-label"><strong>Crop frame</strong><button title="Reset crop" disabled={disabled} onClick={reset}><RotateCcw size={13}/> Reset</button></div>
  <div className="image-ratios" role="group" aria-label="Crop aspect ratio">{[[1,1],[4,3],[16,9],[3,4]].map(([w,h])=><button key={w+':'+h} disabled={disabled||fill||!px(width)} title={'Crop to '+w+':'+h} onClick={()=>ratio(w,h)}>{w}:{h}</button>)}</div>
  <button className="image-crop-button" aria-pressed={cropping} disabled={disabled||!canvasReady} onClick={()=>onCrop(!cropping)}><Crop size={15}/>{cropping?'Finish cropping':'Adjust crop on Canvas'}</button>
  <small className="image-help">{cropping?'Drag the photo within its frame. Resize the frame using its handles.':'Crop keeps the original file. Adjust which part of the photo is visible.'}</small>
  <div className="image-focus-controls"><label>Horizontal <span>{Math.round(focus[0])}%</span><input aria-label="Horizontal crop position" type="range" min={0} max={100} value={focus[0]} disabled={disabled} onChange={e=>setFocus([Number(e.target.value),focus[1]])}/></label><label>Vertical <span>{Math.round(focus[1])}%</span><input aria-label="Vertical crop position" type="range" min={0} max={100} value={focus[1]} disabled={disabled} onChange={e=>setFocus([focus[0],Number(e.target.value)])}/></label><button disabled={disabled||focus[0]===currentPosition[0]&&focus[1]===currentPosition[1]&&fit==='cover'} onClick={()=>onStyles({objectFit:'cover',objectPosition:focus.join('% ')+'%'})}>Apply crop position</button></div>
 </section>;
}
