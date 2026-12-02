const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {headerLibrary,sectionLibrary,designLibrary}=require('../electron/component-library.cjs');
const {edit,inspect,isLibraryPreset}=require('../electron/source-engine.cjs');
const {descriptors}=require('../electron/design-mapping.cjs');

const base='export default function App(){return <main><p>Keep this content</p></main>}';
const marker=node=>node.attributes['data-studio-item'];
const name=node=>node.attributes['data-studio-name'];
const find=(source,label)=>inspect(source).nodes.find(node=>name(node)===label);
function apply(source,node,kind,options={}){return edit(source,{revision:inspect(source).revision,id:node.id,kind,...options});}
function insert(source,preset,node=inspect(source).nodes[0]){return apply(source,node,'insert',{value:preset});}
function duplicateMarkers(source){const markers=inspect(source).nodes.map(marker).filter(Boolean);return markers.length!==new Set(markers).size;}

test('all catalog stages load with unique IDs, without oversized data files',()=>{
 const all=[...headerLibrary,...sectionLibrary,...designLibrary];
 assert.equal(all.length,97);
 assert.equal(new Set(all.map(preset=>preset.id)).size,all.length);
 const counts={};
 for(const preset of designLibrary)counts[preset.category]=(counts[preset.category]??0)+1;
 assert.deepEqual(counts,{'Containers & layout tools':12,'Buttons & links':10,Typography:10,'Forms & inputs':11,Cards:10,'Images & media':10});
 const folder=path.join(__dirname,'../src/component-library');
 for(const file of fs.readdirSync(folder).filter(file=>/^\d/.test(file))){
  const size=fs.readFileSync(path.join(folder,file),'utf8').trimEnd().split('\n').length;
  assert.ok(size<1000,file+' should stay focused and below 1000 lines');
 }
});
test('all 63 new presets generate editable JSX and distinct mapped identities',()=>{
 for(const preset of designLibrary){
  assert.ok(isLibraryPreset(preset.id));
  const source=insert(base,preset.id),doc=inspect(source),mapped=descriptors(source).nodes;
  const root=find(source,preset.tree.props['data-studio-name']);assert.ok(root,preset.id);assert.equal(root.tag,preset.tree.tag);
  assert.ok(source.includes('<p>Keep this content</p>'));
  const all=doc.nodes.filter(marker);
  assert.ok(all.length&&!duplicateMarkers(source),preset.id);
  for(const node of all){
   assert.ok(name(node)&&node.canRemove&&node.canCopy,preset.id+' editable '+node.tag);
   assert.ok(mapped.some(candidate=>candidate.id===node.id&&candidate.attrs['data-studio-item']===marker(node)),preset.id+' unmapped '+node.tag);
  }
  assert.ok(!duplicateMarkers(apply(source,root,'duplicate-layer')),preset.id+' duplicate mapping');
  assert.equal(inspect(apply(source,root,'delete-layer')).nodes.length,2);
 }
 assert.throws(()=>insert(base,'nosuchpreset'),/Unknown component/);
});
test('layout children can be restyled and extended without changing directional sections',()=>{
 let source=apply(base,inspect(base).nodes[0],'page-paper',{value:'append',height:900,direction:'right',from:'original',viewportSized:true});
 const paper=inspect(source).nodes.find(node=>String(node.attributes['data-studio-paper']).startsWith('section-'));
 const identity=paper.attributes['data-studio-paper'];
 source=insert(source,'layoutnested',paper);
 const nextPaper=inspect(source).nodes.find(node=>node.attributes['data-studio-paper']===identity);
 assert.equal(find(source,'Nested layout').parentId,nextPaper.id);
 const slot=find(source,'Grid side slot');
 source=insert(source,'primary',slot);source=insert(source,'primary',find(source,'Grid side slot'));
 assert.equal(inspect(source).nodes.filter(node=>node.tag==='button').length,2);
 assert.ok(!duplicateMarkers(source));
 source=apply(source,find(source,'Nested grid'),'style',{key:'gap',value:'24px'});
 assert.equal(find(source,'Nested grid').style.gap,'24px');
 source=apply(source,find(source,'Nested grid'),'responsive-style',{scope:'mobile',tailwind:4,key:'rowGap',value:'8px'});
 assert.equal(find(source,'Nested grid').responsive.mobile.rowGap,'8px');
 source=apply(source,find(source,'Grid side slot'),'style',{key:'gridArea',value:'1 / 1'});
 assert.equal(find(source,'Grid side slot').style.gridArea,'1 / 1');
 source=apply(source,find(source,'Layout footer'),'theme-style',{theme:'dark',tailwind:4,key:'backgroundColor',value:'#111827'});
 assert.equal(find(source,'Layout footer').themes.dark.backgroundColor,'#111827');
});
test('form controls have editable properties, safe native markup and a nesting guard',()=>{
 let source=insert(base,'formcontact');
 const form=find(source,'Contact form'),email=find(source,'Email field input');
 assert.ok(form.canInsert);assert.equal(email.attributes.type,'email');
 assert.equal(find(source,'Topic dropdown').tag,'select');
 assert.match(source,/<input\b/);assert.doesNotMatch(source,/<\/input>/);
 source=apply(source,email,'prop',{key:'placeholder',value:'hello@example.com'});
 source=apply(source,find(source,'Email field input'),'prop',{key:'required',value:'true'});
 assert.equal(find(source,'Email field input').attributes.placeholder,'hello@example.com');
 assert.equal(find(source,'Email field input').attributes.required,true);
 source=apply(source,find(source,'Message textarea'),'prop',{key:'rows',value:'6'});
 assert.equal(find(source,'Message textarea').attributes.rows,6);
 assert.throws(()=>apply(source,find(source,'Message textarea'),'prop',{key:'rows',value:'100000'}),/row count/);
 assert.throws(()=>insert(source,'formsignin',find(source,'Contact details')),/cannot be inserted/);
 source=insert(source,'formcheckbox',find(source,'Contact form'));
 assert.equal(find(source,'Checkbox field control').attributes.type,'checkbox');
});
test('links and real media remain editable; media URLs reject invalid schemes',()=>{
 let source=insert(base,'actionlink');
 source=apply(source,find(source,'Inline link'),'destination',{value:'/guide'});
 assert.equal(find(source,'Inline link').destination.value,'/guide');
 source=insert(source,'mediafigure');
 const photo=find(source,'Editorial image');
 assert.ok(photo.image?.replaceable);
 source=apply(source,photo,'image-alt',{value:'Photo I added'});
 source=apply(source,find(source,'Editorial image'),'image-source',{value:'/images/example.webp'});
 assert.equal(find(source,'Editorial image').attributes.alt,'Photo I added');
 assert.equal(find(source,'Editorial image').attributes.src,'/images/example.webp');
 source=insert(source,'mediavideo');
 assert.equal(find(source,'Video player').attributes.src,undefined);
 assert.throws(()=>apply(source,find(source,'Video player'),'prop',{key:'src',value:'javascript:example'}),/Unsupported destination/);
 source=apply(source,find(source,'Video player'),'prop',{key:'src',value:'/videos/demo.mp4'});
 assert.equal(find(source,'Video player').attributes.src,'/videos/demo.mp4');
 source=apply(source,find(source,'Video player'),'prop',{key:'src',value:''});
 assert.equal(find(source,'Video player').attributes.src,undefined);
});
