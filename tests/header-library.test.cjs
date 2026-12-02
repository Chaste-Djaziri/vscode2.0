// tests/header-library.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {headerLibrary:presets}=require('../electron/component-library.cjs');
const {inspect,edit,isHeaderPreset}=require('../electron/source-engine.cjs');
const {descriptors}=require('../electron/design-mapping.cjs');
const base='const App=()=> <main className="page"><section className="existing"><h1>Keep this content</h1></section></main>';
function apply(source,n,kind,options={}){return edit(source,{revision:inspect(source).revision,id:n.id,kind,...options});}
function inserted(source,preset){return apply(source,inspect(source).nodes[0],'insert',{value:preset.id});}
test('all ten header presets generate native, named, independently mapped JSX',()=>{
 assert.equal(presets.length,10);
 assert.equal(new Set(presets.map(p=>p.id)).size,presets.length);
 for(const preset of presets){
  const source=inserted(base,preset),d=inspect(source),header=d.nodes.find(n=>n.tag==='header');
  assert.ok(isHeaderPreset(preset.id));assert.ok(header.canInsert&&header.canRemove&&header.canCopy,preset.id);
  assert.equal(header.attributes['data-studio-name'],preset.tree.props['data-studio-name']);
  assert.equal(header.style.width,'100%');assert.equal(header.style.maxWidth,'100%');
  assert.ok(source.includes('<section className="existing"><h1>Keep this content</h1></section>'));
  const all=d.nodes.filter(n=>n.attributes['data-studio-item']);
  const mapped=descriptors(source).nodes;
  assert.ok(all.length>=6,preset.id);
  assert.equal(all.length,new Set(all.map(n=>n.attributes['data-studio-item'])).size);
  for(const n of all)assert.ok(mapped.some(m=>m.id===n.id&&m.attrs['data-studio-item']===n.attributes['data-studio-item']),preset.id+' unmapped '+n.tag);
  assert.ok(d.nodes.filter(n=>n.tag==='nav').every(n=>n.canInsert));
  assert.ok(all.filter(n=>n.tag==='a').every(n=>n.text&&n.destination?.kind==='link'&&n.canCopy&&n.canRemove&&n.stackable));
 }
 assert.throws(()=>inserted(base,{id:'headerunknown'}),/Unknown component/);
});
test('header elements can move, reorder, change styles and links, gain or lose children, and duplicate independently',()=>{
 let source=inserted(base,presets.find(p=>p.id==='headerclassic'));
 const find=marker=>inspect(source).nodes.find(n=>n.attributes['data-studio-item']===marker);
 let d=inspect(source),nav=d.nodes.find(n=>n.tag==='nav'),links=d.nodes.filter(n=>n.parentId===nav.id),a=links[0].attributes['data-studio-item'],b=links[1].attributes['data-studio-item'],navMarker=nav.attributes['data-studio-item'];
 source=apply(source,find(a),'text',{value:'Start here'});assert.equal(find(a).text,'Start here');
 source=apply(source,find(a),'destination',{value:'/welcome'});assert.equal(find(a).destination.value,'/welcome');
 source=apply(source,find(a),'style',{key:'color',value:'#ff0000'});assert.equal(find(a).style.color,'#ff0000');
 source=apply(source,find(a),'move',{parentId:find(navMarker).id,x:8,y:4});assert.equal(find(a).style.left,'8px');
 source=apply(source,find(a),'reorder',{targetId:find(b).id,placement:'after'});assert.ok(Number(find(a).id)>Number(find(b).id));
 source=apply(source,find(navMarker),'insert',{value:'link'});
 source=apply(source,find(navMarker),'insert',{value:'link'});
 const children=()=>inspect(source).nodes.filter(n=>n.parentId===find(navMarker).id);
 const added=children().filter(n=>n.text==='Text link');assert.equal(added.length,2);
 assert.notEqual(added[0].attributes['data-studio-item'],added[1].attributes['data-studio-item']);
 source=apply(source,find(b),'delete-layer');assert.equal(find(b),undefined);
 source=apply(source,find(a),'duplicate-layer');assert.equal(children().filter(n=>n.text==='Start here').length,2);
 const header=inspect(source).nodes.find(n=>n.tag==='header');source=apply(source,header,'duplicate-layer');
 d=inspect(source);assert.equal(d.nodes.filter(n=>n.tag==='header').length,2);
 const markers=d.nodes.map(n=>n.attributes['data-studio-item']).filter(Boolean);assert.equal(markers.length,new Set(markers).size);
 assert.ok(source.includes('Keep this content'));
});
