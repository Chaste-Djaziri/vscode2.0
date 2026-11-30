// electron/design-runtime.cjs
// Serialized into a separate Chromium world. No Node APIs or IPC in the page.
function matchElements(nodes,doc){
 const normalize=s=>String(s??'').replace(/\s+/g,' ').trim();
 const classes=s=>normalize(s).split(' ').filter(Boolean).sort().join(' ');
 const byTag=new Map(),candidates=new Map(),counts=new Map();
 for(const n of nodes){
  if(!byTag.has(n.tag))byTag.set(n.tag,Array.from(doc.querySelectorAll(n.tag)).slice(0,2001));
  const pool=byTag.get(n.tag);if(pool.length>2000)continue;
  const matches=pool.filter(el=>Object.entries(n.attrs).every(([k,v])=>k==='class'?classes(el.getAttribute(k))===classes(v):el.getAttribute(k)===v)&&(!n.text||(el.childElementCount===0&&normalize(el.textContent)===n.text)));
  if(matches.length!==1)continue;
  candidates.set(n.id,matches[0]);counts.set(matches[0],(counts.get(matches[0])||0)+1);
 }
 const result=new Map();
 for(const n of nodes){
  const el=candidates.get(n.id);if(!el||counts.get(el)!==1)continue;
  const parent=candidates.get(n.parentId);
  if(parent&&el.parentElement!==parent)continue;
  result.set(n.id,el);
 }
 return result;
}
function installDesign(matchElements){
 if(globalThis.__studioDesign)return;
 let config=null,mapped=new Map(),events=[],hover=null,gesture=null,host=null,boxes=null;
 const keys=['display','flexDirection','alignItems','justifyContent','padding','gap','width','height','margin','backgroundColor','color','fontSize','fontWeight','borderRadius','textAlign'];
 const css=(e,style)=>Object.assign(e.style,style);
 function overlay(){
  if(host?.isConnected)return;
  host=document.createElement('div');css(host,{all:'initial',position:'fixed',inset:'0',pointerEvents:'none',zIndex:'2147483647'});
  const shadow=host.attachShadow({mode:'closed'});boxes={};
  for(const name of ['hover','selected','drop','label']){
   const e=document.createElement('div');css(e,{position:'fixed',boxSizing:'border-box',pointerEvents:'none',display:'none'});shadow.append(e);boxes[name]=e;
  }
  css(boxes.hover,{border:'1px dashed #7caaff',background:'rgba(99,145,255,.06)'});
  css(boxes.selected,{border:'2px solid #6f9bff',boxShadow:'0 0 0 1px #1118'});
  css(boxes.drop,{background:'#62e5aa',borderRadius:'2px'});
  css(boxes.label,{font:'11px/1.3 system-ui,sans-serif',padding:'3px 6px',background:'#5279df',color:'white',borderRadius:'3px',whiteSpace:'nowrap'});
  document.documentElement.append(host);
 }
 function hide(){if(host)host.remove();host=null;boxes=null;hover=null;gesture=null;}
 function refresh(){mapped=config?.enabled?matchElements(config.nodes,document):new Map();}
 function hit(x,y){let el=document.elementFromPoint(x,y);while(el){for(const [id,node] of mapped)if(node===el)return {id,el};el=el.parentElement;}return null;}
 function descriptor(id){return config?.nodes.find(n=>n.id===id);}
 function rect(box,el){if(!el?.isConnected){box.style.display='none';return null;}const r=el.getBoundingClientRect();if(!r.width||!r.height){box.style.display='none';return null;}css(box,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});return r;}
 function paint(){
  if(!config?.enabled){hide();return;}
  overlay();const chosen=mapped.get(config.selected);
  rect(boxes.selected,chosen);rect(boxes.hover,hover?.el===chosen?null:hover?.el);
  const el=gesture?.source.el||hover?.el||chosen;
  if(el?.isConnected){const r=el.getBoundingClientRect();boxes.label.textContent='<'+el.localName+'> · '+(gesture?.moving?'Drag to a sibling':'Design');css(boxes.label,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.top-22)+'px'});}else boxes.label.style.display='none';
  const d=gesture?.drop;if(d?.el.isConnected){const r=d.el.getBoundingClientRect();css(boxes.drop,d.horizontal?{display:'block',left:(d.placement==='before'?r.left:r.right)-1+'px',top:r.top+'px',width:'3px',height:r.height+'px'}:{display:'block',left:r.left+'px',top:(d.placement==='before'?r.top:r.bottom)-1+'px',width:r.width+'px',height:'3px'});}else boxes.drop.style.display='none';
 }
 function computed(el){const s=getComputedStyle(el);return Object.fromEntries(keys.map(k=>[k,String(s[k]??'')]));}
 function emit(e){if(events.length<20)events.push({...e,version:config.version});}
 function suppress(e){e.preventDefault();e.stopImmediatePropagation();}
 window.addEventListener('pointerdown',e=>{
  if(!config?.enabled||!e.isTrusted||e.button!==0)return;
  refresh();const source=hit(e.clientX,e.clientY);suppress(e);
  if(!source){emit({kind:'unmapped'});return;}
  gesture={source,x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false,drop:null};hover=source;paint();
 },true);
 window.addEventListener('pointermove',e=>{
  if(!config?.enabled||!e.isTrusted)return;
  hover=hit(e.clientX,e.clientY);
  if(gesture&&e.pointerId===gesture.pointer){
   suppress(e);if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6)gesture.moving=true;
   gesture.drop=null;const a=descriptor(gesture.source.id),b=descriptor(hover?.id);
   if(gesture.moving&&a?.parentId&&b&&a.id!==b.id&&a.parentId===b.parentId&&hover.el.parentElement===gesture.source.el.parentElement){
    const r=hover.el.getBoundingClientRect(),style=getComputedStyle(hover.el.parentElement);
    const horizontal=style.display.includes('flex')&&style.flexDirection.startsWith('row');
    gesture.drop={...hover,horizontal,placement:(horizontal?e.clientX<r.left+r.width/2:e.clientY<r.top+r.height/2)?'before':'after'};
   }
  }paint();
 },true);
 window.addEventListener('pointerup',e=>{
  if(!config?.enabled||!e.isTrusted||e.button!==0)return;
  suppress(e);const g=gesture;gesture=null;if(!g)return;
  refresh();
  if(mapped.get(g.source.id)!==g.source.el){emit({kind:'unmapped'});paint();return;}
  if(g.moving){if(g.drop&&mapped.get(g.drop.id)===g.drop.el&&g.drop.el.parentElement===g.source.el.parentElement)emit({kind:'reorder',id:g.source.id,targetId:g.drop.id,placement:g.drop.placement});else emit({kind:'invalid-drop'});}
  else{config.selected=g.source.id;emit({kind:'select',id:g.source.id,computed:computed(g.source.el)});}
  paint();
 },true);
 window.addEventListener('pointercancel',()=>{gesture=null;if(config?.enabled)paint();},true);
 window.addEventListener('click',e=>{if(config?.enabled&&e.isTrusted)suppress(e);},true);
 window.addEventListener('dragstart',e=>{if(config?.enabled&&e.isTrusted)suppress(e);},true);
 window.addEventListener('keydown',e=>{if(config?.enabled&&e.key==='Escape'){gesture=null;hover=null;paint();}},true);
 window.addEventListener('scroll',()=>{if(config?.enabled)paint();},true);
 globalThis.__studioDesign={
  update(next){if(!next?.enabled){config=null;events=[];hide();return [];}
   if(!config||config.version!==next.version){config=next;events=[];gesture=null;hover=null;}
   refresh();paint();return events.splice(0,20);
  }
 };
}
function script(config){return '('+installDesign.toString()+')('+matchElements.toString()+');globalThis.__studioDesign.update('+JSON.stringify(config)+')';}
module.exports={matchElements,script};
