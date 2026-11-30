// src/TerminalPane.tsx
import {useEffect,useRef,useState} from 'react';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import {TerminalSquare,Plus,Trash2,Eraser} from 'lucide-react';
import '@xterm/xterm/css/xterm.css';
export type TerminalEvent={id:string;kind:'data'|'exit';data?:string;message?:string};
export default function TerminalPane({visible}:{visible:boolean}){
 const host=useRef<HTMLDivElement>(null),term=useRef<Terminal|null>(null),fit=useRef<FitAddon|null>(null),session=useRef(''),[running,setRunning]=useState(false),[error,setError]=useState(''),[activated,setActivated]=useState(false);
 useEffect(()=>{if(visible)setActivated(true);},[visible]);
 useEffect(()=>{
  if(!activated||!host.current)return;
  const t=new Terminal({fontFamily:'Menlo, Monaco, monospace',fontSize:12,theme:{background:'#17181b',foreground:'#e0e1e7',cursor:'#b5c5ff',selectionBackground:'#425372'},cursorBlink:true,scrollback:3000,convertEol:false});
  const f=new FitAddon();t.loadAddon(f);t.open(host.current);term.current=t;fit.current=f;
  const observer=new ResizeObserver(()=>{if(host.current&&host.current.clientWidth>0&&host.current.clientHeight>0)f.fit();});observer.observe(host.current);
  const input=t.onData(data=>{const id=session.current;if(id)void window.studio.terminalInput(id,data).catch(e=>setError(String(e)));});
  const resize=t.onResize(({cols,rows})=>{if(session.current)void window.studio.terminalResize(session.current,cols,rows).catch(e=>setError(String(e)));});
  const off=window.studio.onTerminal(event=>{if(event.id!==session.current)return;if(event.kind==='data')t.write(event.data??'');else{session.current='';setRunning(false);t.writeln('\r\n'+(event.message??'Terminal exited.'));}});
  t.writeln('Open a local zsh terminal using + New Terminal.');
  return()=>{const id=session.current;session.current='';if(id)void window.studio.terminalStop(id).catch(()=>{});off();input.dispose();resize.dispose();observer.disconnect();t.dispose();term.current=null;fit.current=null;};
 },[activated]);
 useEffect(()=>{if(visible){requestAnimationFrame(()=>{if(host.current?.clientWidth){fit.current?.fit();if(session.current)term.current?.focus();}});}},[visible,activated]);
 async function start(){if(session.current||!term.current)return;setError('');term.current.reset();fit.current?.fit();const id=crypto.randomUUID();session.current=id;setRunning(true);try{await window.studio.terminalStart(id,term.current.cols,term.current.rows);term.current.focus();}catch(e){if(session.current===id){session.current='';setRunning(false);setError(String(e));}}}
 function stop(){if(session.current)void window.studio.terminalStop(session.current).catch(e=>setError(String(e)));}
 return <div className="terminal-pane"><div className="terminal-toolbar"><span><TerminalSquare size={14}/> zsh {running?'· Running':'· Stopped'}</span><div><button title="New terminal" disabled={running} onClick={()=>void start()}><Plus size={14}/> New Terminal</button><button title="Clear terminal" onClick={()=>term.current?.clear()}><Eraser size={14}/></button><button title="Kill terminal" disabled={!running} onClick={stop}><Trash2 size={14}/></button></div></div>{error&&<div className="terminal-error" role="alert">{error}</div>}<div className="terminal-surface" ref={host}/></div>;
}
