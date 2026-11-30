// electron/source-engine.cjs
const {parse}=require('@babel/parser');
const traverse=require('@babel/traverse').default;
const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function literalText(n){
 const c=n.children.length===1?n.children[0]:null;
 if(c?.type==='JSXText')return {child:c,value:c.value.replace(/\s+/g,' ').trim()};
 if(c?.type==='JSXExpressionContainer'&&c.expression.type==='StringLiteral')return {child:c,value:c.expression.value};
 return null;
}
function inspect(source){
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 const nodes=[];
 traverse(ast,{JSXElement(p){
   const n=p.node, o=n.openingElement;
   if(o.name.type!=='JSXIdentifier')return;
   const parent=p.findParent(q=>q.isJSXElement());
   const text=literalText(n);
   const style=o.attributes.find(a=>a.type==='JSXAttribute'&&a.name.name==='style');
   const staticStyle={};
   if(style?.value?.expression?.type==='ObjectExpression'){
     for(const a of style.value.expression.properties)if(a.type==='ObjectProperty'&&!a.computed&&a.key.type==='Identifier'&&['StringLiteral','NumericLiteral'].includes(a.value.type))staticStyle[a.key.name]=a.value.value;
   }
   nodes.push({id:String(n.start),parentId:parent?String(parent.node.start):null,tag:o.name.name,line:n.loc.start.line,text:text?.value??null,style:staticStyle,start:n.start,end:n.end});
 }});
 return {revision:hash(source),nodes};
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
  const elements=between.filter(c=>c.type==='JSXElement');
  const reordered=elements.filter(c=>c!==n),target=reordered.findIndex(c=>String(c.start)===targetId);
  reordered.splice(target+(placement==='after'?1:0),0,n);
  let replacement='';for(let i=0;i<elements.length;i++){if(i)replacement+=source.slice(elements[i-1].end,elements[i].start);replacement+=source.slice(reordered[i].start,reordered[i].end);}
  result=source.slice(0,elements[0].start)+replacement+source.slice(elements.at(-1).end);p.stop();
 }});
 if(result===undefined)throw Error('Drag source not found.');inspect(result);return result;
}
function edit(source,{revision,id,kind,value,key,targetId,placement,width,height}){
 if(kind==='reorder')return reorder(source,{revision,id,targetId,placement});
 if(kind==='resize'){
  if(![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=8192))throw Error('Invalid resize dimensions.');
  const intermediate=edit(source,{revision,id,kind:'style',key:'width',value:width+'px'});
  return edit(intermediate,{revision:hash(intermediate),id,kind:'style',key:'height',value:height+'px'});
 }
 if(hash(source)!==revision)throw Error('Source changed; reload before editing.');
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 let patch;
 traverse(ast,{JSXElement(p){
   const n=p.node;if(String(n.start)!==id)return;
   if(kind==='text'){
     if(typeof value!=='string'||value.length>10000)throw Error('Invalid text edit.');
     const literal=literalText(n);
     if(!literal)throw Error('Dynamic or mixed text is read-only.');
     const {child}=literal;
     const plain=child.type==='JSXText'&&value.length>0&&value.trim()===value&&!/[<>{}&\r\n\t]/.test(value)&&!/ {2,}/.test(value);
     patch=[child.start,child.end,plain?value:'{'+JSON.stringify(value)+'}'];
   } else if(kind==='style'){
     if(!['color','backgroundColor','padding','gap','fontSize','borderRadius','display','flexDirection','alignItems','justifyContent','width','height','margin','fontWeight','textAlign'].includes(key)||typeof value!=='string')throw Error('Unsupported style edit.');
     if(n.openingElement.name.type!=='JSXIdentifier'||!/^[a-z]/.test(n.openingElement.name.name))throw Error('Custom component styles require an adapter.');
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
module.exports={inspect,edit,hash,reorder,literalText};
