// electron/source-engine.cjs
const {parse}=require('@babel/parser');
const traverse=require('@babel/traverse').default;
const crypto=require('node:crypto');
const headerLibrary=require('../src/header-library.json');
const headerPresets=new Map(headerLibrary.map(p=>[p.id,p.tree]));
const sectionLibrary=require('../src/section-library.json');
const sectionPresets=new Map(sectionLibrary.map(p=>[p.id,p.tree]));
const designLibrary=require('../src/design-library.json');
const libraryPresets=new Map([...headerPresets,...sectionPresets,...designLibrary.map(p=>[p.id,p.tree])]);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function renderedText(c){
 if(c?.type==='JSXExpressionContainer'&&c.expression.type==='StringLiteral')return c.expression.value;
 if(c?.type!=='JSXText')return null;
 const lines=c.value.split(/\r\n|\n|\r/);let lastNonEmpty=0;
 for(let i=0;i<lines.length;i++)if(/[^ \t]/.test(lines[i]))lastNonEmpty=i;
 return lines.map((line,i)=>{let value=line.replace(/\t/g,' ');if(i!==0)value=value.replace(/^ +/,'');if(i!==lines.length-1)value=value.replace(/ +$/,'');return value?value+(i!==lastNonEmpty?' ':''):'';}).join('');
}
function textParts(n){
 if(!n.children.some(c=>c.type==='JSXElement')||n.children.some(c=>renderedText(c)===null&&(c.type!=='JSXElement'||c.openingElement.name.type!=='JSXIdentifier'||! /^[a-z]/.test(c.openingElement.name.name))))return [];
 return n.children.flatMap((c,index)=>{const value=renderedText(c);return value?.trim()?[{index,value}]:[];});
}
function literalText(n){
 const c=n.children.length===1?n.children[0]:null;
 if(c?.type==='JSXText')return {child:c,value:renderedText(c)};
 if(c?.type==='JSXExpressionContainer'&&c.expression.type==='StringLiteral')return {child:c,value:c.expression.value};
 return null;
}
// Static rich text is a sequence of text runs and source-owned inline wrappers.
const inlineTextTags=new Set(['a','span','strong','b','em','i','u','s','del','ins','code','kbd','samp','mark','small','sub','sup','abbr','cite','q']);
const richStyleKeys=['fontFamily','fontSize','fontWeight','fontStyle','textDecoration','color','backgroundColor'];
function richText(p,source){
 const root=p.node,tag=root.openingElement.name.name;
 if(!/^(h[1-6]|p|div|span|a|button|label|li|blockquote|figcaption|strong|b|em|i|u|code|small|mark|sub|sup)$/.test(tag)||!root.closingElement||root.openingElement.attributes.some(a=>a.type==='JSXSpreadAttribute'))return null;
 const wrappers=[],runs=[];
 function walk(parent,marks){
  for(const q of parent.get('children')){
   const child=q.node,value=renderedText(child);
   if(value!==null){if(value)runs.push({text:value,marks:[...marks]});continue;}
   if(q.isJSXElement()&&child.openingElement.name.name==='br'&&child.openingElement.selfClosing&&!child.openingElement.attributes.length){runs.push({text:'\n',marks:[...marks],break:true});continue;}
   if(!q.isJSXElement()||!child.closingElement||child.openingElement.name.type!=='JSXIdentifier')return false;
   const o=child.openingElement,name=isNextLink(q)?'a':o.name.name;
   if(!inlineTextTags.has(name)||o.attributes.some(a=>a.type!=='JSXAttribute'||a.name.type!=='JSXIdentifier'||/^(on|key$|ref$|id$|dangerouslySetInnerHTML$|contentEditable$)/i.test(a.name.name)||a.value&&a.value.type!=='StringLiteral'&&!(a.value.type==='JSXExpressionContainer'&&(['StringLiteral','NumericLiteral','BooleanLiteral'].includes(a.value.expression.type)||a.name.name==='style'&&a.value.expression.type==='ObjectExpression'&&a.value.expression.properties.every(v=>v.type==='ObjectProperty'&&!v.computed&&v.key.type==='Identifier'&&['StringLiteral','NumericLiteral'].includes(v.value.type))))))return false;
   const id=String(child.start);wrappers.push({id,tag:name,parents:[...marks],open:source.slice(o.start,o.end),close:source.slice(child.closingElement.start,child.closingElement.end)});
   if(!walk(q,[...marks,id]))return false;
  }
  return true;
 }
 if(!walk(p,[])||runs.length>200||wrappers.length>100)return null;
 if(!runs.length&&!(root.children.length===1&&renderedText(root.children[0])===''))return null;
 const text=runs.map(r=>r.text).join('');if(text.length>10000||!text.trim()&&runs.length)return null;
 return {runs,wrappers,text,domText:runs.filter(r=>!r.break).map(r=>r.text).join(''),tag};
}
function validRichRuns(model,runs){
 if(!model||!Array.isArray(runs)||runs.length>500)return false;
 let size=0;const marks=new Map(model.wrappers.map(w=>[w.id,w]));
 return runs.every(r=>{
  if(!r||typeof r.text!=='string'||(size+=r.text.length)>10000||!Array.isArray(r.marks)||r.marks.length>20)return false;
  if(!r.marks.every((id,i)=>marks.has(id)&&JSON.stringify(marks.get(id).parents)===JSON.stringify(r.marks.slice(0,i))))return false;
  if(r.break!==undefined&&(r.break!==true||r.text!=='\n'||r.styles||r.href||r.code))return false;
  if(r.code!==undefined&&r.code!==true)return false;
  if(r.styles!==undefined&&(!r.styles||typeof r.styles!=='object'||Array.isArray(r.styles)||Object.entries(r.styles).some(([k,v])=>!richStyleKeys.includes(k)||typeof v!=='string'||v.length>300)))return false;
  if(r.href!==undefined){if(['a','button','label'].includes(model.tag))return false;try{validDestination(r.href);}catch{return false;}if(r.marks.some(id=>marks.get(id).tag==='a'))return false;}
  return true;
 });
}
function serializeRich(model,runs){
 if(!validRichRuns(model,runs))throw Error('Invalid rich text changes.');
 const wrappers=new Map(model.wrappers.map(w=>[w.id,w]));let out='',active=[];
 for(const run of runs){
  if(!run.text)continue;
  let common=0;while(common<active.length&&common<run.marks.length&&active[common]===run.marks[common])common++;
  for(let i=active.length-1;i>=common;i--)out+=wrappers.get(active[i]).close;
  for(let i=common;i<run.marks.length;i++)out+=wrappers.get(run.marks[i]).open;
  active=[...run.marks];
  let content=run.break?'<br />':'{'+JSON.stringify(run.text)+'}';
  if(run.code)content='<code>'+content+'</code>';
  if(Object.keys(run.styles??{}).length)content='<span style={{'+Object.entries(run.styles).map(([k,v])=>k+': '+JSON.stringify(v)).join(', ')+'}}>'+content+'</span>';
  if(run.href)content='<a href={'+JSON.stringify(run.href)+'}>'+content+'</a>';
  out+=content;
 }
 for(let i=active.length-1;i>=0;i--)out+=wrappers.get(active[i]).close;
 return out||'{""}';
}
function attribute(o,name){return o.attributes.find(a=>a.type==='JSXAttribute'&&a.name.type==='JSXIdentifier'&&a.name.name===name);}
function stringValue(a){if(a?.value?.type==='StringLiteral')return a.value;if(a?.value?.type==='JSXExpressionContainer'&&a.value.expression.type==='StringLiteral')return a.value.expression;return null;}
function imported(p,name,modules,exported){
 const b=p.scope.getBinding(name);const imp=b?.path;
 return !!imp&&(exported==='default'?imp.isImportDefaultSpecifier():imp.isImportSpecifier()&&imp.node.imported.name===exported)&&modules.includes(imp.parentPath.node.source.value);
}
function isNextImage(p){const name=p.node.openingElement.name;return name.type==='JSXIdentifier'&&imported(p,name.name,['next/image'],'default');}
function imageInfo(p){
 const o=p.node.openingElement,next=isNextImage(p);
 if(o.name.name!=='img'&&!next)return null;
 const src=attribute(o,'src'),alt=attribute(o,'alt'),spread=o.attributes.some(a=>a.type==='JSXSpreadAttribute');
 const fill=attribute(o,'fill'),fillValue=fill?.value?.expression;
 return {next,src:stringValue(src)?.value??null,alt:stringValue(alt)?.value??'',replaceable:!spread&&(!src||!!stringValue(src)),altEditable:!spread&&(!alt||!!stringValue(alt)),fill:!!fill&&(!fill.value||fillValue?.value===true),dynamicFill:!!fill&&!!fill.value&&fillValue?.type!=='BooleanLiteral'};
}
function isNextLink(p){const name=p.node.openingElement.name;return name.type==='JSXIdentifier'&&imported(p,name.name,['next/link'],'default');}
function navigationLiteral(p){
 const a=attribute(p.node.openingElement,'onClick'),fn=a?.value?.expression;
 if(fn?.type!=='ArrowFunctionExpression'||fn.params.length||fn.async||fn.body.type!=='CallExpression'||fn.body.arguments.length!==1||fn.body.arguments[0].type!=='StringLiteral')return null;
 const call=fn.body.callee;if(call.type!=='MemberExpression'||call.computed)return null;
 if(call.property.name==='assign'&&call.object.type==='MemberExpression'&&!call.object.computed&&call.object.object.type==='Identifier'&&call.object.object.name==='window'&&!p.scope.getBinding('window')&&call.object.property.name==='location')return fn.body.arguments[0];
 if(call.property.name==='push'&&call.object.type==='Identifier'){
  const b=p.scope.getBinding(call.object.name),init=b?.path?.node?.init;
  if(b?.constant&&b.path.isVariableDeclarator()&&init?.type==='CallExpression'&&init.arguments.length===0&&init.callee.type==='Identifier'&&imported(b.path,init.callee.name,['next/navigation','next/router'],'useRouter'))return fn.body.arguments[0];
 }
 return null;
}
function destination(p){
 const o=p.node.openingElement,tag=o.name.name;
 if(tag!=='a'&&tag!=='button'&&!isNextLink(p))return null;
 if(o.attributes.some(a=>a.type==='JSXSpreadAttribute'))return {kind:'readonly',value:null};
 if(tag==='a'||isNextLink(p)){
  const href=attribute(o,'href'),literal=stringValue(href);
  return href&&!literal?{kind:'readonly',value:null}:{kind:'link',value:literal?.value??''};
 }
 const type=attribute(o,'type'),typeLiteral=stringValue(type);
 if(type&&typeLiteral?.value!=='button'||p.findParent(q=>q.isJSXElement()&&q.node.openingElement.name.name==='form')||attribute(o,'form')||attribute(o,'disabled'))return {kind:'readonly',value:null};
 const nav=navigationLiteral(p);if(nav)return {kind:'button',value:nav.value};
 if(o.attributes.some(a=>a.type!=='JSXAttribute'||a.name.type!=='JSXIdentifier'||!(/^(className|style|id|title|type|tabIndex)$/.test(a.name.name)||/^(aria-|data-)/.test(a.name.name))))return {kind:'readonly',value:null};
 if(!p.node.closingElement)return {kind:'readonly',value:null};
 return {kind:'convert',value:''};
}
function validDestination(value){
 if(typeof value!=='string'||!value.trim()||value.length>4096||value!==value.trim()||/[\x00-\x20\x7f\\]/.test(value))throw Error('Enter a valid URL or relative route without spaces.');
 const scheme=value.match(/^([a-z][a-z0-9+.-]*):/i);
 if(scheme&&!['http','https','mailto','tel'].includes(scheme[1].toLowerCase()))throw Error('Unsupported destination scheme.');
 if(value.startsWith('//'))throw Error('Use an explicit https:// URL.');
 if(scheme&&/^https?$/i.test(scheme[1])){try{const u=new URL(value);if(!/^https?:\/\//i.test(value)||!u.hostname)throw Error();}catch{throw Error('Invalid web URL.');}}
 return value;
}
function linkTarget(p){const d=destination(p),o=p.node.openingElement;if(d?.kind!=='link')return null;const target=attribute(o,'target'),rel=attribute(o,'rel');if(target&&!stringValue(target)||rel&&!stringValue(rel))return null;return stringValue(target)?.value==='_blank';}
function componentReference(p){
 const o=p.node.openingElement,name=o.name.name;if(o.name.type!=='JSXIdentifier'||! /^[A-Z]/.test(name))return null;
 const binding=p.scope.getBinding(name);if(!binding)return null;
 const q=binding.path;if(q.isImportDefaultSpecifier()||q.isImportSpecifier()){const mod=q.parentPath.node.source.value;return {kind:'import',module:mod,exported:q.isImportDefaultSpecifier()?'default':q.node.imported.name??q.node.imported.value,line:q.node.loc.start.line};}
 if(q.isFunctionDeclaration()||q.isVariableDeclarator())return {kind:'local',line:q.node.loc.start.line};return null;
}
function reusableComponent(p){
 const n=p.node,o=n.openingElement,name=o.name.name;
 if(o.name.type!=='JSXIdentifier'||! /^[A-Z]/.test(name)||!o.selfClosing)return false;
 const binding=p.scope.getBinding(name);if(!binding)return false;
 if(binding.path.isImportDefaultSpecifier()||binding.path.isImportSpecifier()){const mod=binding.path.parentPath.node.source.value;if(!mod.startsWith('.')&&!mod.startsWith('@/'))return false;}
 else if(!binding.path.isFunctionDeclaration()&&!binding.path.isVariableDeclarator())return false;
 return o.attributes.every(a=>a.type==='JSXAttribute'&&a.name.type==='JSXIdentifier'&&!/^(on|key$|ref$|id$|dangerouslySetInnerHTML$)/i.test(a.name.name)&&(!a.value||a.value.type==='StringLiteral'||a.value.type==='JSXExpressionContainer'&&['StringLiteral','NumericLiteral','BooleanLiteral'].includes(a.value.expression.type)));
}
const responsiveKeys=['color','backgroundColor','padding','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','fontSize','borderRadius','display','flexDirection','alignItems','alignSelf','justifyContent','width','height','margin','fontWeight','textAlign','position','left','top','opacity','overflow','border','boxShadow','fontFamily','fontStyle','textDecoration','lineHeight','letterSpacing','gridTemplateColumns','minWidth','maxWidth','minHeight','maxHeight','objectFit','objectPosition','aspectRatio','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','backgroundBlendMode','borderColor','borderWidth','borderStyle','borderImageSource','borderImageSlice','borderImageRepeat','borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','filter','backdropFilter','isolation','zIndex'];
// Match common responsive device ranges, not just the preset artboard widths.
const breakpointPrefix={mobile:'[@media(max-width:767.98px)]:',tablet:'[@media(min-width:768px)_and_(max-width:1023.98px)]:',desktop:'[@media(min-width:1024px)]:'};
const legacyBreakpointPrefix={mobile:'[@media(max-width:390px)]:',tablet:'[@media(min-width:391px)_and_(max-width:768px)]:'};
const cssName=k=>k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
function responsiveValues(className){
 const result={mobile:{},tablet:{},desktop:{}};
 for(const token of String(className??'').split(/\s+/))for(const [scope,prefix] of [...Object.entries(legacyBreakpointPrefix),...Object.entries(breakpointPrefix)]){
  if(!token.startsWith(prefix))continue;const match=token.slice(prefix.length).match(/^!?\[([a-z-]+):(.+)\]!?$/);if(!match)continue;
  const key=responsiveKeys.find(k=>cssName(k)===match[1]);if(key)result[scope][key]=match[2].replace(/\\_/g,'\u0001').replace(/_/g,' ').replace(/\u0001/g,'_');
 }
 return result;
}
const themePrefix={light:'[@media(prefers-color-scheme:light)]:[&&]:',dark:'[@media(prefers-color-scheme:dark)]:[&&]:'};
function themeValues(className){
 const result={light:{},dark:{}};
 for(const token of String(className??'').split(/\s+/))for(const [theme,prefix] of Object.entries(themePrefix)){
  if(!token.startsWith(prefix))continue;
  const match=token.slice(prefix.length).match(/^!?\[([a-z-]+):(.+)\]!?$/);
  const key=match&&responsiveKeys.find(k=>cssName(k)===match[1]);
  if(key)result[theme][key]=match[2].replace(/\\_/g,'\u0001').replace(/_/g,' ').replace(/\u0001/g,'_');
 }
 return result;
}
function themeClass(className,key,value,theme,major){
 const prefix=Object.hasOwn(themePrefix,theme)?themePrefix[theme]:null;
 if(!prefix||![3,4].includes(major)||!responsiveKeys.includes(key)||typeof value!=='string'||value.length>2000||/[;{}\[\]<>\r\n\\]/.test(value))throw Error('Unsupported theme style. Theme overrides require Tailwind.');
 const property=cssName(key),tokens=String(className??'').split(/\s+/).filter(Boolean).filter(t=>!t.startsWith(prefix+'['+property+':')&&!t.startsWith(prefix+'!['+property+':'));
 if(value.trim())tokens.push(prefix+(major===3?'!':'')+'['+property+':'+value.trim().replace(/_/g,'\\_').replace(/ +/g,'_')+']'+(major===4?'!':''));
 return tokens.join(' ');
}
function responsiveClass(className,key,value,scope,major){
 const prefix=Object.hasOwn(breakpointPrefix,scope)?breakpointPrefix[scope]:null;if(!prefix||![3,4].includes(major)||!responsiveKeys.includes(key)||typeof value!=='string'||value.length>2000||/[;{}\[\]<>\r\n\\]/.test(value)||!value.trim())throw Error('Unsupported responsive style value.');
 const property=cssName(key),encoded=value.trim().replace(/_/g,'\\_').replace(/ +/g,'_');
 const tokens=String(className??'').split(/\s+/).filter(Boolean).filter(t=>![prefix,legacyBreakpointPrefix[scope]].filter(Boolean).some(p=>t.startsWith(p+'['+property+':')||t.startsWith(p+'!['+property+':')));
 tokens.push(prefix+(major===3?'!':'')+'['+property+':'+encoded+']'+(major===4?'!':''));
 return tokens.join(' ');
}
const {validMotion,cssMotion}=require('./motion.cjs');
function motionInfo(n){try{const id=stringValue(attribute(n.openingElement,'data-studio-motion-id'))?.value,s=JSON.parse(stringValue(attribute(n.openingElement,'data-studio-motion-settings'))?.value??'null');return /^studio-motion-[a-f0-9]+-\d+$/.test(id)&&validMotion(s)?s:null;}catch{return null;}}
function motionContainer(p){return canInsert(p.node)?p.node:p.parentPath?.isJSXElement()&&canInsert(p.parentPath.node)?p.parentPath.node:null;}
function canMotion(p){const n=p.node,o=n.openingElement;return /^[a-z][a-z0-9-]*$/.test(o.name.name)&&!['style','script','path','video','source'].includes(o.name.name)&&!o.attributes.some(a=>a.type==='JSXSpreadAttribute')&&!!motionContainer(p);}
// Directional sections and generated implementation nodes cannot be reordered as ordinary layers.
function protectedLayer(n){
 const o=n.openingElement;
 return ['style','script','source','path','defs'].includes(o.name.name)||['data-studio-paper','data-studio-paper-css','data-studio-background','data-studio-motion-css'].some(k=>!!attribute(o,k));
}
// Clipboard operations deliberately reject runtime expressions and unique DOM
// identifiers rather than cloning stateful behavior or managed scroll metadata.
function staticClipboardValue(n){
 if(!n)return true;
 if(['StringLiteral','NumericLiteral','BooleanLiteral','NullLiteral'].includes(n.type))return true;
 if(n.type==='UnaryExpression'&&['+','-'].includes(n.operator))return n.argument.type==='NumericLiteral';
 if(n.type==='ArrayExpression')return n.elements.every(e=>e&&staticClipboardValue(e));
 if(n.type==='ObjectExpression')return n.properties.every(p=>p.type==='ObjectProperty'&&!p.computed&&['Identifier','StringLiteral','NumericLiteral'].includes(p.key.type)&&staticClipboardValue(p.value));
 return false;
}
// A sole empty returned root may be reset, not removed syntactically.
function resettableRoot(p){
 const n=p.node,o=n.openingElement,parent=p.parentPath;
 return ['div','main','section','article'].includes(o.name.name)&&!protectedLayer(n)&&!attribute(o,'data-studio-motion-id')&&!o.attributes.some(a=>a.type==='JSXSpreadAttribute')&&n.children.every(c=>c.type==='JSXText'&&!c.value.trim())&&(parent.isReturnStatement()&&parent.node.argument===n||parent.isArrowFunctionExpression()&&parent.node.body===n);
}
function removableLayer(p){
 if(!p.parentPath.isJSXElement()||!p.parentPath.node.children.includes(p.node))return false;
 let safe=true;
 const check=n=>{if((n===p.node?protectedLayer(n):protectedLayer(n)&&!['path','defs','source'].includes(n.openingElement.name.name))||['data-studio-motion-id','data-studio-motion-settings','data-studio-motion','data-studio-section-name'].some(k=>attribute(n.openingElement,k)))safe=false;};
 check(p.node);p.traverse({JSXElement(q){check(q.node);}});return safe;
}
function clipboardTags(ast){return new Set(ast.program.body.filter(n=>n.type==='ImportDeclaration'&&['next/image','next/link'].includes(n.source.value)).flatMap(n=>n.specifiers.filter(s=>s.type==='ImportDefaultSpecifier').map(s=>s.local.name)));}
function clipboardTree(n,tags){
 const o=n.openingElement;
 if(o.name.type!=='JSXIdentifier'||(!/^[a-z][a-z0-9-]*$/.test(o.name.name)&&!tags.has(o.name.name))||['iframe','object','embed','script','style','link','meta','html','body'].includes(o.name.name)||['data-studio-paper','data-studio-background','data-studio-motion','data-studio-motion-id','data-studio-motion-settings','id','htmlFor'].some(k=>attribute(o,k)))return false;
 return o.attributes.every(a=>a.type==='JSXAttribute'&&a.name.type==='JSXIdentifier'&&!/^on/i.test(a.name.name)&&!['ref','key','dangerouslySetInnerHTML'].includes(a.name.name)&&(!a.value||a.value.type==='StringLiteral'||a.value.type==='JSXExpressionContainer'&&staticClipboardValue(a.value.expression)))&&n.children.every(c=>c.type==='JSXText'||c.type==='JSXExpressionContainer'&&staticClipboardValue(c.expression)||c.type==='JSXElement'&&clipboardTree(c,tags));
}
function clipboardClone(raw,tags){
 if(typeof raw!=='string'||raw.length>200000)throw Error('Invalid or oversized copied layer.');
 const ast=parse(raw,{sourceType:'module',plugins:['jsx','typescript']}),expr=ast.program.body[0]?.expression;
 if(ast.program.body.length!==1||expr?.type!=='JSXElement'||!clipboardTree(expr,tags))throw Error('Only static, self-contained visual layers can be pasted.');
 const patches=[];
 traverse(ast,{JSXElement(p){
  const o=p.node.openingElement,marker=attribute(o,'data-studio-item'),drawn=attribute(o,'data-studio-drawn');
  const uid=crypto.randomUUID();
  if(drawn)patches.push([drawn.start,drawn.end,'data-studio-drawn="drawn-'+uid+'"']);
  if(marker)patches.push([marker.start,marker.end,'data-studio-item="'+uid+'"']);
  else {const pos=o.end-(o.selfClosing?2:1);patches.push([pos,pos,' data-studio-item="'+uid+'"']);}
 }});
 let next=raw;for(const [start,end,value] of patches.sort((a,b)=>b[0]-a[0]))next=next.slice(0,start)+value+next.slice(end);
 return next;
}
function editClipboard(source,{revision,id,kind,value,placement}){
 if(hash(source)!==revision)throw Error('Source changed; reload before editing.');
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});let patch;const tags=clipboardTags(ast);
 traverse(ast,{JSXElement(p){
  const n=p.node;if(String(n.start)!==id)return;
  if(kind==='delete-layer'){
   if(resettableRoot(p)){
    patch=[n.start,n.end,'<div data-studio-item="'+crypto.randomUUID()+'" style={{ width: "100%", minHeight: "100vh", position: "relative" }}></div>'];
   }else{
    if(!removableLayer(p))throw Error('This layer is part of a protected or dynamic structure.');
    patch=[n.start,n.end,''];
   }
  }else if(kind==='duplicate-layer'){
   if(!removableLayer(p)||!clipboardTree(n,tags))throw Error('This layer cannot be duplicated safely.');
   patch=[n.end,n.end,'\n'+generatedJsx(clipboardClone(source.slice(n.start,n.end),tags),sourceIndent(source,n))];
  }else {
   const clone=clipboardClone(value,tags);
   const paper=stringValue(attribute(n.openingElement,'data-studio-paper'))?.value??'';
   if(placement!==undefined&&!['after','inside'].includes(placement))throw Error('Invalid paste placement.');
   if(placement!=='after'&&canInsert(n)&&paper!=='page'&&!/^(run|track)-/.test(paper)&&!['style','script'].includes(n.openingElement.name.name)){
    const pad=sourceIndent(source,n),pos=n.closingElement.start;patch=[pos,pos,'\n'+generatedJsx(clone,pad+'  ')+'\n'+pad];
   }else if(placement!=='inside'&&removableLayer(p))patch=[n.end,n.end,'\n'+generatedJsx(clone,sourceIndent(source,n))];
   else throw Error('Select an editable container or sibling to paste into.');
  }
  p.stop();
 }});
 if(!patch)throw Error('Layer not found.');
 const next=source.slice(0,patch[0])+patch[2]+source.slice(patch[1]);inspect(next);return next;
}
function reorderGroup(p){
 if(!p.parentPath.isJSXElement()||protectedLayer(p.node))return null;
 const children=p.parentPath.node.children,index=children.indexOf(p.node);
 if(index<0)return null;
 let start=index;
 for(let i=index-1;i>=0;i--){
  const child=children[i];
  if(child.type==='JSXText'&&!child.value.trim())continue;
  if(child.type!=='JSXElement'||protectedLayer(child))break;
  start=i;
 }
 return String(children[start].start);
}
// Static host layers only; stacking never changes position or source order.
function stackable(p){
 const o=p.node.openingElement;
 if(!reorderGroup(p)||(!isNextImage(p)&&!/^[a-z]/.test(o.name.name))||o.attributes.some(a=>a.type==='JSXSpreadAttribute'))return false;
 const a=attribute(o,'style'),cls=attribute(o,'className');
 if(cls&&!stringValue(cls))return false;
 if(!a)return true;
 const obj=a.value?.expression;
 return obj?.type==='ObjectExpression'&&obj.properties.every(prop=>prop.type==='ObjectProperty'&&!prop.computed&&prop.key.type==='Identifier'&&(prop.key.name!=='zIndex'||['NumericLiteral','StringLiteral'].includes(prop.value.type)));
}
function stackOrder(style,attributes,responsive){
 let base=0;
 for(const token of String(attributes.className??'').split(/\s+/)){
  const match=token.match(/^(-?)z-(\d+|\[-?\d+\])$/);
  if(match)base=(match[1]?-1:1)*Number(match[2].replace(/[\[\]]/g,''));
 }
 const numeric=(value,fallback)=>/^-?\d+$/.test(String(value??''))&&Number.isSafeInteger(Number(value))?Number(value):value==='auto'?0:fallback;
 base=numeric(style.zIndex,base);
 return {base,...Object.fromEntries(['desktop','tablet','mobile'].map(scope=>[scope,numeric(responsive[scope]?.zIndex,base)]))};
}
function inspect(source){
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 const nodes=[],copyTags=clipboardTags(ast);
 traverse(ast,{JSXElement(p){
   const n=p.node, o=n.openingElement;
   if(o.name.type!=='JSXIdentifier')return;
   const parent=p.findParent(q=>q.isJSXElement());
   const text=literalText(n),rich=richText(p,source);
   const style=o.attributes.find(a=>a.type==='JSXAttribute'&&a.name.name==='style');
   const staticStyle={};
   if(style?.value?.expression?.type==='ObjectExpression'){
     for(const a of style.value.expression.properties)if(a.type==='ObjectProperty'&&!a.computed&&a.key.type==='Identifier'&&['StringLiteral','NumericLiteral'].includes(a.value.type))staticStyle[a.key.name]=a.value.value;
   }
   const attributes={},dynamicAttributes=[];for(const a of o.attributes){if(a.type!=='JSXAttribute'||a.name.type!=='JSXIdentifier')continue;const v=a.value?.type==='JSXExpressionContainer'?a.value.expression:a.value;if(!a.value)attributes[a.name.name]=true;else if(['StringLiteral','NumericLiteral','BooleanLiteral'].includes(v?.type))attributes[a.name.name]=v.value;else dynamicAttributes.push(a.name.name);}
   nodes.push({canResetRoot:resettableRoot(p),canRemove:resettableRoot(p)||removableLayer(p),canCopy:removableLayer(p)&&clipboardTree(n,copyTags),stackable:stackable(p),stackOrder:stackOrder(staticStyle,attributes,responsiveValues(attributes.className)),reorderGroup:reorderGroup(p),canInsert:canInsert(n),motion:motionInfo(n),canMotion:canMotion(p),backgroundVideo:videoBackground(n),canBackgroundVideo:canInsert(n)&&!o.attributes.some(a=>a.type==='JSXSpreadAttribute'),image:imageInfo(p),responsive:responsiveValues(attributes.className),themes:themeValues(attributes.className),reference:componentReference(p),reusable:reusableComponent(p),attributes,dynamicAttributes,id:String(n.start),parentId:parent?String(parent.node.start):null,tag:o.name.name,line:n.loc.start.line,text:text?.value??null,richText:rich?rich.text:null,style:staticStyle,destination:destination(p),newTab:linkTarget(p),start:n.start,end:n.end});
 }});
 return {revision:hash(source),nodes};
}
// Stack order is front to back; later DOM siblings paint first in a tie.
function stackLayer(source,{revision,id,targetId,placement,scope,tailwind}){
 if(hash(source)!==revision)throw Error('Source changed; reload before editing.');
 if(!['before','after'].includes(placement)||scope&&!['desktop','tablet','mobile'].includes(scope))throw Error('Invalid stacking operation.');
 const doc=inspect(source),layer=doc.nodes.find(n=>n.id===id),target=doc.nodes.find(n=>n.id===targetId);
 if(!layer?.stackable||!target?.stackable||layer.parentId!==target.parentId||layer.reorderGroup!==target.reorderGroup)throw Error('Stack layers within the same editable container.');
 if(id===targetId)return source;
 const group=doc.nodes.filter(n=>n.parentId===layer.parentId&&n.reorderGroup===layer.reorderGroup);
 const z=n=>n.stackOrder[scope??'base'];
 const sorted=(items,override={})=>[...items].sort((a,b)=>(override[b.id]??z(b))-(override[a.id]??z(a))||Number(b.id)-Number(a.id));
 const before=sorted(group),desired=before.filter(n=>n.id!==id),index=desired.findIndex(n=>n.id===targetId)+(placement==='after'?1:0);
 desired.splice(index,0,layer);
 const signature=items=>items.map(n=>n.id).join(',');
 if(signature(before)===signature(desired))return source;
 const upper=desired[index-1],lower=desired[index+1],floor=Math.min(0,...group.map(z));
 let values={};
 const candidates=[z(layer),upper?z(upper):z(target)+1,lower?z(lower):z(target)-1,upper?z(upper)-1:z(target)+1,lower?z(lower)+1:z(target)-1];
 const candidate=candidates.find(v=>Number.isSafeInteger(v)&&v>=floor&&Math.abs(v)<=2147483647&&signature(sorted(group,{[id]:v}))===signature(desired));
 if(candidate!==undefined)values[id]=candidate;
 else {
  if(group.some(n=>!n.stackable))throw Error('Cannot normalize stacking across a read-only layer.');
  // When integer levels collide, preserve every other layer's relative order.
  desired.forEach((n,i)=>{values[n.id]=desired.length-i;});
 }
 let next=source;
 for(const n of [...group].sort((a,b)=>Number(b.id)-Number(a.id))){
  if(values[n.id]===undefined||values[n.id]===z(n))continue;
  next=edit(next,{revision:hash(next),id:n.id,kind:scope?'responsive-style':'style',key:'zIndex',value:String(values[n.id]),scope,tailwind});
 }
 return next;
}
// Reorder only direct JSX siblings separated by whitespace. Never move across
// expressions, fragments, text or component boundaries.
function reorder(source,{revision,id,targetId,placement}){
 if(hash(source)!==revision)throw Error('Source changed; reload before dragging.');
 if(id===targetId)return source;
 if(!['before','after'].includes(placement))throw Error('Invalid drop placement.');
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 let result;
 traverse(ast,{JSXElement(p){
  const n=p.node;if(String(n.start)!==id)return;
  const parent=p.parentPath;if(!parent.isJSXElement())throw Error('Only direct JSX siblings can be reordered.');
  const children=parent.node.children,from=children.indexOf(n),to=children.findIndex(c=>c.type==='JSXElement'&&String(c.start)===targetId);
  if(to<0)throw Error('Drop within the same JSX parent.');
  const between=children.slice(Math.min(from,to),Math.max(from,to)+1);
  if(between.some(c=>c.type!=='JSXElement'&&(c.type!=='JSXText'||c.value.trim())))throw Error('Cannot move across dynamic or mixed content.');
  if(between.some(c=>c.type==='JSXElement'&&protectedLayer(c)))throw Error('Page sections and generated layers have a protected order.');
  const elements=between.filter(c=>c.type==='JSXElement');
  const reordered=elements.filter(c=>c!==n),target=reordered.findIndex(c=>String(c.start)===targetId);
  reordered.splice(target+(placement==='after'?1:0),0,n);
  let replacement='';for(let i=0;i<elements.length;i++){if(i)replacement+=source.slice(elements[i-1].end,elements[i].start);replacement+=source.slice(reordered[i].start,reordered[i].end);}
  result=source.slice(0,elements[0].start)+replacement+source.slice(elements.at(-1).end);p.stop();
 }});
 if(result===undefined)throw Error('Drag source not found.');inspect(result);return result;
}
// Format only IDE-generated markup. Authored JSX and reused components remain verbatim.
function generatedJsx(template,indent=''){
 const root=parse(template,{sourceType:'module',plugins:['jsx','typescript']}).program.body[0]?.expression;
 if(root?.type!=='JSXElement')return indent+template;
 const raw=n=>template.slice(n.start,n.end);
 function render(n,pad){
  const o=n.openingElement,name=raw(o.name),attrPad=pad+'  ';
  const attrs=o.attributes.map(a=>{
   const obj=a.name?.name==='style'&&a.value?.expression;
   if(obj?.type!=='ObjectExpression'||obj.properties.length<2)return raw(a);
   return 'style={{\n'+obj.properties.map(prop=>attrPad+'  '+raw(prop)+',').join('\n')+'\n'+attrPad+'}}';
  });
  const short='<'+name+(attrs.length?' '+attrs.join(' '):'')+(o.selfClosing?' />':'>');
  const multiline=short.includes('\n')||short.length+pad.length>100;
  const opening=multiline?pad+'<'+name+'\n'+attrs.map(a=>attrPad+a).join('\n')+'\n'+pad+(o.selfClosing?'/>':'>'):pad+short;
  if(o.selfClosing)return opening;
  const closing='</'+name+'>',children=n.children;
  if(!children.length)return opening+closing;
  if(children.every(c=>c.type==='JSXElement'||c.type==='JSXText'&&!c.value.trim())&&children.some(c=>c.type==='JSXElement')){
   return opening+'\n'+children.filter(c=>c.type==='JSXElement').map(c=>render(c,attrPad)).join('\n')+'\n'+pad+closing;
  }
  return opening+template.slice(o.end,n.closingElement.start)+closing;
 }
 return render(root,indent);
}
function sourceIndent(source,node){return source.slice(source.lastIndexOf('\n',node.start-1)+1,node.start).match(/^[ \t]*/)?.[0]??'';}
function generatedCss(css){
 // All selectors and values here are produced by renderPaperRuns, not user CSS.
 let level=0,pending='',lines=[];
 for(const token of css.split(/([{};])/)){
  if(token==='{'){lines.push('  '.repeat(level)+pending.trim()+' {');pending='';level++;}
  else if(token===';'){lines.push('  '.repeat(level)+pending.trim()+';');pending='';}
  else if(token==='}'){if(pending.trim())lines.push('  '.repeat(level)+pending.trim());pending='';level--;lines.push('  '.repeat(level)+'}');}
  else pending+=token;
 }
 return lines.join('\n');
}
// The same trusted static tree powers both the visual preview and source insertion.
const voidPresetTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function presetJsx(tree){
 const escapeText=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\{/g,'&#123;').replace(/\}/g,'&#125;');
 const attrs=Object.entries(tree.props??{}).map(([key,value])=>key==='style'?'style={{'+Object.entries(value).map(([k,v])=>k+': '+JSON.stringify(v)).join(', ')+'}}':typeof value==='string'?key+'="'+escapeText(value).replace(/"/g,'&quot;')+'"':key+'={'+JSON.stringify(value)+'}').join(' ');
 const start='<'+tree.tag+(attrs?' '+attrs:'');
 if(voidPresetTags.has(tree.tag))return start+' />';
 const children=typeof tree.children==='string'?escapeText(tree.children):(tree.children??[]).map(presetJsx).join('');
 return start+'>'+children+'</'+tree.tag+'>';
}
function isHeaderPreset(value){return headerPresets.has(value);}
function isLibraryPreset(value){return libraryPresets.has(value);}
const templates={
 'frame':'<div style={{width: "100%", minHeight: "120px", display: "flex", flexDirection: "column", gap: "12px"}}></div>',
 'rectangle':'<div style={{width: "160px", height: "100px", backgroundColor: "#a9bbff", maxWidth: "100%"}}></div>',
 'ellipse':'<div style={{width: "120px", height: "120px", borderRadius: "50%", backgroundColor: "#a9bbff", maxWidth: "100%"}}></div>',
 'line':'<div aria-hidden="true" style={{width: "160px", height: "2px", backgroundColor: "currentColor", maxWidth: "100%"}}></div>',
 'arrow':'<svg aria-hidden="true" width="160" height="32" viewBox="0 0 160 32" style={{maxWidth: "100%"}}><path d="M2 16H156M144 4L156 16L144 28" fill="none" stroke="currentColor" strokeWidth="2"/></svg>',
 'polygon':'<div aria-hidden="true" style={{width: "120px", height: "120px", clipPath: "polygon(50% 0%, 100% 100%, 0% 100%)", backgroundColor: "#a9bbff", maxWidth: "100%"}}></div>',
 'star':'<div aria-hidden="true" style={{width: "120px", height: "120px", clipPath: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 94%, 50% 72%, 21% 94%, 32% 57%, 2% 35%, 39% 35%)", backgroundColor: "#a9bbff", maxWidth: "100%"}}></div>',
 'row':'<div style={{display: "flex", gap: "16px"}}>Row</div>',
 'column':'<div style={{display: "flex", flexDirection: "column", gap: "16px"}}>Column</div>',
 'grid':'<div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px"}}><div>Column 1</div><div>Column 2</div></div>',
 'container':'<div style={{padding: "24px"}}><p>Container</p></div>',
 'heading':'<h2>New heading</h2>','paragraph':'<p>New paragraph</p>',
 'primary':'<button type="button" style={{padding: "10px 18px", backgroundColor: "#253b69", color: "white", borderRadius: "6px"}}>Button</button>',
 'secondary':'<button type="button" style={{padding: "10px 18px", border: "1px solid currentColor", borderRadius: "6px"}}>Button</button>',
 'link':'<a href="#section">Text link</a>',
 'image':'<img alt="Placeholder" width={320} height={180} src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27320%27 height=%27180%27%3E%3Crect width=%27320%27 height=%27180%27 fill=%27%23d4d4d8%27/%3E%3C/svg%3E"/>',
 'input':'<label>Label <input type="text" placeholder="Enter text" /></label>',
 'navigation':'<nav><a href="/">Home</a></nav>',
 'card':'<article style={{padding: "24px", border: "1px solid #ccc", borderRadius: "8px"}}><h3>Card title</h3><p>Card description</p></article>',
 'section':'<section style={{padding: "48px 24px"}}><h2>Section title</h2><p>Section description</p></section>',
 'page-section':'<section style={{width: "100%", maxWidth: "100%", minHeight: "320px", flexShrink: 0, boxSizing: "border-box", padding: "48px 24px"}}><h2>Section title</h2><p>Section description</p></section>'
};
const containers=new Set(['div','main','section','article','header','footer','aside','nav']);
// A managed background is a normal native JSX video, never executable code.
function managedVideo(n){return n.children.find(c=>c.type==='JSXElement'&&c.openingElement.name.type==='JSXIdentifier'&&c.openingElement.name.name==='video'&&stringValue(attribute(c.openingElement,'data-studio-background'))?.value==='video');}
function videoBackground(n){const child=managedVideo(n);return child?stringValue(attribute(child.openingElement,'src'))?.value??null:null;}
function canInsert(n){return containers.has(n.openingElement.name.name)&&!!n.closingElement&&n.children.every(c=>c.type==='JSXElement'||c.type==='JSXText'&&!c.value.trim());}
function canMove(p){
 const o=p.node.openingElement;
 if(!p.parentPath.isJSXElement()||o.name.type!=='JSXIdentifier'||(!isNextImage(p)&&! /^[a-z][a-z0-9-]*$/.test(o.name.name))||o.attributes.some(a=>a.type==='JSXSpreadAttribute'))return false;
 const a=attribute(o,'style');if(!a)return true;
 const obj=a.value?.expression;
 return obj?.type==='ObjectExpression'&&obj.properties.every(prop=>prop.type==='ObjectProperty'&&!prop.computed&&prop.key.type==='Identifier'&&(!['position','left','top','right','bottom','inset','translate'].includes(prop.key.name)||['StringLiteral','NumericLiteral'].includes(prop.value.type)));
}
function validVectorPoints(points){return Array.isArray(points)&&points.length>=2&&points.length<=512&&points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=32768));}
function vectorTemplate(points){
 if(!validVectorPoints(points))throw Error('Invalid vector path.');
 const minX=Math.min(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxX=Math.max(...points.map(p=>p[0])),maxY=Math.max(...points.map(p=>p[1]));
 const width=Math.max(4,Math.ceil(maxX-minX+4)),height=Math.max(4,Math.ceil(maxY-minY+4));
 const d=points.map(([x,y],i)=>(i?'L':'M')+Math.round((x-minX+2)*10)/10+' '+Math.round((y-minY+2)*10)/10).join(' ');
 return '<svg aria-hidden="true" width={'+width+'} height={'+height+'} viewBox="0 0 '+width+' '+height+'" style={{maxWidth: "100%", height: "auto"}}><path d='+JSON.stringify(d)+' fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>';
}
const drawKinds=new Set(['frame','section','rectangle','ellipse','polygon','star','line','arrow','heading','paragraph','pen','pencil']);
function validDrawBox(box){return !!box&&['static','relative','absolute','fixed','sticky'].includes(box.position)&&['x','y','width','height','parentWidth','parentHeight'].every(k=>Number.isFinite(box[k])&&box[k]>=0&&box[k]<=32768)&&box.width>0&&box.height>0&&box.parentWidth>0&&box.parentHeight>0&&box.x+box.width<=box.parentWidth+1&&box.y+box.height<=box.parentHeight+1;}
function drawnOffset(offset,size,parentSize){const ratio=Math.round(offset/parentSize*100000)/1000;return 'clamp(0px, '+ratio+'%, max(0px, calc(100% - '+Math.round(size)+'px)))';}
function placeDrawnTemplate(template,box,uid){
 if(!validDrawBox(box))throw Error('Invalid drawn bounds.');
 const properties='position: "absolute", left: '+JSON.stringify(drawnOffset(box.x,box.width,box.parentWidth))+', top: '+JSON.stringify(drawnOffset(box.y,box.height,box.parentHeight))+', margin: "0", boxSizing: "border-box"';
 // Only generated static templates enter this function. Existing JSX is untouched.
 const open=template.indexOf('>'),style=template.indexOf('style={{');
 if(style>=0&&style<open)template=template.slice(0,style)+template.slice(style).replace('style={{','style={{'+properties+', ');
 else template=template.replace(/^<([a-z][a-z0-9-]*)/,'<$1 style={{'+properties+', maxWidth: "100%"}}');
 return template.replace(/^<([a-z][a-z0-9-]*)/,'<$1 data-studio-drawn="'+uid+'"');
}
// Page-level edits must not insert into an existing hero's flex/grid children.
// A horizontal run is one non-branching sequence of sibling panels.
// The browser's vertical scroll timeline drives the sticky stage, not wheel interception.
function paperRuns(source,root,marker,elements){
 const panels=[];
 function collect(n){
  const name=marker(n);
  if(name==='original'||name?.startsWith('section-')){
   const dir=stringValue(attribute(n.openingElement,'data-studio-direction'))?.value??'down';
   if(!['down','left','right'].includes(dir)||!/^(original|section-[a-z0-9-]+)$/.test(name))throw Error('Invalid managed section.');
   let raw=source.slice(n.start,n.end),normalized=false;
   // Older generated panels used minHeight as their default height. Preserve that
   // default, but allow a saved explicit height (including breakpoint overrides).
   const props=attribute(n.openingElement,'style')?.value?.expression?.properties??[];
   const min=props.find(p=>p.type==='ObjectProperty'&&p.key?.name==='minHeight'&&p.value?.type==='StringLiteral');
   const h=props.find(p=>p.type==='ObjectProperty'&&p.key?.name==='height');
   const responsive=responsiveValues(stringValue(attribute(n.openingElement,'className'))?.value);
   if(min&&min.value.value!=='0px'&&(h||Object.values(responsive).some(v=>v.height!==undefined&&v.minHeight===undefined))){
    const a=h?min.value.start:min.key.start,b=h?min.value.end:min.key.end;
    raw=raw.slice(0,a-n.start)+(h?'"0px"':'height')+raw.slice(b-n.start);normalized=true;
   }
   panels.push({name,dir,raw,normalized});
  }else if(name?.startsWith('run-')||name?.startsWith('track-')){
   if(!n.children.every(c=>c.type==='JSXElement'||c.type==='JSXText'&&!c.value.trim()))throw Error('Managed scroll path contains unsupported content.');
   for(const c of elements(n))collect(c);
  }else if(name!=='space'&&!(n.openingElement.name.name==='style'&&stringValue(attribute(n.openingElement,'data-studio-paper-css'))))throw Error('Managed page has unrecognized children; edit it in Code.');
 }
 for(const n of elements(root))collect(n);
 if(panels[0]?.name!=='original'||new Set(panels.map(p=>p.name)).size!==panels.length||panels.slice(1).some(p=>p.name==='original'))throw Error('Invalid page section sequence.');
 return panels;
}
function renderPaperRuns(panels,indent='  '){
 const groups=[];
 for(const p of panels){if(p.dir==='down'||!groups.length)groups.push([p]);else groups.at(-1).push(p);}
 return groups.map(group=>{
  if(group.length===1)return group[0].fresh?generatedJsx(group[0].raw,indent):indent+group[0].raw;
  const name='run-'+group[0].name,track='track-'+group[0].name,timeline='--studio-'+name,count=group.length-1;
  const r='[data-studio-paper="'+name+'"]',t=r+' > [data-studio-paper="'+track+'"]';
  let css='@supports (animation-timeline: view()) and (overflow: clip) {\n@media (prefers-reduced-motion: no-preference) {\n';
  css+=r+' { position: relative; view-timeline-name: '+timeline+'; view-timeline-axis: block; view-timeline-inset: 0; width: 100%; min-width: 0; height: '+((count+1)*100)+'vh; box-sizing: border-box; }\n';
  css+=t+' { position: sticky; top: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); width: 100%; min-width: 0; height: 100vh; margin: 0; overflow-x: hidden; overflow-y: auto; isolation: isolate; }\n';
  group.forEach((p,i)=>{
   // Translate the managed panel itself using the independent translate property,
   // keeping authored transform and animation on its children intact.
   const sel=t+' > [data-studio-paper="'+p.name+'"]',anim='studio-'+name+'-'+i;
   const enter=i?group[i].dir==='right'?100:-100:0;
   const exit=i<count?group[i+1].dir==='right'?-100:100:0;
   const pct=v=>Number((100*v/count).toFixed(6))+'%';
   const frames=new Map();
   const add=(at,x,visible)=>frames.set(pct(at),'translate: '+x+'% 0; visibility: '+(visible?'visible':'hidden')+';');
   if(i){add(0,enter,false);add(i-1,enter,false);}
   add(i,0,true);
   if(i<count){add(i+1,exit,false);add(count,exit,false);}else add(count,0,true);
   css+=sel+' { grid-area: 1 / 1; align-self: start; justify-self: stretch; width: 100%; min-width: 0; max-width: 100%; margin: 0; box-sizing: border-box; animation-name: '+anim+'; animation-duration: 1ms; animation-timing-function: linear; animation-fill-mode: both; animation-timeline: '+timeline+'; animation-range: contain 0% contain 100%; }\n';
   css+='@keyframes '+anim+' { '+[...frames].map(([at,v])=>at+' { '+v+' }').join(' ')+' }\n';
  });
  css+='}}\n';
  const child=indent+'  ',panelIndent=child+'  ';
  const readableCss=generatedCss(css).split('\n').map(line=>child+'  '+line).join('\n');
  return indent+'<div data-studio-paper="'+name+'">\n'+child+'<style data-studio-paper-css="'+name+'" data-studio-paper-version="5">{'+String.fromCharCode(96)+'\n'+readableCss+'\n'+child+String.fromCharCode(96)+'}</style>\n'+child+'<div data-studio-paper="'+track+'">\n'+group.map(p=>p.fresh?generatedJsx(p.raw,panelIndent):panelIndent+p.raw).join('\n')+'\n'+child+'</div>\n'+indent+'</div>';
 }).join('\n');
}
function sectionName(value){if(typeof value!=='string'||!value.trim()||value.trim().length>80||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a section name of 1–80 characters.');return value.trim();}
function pagePaper(source,{revision,id,value,height,direction='down',from,viewportSized=false,sectionLabel}){
 if(hash(source)!==revision)throw Error('Source changed; reload before extending the page.');
 if(!['down','left','right'].includes(direction)||value!=='append'&&direction!=='down')throw Error('Invalid section direction.');
 if(typeof viewportSized!=='boolean'||viewportSized&&value!=='append')throw Error('Invalid viewport section size.');
 const label=sectionLabel===undefined?'':sectionName(sectionLabel);
 if(label&&value!=='append')throw Error('Names are only supported when adding sections.');
 if(!['append','space','repair'].includes(value)||value!=='repair'&&(!Number.isInteger(height)||height<0||height>8192||value==='append'&&height<120))throw Error('Invalid page extension.');
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 const marker=n=>stringValue(attribute(n.openingElement,'data-studio-paper'))?.value;
 const elements=n=>n.children.filter(c=>c.type==='JSXElement');
 const plain=n=>n.children.every(c=>c.type==='JSXText'&&!c.value.trim());
 const section=(name,h,dir='down',viewport=false)=>'<section data-studio-paper="'+name+'"'+(dir==='down'?'':' data-studio-direction="'+dir+'"')+(name!=='space'&&label?' data-studio-section-name={'+JSON.stringify(label)+'}':'')+' style={{width: "100%", '+(name==='space'?'minHeight':'height')+': "'+(dir==='down'&&!viewport?h+'px':'100vh')+'", backgroundColor: "#ffffff", color: "#171717", flexShrink: 0, boxSizing: "border-box", position: "relative"}}></section>';
 let root;
 traverse(ast,{JSXElement(p){if(String(p.node.start)===id){if(p.findParent(q=>q.isJSXElement()||q.isJSXFragment()))throw Error('Select the page root.');root=p.node;p.stop();}}});
 if(!root||!['main','div','section','article'].includes(root.openingElement.name.name)||!root.closingElement)throw Error('Choose a supported page root.');
 let result;
 if(marker(root)==='page'){
  const children=elements(root),panels=paperRuns(source,root,marker,elements),spaces=children.filter(n=>marker(n)==='space');
  if(spaces.length>1||spaces.length&&children.at(-1)!==spaces[0])throw Error('The managed page structure was changed; edit it in Code.');
  const space=spaces[0];
  if(space&&!plain(space))throw Error('Blank extension contains content; use Code or the Inspector to resize it.');
  const old=space?Number(inspect(source).nodes.find(n=>n.id===String(space.start))?.style.minHeight?.replace?.('px','')):0;
  if(!Number.isFinite(old)||old<0)throw Error('Blank extension height is not a static pixel value.');
  if(value==='repair'&&!panels.some(p=>p.dir!=='down')&&!panels.some(p=>p.normalized))return source;
  if(value==='append'&&from!==undefined&&from!==panels.at(-1).name)throw Error('This section already has a successor. Continue from the final section.');
  const blank=value==='space'?height:value==='repair'?old:direction==='down'?Math.max(0,old-height):old;
  if(value==='append'){
   const name='section-'+hash(source).slice(0,12);
   panels.push({name,dir:direction,raw:section(name,height,direction,viewportSized),fresh:true});
  }
  const pad=sourceIndent(source,root),indent=pad+'  ';
  const insert=[renderPaperRuns(panels,indent),blank?generatedJsx(section('space',blank),indent):''].filter(Boolean).join('\n');
  result=source.slice(0,root.openingElement.end)+'\n'+insert+'\n'+pad+source.slice(root.closingElement.start);
 }else{
  // Recover the old editor's recognizable section template without touching
  // unrelated hand-authored children. Preserve its content verbatim.
  const info=inspect(source),legacy=[];
  const oldParent=root.openingElement.name.name==='main'?root:elements(root).find(n=>n.openingElement.name.name==='main')??root;
  for(const n of elements(oldParent)){
   const v=info.nodes.find(v=>v.id===String(n.start)),s=v?.style??{};
   if(n.openingElement.name.name==='section'&&!marker(n)&&s.width==='100%'&&s.maxWidth==='100%'&&s.flexShrink===0&&s.boxSizing==='border-box'&&s.padding==='48px 24px'&&typeof s.minHeight==='string'&&/^\d+px$/.test(s.minHeight))legacy.push(n);
  }
  if(value==='repair'&&!legacy.length||value==='space'&&height===0&&!legacy.length)return source;
  let previous=source.slice(root.start,root.end);
  for(const n of [...legacy].reverse())previous=previous.slice(0,n.start-root.start)+previous.slice(n.end-root.start);
  const recovered=legacy.map((n,i)=>({name:'section-legacy-'+i,dir:'down',raw:source.slice(n.start,n.end).replace(/^<section\b/,'<section data-studio-paper="section-legacy-'+i+'"')}));
  const originalLabel=stringValue(attribute(root.openingElement,'data-studio-section-name'))?.value;
  const panels=[{name:'original',dir:'down',raw:'<div data-studio-paper="original"'+(originalLabel?' data-studio-section-name={'+JSON.stringify(originalLabel)+'}':'')+' style={{width: "100%", minHeight: "100vh", display: "flex", flexDirection: "column"}}>\n'+previous+'\n</div>'},...recovered];
  if(value==='append'){
   if(from!==undefined&&from!==panels.at(-1).name)throw Error('This section already has a successor. Continue from the final section.');
   const name='section-'+hash(source).slice(0,12);
   panels.push({name,dir:direction,raw:section(name,height,direction,viewportSized),fresh:true});
  }
  const pad=sourceIndent(source,root),indent=pad+'  ';
  const opening=generatedJsx('<div data-studio-paper="page" style={{width: "100%", minWidth: 0, display: "block", flexShrink: 0}}></div>',pad).slice(pad.length,-6);
  const wrapped=opening+'\n'+renderPaperRuns(panels,indent)+(value==='space'&&height?'\n'+generatedJsx(section('space',height),indent):'')+'\n'+pad+'</div>';
  result=source.slice(0,root.start)+wrapped+source.slice(root.end);
 }
 inspect(result);return result;
}
function edit(source,{revision,id,kind,value,key,targetId,placement,width,height,segment,styles,scope,tailwind,parentId,x,y,runs,alignment,points,motion,drawBox,direction,from,viewportSized,sectionLabel,theme}){
 if(kind==='theme-style-group'){
  if(hash(source)!==revision||!styles||typeof styles!=='object'||Array.isArray(styles)||!Object.keys(styles).length||Object.keys(styles).length>32)throw Error('Invalid theme style edit.');
  let next=source;for(const [key,value] of Object.entries(styles))next=edit(next,{revision:hash(next),id,kind:'theme-style',key,value,theme,tailwind});return next;
 }
 if(['delete-layer','duplicate-layer','paste-layer'].includes(kind))return editClipboard(source,{revision,id,kind,value,placement});
 if(kind==='page-paper')return pagePaper(source,{revision,id,value,height,direction,from,viewportSized,sectionLabel});
 if((kind==='style'||kind==='responsive-style')&&key==='height'){
  const d=inspect(source),n=d.nodes.find(n=>n.id===id),name=String(n?.attributes?.['data-studio-paper']??'');
  if(d.revision===revision&&(name==='original'||name.startsWith('section-'))){
   const min=scope?n?.responsive?.[scope]?.minHeight??n?.style.minHeight:n?.style.minHeight;
   if(min!==undefined&&min!==0&&min!=='0px'&&min!=='0'){
    const next=edit(source,{revision,id,kind,key:'minHeight',value:'0px',scope,tailwind});
    return edit(next,{revision:hash(next),id,kind,key,value,scope,tailwind});
   }
  }
 }
 if(kind==='insert'&&drawBox){
  if(hash(source)!==revision||!drawKinds.has(value)||!validDrawBox(drawBox))throw Error('Invalid source-backed drawing.');
  if(drawBox.position==='static'){
   const next=edit(source,{revision,id,kind:'style',key:'position',value:'relative'});
   return edit(next,{revision:hash(next),id,kind,value,styles,points,drawBox:{...drawBox,position:'relative'}});
  }
 }

 if(kind==='motion'){
  if(hash(source)!==revision||scope)throw Error('Motion edits are shared across viewports.');
  if(motion!==null&&!validMotion(motion))throw Error('Invalid motion settings.');
  const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});let target,container;
  traverse(ast,{JSXElement(p){if(String(p.node.start)===id){if(!canMotion(p))throw Error('Choose a static rendered element in a supported container.');target=p.node;container=motionContainer(p);p.stop();}}});
  if(!target||!container)throw Error('Motion target not found.');
  const o=target.openingElement,existingId=attribute(o,'data-studio-motion-id'),existingSettings=attribute(o,'data-studio-motion-settings');
  const current=motionInfo(target),name=current?stringValue(existingId).value:'studio-motion-'+hash(source).slice(0,12)+'-'+id;
  if((existingId||existingSettings)&&!current)throw Error('Existing motion attributes are not managed by the editor.');
  const existing=container.children.filter(c=>c.type==='JSXElement'&&c.openingElement.name.name==='style'&&stringValue(attribute(c.openingElement,'data-studio-motion'))?.value===name);
  if(current&&existing.length!==1)throw Error('Managed motion stylesheet was moved or changed; edit it in Code.');
  if(!current&&motion===null)return source;
  const patches=[];
  if(current){patches.push([existingId.start,existingId.end,motion===null?'':'data-studio-motion-id='+JSON.stringify(name)],[existingSettings.start,existingSettings.end,motion===null?'':'data-studio-motion-settings={'+JSON.stringify(JSON.stringify(motion))+'}']);}
  else {const pos=o.end-(o.selfClosing?2:1);patches.push([pos,pos,' data-studio-motion-id='+JSON.stringify(name)+' data-studio-motion-settings={'+JSON.stringify(JSON.stringify(motion))+'}']);}
  const style=motion===null?'':'<style data-studio-motion='+JSON.stringify(name)+'>{'+JSON.stringify(cssMotion(name,motion))+'}</style>';
  if(current)patches.push([existing[0].start,existing[0].end,style]);else patches.push([container.closingElement.start,container.closingElement.start,'\n'+style+'\n']);
  let next=source;for(const [start,end,replacement] of patches.sort((a,b)=>b[0]-a[0]))next=next.slice(0,start)+replacement+next.slice(end);
  inspect(next);return next;
 }
 if(kind==='background-video'){
  if(hash(source)!==revision||scope)throw Error('Video backgrounds are shared across devices.');
  if(typeof value!=='string'||value&&!/^\/videos\/[a-zA-Z0-9_-]+\.(?:mp4|webm)$/.test(value))throw Error('Choose a local project video.');
  const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});let target;
  traverse(ast,{JSXElement(p){if(String(p.node.start)===id){target=p.node;p.stop();}}});
  if(!target||!canInsert(target)||target.openingElement.attributes.some(a=>a.type==='JSXSpreadAttribute'))throw Error('Video fills require a static JSX container.');
  const existing=managedVideo(target);
  if(!value){if(!existing)return source;return source.slice(0,existing.start)+source.slice(existing.end);}
  if(existing){const src=stringValue(attribute(existing.openingElement,'src'));if(!src)throw Error('Dynamic video source is read-only.');const next=source.slice(0,src.start)+JSON.stringify(value)+source.slice(src.end);inspect(next);return next;}
  if(!['static','relative','absolute','fixed','sticky'].includes(key))throw Error('Select the rendered container before adding a video.');
  const video='<video data-studio-background="video" src='+JSON.stringify(value)+' autoPlay muted loop playsInline aria-hidden="true" tabIndex={-1} style={{position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",borderRadius:"inherit",zIndex:-1,pointerEvents:"none"}} />';
  const pos=target.openingElement.end;
  const next=source.slice(0,pos)+'\n'+video+'\n'+source.slice(pos);
  return edit(next,{revision:hash(next),id,kind:'style-group',styles:{position:key==='static'?'relative':key,isolation:'isolate'}});
 }
 if(kind==='reset-device-position'){
  if(hash(source)!==revision||!Object.hasOwn(breakpointPrefix,scope)||![3,4].includes(tailwind))throw Error('Choose a supported device breakpoint.');
  // Work backwards: source offsets of earlier JSX nodes remain stable. Only
  // explicit, static relative offsets qualify; do not touch authored layout.
  const candidates=inspect(source).nodes.filter(n=>(id==='all'||n.id===id)&&n.style.position==='relative'&&['left','top'].some(k=>Object.hasOwn(n.style,k))).reverse();
  let next=source;
  for(const n of candidates){const styles={left:'0px',top:'0px'};next=edit(next,{revision:hash(next),id:n.id,kind:'style-group',scope,tailwind,styles});}
  return next;
 }
 if(kind==='move'){
  if(hash(source)!==revision)throw Error('Source changed; reload before moving.');
  if(typeof parentId!=='string'||![x,y].every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=32768))throw Error('Invalid container-relative movement.');
  const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});let allowed=false,drawn=false;
  traverse(ast,{JSXElement(p){if(String(p.node.start)!==id)return;allowed=canMove(p)&&String(p.parentPath.node.start)===parentId;drawn=!!stringValue(attribute(p.node.openingElement,'data-studio-drawn'))?.value;p.stop();}});
  if(!allowed)throw Error('Free movement requires a direct JSX child with editable positioning styles.');
  const px=v=>String(Math.round(v*100)/100)+'px';
  const styles={position:drawn?'absolute':'relative',left:px(x),top:px(y)};
  if(alignment!==undefined){
   if(!alignment||!['x','y'].includes(alignment.axis)||!['flex-start','center','flex-end'].includes(alignment.value)||(alignment.axis==='x'?x:y)!==0)throw Error('Invalid parent alignment.');
   let staticAlignment=true;traverse(ast,{JSXElement(p){if(String(p.node.start)!==id)return;const prop=attribute(p.node.openingElement,'style')?.value?.expression?.properties?.find(v=>v.key?.name==='alignSelf');if(prop&&!['StringLiteral','NumericLiteral'].includes(prop.value?.type))staticAlignment=false;p.stop();}});
   if(!staticAlignment)throw Error('Dynamic alignment is read-only.');
   styles.alignSelf=alignment.value;
  }
  return edit(source,{revision,id,kind:'style-group',scope,tailwind,styles});
 }
 if(kind==='rich-text'&&styles&&Object.keys(styles).length){
  if(typeof styles!=='object'||Array.isArray(styles)||Object.entries(styles).some(([k,v])=>![...richStyleKeys,'textAlign'].includes(k)||typeof v!=='string'||v.length>300))throw Error('Invalid text block styles.');
  const next=edit(source,{revision,id,kind:'rich-text',runs});return edit(next,{revision:hash(next),id,kind:'style-group',scope,tailwind,styles});
 }
 if(kind==='style-group'){
  if(hash(source)!==revision||!styles||typeof styles!=='object'||Array.isArray(styles)||!Object.keys(styles).length||Object.keys(styles).length>16||Object.entries(styles).some(([k,v])=>!responsiveKeys.includes(k)||typeof v!=='string'||v.length>2000))throw Error('Invalid grouped style edit.');
  let next=source;for(const [key,value] of Object.entries(styles))next=edit(next,{revision:hash(next),id,kind:scope?'responsive-style':'style',key,value,scope,tailwind});return next;
 }
 if(kind==='formatted-text'){
  const allowed=['fontFamily','fontSize','fontWeight','fontStyle','textDecoration','textAlign','color'];
  if(!styles||typeof styles!=='object'||Array.isArray(styles)||Object.entries(styles).some(([k,v])=>!allowed.includes(k)||typeof v!=='string'||v.length>300))throw Error('Unsupported text formatting.');
  let next=edit(source,{revision,id,kind:segment===undefined?'text':'text-segment',value,segment});
  for(const [key,value] of Object.entries(styles))next=edit(next,{revision:hash(next),id,kind:scope?'responsive-style':'style',key,value,scope,tailwind});return next;
 }
 if(kind==='stack')return stackLayer(source,{revision,id,targetId,placement,scope,tailwind});
 if(kind==='reorder')return reorder(source,{revision,id,targetId,placement});
 if(kind==='resize'){
  if(![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=8192))throw Error('Invalid resize dimensions.');
  return edit(source,{revision,id,kind:'style-group',scope,tailwind,styles:{width:width+'px',height:height+'px',...(scope?{maxWidth:'100%'}:{})}});
 }
 if(hash(source)!==revision)throw Error('Source changed; reload before editing.');
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 let patch;
 traverse(ast,{JSXElement(p){
   const n=p.node;if(String(n.start)!==id)return;
   if(kind==='image-source'||kind==='image-alt'){
     const info=imageInfo(p),o=n.openingElement,key=kind==='image-source'?'src':'alt';
     if(!info||!(key==='src'?info.replaceable:info.altEditable)||typeof value!=='string'||value.length>4096)throw Error('Image property requires an editable literal.');
     if(key==='src'){validDestination(value);if(!/^(https?:\/\/|\/(?!\/))/i.test(value))throw Error('Use an HTTP image URL or a project public path.');}
     const a=attribute(o,key),replacement=key+'={'+JSON.stringify(value)+'}';
     if(a)patch=[a.start,a.end,replacement];else{const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' '+replacement];}
   } else if(kind==='rich-text'){
     const model=richText(p,source);if(!model)throw Error('Dynamic or unsupported rich text is read-only.');
     patch=[n.openingElement.end,n.closingElement.start,serializeRich(model,runs)];
   } else if(kind==='insert-media'){
     if(!canInsert(n))throw Error('Select a static container for media.');
     if(typeof value!=='string'||!/^\/(?:images\/[a-zA-Z0-9_-]+\.(?:png|jpg|gif|webp|avif)|videos\/[a-zA-Z0-9_-]+\.(?:mp4|webm))$/.test(value))throw Error('Invalid local media asset.');
     const mediaWidth=styles?.width??'320px';
     if(!/^\d{1,4}px$/.test(mediaWidth)||parseInt(mediaWidth)<1||parseInt(mediaWidth)>8192)throw Error('Invalid media width.');
     const mediaStyle='style={{display: "block", width: '+JSON.stringify(mediaWidth)+', maxWidth: "100%", height: "auto"}}';
     const template=value.startsWith('/images/')?'<img src='+JSON.stringify(value)+' alt="" '+mediaStyle+' />':'<video src='+JSON.stringify(value)+' controls playsInline preload="metadata" '+mediaStyle+' />';
     const pos=n.closingElement.start;patch=[pos,pos,'\n'+template+'\n'];
   } else if(kind==='insert'){
     if(!canInsert(n))throw Error('Select a static container without mixed or dynamic content.');
     const preset=isLibraryPreset(value);
     let template=preset?clipboardClone(presetJsx(libraryPresets.get(value)),new Set()):['pen','pencil'].includes(value)?vectorTemplate(points):Object.hasOwn(templates,value)?templates[value]:null;
     if(!template&&typeof value==='string'&&/^component:\d+$/.test(value)){
      const from=value.slice(10);let candidate;
      traverse(ast,{JSXElement(q){if(String(q.node.start)===from){candidate=q;q.stop();}}});
      if(!candidate||!reusableComponent(candidate))throw Error('Component is not a reusable static instance.');
      const name=candidate.node.openingElement.name.name;
      if(p.scope.getBinding(name)!==candidate.scope.getBinding(name))throw Error('Component is not accessible in this scope.');
      template=source.slice(candidate.node.start,candidate.node.end);
     }
     if(!template)throw Error('Unknown component template.');
     // New children of a library preset need unique mapping too, even if they look identical.
     const insidePreset=(q)=>q.isJSXElement()&&!!attribute(q.node.openingElement,'data-studio-name')&&!!attribute(q.node.openingElement,'data-studio-item');
     if(!preset&&!drawBox&&Object.hasOwn(templates,value)&&(insidePreset(p)||p.findParent(insidePreset)))template=clipboardClone(template,new Set());
     if(styles&&['frame','section','rectangle','ellipse','polygon','star'].includes(value)){const w=String(styles.width),h=String(styles.height);if(!/^\d{1,4}px$/.test(w)||!/^\d{1,4}px$/.test(h)||parseInt(w)<1||parseInt(h)<1||parseInt(w)>8192||parseInt(h)>8192)throw Error('Invalid drawn dimensions.');template=template.replace(/(?:width|height|minHeight|maxWidth): "[^"]*",?\s*/g,'').replace('style={{','style={{width: '+JSON.stringify(w)+', height: '+JSON.stringify(h)+', maxWidth: "100%", ');}
     if(drawBox)template=placeDrawnTemplate(template,drawBox,'drawn-'+hash(source).slice(0,12)+'-'+id);
     if(value==='page-section'&&styles){const h=String(styles.height);if(!/^\d{1,4}px$/.test(h)||parseInt(h)<120||parseInt(h)>8192)throw Error('Invalid section height.');template=template.replace('minHeight: "320px"','minHeight: '+JSON.stringify(h));}
     const pos=n.closingElement.start,pad=sourceIndent(source,n);patch=[pos,pos,'\n'+(preset||Object.hasOwn(templates,value)||['pen','pencil'].includes(value)?generatedJsx(template,pad+'  '):pad+'  '+template)+'\n'+pad];
   } else if(kind==='text'){
     if(typeof value!=='string'||value.length>10000)throw Error('Invalid text edit.');
     const literal=literalText(n);
     if(!literal)throw Error('Dynamic or mixed text is read-only.');
     const {child}=literal;
     const plain=child.type==='JSXText'&&value.length>0&&value.trim()===value&&!/[<>{}&\r\n\t]/.test(value)&&!/ {2,}/.test(value);
     patch=[child.start,child.end,plain?value:'{'+JSON.stringify(value)+'}'];
   } else if(kind==='text-segment'){
     if(typeof value!=='string'||value.length>10000||!Number.isInteger(segment))throw Error('Invalid text segment edit.');
     const part=textParts(n).find(p=>p.index===segment);
     if(!part)throw Error('Mixed text segment is not editable.');
     const child=n.children[segment],leading=part.value.match(/^\s*/)[0],trailing=part.value.match(/\s*$/)[0];
     patch=[child.start,child.end,'{'+JSON.stringify(leading+value.trim()+trailing)+'}'];
   } else if(kind==='responsive-style'||kind==='theme-style'){
     const o=n.openingElement;
     if((!isNextImage(p)&&!/^[a-z]/.test(o.name.name))||o.attributes.some(a=>a.type==='JSXSpreadAttribute'))throw Error('Responsive edits require a host JSX element without spread props.');
     const a=attribute(o,'className'),literal=stringValue(a);
     if(a&&!literal)throw Error('Responsive edits require a literal className.');
     const classes=kind==='theme-style'?themeClass(literal?.value??'',key,value,theme,tailwind):responsiveClass(literal?.value??'',key,value,scope,tailwind),replacement='className={'+JSON.stringify(classes)+'}';
     if(a)patch=[a.start,a.end,replacement];else{const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' '+replacement];}
   } else if(kind==='section-name'){
     const o=n.openingElement,marker=stringValue(attribute(o,'data-studio-paper'))?.value;
     const first=!marker&&!p.findParent(q=>q.isJSXElement()||q.isJSXFragment())&&['main','div','section','article'].includes(o.name.name);
     if(!(marker==='original'||marker?.startsWith('section-')||first)||o.attributes.some(a=>a.type==='JSXSpreadAttribute'))throw Error('Select a page section.');
     const label=sectionName(value),existing=attribute(o,'data-studio-section-name'),replacement='data-studio-section-name={'+JSON.stringify(label)+'}';
     if(existing&&!stringValue(existing))throw Error('Dynamic section names are read-only.');
     if(existing)patch=[existing.start,existing.end,replacement];else{const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' '+replacement];}
   } else if(kind==='prop'){
     const o=n.openingElement,tag=o.name.name,custom=/^[A-Z]/.test(tag),a=attribute(o,key);
     if(typeof key!=='string'||! /^[a-zA-Z][\w-]*$/.test(key)||/^on/i.test(key)||['key','ref','href','target','rel','style','dangerouslySetInnerHTML','children'].includes(key)||(!custom&&!['className','id','title','aria-label','disabled'].includes(key))||o.attributes.some(a=>a.type==='JSXSpreadAttribute'))throw Error('Unsupported or dynamic JSX property.');
     if(typeof value!=='string'||value.length>10000)throw Error('Invalid JSX property value.');
     const old=a?.value?.type==='JSXExpressionContainer'?a.value.expression:a?.value;
     if(a&&a.value&&!['StringLiteral','NumericLiteral','BooleanLiteral'].includes(old?.type))throw Error('Dynamic JSX property is read-only.');
     if(!a&&key!=='disabled')throw Error('Only existing literal properties can be edited.');
     let literal;
     if(key==='disabled'||a&&!a.value||old?.type==='BooleanLiteral'){if(!['true','false'].includes(value))throw Error('Enter true or false.');literal='{'+value+'}';}
     else if(old?.type==='NumericLiteral'){if(!value.trim()||!Number.isFinite(Number(value)))throw Error('Enter a number.');literal='{'+String(Number(value))+'}';}
     else literal='{'+JSON.stringify(value)+'}';
     const replacement=key+'='+literal;
     if(a)patch=[a.start,a.end,replacement];else{const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' '+replacement];}
   } else if(kind==='link-target'){
     if(!['true','false'].includes(value)||linkTarget(p)===null)throw Error('Dynamic or unsupported link target.');
     const o=n.openingElement,existing=attribute(o,'target'),rel=attribute(o,'rel');
     let opening=source.slice(o.start,o.end);
     const changes=[];
     if(existing)changes.push([existing.start-o.start,existing.end-o.start,'target='+JSON.stringify(value==='true'?'_blank':'_self')]);
     let added=existing?'':' target='+JSON.stringify(value==='true'?'_blank':'_self');
     if(value==='true'){const tokens=new Set((stringValue(rel)?.value??'').split(/\s+/).filter(Boolean));tokens.delete('opener');tokens.add('noopener');const next='rel='+JSON.stringify([...tokens].join(' '));if(rel)changes.push([rel.start-o.start,rel.end-o.start,next]);else added+=' '+next;}
     for(const [a,b,v] of changes.sort((a,b)=>b[0]-a[0]))opening=opening.slice(0,a)+v+opening.slice(b);
     const pos=opening.length-(o.selfClosing?2:1);opening=opening.slice(0,pos)+added+opening.slice(pos);patch=[o.start,o.end,opening];
   } else if(kind==='destination'){
     const url=validDestination(value),d=destination(p),o=n.openingElement;
     if(!d||d.kind==='readonly')throw Error('Dynamic or unsupported navigation is read-only.');
     if(d.kind==='link'){
      const a=attribute(o,'href'),literal=stringValue(a);
      if(a){patch=[a.value.start,a.value.end,'{'+JSON.stringify(url)+'}'];}
      else {const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' href={'+JSON.stringify(url)+'}'];}
     }else if(d.kind==='button'){
      const literal=navigationLiteral(p);patch=[literal.start,literal.end,JSON.stringify(url)];
     }else throw Error('Use the explicit Convert to link action for a plain button.');
   } else if(kind==='convert-link'){
     const url=validDestination(value),d=destination(p),o=n.openingElement;
     if(d?.kind!=='convert')throw Error('Only plain non-form buttons without handlers can be converted.');
     const type=attribute(o,'type');
     let opening=source.slice(o.start,o.end);
     if(type)opening=opening.slice(0,type.start-o.start)+opening.slice(type.end-o.start);
     opening=opening.replace(/^<button\b/,'<a');
     opening=opening.slice(0,-1)+' href={'+JSON.stringify(url)+'}>';
     patch=[n.start,n.end,opening+source.slice(o.end,n.closingElement.start)+source.slice(n.closingElement.start,n.closingElement.end).replace(/^<\/button\b/,'</a')];
   } else if(kind==='style'){
     if(!['color','backgroundColor','padding','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','fontSize','borderRadius','display','flexDirection','alignItems','alignSelf','justifyContent','width','height','margin','fontWeight','textAlign','position','left','top','opacity','overflow','border','boxShadow','fontFamily','fontStyle','textDecoration','lineHeight','letterSpacing','gridTemplateColumns','minWidth','maxWidth','minHeight','maxHeight','objectFit','objectPosition','aspectRatio','backgroundImage','backgroundSize','backgroundPosition','backgroundRepeat','backgroundBlendMode','borderColor','borderWidth','borderStyle','borderImageSource','borderImageSlice','borderImageRepeat','borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','filter','backdropFilter','isolation','zIndex'].includes(key)||typeof value!=='string')throw Error('Unsupported style edit.');
     if(n.openingElement.name.type!=='JSXIdentifier'||(!isNextImage(p)&&!/^[a-z]/.test(n.openingElement.name.name)))throw Error('Custom component styles require an adapter.');
     const o=n.openingElement;
     if(o.attributes.some(a=>a.type==='JSXSpreadAttribute'))throw Error('Spread attributes require manual editing.');
     const a=o.attributes.find(a=>a.type==='JSXAttribute'&&a.name.name==='style');
     const literal=JSON.stringify(value);
     if(!a){const pos=o.end-(o.selfClosing?2:1);patch=[pos,pos,' style={{'+key+': '+literal+'}}'];}
     else {
       const e=a.value?.expression;
       if(e?.type!=='ObjectExpression'||e.properties.some(x=>x.type!=='ObjectProperty'||x.computed||x.key.type!=='Identifier'))throw Error('Dynamic style is read-only.');
       const prop=e.properties.find(x=>x.key.name===key);
       if(prop){if(!['StringLiteral','NumericLiteral'].includes(prop.value.type))throw Error('Dynamic style value is read-only.');patch=[prop.value.start,prop.value.end,literal];}
       else {const pos=e.end-1;const tail=source.slice(e.properties.at(-1)?.end??e.start+1,pos);if(/\/\/|\/\*/.test(tail))throw Error('Commented style tail requires manual editing.');patch=[pos,pos,(e.properties.length&&!tail.includes(',')?', ':' ')+key+': '+literal];}
     }
   } else throw Error('Unsupported operation.');
   p.stop();
 }});
 if(!patch)throw Error('JSX node not found.');
 const updated=source.slice(0,patch[0])+patch[2]+source.slice(patch[1]);
 inspect(updated);return updated;
}
module.exports={isLibraryPreset,isHeaderPreset,validDrawBox,validVectorPoints,inspect,edit,hash,reorder,literalText,isNextLink,isNextImage,imageInfo,textParts,canInsert,canMove,richText,validRichRuns,serializeRich,responsiveClass,responsiveValues};
