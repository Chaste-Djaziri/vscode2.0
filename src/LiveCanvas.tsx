// src/LiveCanvas.tsx
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Play,LoaderCircle,Monitor,RefreshCw,Square,AlertCircle,Tablet,Smartphone,Minus,Plus,Maximize2,LayoutGrid,ScrollText} from 'lucide-react';
import CanvasTools,{type CanvasTool} from './CanvasTools';
export type PreviewState={state:'idle'|'starting'|'ready'|'error';url?:string;route?:string;logs?:string;consoleLogs?:string;message?:string};
export type PreviewBounds={x:number;y:number;width:number;height:number;viewport:number};
export default function LiveCanvas({width,onWidth,comparison,onComparison,preview,onStart,onStop,tool,onTool,toolsDisabled,onComponents,onCode,onSpec,auxiliary}:{width:number;onWidth:(w:number)=>void;comparison:boolean;onComparison:(v:boolean)=>void;preview:PreviewState;onStart:()=>void;onStop:()=>void;tool:CanvasTool;onTool:(t:CanvasTool)=>void;toolsDisabled:boolean;onComponents:()=>void;onCode:()=>void;onSpec:()=>void;auxiliary?:ReactNode}){
 const ref=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const [space,setSpace]=useState({width:0,height:0}),[requestedZoom,setRequestedZoom]=useState<number|null>(null),[pageHeight,setPageHeight]=useState<number|null>(null),[measuring,setMeasuring]=useState(false),[overviewError,setOverviewError]=useState('');
 const compareRefs=useRef<(HTMLDivElement|null)[]>([]);
 const compareSizes=[{w:1440,h:900,label:'Desktop'},{w:768,h:1024,label:'Tablet'},{w:390,h:844,label:'Mobile'}];
 const compareFit=Math.min(1,Math.max(0,Math.min((space.width-68)/2598,(space.height-48)/1024)));
 const deviceHeight=width===390?844:width===768?1024:900;
 const height=pageHeight??deviceHeight;
 const widthFit=Math.min(1,Math.max(0,(space.width-32)/width));
 const fit=Math.min(widthFit,Math.max(0,(space.height-48)/height));
 const zoom=Math.min(pageHeight===null?fit:widthFit,requestedZoom??fit);
 const frameHeight=Math.min(Math.floor(height*zoom),Math.max(0,space.height-48));
 useEffect(()=>{setPageHeight(null);setRequestedZoom(null);setOverviewError('');},[width,preview.route,preview.url,comparison]);
 async function toggleOverview(){if(pageHeight!==null){setPageHeight(null);setRequestedZoom(null);return;}setMeasuring(true);setOverviewError('');try{const metrics=await window.studio.previewMetrics();setPageHeight(Math.min(32768,Math.max(deviceHeight,metrics.height)));setRequestedZoom(null);}catch(e){setOverviewError(String(e));}finally{setMeasuring(false);}}
 useLayoutEffect(()=>{
  const el=stage.current;if(!el||preview.state!=='ready')return;
  const sync=()=>setSpace({width:el.clientWidth,height:el.clientHeight});
  sync();const observer=new ResizeObserver(sync);observer.observe(el);return()=>observer.disconnect();
 },[preview.state]);
 useLayoutEffect(()=>{
  const el=ref.current;if(!el||preview.state!=='ready'||comparison)return;
  const sync=()=>{const r=el.getBoundingClientRect();void window.studio.previewBounds({x:r.x,y:r.y,width:r.width,height:r.height,viewport:width});};
  sync();void window.studio.previewShow(true);
  const observer=new ResizeObserver(sync);observer.observe(el);
  if(stage.current)observer.observe(stage.current);
  window.addEventListener('resize',sync);
  return ()=>{observer.disconnect();window.removeEventListener('resize',sync);void window.studio.previewShow(false);};
 },[width,zoom,frameHeight,preview.state,comparison]);
 useLayoutEffect(()=>{if(!comparison||preview.state!=='ready')return;const sync=()=>{const rects=compareRefs.current.map((el,i)=>{const r=el?.getBoundingClientRect();return {x:r?.x??0,y:r?.y??0,width:r?.width??0,height:r?.height??0,viewport:compareSizes[i].w};});if(rects.length===3)void window.studio.previewComparison(rects).catch(()=>{});};sync();const observer=new ResizeObserver(sync);if(stage.current)observer.observe(stage.current);for(const el of compareRefs.current)if(el)observer.observe(el);window.addEventListener('resize',sync);return()=>{observer.disconnect();window.removeEventListener('resize',sync);};},[comparison,compareFit,preview.state]);
 useLayoutEffect(()=>{if(!comparison||preview.state!=='ready')return;return()=>{void window.studio.previewComparison([]);};},[comparison,preview.state]);
 useEffect(()=>{if(preview.state!=='ready')void window.studio.previewShow(false);},[preview.state]);
 if(preview.state==='ready')return <div className="canvas-workbench"><div className="canvas-stage" ref={stage}>{comparison?<div className="comparison-boards">{compareSizes.map(({w,h,label},i)=><div className="comparison-board" key={w}><div className="artboard-caption">{label} · {w}</div><div className="live-frame" ref={el=>{compareRefs.current[i]=el;}} style={{width:Math.floor(w*compareFit),height:Math.floor(h*compareFit),maxWidth:'none'}}/></div>)}</div>:<div className="canvas-board" style={{width:Math.floor(width*zoom)}}><div className="artboard-caption"><span title={preview.route??'/'}>{preview.route==='/'?'Home':preview.route??'Home'}</span><span><Monitor size={13}/>{width===390?'Mobile':width===768?'Tablet':'Desktop'} · {width} × {height}{pageHeight!==null?' · Full page':''}</span></div><div className="live-frame" ref={ref} style={{width:Math.floor(width*zoom),height:frameHeight,maxWidth:'none'}}/></div>}</div>{auxiliary}<CanvasTools tool={tool} onTool={onTool} disabled={toolsDisabled||comparison} onComponents={onComponents} onCode={onCode} onSpec={onSpec}/><div className="canvas-dock"><div className="dock-devices">{[{w:1440,Icon:Monitor,label:'Desktop'},{w:768,Icon:Tablet,label:'Tablet'},{w:390,Icon:Smartphone,label:'Mobile'}].map(({w,Icon,label})=><button key={w} title={label} aria-pressed={width===w} className={!comparison&&width===w?'active':''} onClick={()=>{onComparison(false);onWidth(w);setRequestedZoom(null);}}><Icon size={16}/></button>)}</div><span className="dock-divider"/><span className="dock-dimensions">{width} × {height}</span><span className="dock-divider"/><button title="Zoom out" disabled={comparison||zoom<=Math.min(.1,fit)} onClick={()=>setRequestedZoom(Math.max(Math.min(.1,fit),zoom*.8))}><Minus size={14}/></button><button title="Fit artboard" className="zoom-value" onClick={()=>setRequestedZoom(null)}>{Math.round((comparison?compareFit:zoom)*100)}%</button><button title="Zoom in" disabled={comparison||zoom>=(pageHeight===null?fit:widthFit)-.005} onClick={()=>setRequestedZoom(Math.min(pageHeight===null?fit:widthFit,zoom*1.25))}><Plus size={14}/></button><span className="dock-divider"/><button title="Fit to workspace" onClick={()=>setRequestedZoom(null)}><Maximize2 size={15}/></button><button title="Full page overview" aria-pressed={pageHeight!==null} className={pageHeight!==null?'active':''} disabled={comparison||measuring} onClick={()=>void toggleOverview()}><ScrollText size={15}/></button><button title="Compare responsive viewports" aria-pressed={comparison} className={comparison?'active':''} onClick={()=>onComparison(!comparison)}><LayoutGrid size={15}/></button></div>{overviewError&&<span className="canvas-overview-error" role="alert">{overviewError}</span>}</div>;
 return <div className="live-placeholder"><span className="live-symbol">{preview.state==='starting'?<LoaderCircle className="spin" size={30}/>:preview.state==='error'?<AlertCircle size={30}/>:<Monitor size={30}/>}</span><h2>{preview.state==='starting'?'Starting development server':preview.state==='error'?'Preview could not start':'See your real website.'}</h2><p>{preview.message??(preview.state==='starting'?'Waiting for the local server to become available.':'Start the project’s local development server to render its actual React components, styles and assets.')}</p>{preview.state==='starting'?<button onClick={onStop}><Square size={14}/> Stop server</button>:<button className="live-primary" onClick={onStart}>{preview.state==='error'?<RefreshCw size={15}/>:<Play size={15}/>} {preview.state==='error'?'Retry preview':'Start live preview'}</button>}{preview.logs&&<pre className="live-logs">{preview.logs}</pre>}</div>;
}
