// src/LiveCanvas.tsx
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Play,LoaderCircle,Monitor,RefreshCw,Square,AlertCircle,Tablet,Smartphone,Minus,Plus,Maximize2} from 'lucide-react';
export type PreviewState={state:'idle'|'starting'|'ready'|'error';url?:string;route?:string;logs?:string;consoleLogs?:string;message?:string};
export type PreviewBounds={x:number;y:number;width:number;height:number;viewport:number};
export default function LiveCanvas({width,onWidth,preview,onStart,onStop}:{width:number;onWidth:(w:number)=>void;preview:PreviewState;onStart:()=>void;onStop:()=>void}){
 const ref=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const [space,setSpace]=useState({width:0,height:0}),[requestedZoom,setRequestedZoom]=useState<number|null>(null);
 const height=width===390?844:width===768?1024:900;
 const fit=Math.min(1,Math.max(0,Math.min((space.width-32)/width,(space.height-48)/height)));
 const zoom=Math.min(fit,requestedZoom??1);
 useLayoutEffect(()=>{
  const el=stage.current;if(!el||preview.state!=='ready')return;
  const sync=()=>setSpace({width:el.clientWidth,height:el.clientHeight});
  sync();const observer=new ResizeObserver(sync);observer.observe(el);return()=>observer.disconnect();
 },[preview.state]);
 useLayoutEffect(()=>{
  const el=ref.current;if(!el||preview.state!=='ready')return;
  const sync=()=>{const r=el.getBoundingClientRect();void window.studio.previewBounds({x:r.x,y:r.y,width:r.width,height:r.height,viewport:width});};
  sync();void window.studio.previewShow(true);
  const observer=new ResizeObserver(sync);observer.observe(el);
  if(stage.current)observer.observe(stage.current);
  window.addEventListener('resize',sync);
  return ()=>{observer.disconnect();window.removeEventListener('resize',sync);void window.studio.previewShow(false);};
 },[width,zoom,preview.state]);
 useEffect(()=>{if(preview.state!=='ready')void window.studio.previewShow(false);},[preview.state]);
 if(preview.state==='ready')return <div className="canvas-workbench"><div className="canvas-stage" ref={stage}><div className="canvas-board" style={{width:Math.floor(width*zoom)}}><div className="artboard-caption"><span title={preview.route??'/'}>{preview.route==='/'?'Home':preview.route??'Home'}</span><span><Monitor size={13}/>{width===390?'Mobile':width===768?'Tablet':'Desktop'} · {width} × {height}</span></div><div className="live-frame" ref={ref} style={{width:Math.floor(width*zoom),height:Math.floor(height*zoom),maxWidth:'none'}}/></div></div><div className="canvas-dock"><div className="dock-devices">{[{w:1440,Icon:Monitor,label:'Desktop'},{w:768,Icon:Tablet,label:'Tablet'},{w:390,Icon:Smartphone,label:'Mobile'}].map(({w,Icon,label})=><button key={w} title={label} aria-pressed={width===w} className={width===w?'active':''} onClick={()=>{onWidth(w);setRequestedZoom(null);}}><Icon size={16}/></button>)}</div><span className="dock-divider"/><span className="dock-dimensions">{width} × {height}</span><span className="dock-divider"/><button title="Zoom out" disabled={zoom<=.25} onClick={()=>setRequestedZoom(Math.max(.25,zoom-.1))}><Minus size={14}/></button><button title="Fit artboard" className="zoom-value" onClick={()=>setRequestedZoom(null)}>{Math.round(zoom*100)}%</button><button title="Zoom in (up to available workspace)" disabled={zoom>=fit-.005} onClick={()=>setRequestedZoom(Math.min(fit,zoom+.1))}><Plus size={14}/></button><span className="dock-divider"/><button title="Fit to workspace" onClick={()=>setRequestedZoom(null)}><Maximize2 size={15}/></button></div></div>;
 return <div className="live-placeholder"><span className="live-symbol">{preview.state==='starting'?<LoaderCircle className="spin" size={30}/>:preview.state==='error'?<AlertCircle size={30}/>:<Monitor size={30}/>}</span><h2>{preview.state==='starting'?'Starting development server':preview.state==='error'?'Preview could not start':'See your real website.'}</h2><p>{preview.message??(preview.state==='starting'?'Waiting for the local server to become available.':'Start the project’s local development server to render its actual React components, styles and assets.')}</p>{preview.state==='starting'?<button onClick={onStop}><Square size={14}/> Stop server</button>:<button className="live-primary" onClick={onStart}>{preview.state==='error'?<RefreshCw size={15}/>:<Play size={15}/>} {preview.state==='error'?'Retry preview':'Start live preview'}</button>}{preview.logs&&<pre className="live-logs">{preview.logs}</pre>}</div>;
}
