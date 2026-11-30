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

test('drag reorder preserves JSX and whitespace',()=>{const s='const A=()=> <main>\n  <h1>A</h1>\n  <p>B</p>\n  <button>C</button>\n</main>';const r=inspect(s);assert.equal(edit(s,{revision:r.revision,id:r.nodes[1].id,targetId:r.nodes[3].id,placement:'after',kind:'reorder'}),'const A=()=> <main>\n  <p>B</p>\n  <button>C</button>\n  <h1>A</h1>\n</main>');});
test('drag rejects cross-parent and dynamic sibling boundaries',()=>{const s='const A=()=> <main><h1>A</h1>{items}<p>B</p><div><span>C</span></div></main>';const r=inspect(s);for(const target of [r.nodes[2],r.nodes[4]])assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[1].id,targetId:target.id,placement:'after',kind:'reorder'}),/dynamic|same JSX parent/);});

test('resize applies both dimensions in one source transaction',()=>{const s='const A=()=> <div style={{color:"red"}}>Box</div>';const r=inspect(s);const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'resize',width:320,height:180});assert.deepEqual(inspect(next).nodes[0].style,{color:'red',width:'320px',height:'180px'});assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'resize',width:-1,height:180}),/dimensions/);});

test('text edits safely encode JSX punctuation and remain editable',()=>{const s='const A=()=> <p>Hello</p>';const r=inspect(s);const value='A & B <3 {ok}';const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'text',value});const n=inspect(next);assert.equal(n.nodes[0].text,value);assert.equal(inspect(edit(next,{revision:n.revision,id:n.nodes[0].id,kind:'text',value:'Again'})).nodes[0].text,'Again');});
