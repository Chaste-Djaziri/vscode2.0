// tests/design-mapping.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {descriptors}=require('../electron/design-mapping.cjs');
test('maps literal host signatures, not custom components or spread props',()=>{
 const r=descriptors('const A=()=> <main className="flex gap-4"><h1>Hello</h1><Widget title="x"/><p {...props}>Unsafe</p><a href="/about">About</a></main>');
 assert.deepEqual(r.nodes.map(n=>n.tag),['main','h1','a']);assert.equal(r.nodes[0].attrs.class,'flex gap-4');assert.equal(r.nodes[1].parentId,r.nodes[0].id);assert.equal(r.nodes[2].attrs.href,'/about');
});
test('unanchored and computed-only hosts are not guessed',()=>{assert.equal(descriptors('const A=()=> <div><p className={x}>{name}</p></div>').nodes.length,0);});
