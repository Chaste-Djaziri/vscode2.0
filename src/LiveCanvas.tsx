// src/LiveCanvas.tsx
import {useEffect,useLayoutEffect,useRef} from 'react';
import {Play,LoaderCircle,Monitor,RefreshCw,Square,AlertCircle} from 'lucide-react';
export type PreviewState={state:'idle'|'starting'|'ready'|'error';url?:string;logs?:string;consoleLogs?:string;message?:string};
export type PreviewBounds={x:number;y:number;width:number;height:number;viewport:number};
export default function LiveCanvas({width,preview,onStart,onStop}:{width:number;preview:PreviewState;onStart:()=>void;onStop:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const el=ref.current;if(!el||preview.state!=='ready')return;
  const sync=()=>{const r=el.getBoundingClientRect();void window.studio.previewBounds({x:r.x,y:r.y,width:r.width,height:r.height,viewport:width});};
  sync();void window.studio.previewShow(true);
  const observer=new ResizeObserver(sync);observer.observe(el);window.addEventListener('resize',sync);
  return ()=>{observer.disconnect();window.removeEventListener('resize',sync);void window.studio.previewShow(false);};
 },[width,preview.state]);
 useEffect(()=>{if(preview.state!=='ready')void window.studio.previewShow(false);},[preview.state]);
 if(preview.state==='ready')return <div className="live-frame" ref={ref} style={{width,maxWidth:'100%'}}/>;
 return <div className="live-placeholder"><span className="live-symbol">{preview.state==='starting'?<LoaderCircle className="spin" size={30}/>:preview.state==='error'?<AlertCircle size={30}/>:<Monitor size={30}/>}</span><h2>{preview.state==='starting'?'Starting development server':preview.state==='error'?'Preview could not start':'See your real website.'}</h2><p>{preview.message??(preview.state==='starting'?'Waiting for the local server to become available.':'Start the project’s local development server to render its actual React components, styles and assets.')}</p>{preview.state==='starting'?<button onClick={onStop}><Square size={14}/> Stop server</button>:<button className="live-primary" onClick={onStart}>{preview.state==='error'?<RefreshCw size={15}/>:<Play size={15}/>} {preview.state==='error'?'Retry preview':'Start live preview'}</button>}{preview.logs&&<pre className="live-logs">{preview.logs}</pre>}</div>;
}
