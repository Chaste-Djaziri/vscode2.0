// tests/design-mapping.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {descriptors}=require('../electron/design-mapping.cjs');
test('maps literal host signatures, not custom components or spread props',()=>{
 const r=descriptors('const A=()=> <main className="flex gap-4"><h1>Hello</h1><Widget title="x"/><p {...props}>Unsafe</p><a href="/about">About</a></main>');
 assert.deepEqual(r.nodes.map(n=>n.tag),['main','h1','a']);assert.equal(r.nodes[0].attrs.class,'flex gap-4');assert.equal(r.nodes[1].parentId,r.nodes[0].id);assert.equal(r.nodes[2].attrs.href,'/about');
});
test('unanchored and computed-only hosts are not guessed',()=>{assert.equal(descriptors('const A=()=> <div><p className={x}>{name}</p></div>').nodes.length,0);});

test('maps an imported Next Link alias to the real anchor, not arbitrary Link components',()=>{const r=descriptors('import Route from "next/link"; const A=()=> <main><Route href="/about">About</Route><Link href="/fake">Fake</Link></main>');assert.equal(r.nodes.length,1);assert.equal(r.nodes[0].tag,'a');assert.equal(r.nodes[0].attrs.href,'/about');});

test('snapping aligns centers and edges, clamps the entire element, and can be disabled',()=>{
 const {snapPosition}=require('../electron/design-runtime.cjs');
 const rect={left:20,top:30,width:40,height:20},bounds={left:0,top:0,right:200,bottom:100};
 assert.deepEqual(snapPosition(rect,bounds,[],58,11),{dx:60,dy:10,guideX:100,guideY:50});
 assert.deepEqual(snapPosition(rect,bounds,[],400,-300),{dx:140,dy:-30,guideX:200,guideY:0});
 assert.deepEqual(snapPosition(rect,bounds,[],58,11,-1),{dx:58,dy:11,guideX:null,guideY:null});
 const sibling={left:90,right:130,top:60,bottom:80};
 assert.equal(snapPosition(rect,bounds,[sibling],27,29).guideX,90);
});

test('image crop panning is based on actual cover overflow and stays within the frame',()=>{
 const {cropPosition}=require('../electron/design-runtime.cjs');
 const frame={width:100,height:100},natural={width:400,height:200},position={x:50,y:50};
 assert.deepEqual(cropPosition(frame,natural,position,20,20),{x:30,y:50});
 assert.deepEqual(cropPosition(frame,natural,position,-200,20),{x:100,y:50});
 assert.deepEqual(cropPosition(frame,{width:100,height:400},position,0,90),{x:50,y:20});
});
