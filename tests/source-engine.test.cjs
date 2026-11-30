// tests/source-engine.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspect,edit}=require('../electron/source-engine.cjs');
const source='const App = () => <div><h1 style={{color:"red"}}>Hello</h1></div>;';
test('patches text without rewriting unrelated code',()=>{const r=inspect(source);assert.equal(edit(source,{revision:r.revision,id:r.nodes[1].id,kind:'text',value:'World'}),source.replace('Hello','World'));});
test('patches existing literal style',()=>{const r=inspect(source);assert.equal(edit(source,{revision:r.revision,id:r.nodes[1].id,kind:'style',key:'color',value:'blue'}),source.replace('"red"','"blue"'));});
test('rejects stale changes',()=>assert.throws(()=>edit(source,{revision:'old',id:'0',kind:'text',value:'x'}),/changed/));
test('rejects dynamic text',()=>{const s='const A=()=> <p>{name}</p>';const r=inspect(s);assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'text',value:'x'}),/read-only/);});
test('rejects dynamic style',()=>{const s='const A=()=> <p style={theme}>Hi</p>';const r=inspect(s);assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'style',key:'color',value:'red'}),/read-only/);});
test('inserts a style attribute',()=>{const r=inspect(source);assert.match(edit(source,{revision:r.revision,id:r.nodes[0].id,kind:'style',key:'padding',value:'24px'}),/style=\{\{padding: "24px"\}\}/);});
