// electron/design-runtime.cjs
// Serialized into a separate Chromium world. No Node APIs or IPC in the page.
function matchElements(nodes,doc){
 const normalize=s=>String(s??'').replace(/\s+/g,' ').trim();
 const classes=s=>normalize(s).split(' ').filter(Boolean).sort().join(' ');
 const byTag=new Map(),candidates=new Map(),counts=new Map();
 function sourceMatches(el,value){
  if(el.getAttribute('src')===value)return true;
  try{const actual=new URL(el.getAttribute('src'),doc.baseURI),expected=new URL(value,doc.baseURI);
   if(actual.href===expected.href)return true;
   if(actual.pathname.endsWith('/_next/image')&&actual.searchParams.has('url'))return new URL(actual.searchParams.get('url'),doc.baseURI).href===expected.href;
  }catch{}return false;
 }
 for(const n of nodes){
  if(!byTag.has(n.tag))byTag.set(n.tag,Array.from(doc.querySelectorAll(n.tag)).slice(0,2001));
  const pool=byTag.get(n.tag);if(pool.length>2000)continue;
  const matches=pool.filter(el=>(!el.getAttribute('data-studio-item')||!!n.attrs['data-studio-item'])&&Object.entries(n.attrs).every(([k,v])=>k==='class'?classes(el.getAttribute(k))===classes(v):k==='src'&&n.image?sourceMatches(el,v):el.getAttribute(k)===v)&&(!n.text||(el.childElementCount===0&&normalize(el.textContent)===n.text))&&(!n.richText||normalize(el.textContent)===normalize(n.richText.domText??n.richText.text)));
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
// Align matching edges and centers without allowing the moving border box outside its parent.
function snapPosition(rect,bounds,siblings,dx,dy,threshold=8){
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function axis(start,size,min,max,delta,other){
  // Oversized drawn layers can still move between their two edge-aligned positions.
  const low=Math.min(min,max-size),limit=Math.max(min,max-size),raw=clamp(start+delta,low,limit);
  let result=raw,guide=null,best=threshold+1e-7;
  const points=[min,(min+max)/2,max,...other.flatMap(r=>[r[0],(r[0]+r[1])/2,r[1]])];
  for(const point of points)for(const offset of [0,size/2,size]){
   const candidate=point-offset,dist=Math.abs(candidate-raw);
   if(candidate<low-1e-6||candidate>limit+1e-6||dist>=best)continue;
   result=clamp(candidate,low,limit);guide=point;best=dist;
  }
  return {delta:result-start,guide};
 }
 const x=axis(rect.left,rect.width,bounds.left,bounds.right,dx,siblings.map(r=>[r.left,r.right]));
 const y=axis(rect.top,rect.height,bounds.top,bounds.bottom,dy,siblings.map(r=>[r.top,r.bottom]));
 return {dx:x.delta,dy:y.delta,guideX:x.guide,guideY:y.guide};
}
// Cover cropping keeps the original image and moves its focal point within the frame.
function cropPosition(frame,natural,position,dx,dy){
 const scale=Math.max(frame.width/natural.width,frame.height/natural.height);
 const overflowX=Math.max(0,natural.width*scale-frame.width),overflowY=Math.max(0,natural.height*scale-frame.height);
 const clamp=v=>Math.round(Math.max(0,Math.min(100,v))*100)/100;
 return {x:clamp(overflowX>0.01?position.x-dx/overflowX*100:position.x),y:clamp(overflowY>0.01?position.y-dy/overflowY*100:position.y)};
}
function installDesign(matchElements,snapPosition,cropPosition){
 if(globalThis.__studioDesign)return;
 let paperMode=false,paperEvents=[],config=null,mapped=new Map(),events=[],hover=null,gesture=null,host=null,boxes=null,editing=null,externalSelection='',insertTarget=null;
 const keys=['display','flexDirection','alignItems','alignSelf','justifyContent','padding','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','width','height','margin','backgroundColor','color','fontSize','fontWeight','borderRadius','textAlign','position','left','top','opacity','overflow','border','boxShadow','fontFamily','fontStyle','textDecoration','lineHeight','letterSpacing','gridTemplateColumns','gridTemplateRows','gridArea','flexWrap','rowGap','columnGap','minWidth','maxWidth','minHeight','maxHeight','objectFit','objectPosition','aspectRatio','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','backgroundBlendMode','borderColor','borderWidth','borderStyle','borderImageSource','borderImageSlice','borderImageRepeat','borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','filter','backdropFilter','isolation'];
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
  const vector=document.createElementNS('http://www.w3.org/2000/svg','svg');css(vector,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',display:'none'});const vectorPath=document.createElementNS('http://www.w3.org/2000/svg','path');vectorPath.setAttribute('fill','none');vectorPath.setAttribute('stroke','#a9bbff');vectorPath.setAttribute('stroke-width','2');vectorPath.setAttribute('stroke-linecap','round');vector.append(vectorPath);shadow.append(vector);boxes.vector=vector;
  const tools=document.createElement('div');css(tools,{position:'fixed',display:'none',alignItems:'center',gap:'4px',padding:'5px',background:'#17181b',border:'1px solid #373941',borderRadius:'6px',color:'#e5e5e7',font:'12px system-ui',pointerEvents:'auto',zIndex:'2',boxShadow:'0 4px 14px #0005'});shadow.append(tools);boxes.tools=tools;
  tools.addEventListener('focusout',e=>{if(editing&&e.relatedTarget!==editing.el&&!tools.contains(e.relatedTarget))finishText(true);});
  document.documentElement.append(host);
 }
 function hide(){stopMotion();toolCursor(null);cancelMove();if(editing)finishText(false,false);if(host)host.remove();host=null;boxes=null;hover=null;gesture=null;insertTarget=null;}
 function refresh(){mapped=config?.enabled?matchElements(config.nodes,document):new Map();if(editing&&validDraft(editing))mapped.set(editing.id,editing.el);}
 function hit(x,y,inline=false){let el=document.elementFromPoint(x,y);while(el){for(const [id,node] of mapped)if(node===el){let target={id,el};if(!inline){let n=descriptor(id);while(n?.parentId){const parent=descriptor(n.parentId),dom=mapped.get(n.parentId);if(!parent?.richText?.wrappers.some(w=>w.id===target.id)||!dom?.contains(target.el))break;target={id:parent.id,el:dom};n=parent;}}return target;}el=el.parentElement;}return null;}
 function prepareMove(source){
  const n=descriptor(source.id),el=source.el,parent=mapped.get(n?.parentId);
  if(!n?.canMove||!parent||el.parentElement!==parent||descriptor(n.parentId)?.richText?.wrappers.some(w=>w.id===n.id))return null;
  const style=getComputedStyle(el),ps=getComputedStyle(parent);
  // Responsive styles can make a mapped parent static at another breakpoint.
  // The actual CSS containing block may then be an ancestor rather than the
  // logical JSX parent. Keep the JSX parent for bounds and source identity.
  const containing=el.offsetParent;
  const drawn=style.position==='absolute'&&el.hasAttribute('data-studio-drawn')&&!!containing&&containing.contains(parent);
  if(!drawn&&!['static','relative'].includes(style.position)||style.direction!=='ltr'||style.writingMode!=='horizontal-tb'||style.display==='contents'||style.translate!=='none'||el.getClientRects().length!==1)return null;
  for(let a=el;a;a=a.parentElement){const v=getComputedStyle(a);if(v.transform!=='none'||v.scale!=='none'||v.rotate!=='none'||v.translate!=='none'||(v.zoom&&v.zoom!=='1'&&v.zoom!=='normal'))return null;}
  const rect=el.getBoundingClientRect(),pr=parent.getBoundingClientRect(),left=pr.left+parent.clientLeft,top=pr.top+parent.clientTop;
  const bounds={left,top,right:left+parent.clientWidth,bottom:top+parent.clientHeight};
  if(rect.width<=0||rect.height<=0||!drawn&&(rect.width>parent.clientWidth||rect.height>parent.clientHeight)||!parent.clientWidth||!parent.clientHeight||ps.display==='contents')return null;
  const pixels=v=>/^-?(?:\d+(?:\.\d+)?|\.\d+)px$/.test(v)?parseFloat(v):null;
  const offset=(v,opposite)=>pixels(v)??(pixels(opposite)===null?0:-pixels(opposite));
  // Resolved CSS lengths are normally px, but a responsive clamp/percentage
  // may survive in computed styles. Recover the actual used offset instead
  // of parseFloat('clamp(...)') or treating percentages as pixels.
  const drawnOffset=(v,axis)=>{const px=pixels(v);if(px!==null)return px;const cr=containing.getBoundingClientRect(),horizontal=axis==='x';const origin=horizontal?cr.left+containing.clientLeft-containing.scrollLeft:cr.top+containing.clientTop-containing.scrollTop;const margin=pixels(horizontal?style.marginLeft:style.marginTop)??0;return (horizontal?rect.left:rect.top)-origin-margin;};
  return {parent,parentId:n.parentId,rect,bounds,siblings:Array.from(parent.children).filter(e=>e!==el&&e.getClientRects().length===1).map(e=>e.getBoundingClientRect()),drawn,baseX:drawn?drawnOffset(style.left,'x'):style.position==='relative'?offset(style.left,style.right):0,baseY:drawn?drawnOffset(style.top,'y'):style.position==='relative'?offset(style.top,style.bottom):0,oldTranslate:el.style.getPropertyValue('translate'),oldPriority:el.style.getPropertyPriority('translate'),hadStyle:el.hasAttribute('style'),result:null};
 }
 // A flex cross-axis snap is a responsive relationship, not a pixel offset.
 // Only substitute it when a reversible layout trial matches the exact drop
 // and leaves the parent, sibling boxes and the selected element size intact.
 function responsiveAlignment(g,x,y){
  if(!config?.responsiveLayout)return null;
  const f=g.free,r=f.result,el=g.source.el,parent=f.parent,ps=getComputedStyle(parent),es=getComputedStyle(el);if(f.drawn)return null;
  if(!['flex','inline-flex'].includes(ps.display)||ps.flexWrap!=='nowrap'||ps.direction!=='ltr'||ps.writingMode!=='horizontal-tb'||es.transitionDuration.split(',').some(v=>parseFloat(v)>0)||el.getAnimations().length)return null;
  const horizontal=ps.flexDirection.startsWith('column'),axis=horizontal?'x':'y',delta=horizontal?r.dx:r.dy,guide=horizontal?r.guideX:r.guideY;
  if(guide===null||Math.abs(delta)<.01)return null;
  const b=f.bounds,rect=f.rect,min=horizontal?b.left:b.top,max=horizontal?b.right:b.bottom,start=(horizontal?rect.left:rect.top)+delta,size=horizontal?rect.width:rect.height;
  const near=(a,b)=>Math.abs(a-b)<.75;
  let value=near(guide,min)&&near(start,min)?'flex-start':near(guide,max)&&near(start+size,max)?'flex-end':near(guide,(min+max)/2)&&near(start+size/2,guide)?'center':null;
  if(!value)return null;
  const saved=el.getAttribute('style'),others=Array.from(parent.children).filter(n=>n!==el).map(n=>[n,n.getBoundingClientRect()]),pr=parent.getBoundingClientRect();
  const sameBox=(a,b)=>['left','top','width','height'].every(k=>near(a[k],b[k]));
  try{
   for(const [key,v] of Object.entries({'position':'relative','align-self':value,'left':(horizontal?0:x)+'px','top':(horizontal?y:0)+'px'}))el.style.setProperty(key,v,'important');
   const actual=el.getBoundingClientRect();
   const expected={left:rect.left+r.dx,top:rect.top+r.dy,width:rect.width,height:rect.height};
   if(!sameBox(actual,expected)||!sameBox(parent.getBoundingClientRect(),pr)||others.some(([n,b])=>!sameBox(n.getBoundingClientRect(),b)))return null;
   return {axis,value};
  }finally{if(saved===null)el.removeAttribute('style');else el.setAttribute('style',saved);}
 }
 function restoreMove(g){
  if(!g?.free?.result)return;
  const el=g.source.el,f=g.free;
  if(el.style.getPropertyValue('translate')===f.draft){if(f.oldTranslate)el.style.setProperty('translate',f.oldTranslate,f.oldPriority);else el.style.removeProperty('translate');if(!f.hadStyle&&!el.style.length)el.removeAttribute('style');}
 }
 function restoreImageDraft(g){
  if(!g?.imageDraft)return;
  const el=g.source.el,d=g.imageDraft;
  for(const [key,old] of Object.entries(d.old))if(el.style.getPropertyValue(key)===old.draft){if(old.value)el.style.setProperty(key,old.value,old.priority);else el.style.removeProperty(key);}
  if(!d.hadStyle&&!el.style.length)el.removeAttribute('style');
 }
 function draftImage(g,styles){
  const el=g.source.el,d=g.imageDraft??(g.imageDraft={hadStyle:el.hasAttribute('style'),old:{}});
  for(const [key,value] of Object.entries(styles)){if(!d.old[key])d.old[key]={value:el.style.getPropertyValue(key),priority:el.style.getPropertyPriority(key)};el.style.setProperty(key,value,'important');d.old[key].draft=el.style.getPropertyValue(key);}
 }
 function cancelMove(){restoreMove(gesture);restoreImageDraft(gesture);gesture=null;}
 function prepareCrop(source,e){
  const el=source.el,n=descriptor(source.id),style=getComputedStyle(el),r=el.getBoundingClientRect();
  if(!n?.image||el.localName!=='img'||!el.naturalWidth||!el.naturalHeight||!r.width||!r.height)return null;
  if(style.transform!=='none'||style.rotate!=='none'||style.scale!=='none')return null;
  const w=parseFloat(style.width),h=parseFloat(style.height);
  if(!Number.isFinite(w)||!Number.isFinite(h)||!w||!h)return null;
  const frame={width:w,height:h},natural={width:el.naturalWidth,height:el.naturalHeight};
  const parts=style.objectPosition.split(/\s+/),percent=(v,f)=>v?.endsWith('%')&&Number.isFinite(parseFloat(v))?Math.max(0,Math.min(100,parseFloat(v))):f;
  return {kind:'crop',source,frame,natural,position:{x:percent(parts[0],50),y:percent(parts[1],50)},x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false,result:null};
 }
 function movePreview(g,e){
  const f=g.free;if(!f||!f.parent.isConnected||g.source.el.parentElement!==f.parent)return;
  f.result=snapPosition(f.rect,f.bounds,f.siblings,e.clientX-g.x,e.clientY-g.y,e.altKey?-1:8);
  const el=g.source.el;el.style.setProperty('translate',f.result.dx+'px '+f.result.dy+'px','important');f.draft=el.style.getPropertyValue('translate');
  config.selected=g.source.id;hover=null;
 }
 function descriptor(id){return config?.nodes.find(n=>n.id===id);}
 function rect(box,el){if(!el?.isConnected){box.style.display='none';return null;}const r=el.getBoundingClientRect();if(!r.width||!r.height){box.style.display='none';return null;}css(box,{display:'block',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});return r;}
 function validDraft(c){if(c.rich)return c.el.isConnected&&c.snapshot===c.el.innerHTML&&c.rendered.every(n=>n.parentNode===c.el)&&c.el.childNodes.length===c.rendered.length;return c.el.isConnected&&c.textNode.parentNode===c.el&&c.textNode.data===c.prefix+c.value+c.suffix&&c.children.length===c.el.childNodes.length&&c.children.every((n,i)=>n===c.el.childNodes[i]);}
 function finishText(save,repaint=true){
  if(!editing)return;
  const c=editing,valid=validDraft(c);editing=null;c.listeners.abort();
  if(boxes)boxes.tools.style.display='none';
  // Restore the original DOM before the source write/HMR. React retains ownership
  // of the same text node and all its inline children.
  if(valid){if(c.rich)c.el.replaceChildren(...c.children);else c.textNode.data=c.original;}
  if(c.el.isConnected){
   if(c.el.getAttribute('contenteditable')==='plaintext-only'){if(c.editable===null)c.el.removeAttribute('contenteditable');else c.el.setAttribute('contenteditable',c.editable);}
   if(c.el.getAttribute('spellcheck')==='true'){if(c.spellcheck===null)c.el.removeAttribute('spellcheck');else c.el.setAttribute('spellcheck',c.spellcheck);}
   for(const [key,old] of Object.entries(c.originalStyles)){if(c.el.style.getPropertyValue(key)===old.draft){if(old.value)c.el.style.setProperty(key,old.value,old.priority);else c.el.style.removeProperty(key);}}
   if(!c.hadStyle&&!c.el.style.length)c.el.removeAttribute('style');
   if(document.activeElement===c.el)c.el.blur();
  }
  const selection=window.getSelection();if(selection&&(c.rich||selection.anchorNode===c.textNode||selection.focusNode===c.textNode))selection.removeAllRanges();
  if(save&&valid&&config?.enabled&&c.rich){if(JSON.stringify(c.runs)!==c.originalRuns||Object.keys(c.styles).length){if(!c.model.wrappers.length&&descriptor(c.id)?.editableText!==null&&c.runs.every(r=>!r.marks.length&&!r.href&&!r.code&&!r.break&&!Object.keys(r.styles??{}).length))emit({kind:'text-edit',id:c.id,value:c.value,styles:c.styles});else emit({kind:'rich-text-edit',id:c.id,runs:c.runs,styles:c.styles});}}
  else if(save&&valid&&config?.enabled&&(c.value!==c.initial||Object.keys(c.styles).length)&&c.value.length<=10000)emit({kind:'text-edit',id:c.id,value:c.value,...(c.segment===undefined?{}:{segment:c.segment}),styles:c.styles});
  if(repaint&&config?.enabled){refresh();paint();}
 }
 function setTextRange(c,start,end=start){
  if(c.rich){const nodes=[];function collect(el){for(const n of el.childNodes){if(n.nodeType===3||n.nodeName==='BR')nodes.push(n);else collect(n);}}collect(c.el);const point=offset=>{for(const t of nodes){const br=t.nodeName==='BR',length=br?1:t.length;if(offset<=length)return br?[t.parentNode,Array.prototype.indexOf.call(t.parentNode.childNodes,t)+(offset>0?1:0)]:[t,Math.max(0,offset)];offset-=length;}return [c.el,c.el.childNodes.length];};const r=document.createRange(),a=point(start),b=point(end);r.setStart(...a);r.setEnd(...b);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);return;}
  const selection=window.getSelection(),range=document.createRange();range.setStart(c.textNode,c.prefix.length+start);range.setEnd(c.textNode,c.prefix.length+end);selection.removeAllRanges();selection.addRange(range);
 }
 function offsets(c){
  const selection=window.getSelection();if(!selection?.rangeCount)return [c.value.length,c.value.length];
  const r=selection.getRangeAt(0);if(c.rich){if(!c.el.contains(r.startContainer)||!c.el.contains(r.endContainer))return [c.value.length,c.value.length];const at=(n,o)=>{const a=document.createRange();a.selectNodeContents(c.el);a.setEnd(n,o);const fragment=a.cloneContents();return Math.min(c.value.length,fragment.textContent.length+fragment.querySelectorAll('br').length);};return [at(r.startContainer,r.startOffset),at(r.endContainer,r.endOffset)];}const limit=n=>Math.max(0,Math.min(c.value.length,n-c.prefix.length));
  if(r.startContainer!==c.textNode||r.endContainer!==c.textNode)return [0,c.value.length];
  return [limit(r.startOffset),limit(r.endOffset)];
 }
 function compactRuns(runs){const out=[];for(const r of runs){if(!r.text)continue;const last=out.at(-1);if(last&&!r.break&&!last.break&&JSON.stringify({...last,text:''})===JSON.stringify({...r,text:''}))last.text+=r.text;else out.push({...r,marks:[...r.marks],...(r.styles?{styles:{...r.styles}}:{})});}return out;}
 function sliceRuns(runs,start,end){let pos=0;const out=[];for(const r of runs){const a=Math.max(0,start-pos),b=Math.min(r.text.length,end-pos);if(b>a)out.push({...r,text:r.text.slice(a,b)});pos+=r.text.length;}return out;}
 function renderRich(c){
  const fragment=document.createDocumentFragment(),stack=[fragment];let active=[];
  for(const r of c.runs){let common=0;while(common<active.length&&common<r.marks.length&&active[common]===r.marks[common])common++;
   stack.length=common+1;
   for(const id of r.marks.slice(common)){const element=c.templates.get(id).cloneNode(false);stack.at(-1).append(element);stack.push(element);}
   active=[...r.marks];let dest=stack.at(-1);
   if(r.break){dest.append(document.createElement('br'));continue;}
   if(r.href){const a=document.createElement('a');a.setAttribute('href',r.href);dest.append(a);dest=a;}
   if(Object.keys(r.styles??{}).length){const span=document.createElement('span');Object.assign(span.style,r.styles);dest.append(span);dest=span;}
   if(r.code){const code=document.createElement('code');dest.append(code);dest=code;}
   dest.append(document.createTextNode(r.text));
  }
  if(!fragment.childNodes.length)fragment.append(document.createTextNode(''));
  c.el.replaceChildren(fragment);c.rendered=Array.from(c.el.childNodes);c.snapshot=c.el.innerHTML;c.value=c.runs.map(r=>r.text).join('');
 }
 function recordRich(c,start,end){c.undo.push({runs:JSON.parse(JSON.stringify(c.runs)),start,end});if(c.undo.length>100)c.undo.shift();c.redo=[];}
 function changeRich(c,start,end,value){
  if(!validDraft(c)){finishText(false);return;}
  if(c.value.length-end+start+value.length>10000)return;
  recordRich(c,start,end);
  const a=sliceRuns(c.runs,0,start),b=sliceRuns(c.runs,end,c.value.length);
  // Inserting into a single formatted run inherits it; replacing the whole
  // block starts plain, and crossing multiple runs does not inherit a link.
  const selected=sliceRuns(c.runs,start,end),first=selected[0]??a.at(-1)??b[0];
  const same=first&&selected.every(r=>JSON.stringify({...r,text:''})===JSON.stringify({...first,text:''}));
  const inherit=start===0&&end===c.value.length?null:same&&first&&!first.break?first:null;
  const inserted=value?value.split('\n').flatMap((text,i)=>[...(i?[{text:'\n',marks:[...(inherit?.marks??[])],break:true}]:[]),...(text?[{...(inherit??{marks:[]}),text}]:[])]):[];
  c.runs=compactRuns([...a,...inserted,...b]);
  renderRich(c);setTextRange(c,start+value.length);paint();
 }
 function formatRich(c,key,value,selection){
  if(!validDraft(c))return false;
  const [a,b]=selection??offsets(c);if(a===b)return false;
  const middle=sliceRuns(c.runs,a,b);
  if(key==='href'){
   if(value&&!/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(value)||/[\x00-\x20\x7f\\]/.test(value))return false;
   // An existing link may be split safely only when it is the innermost
   // source wrapper. More complicated nested link changes use the Inspector.
   if(middle.some(r=>{const i=r.marks.findIndex(id=>c.model.wrappers.find(w=>w.id===id)?.tag==='a');return i>=0&&i!==r.marks.length-1;}))return false;
  }
  if(key==='code'&&middle.some(r=>{const i=r.marks.findIndex(id=>c.model.wrappers.find(w=>w.id===id)?.tag==='code');return i>=0&&i!==r.marks.length-1;}))return false;
  recordRich(c,a,b);
  const removeCode=key==='code'&&middle.filter(r=>!r.break).every(r=>r.code||r.marks.some(id=>c.model.wrappers.find(w=>w.id===id)?.tag==='code'));
  const formatted=middle.map(r=>{
   if(r.break)return r;
   if(key==='code'){const next={...r,marks:[...r.marks]};if(removeCode){next.marks=next.marks.filter(id=>c.model.wrappers.find(w=>w.id===id)?.tag!=='code');delete next.code;}else if(!next.marks.some(id=>c.model.wrappers.find(w=>w.id===id)?.tag==='code'))next.code=true;return next;}
   if(key==='href'){const marks=r.marks.filter(id=>c.model.wrappers.find(w=>w.id===id)?.tag!=='a'),next={...r,marks};delete next.href;if(value)next.href=value;return next;}
   return {...r,styles:{...r.styles,[key]:value}};
  });
  c.runs=compactRuns([...sliceRuns(c.runs,0,a),...formatted,...sliceRuns(c.runs,b,c.value.length)]);
  renderRich(c);c.el.focus({preventScroll:true});setTextRange(c,a,b);paint();return true;
 }
 function prepareRich(n,el){
  const model=n.richText;if(!model)return null;
  const elements=Array.from(el.querySelectorAll('*')).filter(e=>e.localName!=='br');if(elements.length!==model.wrappers.length||elements.some((e,i)=>e.localName!==model.wrappers[i].tag)||el.textContent!==(model.domText??model.text)||el.querySelectorAll('br').length!==model.runs.filter(r=>r.break).length)return null;
  return {rich:true,model,templates:new Map(model.wrappers.map((w,i)=>[w.id,elements[i]])),runs:JSON.parse(JSON.stringify(model.runs)),originalRuns:JSON.stringify(model.runs),value:model.text,initial:model.text};
 }
 function replaceText(c,start,end,value){
  if(c.rich){changeRich(c,start,end,value);return;}
  if(!validDraft(c)){finishText(false);return;}
  const next=c.value.slice(0,start)+value+c.value.slice(end);if(next.length>10000)return;
  if(next!==c.value){c.undo.push({value:c.value,start,end});if(c.undo.length>100)c.undo.shift();c.redo=[];}
  c.value=next;c.textNode.data=c.prefix+next+c.suffix;setTextRange(c,start+value.length);paint();
 }
 function historyText(c,redo){
  const from=redo?c.redo:c.undo,to=redo?c.undo:c.redo,entry=from.pop();if(!entry||!validDraft(c))return;
  if(c.rich){const [start,end]=offsets(c);to.push({runs:JSON.parse(JSON.stringify(c.runs)),start,end});c.runs=entry.runs;renderRich(c);setTextRange(c,entry.start,entry.end);paint();return;}
  const [start,end]=offsets(c);to.push({value:c.value,start,end});c.value=entry.value;c.textNode.data=c.prefix+c.value+c.suffix;setTextRange(c,entry.start,entry.end);paint();
 }
 function insideText(e){return editing&&(e.target===editing.el||editing.el.contains(e.target));}
 function startText(target,x,y){
  const n=descriptor(target.id),el=target.el;
  const rich=prepareRich(n,el);
  let segment,textNode,initial=n?.editableText;
  const normalize=s=>String(s??'').replace(/\s+/g,' ').trim();
  const textNodes=Array.from(el.childNodes).filter(node=>node.nodeType===3&&normalize(node.textContent));
  if(rich){initial=rich.initial;}
  else if(typeof initial==='string'&&el.childElementCount===0&&textNodes.length===1){textNode=textNodes[0];}
  else{
   const parts=n?.textParts??[];let found=null;
   for(const node of textNodes){
    const value=normalize(node.textContent),matches=parts.filter(p=>normalize(p.value)===value);
    if(matches.length!==1||textNodes.filter(t=>normalize(t.textContent)===value).length!==1)continue;
    const range=document.createRange();range.selectNodeContents(node);
    if(Array.from(range.getClientRects()).some(b=>x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom)){found={part:matches[0],node};break;}
   }
   if(!found){emit({kind:'text-unavailable'});return;}
   initial=found.part.value.trim();segment=found.part.index;textNode=found.node;
  }
  const original=textNode?.data??'',prefix=segment===undefined?'':original.match(/^\s*/)[0],suffix=segment===undefined?'':original.match(/\s*$/)[0],value=original.slice(prefix.length,original.length-suffix.length);
  const r=el.getBoundingClientRect(),style=getComputedStyle(el);
  overlay();config.selected=target.id;gesture=null;hover=null;
  const c=editing={...target,initial:value,value,segment,textNode,original,prefix,suffix,...(rich??{}),children:Array.from(el.childNodes),editable:el.getAttribute('contenteditable'),spellcheck:el.getAttribute('spellcheck'),hadStyle:el.hasAttribute('style'),originalStyles:{},styles:{},undo:[],redo:[],listeners:new AbortController()};
  if(c.rich)renderRich(c);
  el.setAttribute('contenteditable','plaintext-only');el.setAttribute('spellcheck','true');
  const listen=(name,fn)=>window.addEventListener(name,fn,{capture:true,signal:c.listeners.signal});
  listen('keydown',e=>{
   if(!insideText(e))return;e.stopImmediatePropagation();
   if(e.isComposing)return;
   if(e.key==='Escape'){e.preventDefault();finishText(false);return;}
   if(e.key==='Enter'){e.preventDefault();if(e.shiftKey){const [a,b]=offsets(c);replaceText(c,a,b,'\n');}else finishText(true);return;}
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='a'){e.preventDefault();setTextRange(c,0,c.value.length);}
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();historyText(c,e.shiftKey);}
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='y'){e.preventDefault();historyText(c,true);}
  });
  listen('beforeinput',e=>{
   if(!insideText(e))return;e.stopImmediatePropagation();if(!e.cancelable)return; e.preventDefault();
   const [a,b]=offsets(c),type=e.inputType;
   if(type==='historyUndo'||type==='historyRedo'){historyText(c,type==='historyRedo');return;}
   if(type==='insertText'||type==='insertReplacementText'||type==='insertCompositionText'){replaceText(c,a,b,e.data??'');return;}
   if(type==='insertParagraph'||type==='insertLineBreak'){replaceText(c,a,b,'\n');return;}
   if(type==='deleteContentBackward'||type==='deleteContentForward'){const left=type.endsWith('Backward');const char=left?Array.from(c.value.slice(0,a)).at(-1):Array.from(c.value.slice(b))[0];replaceText(c,a===b&&left?Math.max(0,a-(char?.length??0)):a,a===b&&!left?Math.min(c.value.length,b+(char?.length??0)):b,'');return;}
   if(type==='deleteWordBackward'||type==='deleteWordForward'){const left=type.endsWith('Backward'),part=left?c.value.slice(0,a).match(/\S*\s*$/)?.[0]:c.value.slice(b).match(/^\s*\S*/)?.[0];replaceText(c,a===b&&left?a-(part?.length??0):a,a===b&&!left?b+(part?.length??0):b,'');return;}
   if(type.startsWith('delete')&&a!==b)replaceText(c,a,b,'');
  });
  listen('paste',e=>{if(!insideText(e))return;suppress(e);const [a,b]=offsets(c);replaceText(c,a,b,e.clipboardData?.getData('text/plain')??'');});
  listen('cut',e=>{if(!insideText(e))return;suppress(e);const [a,b]=offsets(c);e.clipboardData?.setData('text/plain',c.value.slice(a,b));replaceText(c,a,b,'');});
  listen('input',e=>{if(!insideText(e))return;e.stopImmediatePropagation();if(c.rich){if(validDraft(c))return;finishText(false);return;}if(c.textNode.parentNode===el&&c.children.length===el.childNodes.length&&c.children.every((n,i)=>n===el.childNodes[i])){const raw=c.textNode.data;if(raw.startsWith(c.prefix)&&raw.endsWith(c.suffix)){c.value=raw.slice(c.prefix.length,raw.length-c.suffix.length);paint();return;}}finishText(false);});
  listen('focusout',e=>{if(!insideText(e))return;if(e.relatedTarget!==host&&!el.contains(e.relatedTarget))finishText(true);});
  if((c.rich||segment===undefined)&&n.tag!=='a'){
   const tools=boxes.tools;tools.replaceChildren();
   const currentStyle=()=>{const n=window.getSelection()?.anchorNode;return getComputedStyle(c.rich&&n&&el.contains(n)?(n.nodeType===1?n:n.parentElement):el);};
   const format=(key,value)=>{if(editing!==c)return;if(c.rich&&key!=='textAlign'){const [a,b]=offsets(c);if(a!==b&&(a!==0||b!==c.value.length||c.model.wrappers.length)){formatRich(c,key,value,[a,b]);return;}}const prop=key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase());if(!c.originalStyles[prop])c.originalStyles[prop]={value:el.style.getPropertyValue(prop),priority:el.style.getPropertyPriority(prop),draft:''};c.styles[key]=value;el.style.setProperty(prop,value);c.originalStyles[prop].draft=el.style.getPropertyValue(prop);paint();};
   const button=(label,title,fn)=>{const b=document.createElement('button');b.textContent=label;b.title=title;css(b,{background:'#24262b',color:'#e5e5e7',border:'0',borderRadius:'3px',padding:'5px 8px',cursor:'pointer',font:'inherit'});b.addEventListener('pointerdown',ev=>ev.preventDefault());b.addEventListener('click',fn);tools.append(b);};
   const family=document.createElement('select');family.title='Font family';for(const name of ['Current font','Arial','Georgia','monospace','system-ui']){const o=document.createElement('option');o.textContent=name;o.value=name==='Current font'?style.fontFamily:name;family.append(o);}family.addEventListener('change',()=>format('fontFamily',family.value));
   const size=document.createElement('input');size.type='number';size.min='1';size.max='300';size.value=String(parseFloat(style.fontSize)||16);size.title='Font size (px)';css(size,{width:'46px'});size.addEventListener('input',()=>{if(+size.value>=1&&+size.value<=300)format('fontSize',size.value+'px');});
   for(const input of [family,size]){css(input,{background:'#24262b',color:'#e5e5e7',border:'1px solid #373941',borderRadius:'3px',font:'inherit',maxWidth:'86px'});tools.append(input);}
   button('B','Bold',()=>format('fontWeight',Number(currentStyle().fontWeight)>=600||currentStyle().fontWeight==='bold'?'400':'700'));button('I','Italic',()=>format('fontStyle',currentStyle().fontStyle==='italic'?'normal':'italic'));button('U','Underline',()=>format('textDecoration',currentStyle().textDecoration.includes('underline')?'none':'underline'));for(const [align,label] of [['left','Align text left'],['center','Align text center'],['right','Align text right'],['justify','Justify text']]){
    button('',label,()=>{format('textAlign',align);updateAlignment();});
    const control=tools.lastElementChild;control.setAttribute('data-alignment',align);control.setAttribute('aria-label',label);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','16');svg.setAttribute('height','16');svg.setAttribute('viewBox','0 0 16 16');
    for(let i=0;i<4;i++){const length=i%2===0||align==='justify'?14:8,line=document.createElementNS('http://www.w3.org/2000/svg','line');const x=align==='right'?15-length:align==='center'?(16-length)/2:1;line.setAttribute('x1',x);line.setAttribute('x2',x+length);line.setAttribute('y1',3+i*3.3);line.setAttribute('y2',3+i*3.3);line.setAttribute('stroke','currentColor');line.setAttribute('stroke-width','1.4');line.setAttribute('stroke-linecap','round');svg.append(line);}control.append(svg);
   }
   function updateAlignment(){const value=getComputedStyle(el).textAlign,current=value==='start'?'left':value==='end'?'right':value;for(const b of tools.querySelectorAll('[data-alignment]')){const active=b.getAttribute('data-alignment')===current;b.setAttribute('aria-pressed',String(active));b.style.background=active?'#343b51':'#24262b';b.style.color=active?'#b5c5ff':'#e5e5e7';}}
   updateAlignment();
   const color=document.createElement('input');color.type='color';color.title='Text color';const rgb=style.color.match(/\d+/g);if(rgb?.length>=3)color.value='#'+rgb.slice(0,3).map(v=>Math.max(0,Math.min(255,+v)).toString(16).padStart(2,'0')).join('');css(color,{width:'24px',height:'24px',background:'#24262b',border:'0',padding:'2px'});color.addEventListener('input',()=>format('color',color.value));tools.append(color);
   if(c.rich)button('</>','Toggle inline code for selected text',()=>formatRich(c,'code',''));
   if(c.rich&&!['a','button','label'].includes(c.model.tag)){
    let linkRange=null;
    const link=document.createElement('input');link.placeholder='/page or https://';link.title='Destination for selected text';css(link,{width:'112px',background:'#24262b',color:'#e5e5e7',border:'1px solid #373941',borderRadius:'3px',padding:'4px',font:'inherit',display:'none'});
    button('↗','Link selected text',()=>{linkRange=offsets(c);if(linkRange[0]===linkRange[1])return;link.style.display='block';link.focus();});
    link.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();if(formatRich(c,'href',link.value,linkRange)){link.style.display='none';link.value='';}}else if(ev.key==='Escape'){ev.preventDefault();link.style.display='none';el.focus({preventScroll:true});if(linkRange)setTextRange(c,...linkRange);}});
    tools.append(link);
    button('×↗','Remove link from selected text',()=>formatRich(c,'href',''));
   }
   button('✓','Save text and formatting',()=>finishText(true));
   css(tools,{display:'flex',left:Math.max(0,Math.min(r.left,innerWidth-470))+'px',top:Math.max(0,r.top-38)+'px'});
  }
  paint();el.focus({preventScroll:true});setTextRange(c,0,c.value.length);
 }
 let handGesture=null,drawGesture=null,vectorGesture=null,cursorStyle=null,motionAnimation=null;
 function stopMotion(){motionAnimation?.cancel();motionAnimation=null;}
 function previewMotion(payload){stopMotion();if(!payload||config?.tool!=='motion')return;refresh();const el=mapped.get(payload.id);if(!el)return;motionAnimation=el.animate(payload.frames,{duration:payload.duration,delay:payload.delay,easing:payload.easing,iterations:payload.loop?Infinity:1,fill:'both'});motionAnimation.pause();motionAnimation.currentTime=payload.time;if(payload.playing)motionAnimation.play();}
 const vectorTools=new Set(['pen','pencil']);
 function vectorPoint(g,e){const r=g.target.el.getBoundingClientRect();return [Math.max(0,Math.min(32768,r.width,e.clientX-r.left)),Math.max(0,Math.min(32768,r.height,e.clientY-r.top))];}
 function drawPlacement(target,x,y,w,h){const el=target.el,r=el.getBoundingClientRect(),pw=el.clientWidth,ph=el.clientHeight;if(!pw||!ph)return undefined;w=Math.max(1,Math.min(pw,w));h=Math.max(1,Math.min(ph,h));return {x:Math.max(0,Math.min(pw-w,x-r.left-el.clientLeft)),y:Math.max(0,Math.min(ph-h,y-r.top-el.clientTop)),width:w,height:h,parentWidth:pw,parentHeight:ph,position:getComputedStyle(el).position};}
 function finishVector(){const g=vectorGesture;vectorGesture=null;if(g?.points.length>=2&&mapped.get(g.target.id)===g.target.el){const r=g.target.el.getBoundingClientRect(),xs=g.points.map(p=>p[0]),ys=g.points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);emit({kind:'insert',id:g.target.id,value:g.tool,points:g.points,drawBox:config.dragMode==='free'?drawPlacement(g.target,r.left+x,r.top+y,Math.max(4,Math.max(...xs)-x+4),Math.max(4,Math.max(...ys)-y+4)):undefined});}paint();}
 function previewVector(){const g=vectorGesture,v=boxes.vector;if(!g||!g.target.el.isConnected){v.style.display='none';return;}const r=g.target.el.getBoundingClientRect();const pts=g.hover?[...g.points,g.hover]:g.points;v.firstChild.setAttribute('d',pts.map(([x,y],i)=>(i?'L':'M')+(r.left+x)+' '+(r.top+y)).join(' '));v.style.display='block';}
 function toolCursor(value){if(!value){cursorStyle?.remove();cursorStyle=null;return;}if(!cursorStyle?.isConnected){cursorStyle=document.createElement('style');document.documentElement.append(cursorStyle);}const rule='html,body,body *{cursor:'+value+' !important}';if(cursorStyle.textContent!==rule)cursorStyle.textContent=rule;}
 const drawTools=new Set(['frame','section','rectangle','line','arrow','ellipse','polygon','star','heading','paragraph','image']);
 function scrollTarget(el){for(let n=el;n&&n!==document.body;n=n.parentElement){const s=getComputedStyle(n);if((/(auto|scroll)/.test(s.overflowY)&&n.scrollHeight>n.clientHeight)||(/(auto|scroll)/.test(s.overflowX)&&n.scrollWidth>n.clientWidth))return n;}return document.scrollingElement;}
 function paint(){
  if(!config?.enabled){hide();return;}
  overlay();toolCursor(config.tool==='hand'?(handGesture?'grabbing':'grab'):drawTools.has(config.tool)||vectorTools.has(config.tool)||['measure','comment','annotation','motion','dev'].includes(config.tool)?'crosshair':null);if(config.tool==='hand'){for(const b of Object.values(boxes))b.style.display='none';return;}previewVector();const chosen=editing?.el??mapped.get(config.selected);
  const chosenRect=rect(boxes.selected,chosen);rect(boxes.hover,hover?.el===chosen?null:hover?.el);
  if(gesture?.kind==='resize'&&gesture.moving&&chosenRect&&!gesture.imageDraft){
   css(boxes.selected,{width:Math.max(1,gesture.rect.width+gesture.dx)+'px',height:Math.max(1,gesture.rect.height+gesture.dy)+'px'});
  }
  const selectedImage=descriptor(config.selected)?.image;
  const canResize=!['comment','annotation','motion'].includes(config.tool)&&!vectorTools.has(config.tool)&&!drawTools.has(config.tool)&&!['measure','dev'].includes(config.tool)&&!selectedImage?.fill&&!selectedImage?.dynamicFill&&!editing&&gesture?.kind!=='crop'&&!(gesture?.free&&gesture.moving)&&chosenRect&&(chosen.localName==='img'||getComputedStyle(chosen).display!=='inline')&&chosenRect.width>=12&&chosenRect.height>=12;
  if(canResize){
   const dx=gesture?.kind==='resize'?gesture.dx:0,dy=gesture?.kind==='resize'?gesture.dy:0,w=Math.max(1,chosenRect.width+(gesture?.imageDraft?0:dx)),h=Math.max(1,chosenRect.height+(gesture?.imageDraft?0:dy));
   for(const [name,x,y] of [['handle',chosenRect.left+w,chosenRect.top+h],['handleX',chosenRect.left+w,chosenRect.top+h/2],['handleY',chosenRect.left+w/2,chosenRect.top+h]])css(boxes[name],{display:'block',left:(x-5)+'px',top:(y-5)+'px'});
   if(gesture?.kind==='resize'&&gesture.moving){css(boxes.guideX,{display:'block',left:(chosenRect.left+w/2)+'px',top:'0px',height:innerHeight+'px'});css(boxes.guideY,{display:'block',left:'0px',top:(chosenRect.top+h)+'px',width:innerWidth+'px'});boxes.measure.textContent=Math.round(gesture.width+dx)+' × '+Math.round(gesture.height+dy)+(gesture.source.el.localName==='img'?'':' · Shift to constrain');css(boxes.measure,{display:'block',left:Math.max(0,Math.min(innerWidth-200,chosenRect.left+w/2-80))+'px',top:Math.max(0,Math.min(innerHeight-24,chosenRect.top+h+8))+'px'});}
   else for(const n of ['guideX','guideY','measure'])boxes[n].style.display='none';
  }else for(const n of ['handle','handleX','handleY','guideX','guideY','measure'])boxes[n].style.display='none';
  const free=gesture?.free,move=free?.result;
  if(gesture?.moving&&move){
   if(move.guideX!==null)css(boxes.guideX,{display:'block',left:move.guideX+'px',top:free.bounds.top+'px',height:(free.bounds.bottom-free.bounds.top)+'px'});
   if(move.guideY!==null)css(boxes.guideY,{display:'block',left:free.bounds.left+'px',top:move.guideY+'px',width:(free.bounds.right-free.bounds.left)+'px'});
   boxes.measure.textContent='X '+Math.round(free.rect.left-free.bounds.left+move.dx)+' · Y '+Math.round(free.rect.top-free.bounds.top+move.dy);
   css(boxes.measure,{display:'block',left:Math.max(0,Math.min(innerWidth-120,free.rect.left+move.dx))+'px',top:Math.max(0,Math.min(innerHeight-24,free.rect.bottom+move.dy+6))+'px'});
  }
  if(gesture?.kind==='crop'&&gesture.result&&chosenRect){boxes.measure.textContent='Crop position '+Math.round(gesture.result.x)+'% · '+Math.round(gesture.result.y)+'%';css(boxes.measure,{display:'block',left:Math.max(0,chosenRect.left)+'px',top:Math.max(0,Math.min(innerHeight-24,chosenRect.bottom+8))+'px'});}
  if(['measure','dev'].includes(config.tool)&&chosenRect&&chosen){const p=getComputedStyle(chosen);const parent=chosen.parentElement,pr=parent?.getBoundingClientRect();boxes.measure.textContent=Math.round(chosenRect.width)+' × '+Math.round(chosenRect.height)+' px'+(config.tool==='dev'?' · padding '+p.padding:'');css(boxes.measure,{display:'block',left:Math.max(0,Math.min(innerWidth-220,chosenRect.left))+'px',top:Math.max(0,Math.min(innerHeight-24,chosenRect.bottom+5))+'px',background:config.tool==='dev'?'#247c56':'#5279df'});if(pr&&pr.left<=chosenRect.left){css(boxes.guideY,{display:'block',left:pr.left+'px',top:(chosenRect.top+chosenRect.height/2)+'px',width:(chosenRect.left-pr.left)+'px'});}}
  boxes.selected.style.borderColor=config.tool==='dev'?'#60d99b':'#6f9bff';
  const el=gesture?.source.el||hover?.el||chosen;
  if(el?.isConnected){const r=el.getBoundingClientRect();boxes.label.textContent='<'+el.localName+'> · '+(gesture?.kind==='resize'?Math.max(1,Math.round(gesture.width+gesture.dx))+' × '+Math.max(1,Math.round(gesture.height+gesture.dy)):gesture?.kind==='crop'||config.cropId&&config.cropId===config.selected&&el.localName==='img'?'Crop · drag photo':gesture?.moving?(config.dragMode==='free'?'Move within container':'Drag to a sibling'):editing?'Editing text':'Design');css(boxes.label,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.top-22)+'px'});}else boxes.label.style.display='none';
  if(drawGesture){const {x,y,endX,endY}=drawGesture;css(boxes.drop,{display:'block',left:Math.min(x,endX)+'px',top:Math.min(y,endY)+'px',width:Math.max(1,Math.abs(endX-x))+'px',height:Math.max(1,Math.abs(endY-y))+'px',background:'rgba(169,187,255,.2)',border:'1px dashed #a9bbff'});return;}
  boxes.drop.style.background='#62e5aa';boxes.drop.style.border='';
  if(insertTarget?.el.isConnected){const r=insertTarget.el.getBoundingClientRect();css(boxes.drop,{display:'block',left:r.left+'px',top:Math.max(r.top,r.bottom-3)+'px',width:r.width+'px',height:'3px'});boxes.label.textContent='Insert into <'+insertTarget.el.localName+'>';css(boxes.label,{display:'block',left:Math.max(0,r.left)+'px',top:Math.max(0,r.bottom-22)+'px'});return;}
  const d=gesture?.kind==='resize'?null:gesture?.drop;if(d?.el.isConnected){const r=d.el.getBoundingClientRect();css(boxes.drop,d.horizontal?{display:'block',left:(d.placement==='before'?r.left:r.right)-1+'px',top:r.top+'px',width:'3px',height:r.height+'px'}:{display:'block',left:r.left+'px',top:(d.placement==='before'?r.top:r.bottom)-1+'px',width:r.width+'px',height:'3px'});}else boxes.drop.style.display='none';
 }
 function computed(el){const s=getComputedStyle(el),r=el.getBoundingClientRect();return {...Object.fromEntries(keys.map(k=>[k,String(s[k]??'')])),renderedWidth:Math.round(r.width)+'px',renderedHeight:Math.round(r.height)+'px'};}
 function emit(e){if(events.length<20)events.push({...e,version:config.version});}
 function suppress(e){e.preventDefault();e.stopImmediatePropagation();}
 window.addEventListener('wheel',e=>{if(!paperMode||!e.isTrusted||e.altKey)return;suppress(e);const factor=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1;const x=e.deltaX*factor,y=e.deltaY*factor;const last=paperEvents.at(-1),zoom=!!(e.metaKey||e.ctrlKey);if(last?.zoom===zoom){last.x=Math.max(-32768,Math.min(32768,last.x+x));last.y=Math.max(-32768,Math.min(32768,last.y+y));}else if(paperEvents.length<20)paperEvents.push({kind:'canvas-wheel',x,y,zoom});},{capture:true,passive:false});
 // Right-click selects the same mapped layer as the design pointer; the
 // trusted editor process owns the menu, never the website being edited.
 window.addEventListener('contextmenu',e=>{
  if(!config?.enabled||!e.isTrusted||editing)return;
  suppress(e);cancelMove();drawGesture=null;vectorGesture=null;handGesture=null;refresh();
  const source=hit(e.clientX,e.clientY,e.altKey);
  if(!source){emit({kind:'unmapped'});paint();return;}
  config.selected=source.id;hover=null;paint();
  emit({kind:'context-menu',id:source.id,x:Math.max(0,Math.min(1,e.clientX/Math.max(1,innerWidth))),y:Math.max(0,Math.min(1,e.clientY/Math.max(1,innerHeight))),computed:computed(source.el)});
 },true);
 window.addEventListener('pointerdown',e=>{
  if(!config?.enabled||!e.isTrusted||e.button!==0)return;
  if(editing){if(e.target===host||insideText(e))return;suppress(e);finishText(true);return;}
  refresh();
  if(config.tool==='hand'){suppress(e);handGesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,screenX:e.screenX,screenY:e.screenY,scroll:e.altKey,target:scrollTarget(document.elementFromPoint(e.clientX,e.clientY))};paint();return;}
  if(vectorTools.has(config.tool)){suppress(e);const target=vectorGesture?.target??dragContainer(e);if(!target){emit({kind:'invalid-drop'});return;}if(!vectorGesture)vectorGesture={tool:config.tool,target,points:[],hover:null,pointer:e.pointerId};const g=vectorGesture,p=vectorPoint(g,e);if(g.points.length<512&&(!g.points.length||Math.hypot(p[0]-g.points.at(-1)[0],p[1]-g.points.at(-1)[1])>1))g.points.push(p);g.hover=null;paint();return;}
  if(drawTools.has(config.tool)){suppress(e);const target=dragContainer(e);if(!target){emit({kind:'invalid-drop'});return;}drawGesture={pointer:e.pointerId,target,tool:config.tool,x:e.clientX,y:e.clientY,endX:e.clientX,endY:e.clientY};paint();return;}
  if(['comment','annotation','motion'].includes(config.tool)){suppress(e);const source=hit(e.clientX,e.clientY,true);if(source){config.selected=source.id;emit({kind:'select',id:source.id,computed:computed(source.el)});paint();}return;}
  if(['measure','dev'].includes(config.tool)){suppress(e);const source=hit(e.clientX,e.clientY,true);if(source){const r=source.el.getBoundingClientRect();config.selected=source.id;emit({kind:'measure',id:source.id,width:Math.round(r.width),height:Math.round(r.height),computed:computed(source.el)});paint();}return;}
  const selected=mapped.get(config.selected);
  if(selected&&boxes&&e.target===host){
   const axis=['handle','handleX','handleY'].find(name=>{const el=boxes[name],h=el.getBoundingClientRect();return el.style.display==='block'&&e.clientX>=h.left&&e.clientX<=h.right&&e.clientY>=h.top&&e.clientY<=h.bottom;});
   if(axis){
    const rect=selected.getBoundingClientRect(),style=getComputedStyle(selected),width=parseFloat(style.width),height=parseFloat(style.height);
    if(Number.isFinite(width)&&Number.isFinite(height)){suppress(e);const image=selected.localName==='img';gesture={kind:'resize',axis,source:{id:config.selected,el:selected},rect,width,height,image,lock:image&&config.lockImageRatio!==false&&config.cropId!==config.selected,x:e.clientX,y:e.clientY,dx:0,dy:0,pointer:e.pointerId,moving:false};paint();return;}
   }
  }
  const source=hit(e.clientX,e.clientY,e.altKey);suppress(e);
  if(!source){emit({kind:'unmapped'});return;}
  if(config.tool==='scale'){const rect=source.el.getBoundingClientRect(),style=getComputedStyle(source.el),width=parseFloat(style.width),height=parseFloat(style.height);if(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0&&style.display!=='inline'&&!descriptor(source.id)?.image?.fill&&!descriptor(source.id)?.image?.dynamicFill){config.selected=source.id;gesture={kind:'resize',axis:'handle',source,rect,width,height,lock:true,x:e.clientX,y:e.clientY,dx:0,dy:0,pointer:e.pointerId,moving:false};paint();}return;}
  if(config.cropId===source.id&&descriptor(source.id)?.image){gesture=prepareCrop(source,e);if(!gesture)emit({kind:'crop-unavailable'});paint();return;}
  gesture={source,x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false,drop:null,free:config.dragMode==='free'?prepareMove(source):null};hover=source;paint();
 },true);
 window.addEventListener('pointermove',e=>{
  if(!config?.enabled||!e.isTrusted)return;
  if(editing)return;
  if(handGesture&&handGesture.pointer===e.pointerId){suppress(e);const g=handGesture;if(g.scroll){if(g.target===document.scrollingElement)window.scrollBy({left:g.x-e.clientX,top:g.y-e.clientY,behavior:'instant'});else g.target?.scrollBy({left:g.x-e.clientX,top:g.y-e.clientY,behavior:'instant'});}else{const dx=e.screenX-g.screenX,dy=e.screenY-g.screenY;if(Number.isFinite(dx)&&Number.isFinite(dy)&&(dx||dy)){const last=events.at(-1);if(last?.kind==='canvas-pan'&&last.version===config.version){last.x+=dx;last.y+=dy;}else emit({kind:'canvas-pan',x:dx,y:dy});}}g.x=e.clientX;g.y=e.clientY;g.screenX=e.screenX;g.screenY=e.screenY;return;}
  if(vectorGesture){suppress(e);const g=vectorGesture,p=vectorPoint(g,e),last=g.points.at(-1);if(g.tool==='pencil'&&e.buttons===1&&g.points.length<512&&Math.hypot(p[0]-last[0],p[1]-last[1])>=2)g.points.push(p);else if(g.tool==='pen')g.hover=p;paint();return;}
  if(drawGesture&&drawGesture.pointer===e.pointerId){suppress(e);const r=drawGesture.target.el.getBoundingClientRect();drawGesture.endX=Math.max(r.left,Math.min(r.right,e.clientX));drawGesture.endY=Math.max(r.top,Math.min(r.bottom,e.clientY));paint();return;}
  hover=hit(e.clientX,e.clientY);
  if(gesture&&e.pointerId===gesture.pointer){
   suppress(e);if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6)gesture.moving=true;
   if(gesture.kind==='crop'){
    if(gesture.moving){const g=gesture;g.result=cropPosition(g.frame,g.natural,g.position,e.clientX-g.x,e.clientY-g.y);draftImage(g,{'object-fit':'cover','object-position':g.result.x+'% '+g.result.y+'%'});hover=null;paint();}return;
   }
   if(gesture.kind==='resize'){
    let dx=gesture.axis==='handleY'?0:e.clientX-gesture.x,dy=gesture.axis==='handleX'?0:e.clientY-gesture.y;
    if(e.shiftKey||gesture.lock){const w=gesture.width,h=gesture.height;let scale=gesture.axis==='handleX'?1+dx/w:gesture.axis==='handleY'?1+dy/h:Math.abs(dx/w)>=Math.abs(dy/h)?1+dx/w:1+dy/h;scale=Math.max(1/Math.min(w,h),Math.min(8192/Math.max(w,h),scale));dx=w*(scale-1);dy=h*(scale-1);}
    gesture.dx=Math.max(1-gesture.width,Math.min(8192-gesture.width,dx));
    gesture.dy=Math.max(1-gesture.height,Math.min(8192-gesture.height,dy));
    if(gesture.image&&gesture.moving)draftImage(gesture,{width:Math.max(1,gesture.width+gesture.dx)+'px',height:Math.max(1,gesture.height+gesture.dy)+'px'});
    paint();return;
   }
   if(config.dragMode==='free'&&gesture.moving){movePreview(gesture,e);paint();return;}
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
  if(handGesture){suppress(e);handGesture=null;paint();return;}
  if(vectorGesture){suppress(e);if(vectorGesture.tool==='pencil')finishVector();return;}
  if(drawGesture){suppress(e);const g=drawGesture;drawGesture=null;const width=Math.round(Math.abs(g.endX-g.x)),height=Math.round(Math.abs(g.endY-g.y));const sized=width>6&&height>6,defaults={frame:[160,120],section:[320,160],rectangle:[160,100],ellipse:[120,120],polygon:[120,120],star:[120,120],line:[160,2],arrow:[160,32],heading:[240,40],paragraph:[240,36]};const size=sized?[width,height]:defaults[g.tool];const drawBox=config.dragMode==='free'&&g.tool!=='image'&&size?drawPlacement(g.target,Math.min(g.x,g.endX),Math.min(g.y,g.endY),...size):undefined;emit({kind:'insert',id:g.target.id,value:g.tool,drawBox,...(sized?{width:Math.min(8192,width),height:Math.min(8192,height)}:{})});paint();return;}
  suppress(e);const g=gesture;gesture=null;if(!g)return;
  restoreMove(g);restoreImageDraft(g);refresh();
  if(mapped.get(g.source.id)!==g.source.el){emit({kind:'unmapped'});paint();return;}
  if(g.kind==='crop'){if(g.moving&&g.result)emit({kind:'image-crop',id:g.source.id,x:g.result.x,y:g.result.y});paint();return;}
  if(g.kind==='resize'){if(g.moving)emit({kind:'resize',id:g.source.id,width:Math.max(1,Math.round(g.width+g.dx)),height:Math.max(1,Math.round(g.height+g.dy))});paint();return;}
  if(g.moving&&config.dragMode==='free'){
   const f=g.free,r=f?.result;
   if(r&&mapped.get(f.parentId)===f.parent&&g.source.el.parentElement===f.parent){
    const x=f.baseX+r.dx,y=f.baseY+r.dy;
    if(Math.abs(r.dx)>.01||Math.abs(r.dy)>.01){const alignment=responsiveAlignment(g,x,y);emit({kind:'move',id:g.source.id,parentId:f.parentId,x:alignment?.axis==='x'?0:x,y:alignment?.axis==='y'?0:y,...(alignment?{alignment}:{})});}
   }else emit({kind:'move-unavailable'});
   paint();return;
  }
  if(g.moving){if(g.drop&&mapped.get(g.drop.id)===g.drop.el&&g.drop.el.parentElement===g.source.el.parentElement)emit({kind:'reorder',id:g.source.id,targetId:g.drop.id,placement:g.drop.placement});else emit({kind:'invalid-drop'});}
  else{config.selected=g.source.id;emit({kind:'select',id:g.source.id,computed:computed(g.source.el)});}
  paint();
 },true);
 window.addEventListener('pointercancel',()=>{handGesture=null;drawGesture=null;vectorGesture=null;cancelMove();if(config?.enabled)paint();},true);
 window.addEventListener('click',e=>{if(config?.enabled&&e.isTrusted&&!(editing&&e.target===host)){if(insideText(e)){e.preventDefault();e.stopImmediatePropagation();}else suppress(e);}},true);
 window.addEventListener('dblclick',e=>{if(!config?.enabled||!e.isTrusted||editing)return;if(config.tool==='pen'&&vectorGesture){suppress(e);finishVector();return;}if(config.tool&&config.tool!=='move')return;suppress(e);refresh();const target=hit(e.clientX,e.clientY);if(target&&descriptor(target.id)?.image){if(descriptor(target.id).image.replaceable)emit({kind:'image-replace',id:target.id});else emit({kind:'image-unavailable'});}else if(target)startText(target,e.clientX,e.clientY);else emit({kind:'text-unavailable'});},true);
 const mime='application/x-studio-component';
 function dragContainer(e){let target=hit(e.clientX,e.clientY);while(target&&!descriptor(target.id)?.canInsert){const parent=descriptor(target.id)?.parentId,el=mapped.get(parent);target=el?{id:parent,el}:null;}return target;}
 window.addEventListener('dragover',e=>{if(!config?.enabled||!e.isTrusted||!Array.from(e.dataTransfer?.types??[]).includes(mime))return;suppress(e);refresh();insertTarget=dragContainer(e);e.dataTransfer.dropEffect=insertTarget?'copy':'none';paint();},true);
 window.addEventListener('dragleave',e=>{if(!config?.enabled||!insertTarget)return;if(e.relatedTarget===null){insertTarget=null;paint();}},true);
 window.addEventListener('drop',e=>{if(!config?.enabled||!e.isTrusted||!Array.from(e.dataTransfer?.types??[]).includes(mime))return;suppress(e);refresh();const target=dragContainer(e),value=e.dataTransfer.getData(mime);insertTarget=null;if(target&&/^(?:[a-z]{1,30}|component:\d+)$/.test(value))emit({kind:'insert',id:target.id,value});else emit({kind:'invalid-drop'});paint();},true);
 window.addEventListener('dragstart',e=>{if(config?.enabled&&e.isTrusted)suppress(e);},true);
 window.addEventListener('keydown',e=>{if(!config?.enabled||editing||!e.isTrusted||e.metaKey||e.ctrlKey||e.altKey)return;if(e.key==='Enter'&&vectorGesture?.tool==='pen'){suppress(e);finishVector();return;}const tools={c:'comment',y:'annotation',p:e.shiftKey?'pencil':'pen',v:'move',h:'hand',k:'scale',f:'frame',r:'rectangle',l:e.shiftKey?'arrow':'line',o:'ellipse',t:'heading',s:e.shiftKey?'section':null,m:e.shiftKey?'measure':null};const tool=e.key==='Escape'?'move':tools[e.key.toLowerCase()];if(tool){suppress(e);handGesture=null;drawGesture=null;vectorGesture=null;cancelMove();hover=null;emit({kind:'tool',tool});paint();}},true);
 window.addEventListener('scroll',()=>{if(config?.enabled){if(gesture?.free||gesture?.kind==='crop'||gesture?.imageDraft)cancelMove();paint();}},true);
 globalThis.__studioDesign={
  motion:previewMotion,
  update(next,paper=false){if(paperMode!==paper)paperEvents=[];paperMode=paper;const nav=paperEvents.splice(0,20);if(!next?.enabled){handGesture=null;drawGesture=null;vectorGesture=null;config=null;events=[];hide();return nav;}
   if(!config||config.version!==next.version){if(editing)finishText(false);stopMotion();handGesture=null;drawGesture=null;vectorGesture=null;cancelMove();config=next;externalSelection=next.selected;events=[];hover=null;}
   else if(externalSelection!==next.selected){externalSelection=next.selected;stopMotion();if(!editing)config.selected=next.selected;}
   refresh();if(editing&&!validDraft(editing))finishText(false);paint();return [...nav,...events.splice(0,20)];
  }
 };
}
function script(config,paper=false){return '('+installDesign.toString()+')('+matchElements.toString()+','+snapPosition.toString()+','+cropPosition.toString()+');globalThis.__studioDesign.update('+JSON.stringify(config)+','+JSON.stringify(paper)+')';}
module.exports={matchElements,snapPosition,cropPosition,script};
