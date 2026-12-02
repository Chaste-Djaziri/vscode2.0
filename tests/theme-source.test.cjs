// tests/theme-source.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspect,edit}=require('../electron/source-engine.cjs');
const {descriptors}=require('../electron/design-mapping.cjs');
test('resetting the final empty root retains a mapped blank page insertion surface',()=>{
 const source='import Image from "next/image";\nexport default function Home(){return (<div className={"flex bg-zinc-50 dark:bg-black"} style={{backgroundColor:"red",backgroundImage:"radial-gradient(circle,#fff 1px,transparent 1px)"}}>\n\n</div>);}';
 const d=inspect(source),root=d.nodes[0];
 assert.equal(root.canResetRoot,true);assert.equal(root.canRemove,true);assert.equal(root.canCopy,false);
 const reset=edit(source,{revision:d.revision,id:root.id,kind:'delete-layer'}),next=inspect(reset);
 assert.equal(next.nodes.length,1);assert.equal(next.nodes[0].canInsert,true);
 assert.equal(next.nodes[0].style.minHeight,'100vh');
 assert.equal(next.nodes[0].style.backgroundColor,undefined);
 assert.equal(next.nodes[0].attributes.className,undefined);
 assert.equal(descriptors(reset).nodes.length,1);
 const inserted=edit(reset,{revision:next.revision,id:next.nodes[0].id,kind:'insert',value:'headerclassic'});
 assert.equal(inspect(inserted).nodes.filter(n=>n.tag==='header').length,1);
 const managed='const App=()=> <div data-studio-paper="original"></div>',m=inspect(managed);
 assert.equal(m.nodes[0].canResetRoot,false);assert.throws(()=>edit(managed,{revision:m.revision,id:m.nodes[0].id,kind:'delete-layer'}));
});
test('theme overrides compile independently and leave responsive styles and shared structure intact',async()=>{
 let source='const App=()=> <main className="flex dark:bg-black" style={{backgroundColor:"#fff"}}><p>Content</p></main>';
 function change(operation){const d=inspect(source);source=edit(source,{revision:d.revision,id:d.nodes[0].id,tailwind:4,...operation});return inspect(source).nodes[0];}
 change({kind:'responsive-style',scope:'desktop',key:'backgroundColor',value:'#eeeeee'});
 change({kind:'theme-style-group',theme:'light',styles:{color:'#172033',backgroundColor:'#ffffff'}});
 let node=change({kind:'theme-style-group',theme:'dark',styles:{backgroundColor:'#101827',color:'#ffffff'}});
 assert.equal(node.themes.light.backgroundColor,'#ffffff');assert.equal(node.themes.dark.backgroundColor,'#101827');
 assert.equal(node.responsive.desktop.backgroundColor,'#eeeeee');assert.equal(node.style.backgroundColor,'#fff');
 assert.ok(source.includes('<p>Content</p>'));
 const compiler=await require('tailwindcss').compile('@tailwind utilities;');
 const css=compiler.build(node.attributes.className.split(/\s+/));
 assert.match(css,/prefers-color-scheme:\s*light/);assert.match(css,/prefers-color-scheme:\s*dark/);
 assert.match(css,/background-color: #101827 !important/);assert.match(css,/background-color: #ffffff !important/);
 assert.match(css,/!\.\\\[/);
 node=change({kind:'theme-style',theme:'dark',key:'backgroundColor',value:'#223344'});
 assert.equal(node.themes.dark.backgroundColor,'#223344');assert.equal(node.themes.light.backgroundColor,'#ffffff');
 node=change({kind:'theme-style-group',theme:'dark',styles:{backgroundColor:'',color:''}});
 assert.deepEqual(node.themes.dark,{});assert.equal(node.themes.light.color,'#172033');
 change({kind:'insert',value:'primary'});assert.equal(inspect(source).nodes.filter(n=>n.tag==='button').length,1);
 assert.throws(()=>change({kind:'theme-style',theme:'unknown',key:'color',value:'red'}));
});
