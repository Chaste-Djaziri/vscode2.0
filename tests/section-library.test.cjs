// tests/section-library.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sectionLibrary:presets}=require('../electron/component-library.cjs');
const {inspect,edit,isLibraryPreset}=require('../electron/source-engine.cjs');
const {descriptors}=require('../electron/design-mapping.cjs');
const base='export default function App(){return <main className="page"><section className="existing"><h1>Keep this content</h1></section></main>}';
const marker=n=>n.attributes['data-studio-item'];
function apply(source,n,kind,options={}){return edit(source,{revision:inspect(source).revision,id:n.id,kind,...options});}
function insert(source,preset){return apply(source,inspect(source).nodes[0],'insert',{value:preset.id});}
test('all 24 section designs produce independent editable native JSX without modifying existing content',()=>{
 assert.equal(presets.length,24);
 assert.equal(new Set(presets.map(p=>p.category)).size,9);
 assert.equal(new Set(presets.map(p=>p.id)).size,presets.length);
 for(const preset of presets){
  const source=insert(base,preset),d=inspect(source),mapped=descriptors(source).nodes;
  const root=d.nodes.find(n=>n.attributes['data-studio-name']===preset.tree.props['data-studio-name']);
  assert.ok(isLibraryPreset(preset.id));
  assert.equal(root.tag,preset.tree.tag);
  assert.ok(root.canInsert&&root.canCopy&&root.canRemove,preset.id);
  assert.equal(root.style.width,'100%');assert.equal(root.style.maxWidth,'100%');
  assert.ok(source.includes('<section className="existing"><h1>Keep this content</h1></section>'));
  const all=d.nodes.filter(marker);
  assert.ok(all.length>=6,preset.id);
  assert.equal(all.length,new Set(all.map(marker)).size);
  for(const n of all){assert.ok(mapped.some(m=>m.id===n.id&&m.attrs['data-studio-item']===marker(n)),preset.id+' unmapped '+n.tag);assert.ok(n.canRemove&&n.canCopy,preset.id+' locked '+n.tag);}
  for(const n of all.filter(n=>n.tag==='a'))assert.equal(n.destination?.kind,'link');
  assert.ok(all.filter(n=>n.tag==='h2'||n.tag==='h3').every(n=>n.text));
  const duplicate=inspect(apply(source,root,'duplicate-layer'));
  assert.equal(duplicate.nodes.filter(n=>n.tag===root.tag&&n.attributes['data-studio-name']===root.attributes['data-studio-name']).length,2);
  const markers=duplicate.nodes.map(marker).filter(Boolean);
  assert.equal(markers.length,new Set(markers).size);
 }
 assert.throws(()=>insert(base,{id:'sectionunknown'}),/Unknown component/);
});
test('hero text, links, layout and nested children can be edited without duplicating structure',()=>{
 let source=insert(base,presets.find(p=>p.id==='sectionherosplit'));
 const find=m=>inspect(source).nodes.find(n=>marker(n)===m);
 const d=inspect(source),hero=d.nodes.find(n=>n.attributes['data-studio-name']==='Split product hero');
 const heading=d.nodes.find(n=>marker(n)&&n.tag==='h2');
 const actions=d.nodes.find(n=>n.attributes['data-studio-name']==='Hero actions');
 const links=d.nodes.filter(n=>n.parentId===actions.id);
 const [h,a,b,g]=[heading,links[0],links[1],actions].map(marker);
 source=apply(source,find(h),'text',{value:'Make it yours'});assert.equal(find(h).text,'Make it yours');
 source=apply(source,find(a),'destination',{value:'/signup'});assert.equal(find(a).destination.value,'/signup');
 source=apply(source,find(a),'style',{key:'backgroundColor',value:'#334455'});assert.equal(find(a).style.backgroundColor,'#334455');
 source=apply(source,find(a),'move',{parentId:find(g).id,x:8,y:4});assert.equal(find(a).style.left,'8px');
 source=apply(source,find(a),'reorder',{targetId:find(b).id,placement:'after'});assert.ok(Number(find(a).id)>Number(find(b).id));
 source=apply(source,find(g),'insert',{value:'primary'});
 source=apply(source,find(g),'insert',{value:'primary'});
 const children=()=>inspect(source).nodes.filter(n=>n.parentId===find(g).id);
 const buttons=children().filter(n=>n.tag==='button');
 assert.equal(buttons.length,2);assert.notEqual(marker(buttons[0]),marker(buttons[1]));
 source=apply(source,find(b),'delete-layer');assert.equal(find(b),undefined);
 source=apply(source,find(a),'duplicate-layer');assert.equal(children().filter(n=>n.destination?.value==='/signup').length,2);
 const current=find(marker(hero));
 source=apply(source,current,'theme-style',{theme:'dark',tailwind:4,key:'backgroundColor',value:'#101827'});
 assert.equal(find(marker(hero)).themes.dark.backgroundColor,'#101827');
 assert.ok(source.includes('Keep this content'));
});
test('section layouts can be inserted into a managed directional section without changing the scroll path',()=>{
 let source='const App=()=> <main><h1>Home</h1></main>';
 const d=inspect(source);
 source=edit(source,{revision:d.revision,id:d.nodes[0].id,kind:'page-paper',value:'append',height:900,direction:'right',from:'original',viewportSized:true});
 const next=inspect(source),paper=next.nodes.find(n=>String(n.attributes['data-studio-paper']).startsWith('section-'));
 assert.ok(paper);
 const name=paper.attributes['data-studio-paper'];
 source=apply(source,paper,'insert',{value:'sectionpricing'});
 const after=inspect(source),same=after.nodes.find(n=>n.attributes['data-studio-paper']===name);
 assert.ok(same);
 const preset=after.nodes.find(n=>n.attributes['data-studio-name']==='Three-tier pricing');
 assert.equal(preset.parentId,same.id);
 assert.ok(after.nodes.some(n=>n.text==='Home'));
});
