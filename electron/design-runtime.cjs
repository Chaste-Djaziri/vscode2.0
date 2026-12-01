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
 let config=null,mapped=new Map(),events=[],hover=null,gesture=null,host=null,boxes=null,editing=null,externalSelection='',insertTarget=null;
 const keys=['display','flexDirection','alignItems','justifyContent','padding','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','width','height','margin','backgroundColor','color','fontSize','fontWeight','borderRadius','textAlign','position','opacity','overflow','border','boxShadow','fontFamily','fontStyle','textDecoration','lineHeight','letterSpacing','gridTemplateColumns','minWidth','maxWidth','minHeight','maxHeight'];
 const css=(e,style)=>Object.assign(e.style,style);
 function overlay(){
  if(host?.isConnected)return;
  host=document.createElement('div');css(host,{all:'initial',position:'fixed',inset:'0',pointerEvents:'none',zIndex:'2147483647'});
  const shadow=host.attachShadow({mode:'closed'});boxes={};
  for(const name of ['hover','selected','drop','label','handle','handleX','handleY','guideX','guideY','measure']){
   const e=document.createElement('div');css(e,{position:'fixed',boxSizing:'border-box',pointerEvents:'none',display:'none'});shadow.append(e);boxes[name]=e;
  }
  css(boxes.hover,{border:'1px dashed #7caaff',background:'rgba(99,145,255,.06)'});
  css(boxes.selected,{border:'2px solid #6f9bff',boxShadow:'0 0 0 1px #1118'});
  css(boxes.drop,{background:'#62e5aa',borderRadius:'2px'});
  css(boxes.label,{font:'11px/1.3 system-ui,sans-serif',padding:'3px 6px',background:'#5279df',color:'white',borderRadius:'3px',whiteSpace:'nowrap'});
  css(boxes.handle,{width:'10px',height:'10px',background:'#fff',border:'2px solid #6f9bff',borderRadius:'2px',pointerEvents:'auto',cursor:'nwse-resize'});
  for(const name of ['handleX','handleY'])css(boxes[name],{width:'9px',height:'9px',background:'#fff',border:'2px solid #6f9bff',borderRadius:'2px',pointerEvents:'auto',cursor:name==='handleX'?'ew-resize':'ns-resize'});
  css(boxes.guideX,{width:'1px',background:'#8da5ff99'});css(boxes.guideY,{height:'1px',background:'#8da5ff99'});
  css(boxes.measure,{font:'11px/1.3 system-ui,sans-serif',padding:'4px 7px',background:'#5279df',color:'#fff',borderRadius:'3px',whiteSpace:'nowrap'});
  const editor=document.createElement('textarea');editor.setAttribute('aria-label','Edit canvas text');editor.spellcheck=true;
  css(editor,{position:'fixed',display:'none',pointerEvents:'auto',boxSizing:'border-box',resize:'none',outline:'2px solid #6f9bff',border:'0',borderRadius:'3px',background:'#fff',color:'#111',padding:'4px',margin:'0',zIndex:'1'});
  shadow.append(editor);boxes.editor=editor;
  const tools=document.createElement('div');css(tools,{position:'fixed',display:'none',alignItems:'center',gap:'4px',padding:'5px',background:'#17181b',border:'1px solid #373941',borderRadius:'6px',color:'#e5e5e7',font:'12px system-ui',pointerEvents:'auto',zIndex:'2',boxShadow:'0 4px 14px #0005'});shadow.append(tools);boxes.tools=tools;
  editor.addEventListener('keydown',e=>{e.stopPropagation();if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();finishText(false);}else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();finishText(true);}});
  editor.addEventListener('blur',e=>{if(!boxes.tools.contains(e.relatedTarget))finishText(true);});
  tools.addEventListener('focusout',e=>{if(e.relatedTarget!==editor&&!tools.contains(e.relatedTarget))finishText(true);});
  for(const name of ['pointerdown','pointerup','click','dblclick','input','keyup'])editor.addEventListener(name,e=>e.stopPropagation());
  document.documentElement.append(host);
 }
 function hide(){editing=null;if(host)host.remove();host=null;boxes=null;hover=null;gesture=null;insertTarget=null;}
 function refresh(){mapped=config?.enabled?matchElements(config.nodes,document):new Map();}
 function hit(x,y){let el=document.elementFromPoint(x,y);while(el){for(const [id,node] of mapped)if(node===el)return {id,el};el=el.parentElement;}return null;}
 function descriptor(id){return config?.nodes.find(n=>n.id===id);}
 function rect(box,el){if(!el?.isConnected){box.style.display='none';return null;}const r=el.getBoundingClientRect();if(!r.width||!r.height){box.style.display='none';return null;}css(box,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});return r;}
 function finishText(save){
  if(!editing)return;
  const current=editing,value=boxes.editor.value;editing=null;boxes.editor.style.display='none';boxes.tools.style.display='none';
  if(save&&(value!==current.initial||Object.keys(current.styles).length)&&value.length<=10000&&mapped.get(current.id)===current.el&&current.el.isConnected)emit({kind:'text-edit',id:current.id,value,...(current.segment===undefined?{}:{segment:current.segment}),styles:current.styles});
  paint();
 }
 function startText(target,x,y){
  const n=descriptor(target.id),el=target.el;
  let initial=n?.editableText,segment,r=el.getBoundingClientRect();
  if(typeof initial!=='string'||el.childElementCount!==0){
   const normalize=s=>String(s??'').replace(/\s+/g,' ').trim();
   const parts=n?.textParts??[],textNodes=Array.from(el.childNodes).filter(node=>node.nodeType===3&&normalize(node.textContent));
   let found=null;
   for(const node of textNodes){
    const value=normalize(node.textContent),matches=parts.filter(p=>normalize(p.value)===value);
    if(matches.length!==1||textNodes.filter(t=>normalize(t.textContent)===value).length!==1)continue;
    const range=document.createRange();range.selectNodeContents(node);
    if(Array.from(range.getClientRects()).some(b=>x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom)){found={part:matches[0],rect:range.getBoundingClientRect()};break;}
   }
   if(!found){emit({kind:'text-unavailable'});return;}
   initial=found.part.value.trim();segment=found.part.index;r=found.rect;
  }
  overlay();config.selected=target.id;gesture=null;hover=null;editing={...target,initial,segment,styles:{}};
  const e=boxes.editor,style=getComputedStyle(el);
  e.value=initial;e.maxLength=10000;
  let backdrop=style.backgroundColor;for(let parent=el.parentElement;parent&&(backdrop==='transparent'||backdrop==='rgba(0, 0, 0, 0)');parent=parent.parentElement)backdrop=getComputedStyle(parent).backgroundColor;
  if(backdrop==='transparent'||backdrop==='rgba(0, 0, 0, 0)')backdrop='#ffffff';
  css(e,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.top)+'px',width:Math.min(Math.max(100,r.width),Math.max(100,innerWidth-r.left-4))+'px',height:Math.max(36,r.height+8)+'px',fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,lineHeight:style.lineHeight,textAlign:style.textAlign,color:style.color,background:backdrop,fontStyle:style.fontStyle,textDecoration:style.textDecoration});
  if(segment===undefined&&n.tag!=='a'){
   const tools=boxes.tools;tools.replaceChildren();
   const format=(key,value)=>{if(!editing)return;editing.styles[key]=value;e.style[key]=value;};
   const button=(label,title,fn)=>{const b=document.createElement('button');b.textContent=label;b.title=title;css(b,{background:'#24262b',color:'#e5e5e7',border:'0',borderRadius:'3px',padding:'5px 8px',cursor:'pointer',font:'inherit'});b.addEventListener('pointerdown',ev=>ev.preventDefault());b.addEventListener('click',fn);tools.append(b);};
   const family=document.createElement('select');family.title='Font family';for(const name of ['Current font','Arial','Georgia','monospace','system-ui']){const o=document.createElement('option');o.textContent=name;o.value=name==='Current font'?style.fontFamily:name;family.append(o);}family.addEventListener('change',()=>format('fontFamily',family.value));
   const size=document.createElement('input');size.type='number';size.min='1';size.max='300';size.value=String(parseFloat(style.fontSize)||16);size.title='Font size (px)';css(size,{width:'46px'});size.addEventListener('input',()=>{if(+size.value>=1&&+size.value<=300)format('fontSize',size.value+'px');});
   for(const input of [family,size]){css(input,{background:'#24262b',color:'#e5e5e7',border:'1px solid #373941',borderRadius:'3px',font:'inherit',maxWidth:'86px'});tools.append(input);}
   button('B','Bold',()=>format('fontWeight',Number(e.style.fontWeight)>=600||e.style.fontWeight==='bold'?'400':'700'));button('I','Italic',()=>format('fontStyle',e.style.fontStyle==='italic'?'normal':'italic'));button('U','Underline',()=>format('textDecoration',e.style.textDecoration.includes('underline')?'none':'underline'));button('≡','Cycle text alignment',()=>format('textAlign',e.style.textAlign==='left'?'center':e.style.textAlign==='center'?'right':'left'));
   const color=document.createElement('input');color.type='color';color.title='Text color';const rgb=style.color.match(/\d+/g);if(rgb?.length>=3)color.value='#'+rgb.slice(0,3).map(v=>Math.max(0,Math.min(255,+v)).toString(16).padStart(2,'0')).join('');css(color,{width:'24px',height:'24px',background:'#24262b',border:'0',padding:'2px'});color.addEventListener('input',()=>format('color',color.value));tools.append(color);
   button('✓','Save text and formatting',()=>finishText(true));
   css(tools,{display:'flex',left:Math.max(0,Math.min(r.left,innerWidth-360))+'px',top:Math.max(0,r.top-38)+'px'});
  }
  paint();e.focus();e.select();
 }
 function paint(){
  if(!config?.enabled){hide();return;}
  overlay();const chosen=mapped.get(config.selected);
  const chosenRect=rect(boxes.selected,chosen);rect(boxes.hover,hover?.el===chosen?null:hover?.el);
  if(gesture?.kind==='resize'&&gesture.moving&&chosenRect){
   css(boxes.selected,{width:Math.max(1,gesture.rect.width+gesture.dx)+'px',height:Math.max(1,gesture.rect.height+gesture.dy)+'px'});
  }
  const canResize=!editing&&chosenRect&&getComputedStyle(chosen).display!=='inline'&&chosenRect.width>=12&&chosenRect.height>=12;
  if(canResize){
   const dx=gesture?.kind==='resize'?gesture.dx:0,dy=gesture?.kind==='resize'?gesture.dy:0,w=Math.max(1,chosenRect.width+dx),h=Math.max(1,chosenRect.height+dy);
   for(const [name,x,y] of [['handle',chosenRect.left+w,chosenRect.top+h],['handleX',chosenRect.left+w,chosenRect.top+h/2],['handleY',chosenRect.left+w/2,chosenRect.top+h]])css(boxes[name],{display:'block',left:(x-5)+'px',top:(y-5)+'px'});
   if(gesture?.kind==='resize'&&gesture.moving){css(boxes.guideX,{display:'block',left:(chosenRect.left+w/2)+'px',top:'0px',height:innerHeight+'px'});css(boxes.guideY,{display:'block',left:'0px',top:(chosenRect.top+h)+'px',width:innerWidth+'px'});boxes.measure.textContent=Math.round(gesture.width+dx)+' × '+Math.round(gesture.height+dy)+' · Shift to constrain';css(boxes.measure,{display:'block',left:Math.max(0,Math.min(innerWidth-200,chosenRect.left+w/2-80))+'px',top:Math.max(0,Math.min(innerHeight-24,chosenRect.top+h+8))+'px'});}
   else for(const n of ['guideX','guideY','measure'])boxes[n].style.display='none';
  }else for(const n of ['handle','handleX','handleY','guideX','guideY','measure'])boxes[n].style.display='none';
  const el=gesture?.source.el||hover?.el||chosen;
  if(el?.isConnected){const r=el.getBoundingClientRect();boxes.label.textContent='<'+el.localName+'> · '+(gesture?.kind==='resize'?Math.max(1,Math.round(gesture.width+gesture.dx))+' × '+Math.max(1,Math.round(gesture.height+gesture.dy)):gesture?.moving?'Drag to a sibling':'Design');css(boxes.label,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.top-22)+'px'});}else boxes.label.style.display='none';
  if(insertTarget?.el.isConnected){const r=insertTarget.el.getBoundingClientRect();css(boxes.drop,{display:'block',left:r.left+'px',top:Math.max(r.top,r.bottom-3)+'px',width:r.width+'px',height:'3px'});boxes.label.textContent='Insert into <'+insertTarget.el.localName+'>';css(boxes.label,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.bottom-22)+'px'});return;}
  const d=gesture?.kind==='resize'?null:gesture?.drop;if(d?.el.isConnected){const r=d.el.getBoundingClientRect();css(boxes.drop,d.horizontal?{display:'block',left:(d.placement==='before'?r.left:r.right)-1+'px',top:r.top+'px',width:'3px',height:r.height+'px'}:{display:'block',left:r.left+'px',top:(d.placement==='before'?r.top:r.bottom)-1+'px',width:r.width+'px',height:'3px'});}else boxes.drop.style.display='none';
 }
 function computed(el){const s=getComputedStyle(el);return Object.fromEntries(keys.map(k=>[k,String(s[k]??'')]));}
 function emit(e){if(events.length<20)events.push({...e,version:config.version});}
 function suppress(e){e.preventDefault();e.stopImmediatePropagation();}
 window.addEventListener('pointerdown',e=>{
  if(!config?.enabled||!e.isTrusted||e.button!==0)return;
  if(editing){if(e.target===host)return;suppress(e);finishText(true);return;}
  refresh();
  const selected=mapped.get(config.selected);
  if(selected&&boxes&&e.target===host){
   const axis=['handle','handleX','handleY'].find(name=>{const el=boxes[name],h=el.getBoundingClientRect();return el.style.display==='block'&&e.clientX>=h.left&&e.clientX<=h.right&&e.clientY>=h.top&&e.clientY<=h.bottom;});
   if(axis){
    const rect=selected.getBoundingClientRect(),style=getComputedStyle(selected),width=parseFloat(style.width),height=parseFloat(style.height);
    if(Number.isFinite(width)&&Number.isFinite(height)){suppress(e);gesture={kind:'resize',axis,source:{id:config.selected,el:selected},rect,width,height,x:e.clientX,y:e.clientY,dx:0,dy:0,pointer:e.pointerId,moving:false};paint();return;}
   }
  }
  const source=hit(e.clientX,e.clientY);suppress(e);
  if(!source){emit({kind:'unmapped'});return;}
  gesture={source,x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false,drop:null};hover=source;paint();
 },true);
 window.addEventListener('pointermove',e=>{
  if(!config?.enabled||!e.isTrusted)return;
  if(editing)return;
  hover=hit(e.clientX,e.clientY);
  if(gesture&&e.pointerId===gesture.pointer){
   suppress(e);if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6)gesture.moving=true;
   if(gesture.kind==='resize'){
    let dx=gesture.axis==='handleY'?0:e.clientX-gesture.x,dy=gesture.axis==='handleX'?0:e.clientY-gesture.y;
    if(e.shiftKey){const w=gesture.width,h=gesture.height;let scale=gesture.axis==='handleX'?1+dx/w:gesture.axis==='handleY'?1+dy/h:Math.abs(dx/w)>=Math.abs(dy/h)?1+dx/w:1+dy/h;scale=Math.max(1/Math.min(w,h),Math.min(8192/Math.max(w,h),scale));dx=w*(scale-1);dy=h*(scale-1);}
    gesture.dx=Math.max(1-gesture.width,Math.min(8192-gesture.width,dx));
    gesture.dy=Math.max(1-gesture.height,Math.min(8192-gesture.height,dy));
    paint();return;
   }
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
  if(editing)return;
  suppress(e);const g=gesture;gesture=null;if(!g)return;
  refresh();
  if(mapped.get(g.source.id)!==g.source.el){emit({kind:'unmapped'});paint();return;}
  if(g.kind==='resize'){if(g.moving)emit({kind:'resize',id:g.source.id,width:Math.max(1,Math.round(g.width+g.dx)),height:Math.max(1,Math.round(g.height+g.dy))});paint();return;}
  if(g.moving){if(g.drop&&mapped.get(g.drop.id)===g.drop.el&&g.drop.el.parentElement===g.source.el.parentElement)emit({kind:'reorder',id:g.source.id,targetId:g.drop.id,placement:g.drop.placement});else emit({kind:'invalid-drop'});}
  else{config.selected=g.source.id;emit({kind:'select',id:g.source.id,computed:computed(g.source.el)});}
  paint();
 },true);
 window.addEventListener('pointercancel',()=>{gesture=null;if(config?.enabled)paint();},true);
 window.addEventListener('click',e=>{if(config?.enabled&&e.isTrusted&&!(editing&&e.target===host))suppress(e);},true);
 window.addEventListener('dblclick',e=>{if(!config?.enabled||!e.isTrusted||editing)return;suppress(e);refresh();const target=hit(e.clientX,e.clientY);if(target)startText(target,e.clientX,e.clientY);else emit({kind:'text-unavailable'});},true);
 const mime='application/x-studio-component';
 function dragContainer(e){let target=hit(e.clientX,e.clientY);while(target&&!descriptor(target.id)?.canInsert){const parent=descriptor(target.id)?.parentId,el=mapped.get(parent);target=el?{id:parent,el}:null;}return target;}
 window.addEventListener('dragover',e=>{if(!config?.enabled||!e.isTrusted||!Array.from(e.dataTransfer?.types??[]).includes(mime))return;suppress(e);refresh();insertTarget=dragContainer(e);e.dataTransfer.dropEffect=insertTarget?'copy':'none';paint();},true);
 window.addEventListener('dragleave',e=>{if(!config?.enabled||!insertTarget)return;if(e.relatedTarget===null){insertTarget=null;paint();}},true);
 window.addEventListener('drop',e=>{if(!config?.enabled||!e.isTrusted||!Array.from(e.dataTransfer?.types??[]).includes(mime))return;suppress(e);refresh();const target=dragContainer(e),value=e.dataTransfer.getData(mime);insertTarget=null;if(target&&/^(?:[a-z]{1,30}|component:\d+)$/.test(value))emit({kind:'insert',id:target.id,value});else emit({kind:'invalid-drop'});paint();},true);
 window.addEventListener('dragstart',e=>{if(config?.enabled&&e.isTrusted)suppress(e);},true);
 window.addEventListener('keydown',e=>{if(config?.enabled&&!editing&&e.key==='Escape'){gesture=null;hover=null;paint();}},true);
 window.addEventListener('scroll',()=>{if(config?.enabled)paint();},true);
 globalThis.__studioDesign={
  update(next){if(!next?.enabled){config=null;events=[];hide();return [];}
   if(!config||config.version!==next.version){if(editing)finishText(false);config=next;externalSelection=next.selected;events=[];gesture=null;hover=null;}
   else if(externalSelection!==next.selected){externalSelection=next.selected;if(!editing)config.selected=next.selected;}
   refresh();if(editing&&mapped.get(editing.id)!==editing.el)finishText(false);paint();return events.splice(0,20);
  }
 };
}
function script(config){return '('+installDesign.toString()+')('+matchElements.toString()+');globalThis.__studioDesign.update('+JSON.stringify(config)+')';}
module.exports={matchElements,script};
