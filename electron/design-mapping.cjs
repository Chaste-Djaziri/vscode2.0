// electron/design-mapping.cjs
const {parse}=require('@babel/parser');
const traverse=require('@babel/traverse').default;
const {hash,literalText,isNextLink,isNextImage,imageInfo,textParts,canInsert,canMove,richText}=require('./source-engine.cjs');
function descriptors(source){
 const ast=parse(source,{sourceType:'module',plugins:['jsx','typescript']});
 const nodes=[];
 traverse(ast,{JSXElement(p){
  const n=p.node,o=n.openingElement;
  const nextLink=isNextLink(p),nextImage=isNextImage(p);if(o.name.type!=='JSXIdentifier'||(!nextLink&&!nextImage&&! /^[a-z][a-z0-9-]*$/.test(o.name.name))||['html','body','script','style','head','link','meta','iframe'].includes(o.name.name))return;
  // Do not guess through spread props or dynamic values for identifying attributes.
  if(o.attributes.some(a=>a.type==='JSXSpreadAttribute'))return;
  const attrs={};
  for(const a of o.attributes){
   if(a.type!=='JSXAttribute'||a.name.type!=='JSXIdentifier')continue;
   const name=a.name.name;
   if(!['className','id','title','href','src','alt','name','type','aria-label','data-testid','data-studio-drawn','data-studio-paper','data-studio-item'].includes(name))continue;
   const value=a.value?.type==='StringLiteral'?a.value.value:a.value?.type==='JSXExpressionContainer'&&a.value.expression.type==='StringLiteral'?a.value.expression.value:null;
   if(value!==null&&value.trim())attrs[name==='className'?'class':name]=value;
  }
  const rich=richText(p,source),literal=literalText(n);const text=literal?.value.replace(/\s+/g,' ').trim()??null;
  if(!Object.keys(attrs).length&&!text&&!rich?.text)return;
  nodes.push({id:String(n.start),tag:nextImage?'img':nextLink?'a':o.name.name,image:imageInfo(p),attrs,text:text||null,editableText:literal?.value??null,richText:rich,canInsert:canInsert(n),canMove:canMove(p),textParts:textParts(n),parentId:p.parentPath.isJSXElement()?String(p.parentPath.node.start):null});
 }});
 return {revision:hash(source),nodes:nodes.slice(0,1000)};
}
module.exports={descriptors};
