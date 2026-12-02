// src/designer-model.ts
export type DesignerNode={id:string;parentId:string|null;tag:string;line:number;text:string|null;reorderGroup?:string|null;attributes?:Record<string,string|number|boolean>;style?:Record<string,string|number>;responsive?:Record<string,Record<string,string>>;richText?:string|null;label?:string};
const names:Record<string,string>={main:'Main content',div:'Group',section:'Section',article:'Article',header:'Header',footer:'Footer',nav:'Navigation',aside:'Sidebar',p:'Text',span:'Text',strong:'Bold text',em:'Emphasized text',code:'Code text',button:'Button',a:'Link',Link:'Link',img:'Image',Image:'Image',svg:'Vector',rect:'Rectangle',circle:'Circle',ellipse:'Ellipse',line:'Line',polygon:'Polygon',video:'Video',form:'Form',input:'Input',textarea:'Text area',select:'Dropdown',label:'Field label',ul:'List',ol:'Numbered list',li:'List item',hr:'Divider',table:'Table',figure:'Figure',figcaption:'Caption',blockquote:'Quote'};
const clean=(value:unknown)=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
export function designerType(n:DesignerNode){
 if(/^h[1-6]$/.test(n.tag))return 'Heading';
 return names[n.tag]??(/^[A-Z]/.test(n.tag)?'Component':'Element');
}
export function designerLayout(n:DesignerNode,scope?:string){
 const style={...n.style,...(scope?n.responsive?.[scope]:{})};
 const tokens=String(n.attributes?.className??'').split(/\s+/);
 const display=style.display??(tokens.includes('grid')?'grid':tokens.includes('flex')||tokens.includes('inline-flex')?'flex':undefined);
 const direction=style.flexDirection??(tokens.includes('flex-col')?'column':tokens.includes('flex-col-reverse')?'column-reverse':tokens.includes('flex-row-reverse')?'row-reverse':'row');
 if(display==='grid')return 'Grid';
 if(display==='flex'||display==='inline-flex')return String(direction).startsWith('column')?'Vertical stack':'Horizontal stack';
 return 'Group';
}
export function designerName(n:DesignerNode){
 const explicit=clean(n.attributes?.['data-studio-section-name'])||clean(n.attributes?.['data-studio-name'])||clean(n.label);
 if(explicit)return explicit;
 const type=designerType(n),text=clean(n.richText)||clean(n.text),aria=clean(n.attributes?.['aria-label']);
 if(aria)return aria;
 if(type==='Image'){
  const alt=clean(n.attributes?.alt);
  return alt||'Image';
 }
 if(['Heading','Text','Bold text','Emphasized text','Code text','Button','Link','Field label','Caption','Quote'].includes(type)&&text)return text.length>64?text.slice(0,61)+'…':text;
 if(n.attributes?.['data-studio-drawn']&&n.tag==='div'){
  if(n.style?.borderRadius==='50%')return 'Ellipse';
  return 'Shape';
 }
 if(type==='Component')return n.tag.replace(/([a-z0-9])([A-Z])/g,'$1 $2');
 if(n.tag==='div')return designerLayout(n);
 return type;
}
export function designerOutline<T extends DesignerNode>(nodes:T[],pageLabel:string):T[]{
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const marker=(n:DesignerNode)=>String(n.attributes?.['data-studio-paper']??'');
 const hidden=(n:DesignerNode)=>marker(n).startsWith('run-')||marker(n).startsWith('track-')||!!n.attributes?.['data-studio-paper-css']||!!n.attributes?.['data-studio-background']||n.tag==='style'||n.tag==='script';
 let section=1;
 return nodes.filter(n=>!hidden(n)).map(n=>{
  let parentId=n.parentId;
  while(parentId&&byId.has(parentId)&&hidden(byId.get(parentId)!))parentId=byId.get(parentId)!.parentId;
  const name=marker(n);
  const label=name==='page'?'Page':name==='original'?pageLabel:name.startsWith('section-')?'Section '+(++section):name==='space'?'Blank page space':undefined;
  return {...n,parentId,label:clean(n.attributes?.['data-studio-section-name'])||label||n.label};
 });
}
