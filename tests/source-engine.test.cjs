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

test('updates anchor and imported Next Link destinations without replacing children',()=>{const s='import Route from "next/link"; const A=()=> <main><a href="/old"><span>Go</span></a><Route href={"/old"}>Next</Route></main>';let r=inspect(s);assert.equal(r.nodes[2].tag,'span');for(const tag of ['a','Route']){const node=r.nodes.find(n=>n.tag===tag);assert.equal(node.destination.kind,'link');const next=edit(s,{revision:r.revision,id:node.id,kind:'destination',value:'/new?x=1&y=2'});assert.equal(inspect(next).nodes.find(n=>n.tag===tag).destination.value,'/new?x=1&y=2');assert.ok(next.includes('<span>Go</span>'));}assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[1].id,kind:'destination',value:'javascript:alert(1)'}),/scheme/);});
test('updates simple button navigation but preserves unrelated handlers',()=>{const s='import {useRouter} from "next/navigation"; function A(){const r=useRouter();return <button onClick={()=>r.push("/old")}>Go</button>}';const a=inspect(s);assert.equal(a.nodes[0].destination.kind,'button');assert.ok(edit(s,{revision:a.revision,id:a.nodes[0].id,kind:'destination',value:'/new'}).includes('r.push("/new")'));const b='const A=()=> <button onClick={()=>submit()}>Save</button>';assert.equal(inspect(b).nodes[0].destination.kind,'readonly');});
test('plain buttons convert explicitly to links; form and dynamic navigation are protected',()=>{const s='const A=()=> <button className="btn" type="button">Go</button>';const r=inspect(s);assert.equal(r.nodes[0].destination.kind,'convert');const out=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'convert-link',value:'/about'});assert.equal(inspect(out).nodes[0].tag,'a');assert.ok(!out.includes('type="button"'));assert.ok(out.includes('className="btn"'));for(const x of ['const A=()=> <form><button>Go</button></form>','const A=()=> <button type="submit">Go</button>','const A=()=> <a href={url}>Go</a>'])assert.equal(inspect(x).nodes.at(-1).destination.kind,'readonly');});

test('edits a literal portion of mixed JSX without flattening inline elements',()=>{const s='const A=()=> <h1 className="title">Edit the <code>page.tsx</code> file.</h1>';const r=inspect(s);const out=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'text-segment',segment:0,value:'Change the'});assert.ok(out.includes('{"Change the "}<code>page.tsx</code> file.'));const dynamic='const A=()=> <h1>Hi {name}<code>x</code></h1>';const d=inspect(dynamic);assert.throws(()=>edit(dynamic,{revision:d.revision,id:d.nodes[0].id,kind:'text-segment',segment:0,value:'Bye'}),/not editable/);});

test('expanded inspector styles persist without overwriting unrelated styles',()=>{let source='const A=()=> <div style={{color:"red"}}>Box</div>';for(const [key,value] of Object.entries({position:'relative',opacity:'0.5',overflow:'hidden',gridTemplateColumns:'1fr 1fr',lineHeight:'1.5',boxShadow:'0 2px 8px #000',maxWidth:'720px'})){const r=inspect(source);source=edit(source,{revision:r.revision,id:r.nodes[0].id,kind:'style',key,value});assert.equal(inspect(source).nodes[0].style[key],value);}assert.equal(inspect(source).nodes[0].style.color,'red');});

test('link target edits preserve rel tokens and prevent opener access',()=>{const s='const A=()=> <a href="/about" rel="nofollow opener">Go</a>';let r=inspect(s);assert.equal(r.nodes[0].newTab,false);const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'link-target',value:'true'});assert.match(next,/target="_blank"/);assert.match(next,/rel="nofollow noopener"/);r=inspect(next);assert.equal(r.nodes[0].newTab,true);assert.match(edit(next,{revision:r.revision,id:r.nodes[0].id,kind:'link-target',value:'false'}),/target="_self"/);});

test('insert templates into static containers without changing existing children',()=>{const s='const A=()=> <main><p>Keep</p></main>';const r=inspect(s);const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'insert',value:'primary'});assert.match(next,/<p>Keep<\/p>/);assert.equal(inspect(next).nodes.at(-1).tag,'button');assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'insert',value:'__proto__'}));assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[1].id,kind:'insert',value:'primary'}));});

test('canvas formatted text is saved as one source transaction',()=>{const s='const A=()=> <h1>Hello</h1>';const r=inspect(s);const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'formatted-text',value:'New title',styles:{fontWeight:'700',fontStyle:'italic',textDecoration:'underline'}});const n=inspect(next).nodes[0];assert.equal(n.text,'New title');assert.equal(n.style.fontWeight,'700');assert.equal(n.style.fontStyle,'italic');assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'formatted-text',value:'x',styles:{position:'fixed'}}));});

test('literal component props can be edited without evaluating arbitrary expressions',()=>{const s='const A=()=> <Button variant="primary" size={2} disabled onClick={submit} title={dynamic}/>';const r=inspect(s);assert.equal(r.nodes[0].attributes.variant,'primary');assert.equal(r.nodes[0].attributes.disabled,true);assert.ok(r.nodes[0].dynamicAttributes.includes('title'));const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'prop',key:'variant',value:'secondary'});assert.equal(inspect(next).nodes[0].attributes.variant,'secondary');for(const key of ['onClick','title','ref'])assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'prop',key,value:'x'}));});

test('reuse a static local component invocation in the same lexical scope',()=>{const s='import Card from "./Card"; const A=()=> <main><Card variant="small"/><Card title={dynamic}/></main>';const r=inspect(s);assert.equal(r.nodes[1].reusable,true);assert.equal(r.nodes[2].reusable,false);const next=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'insert',value:'component:'+r.nodes[1].id});assert.equal(inspect(next).nodes.filter(n=>n.tag==='Card').length,3);assert.throws(()=>edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'insert',value:'component:'+r.nodes[2].id}));});

test('Tailwind responsive edits preserve base classes and replace only their own breakpoint override',()=>{let s='const A=()=> <div className="flex p-4" style={{width:"100%"}}>Hello</div>';let r=inspect(s);s=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'responsive-style',key:'width',value:'240px',scope:'mobile',tailwind:4});r=inspect(s);assert.equal(r.nodes[0].responsive.mobile.width,'240px');assert.match(r.nodes[0].attributes.className,/^flex p-4 /);assert.equal(r.nodes[0].style.width,'100%');s=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'responsive-style',key:'width',value:'100%',scope:'mobile',tailwind:4});r=inspect(s);assert.equal(r.nodes[0].responsive.mobile.width,'100%');assert.equal(r.nodes[0].attributes.className.split(/\s+/).filter(t=>t.includes('[width:')).length,1);s=edit(s,{revision:r.revision,id:r.nodes[0].id,kind:'responsive-style',key:'gap',value:'12px',scope:'tablet',tailwind:3});r=inspect(s);assert.equal(r.nodes[0].responsive.tablet.gap,'12px');assert.match(r.nodes[0].attributes.className,/:!\[gap:12px\]/);});

test('grouped alignment and per-edge padding changes are atomic',()=>{const source='const A=()=> <div style={{display:"flex"}}>Hello</div>';const r=inspect(source);const next=edit(source,{revision:r.revision,id:r.nodes[0].id,kind:'style-group',styles:{alignItems:'center',justifyContent:'flex-end',paddingTop:'12px'}});const n=inspect(next).nodes[0];assert.equal(n.style.display,'flex');assert.equal(n.style.alignItems,'center');assert.equal(n.style.justifyContent,'flex-end');assert.equal(n.style.paddingTop,'12px');assert.throws(()=>edit(source,{revision:r.revision,id:r.nodes[0].id,kind:'style-group',styles:{alignItems:'center',unknown:'bad'}}));});

test('free movement uses bounded numeric relative offsets and leaves parent and siblings untouched',()=>{
 const source='const A=()=> <main className="container"><p style={{color:"red"}}>Move me</p><p>Keep me</p></main>';
 const r=inspect(source),id=r.nodes[1].id,parentId=r.nodes[0].id;
 const next=edit(source,{revision:r.revision,id,parentId,kind:'move',x:32.25,y:-18});
 const n=inspect(next).nodes[1];assert.equal(n.style.position,'relative');assert.equal(n.style.left,'32.25px');assert.equal(n.style.top,'-18px');assert.equal(n.style.color,'red');assert.match(next,/<main className="container">/);assert.match(next,/<p>Keep me<\/p>/);
 for(const options of [{parentId:r.nodes[2].id,x:0,y:0},{parentId,x:Infinity,y:0},{parentId,x:0,y:50000}])assert.throws(()=>edit(source,{revision:r.revision,id,kind:'move',...options}));
 const dynamic='const A=()=> <main><p style={{left:offset}}>Move</p></main>',d=inspect(dynamic);assert.throws(()=>edit(dynamic,{revision:d.revision,id:d.nodes[1].id,parentId:d.nodes[0].id,kind:'move',x:1,y:2}));
});

test('rich text rewrites one block, retains inline JSX, and isolates selected formatting',()=>{
 const s='const A=()=> <h1 className="title">Edit the <code>page.tsx</code> and <a href="/docs">docs</a>.</h1>';
 const {descriptors}=require('../electron/design-mapping.cjs'),d=descriptors(s),n=d.nodes[0],model=n.richText;
 assert.equal(model.text,'Edit the page.tsx and docs.');
 const runs=model.runs.map(r=>r.text==='page.tsx'?{...r,styles:{color:'red'}}:r);
 const changed=edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs});
 assert.match(changed,/<code><span style=\{\{color: "red"\}\}>/);assert.match(changed,/<a href="\/docs">/);
 const plain=edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs:[{text:'A new heading',marks:[]}]});
 assert.match(plain,/<h1 className="title">\{"A new heading"\}<\/h1>/);assert.doesNotMatch(plain,/<code>|<a /);
 const linked=edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs:[{text:'Read ',marks:[]},{text:'more',marks:[],href:'/more'}]});
 assert.match(linked,/<a href=\{"\/more"\}>/);
 assert.throws(()=>edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs:[{text:'bad',marks:[],href:'javascript:alert(1)'}]}));
 assert.equal(descriptors('const A=()=> <p className="p">Hello {name}</p>').nodes[0].richText,null);
});

test('rich text supports explicit line breaks, inline code conversion, and empty anchored blocks',()=>{
 const {descriptors}=require('../electron/design-mapping.cjs');
 const s='const A=()=> <h1 className="title">First<br />Second</h1>',d=descriptors(s),n=d.nodes[0];
 assert.equal(n.richText.text,'First\nSecond');assert.equal(n.richText.domText,'FirstSecond');
 const next=edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs:n.richText.runs.map(r=>r.text==='Second'?{...r,code:true}:r)});
 assert.match(next,/<br \/><code>\{"Second"\}<\/code>/);
 const empty=edit(s,{revision:d.revision,id:n.id,kind:'rich-text',runs:[]});
 assert.equal(descriptors(empty).nodes[0].richText.text,'');
});

test('native and imported Next images support literal source, alt, crop and movement edits',()=>{
 const {descriptors}=require('../electron/design-mapping.cjs');
 const s='import Picture from "next/image";const A=()=> <main className="frame"><Picture src="/old.png" alt="Old" width={200} height={100}/><img src="/x.png" /></main>';
 const d=descriptors(s),n=d.nodes[1];assert.equal(n.tag,'img');assert.equal(n.image.next,true);assert.equal(n.canMove,true);
 let next=edit(s,{revision:d.revision,id:n.id,kind:'image-source',value:'/images/new.png'});let r=inspect(next);assert.equal(r.nodes[1].image.src,'/images/new.png');
 next=edit(next,{revision:r.revision,id:n.id,kind:'style-group',styles:{objectFit:'cover',objectPosition:'25% 80%',width:'150px',height:'150px'}});r=inspect(next);
 assert.equal(r.nodes[1].style.objectFit,'cover');assert.equal(r.nodes[1].style.objectPosition,'25% 80%');assert.equal(r.nodes[1].attributes.width,200);
 next=edit(next,{revision:r.revision,id:n.id,kind:'image-alt',value:'New image'});assert.equal(inspect(next).nodes[1].image.alt,'New image');
 assert.throws(()=>edit(s,{revision:d.revision,id:n.id,kind:'image-source',value:'javascript:alert(1)'}));
 const dynamic='const A=()=> <img src={url} alt="image"/>';const a=inspect(dynamic);assert.throws(()=>edit(dynamic,{revision:a.revision,id:a.nodes[0].id,kind:'image-source',value:'/test.png'}));
});

test('device-scoped moves and resizes preserve other viewport layouts',()=>{
 let s='const A=()=> <main><img src="/logo.svg" style={{width:"100px",height:"40px"}}/><p>Text</p></main>';
 let d=inspect(s),id=d.nodes[1].id;
 s=edit(s,{revision:d.revision,id,parentId:d.nodes[0].id,kind:'move',scope:'desktop',tailwind:4,x:240,y:32});d=inspect(s);
 assert.equal(d.nodes[1].style.left,undefined);assert.equal(d.nodes[1].responsive.desktop.left,'240px');assert.match(d.nodes[1].attributes.className,/\[@media\(min-width:1024px\)\]:\[left:240px\]!/);
 s=edit(s,{revision:d.revision,id,kind:'resize',scope:'mobile',tailwind:4,width:180,height:72});d=inspect(s);
 assert.equal(d.nodes[1].style.width,'100px');assert.equal(d.nodes[1].responsive.mobile.width,'180px');assert.equal(d.nodes[1].responsive.mobile.maxWidth,'100%');assert.equal(d.nodes[1].responsive.desktop.left,'240px');
 assert.match(d.nodes[1].attributes.className,/max-width:767\.98px/);
});
test('reset legacy relative offsets for one device without altering desktop or unrelated elements',()=>{
 const s='const A=()=> <main><div style={{position:"relative",left:"200px",top:"15px"}}><p style={{position:"relative",left:"55px"}}>Text</p></div><img style={{position:"absolute",left:"12px"}} src="/x.png"/></main>';
 const d=inspect(s);const next=edit(s,{revision:d.revision,id:'all',kind:'reset-device-position',scope:'mobile',tailwind:4});const n=inspect(next).nodes;
 assert.equal(n[1].style.left,'200px');assert.equal(n[1].responsive.mobile.left,'0px');assert.equal(n[2].responsive.mobile.top,'0px');assert.equal(n[3].responsive.mobile.left,undefined);assert.equal(n[3].style.left,'12px');
});

test('semantic parent alignment replaces only the snapped axis offset',()=>{
 const s='const A=()=> <main><p style={{left:"120px",top:"16px"}}>Center</p></main>',d=inspect(s),id=d.nodes[1].id;
 const n=inspect(edit(s,{revision:d.revision,id,parentId:d.nodes[0].id,kind:'move',scope:'desktop',tailwind:4,x:0,y:16,alignment:{axis:'x',value:'center'}})).nodes[1];
 assert.equal(n.responsive.desktop.alignSelf,'center');assert.equal(n.responsive.desktop.left,'0px');assert.equal(n.responsive.desktop.top,'16px');assert.equal(n.style.left,'120px');
 assert.throws(()=>edit(s,{revision:d.revision,id,parentId:d.nodes[0].id,kind:'move',x:10,y:0,alignment:{axis:'x',value:'center'}}));
});

test('appearance styles persist as grouped source edits and compile for device scopes',async()=>{
 const source='const App=()=> <section style={{padding:"12px"}}>Hello</section>';
 const {revision,nodes}=inspect(source);
 const styles={backgroundColor:'#223344',backgroundImage:'linear-gradient(90deg, #112233 0%, #aabbcc 100%), radial-gradient(circle, #fff 1px, transparent 1px)',backgroundSize:'cover, 16px 16px',backgroundRepeat:'no-repeat, repeat',backgroundPosition:'center, center',borderWidth:'2px',borderStyle:'solid',borderImageSource:'linear-gradient(90deg, #f00, #00f)',borderImageSlice:'1',boxShadow:'inset 0px 2px 6px #0008',backdropFilter:'blur(8px)'};
 const shared=inspect(edit(source,{revision,id:nodes[0].id,kind:'style-group',styles})).nodes[0];
 for(const [key,value] of Object.entries(styles))assert.equal(shared.style[key],value);
 assert.equal(shared.style.padding,'12px');
 const mobile=inspect(edit(source,{revision,id:nodes[0].id,kind:'style-group',styles,scope:'mobile',tailwind:4})).nodes[0];
 for(const [key,value] of Object.entries(styles))assert.equal(mobile.responsive.mobile[key],value);
 const compiler=await require('tailwindcss').compile('@tailwind utilities;');
 const css=compiler.build(mobile.attributes.className.split(/\s+/));
 assert.match(css,/background-image: linear-gradient/);assert.match(css,/border-image-source: linear-gradient/);assert.match(css,/backdrop-filter: blur/);
});

test('video fills insert, replace and remove only the managed decorative video',()=>{
 const source='const App=()=> <section><h1>Title</h1><video src="/authored.mp4" controls /></section>';
 const d=inspect(source),id=d.nodes[0].id;
 const next=edit(source,{revision:d.revision,id,kind:'background-video',value:'/videos/demo-123.mp4',key:'static'});
 const n=inspect(next);assert.equal(n.nodes[0].backgroundVideo,'/videos/demo-123.mp4');assert.equal(n.nodes[0].style.position,'relative');assert.equal(n.nodes[0].style.isolation,'isolate');assert.match(next,/autoPlay muted loop playsInline/);assert.match(next,/<h1>Title<\/h1>/);
 const replaced=edit(next,{revision:n.revision,id,kind:'background-video',value:'/videos/other.webm'});
 assert.equal(inspect(replaced).nodes[0].backgroundVideo,'/videos/other.webm');assert.equal((replaced.match(/data-studio-background/g)||[]).length,1);
 const removed=edit(replaced,{revision:inspect(replaced).revision,id,kind:'background-video',value:''});
 assert.equal(inspect(removed).nodes[0].backgroundVideo,null);assert.match(removed,/<video src="\/authored.mp4" controls/);
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'background-video',value:'https://example.com/v.mp4',key:'static'}));
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'background-video',value:'/videos/v.mp4',key:'static',scope:'mobile'}));
});

test('canvas creation tools generate normal JSX and preserve existing children',()=>{
 const source='const App=()=> <main><p>Keep this</p></main>',d=inspect(source),id=d.nodes[0].id;
 for(const value of ['frame','section','rectangle','ellipse','polygon','star']){
  const next=edit(source,{revision:d.revision,id,kind:'insert',value,styles:{width:'145px',height:'72px'}});
  const result=inspect(next);assert.equal(result.nodes[2].style.width,'145px');assert.equal(result.nodes[2].style.height,'72px');assert.equal(result.nodes[2].style.maxWidth,'100%');assert.match(next,/<p>Keep this<\/p>/);
 }
 for(const value of ['line','arrow','heading','paragraph','image'])assert.ok(inspect(edit(source,{revision:d.revision,id,kind:'insert',value})).nodes.length>2);
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'insert',value:'rectangle',styles:{width:'9999px',height:'2px'}}));
});

test('vector drawing creates bounded editable SVG without accepting markup in points',()=>{
 const source='const App=()=> <main><p>Keep this</p></main>',d=inspect(source);
 const next=edit(source,{revision:d.revision,id:d.nodes[0].id,kind:'insert',value:'pencil',points:[[10,20],[30,40],[50,15]]});
 assert.match(next,/viewBox="0 0 44 29"/);assert.match(next,/d="M2 7 L22 27 L42 2"/);
 assert.match(next,/<p>Keep this<\/p>/);
 assert.throws(()=>edit(source,{revision:d.revision,id:d.nodes[0].id,kind:'insert',value:'pen',points:[[0,0],['<script>',1]]}));
});

test('motion presets produce scoped source CSS, replace and remove only the managed animation',()=>{
 const source='const App=()=> <main><h1>Title</h1><p>Keep this</p></main>',d=inspect(source),id=d.nodes[1].id;
 const settings={preset:'rise',duration:800,delay:100,easing:'ease-out',loop:false};
 const next=edit(source,{revision:d.revision,id,kind:'motion',motion:settings});
 const n=inspect(next);assert.deepEqual(n.nodes[1].motion,settings);assert.match(next,/@keyframes studio-motion-/);assert.match(next,/prefers-reduced-motion:reduce/);assert.match(next,/<p>Keep this<\/p>/);
 const changed=edit(next,{revision:n.revision,id,kind:'motion',motion:{...settings,preset:'pulse',loop:true}});assert.equal(inspect(changed).nodes[1].motion.preset,'pulse');assert.equal((changed.match(/<style data-studio-motion=/g)||[]).length,1);
 const removed=edit(changed,{revision:inspect(changed).revision,id,kind:'motion',motion:null});assert.equal(inspect(removed).nodes[1].motion,null);assert.doesNotMatch(removed,/data-studio-motion/);assert.match(removed,/<p>Keep this<\/p>/);
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'motion',motion:{...settings,duration:99999}}));
});

test('media insertion uses project assets and preserves natural aspect ratio',()=>{
 const source='const App=()=> <main><p>Keep this</p></main>',d=inspect(source),id=d.nodes[0].id;
 const photo=edit(source,{revision:d.revision,id,kind:'insert-media',value:'/images/photo-123.png',styles:{width:'240px'}});
 const image=inspect(photo).nodes[2];assert.equal(image.tag,'img');assert.equal(image.image.src,'/images/photo-123.png');assert.equal(image.style.width,'240px');assert.equal(image.style.height,'auto');
 const clip=edit(source,{revision:d.revision,id,kind:'insert-media',value:'/videos/clip-123.webm'});assert.match(clip,/<video src="\/videos\/clip-123.webm" controls playsInline/);
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'insert-media',value:'https://example.com/image.png'}));
});

test('page extension appends a responsive section without replacing existing content',()=>{
 const source='const App=()=> <main><p>Keep this</p></main>',d=inspect(source),id=d.nodes[0].id;
 assert.equal(d.nodes[0].canInsert,true);
 const next=edit(source,{revision:d.revision,id,kind:'insert',value:'page-section',styles:{height:'540px'}});
 const section=inspect(next).nodes.find(n=>n.tag==='section');
 assert.equal(section.parentId,id);assert.equal(section.style.width,'100%');assert.equal(section.style.minHeight,'540px');assert.equal(section.style.flexShrink,0);assert.match(next,/<p>Keep this<\/p>/);
 assert.throws(()=>edit(source,{revision:d.revision,id,kind:'insert',value:'page-section',styles:{height:'9000px'}}));
});

test('free drawing creates a uniquely mapped responsive positioned JSX element',()=>{
 const source='const App=()=> <main><p>Keep this</p></main>',doc=inspect(source);
 const box={x:150,y:60,width:100,height:60,parentWidth:500,parentHeight:300,position:'static'};
 const next=edit(source,{revision:doc.revision,id:doc.nodes[0].id,kind:'insert',value:'rectangle',styles:{width:'100px',height:'60px'},drawBox:box});
 const data=inspect(next),drawn=data.nodes.find(n=>n.attributes['data-studio-drawn']);
 assert.equal(data.nodes[0].style.position,'relative');assert.equal(drawn.style.position,'absolute');assert.match(drawn.style.left,/30%/);assert.match(drawn.style.top,/20%/);assert.equal(drawn.style.width,'100px');assert.match(next,/style=\{\{\n\s+position: "absolute",/);assert.match(next,/<p>Keep this<\/p>/);
 const mapped=require('../electron/design-mapping.cjs').descriptors(next).nodes.find(n=>n.id===drawn.id);assert.equal(mapped.attrs['data-studio-drawn'],drawn.attributes['data-studio-drawn']);
 const moved=edit(next,{revision:data.revision,id:drawn.id,kind:'move',parentId:data.nodes[0].id,x:40,y:20});assert.equal(inspect(moved).nodes.find(n=>n.attributes['data-studio-drawn']).style.position,'absolute');
 assert.throws(()=>edit(source,{revision:doc.revision,id:doc.nodes[0].id,kind:'insert',value:'rectangle',drawBox:{...box,x:490}}));
});

test('page paper preserves hero JSX and persists sibling sections and blank space',()=>{
 const source='const App=()=> <div className="flex flex-1"><main className="min-h-screen flex flex-col justify-between"><h1>Keep this</h1></main></div>';
 const extend=(s,value,height)=>{const d=inspect(s);return edit(s,{revision:d.revision,id:d.nodes[0].id,kind:'page-paper',value,height});};
 const withSpace=extend(source,'space',420),d=inspect(withSpace),page=d.nodes[0],original=d.nodes.find(n=>n.attributes['data-studio-paper']==='original'),space=d.nodes.find(n=>n.attributes['data-studio-paper']==='space');
 assert.equal(original.parentId,page.id);assert.equal(space.parentId,page.id);assert.equal(space.style.minHeight,'420px');assert.equal(space.style.backgroundColor,'#ffffff');assert.ok(withSpace.includes(source.slice(source.indexOf('<div'))));
 const added=extend(withSpace,'append',320),a=inspect(added);assert.equal(a.nodes.find(n=>n.attributes['data-studio-paper']==='space').style.minHeight,'100px');assert.equal(a.nodes.find(n=>String(n.attributes['data-studio-paper']).startsWith('section-')).parentId,a.nodes[0].id);
 const reset=extend(added,'space',0);assert.ok(!inspect(reset).nodes.some(n=>n.attributes['data-studio-paper']==='space'));assert.ok(inspect(reset).nodes.some(n=>String(n.attributes['data-studio-paper']).startsWith('section-')));
 const legacy='<section style={{width: "100%", maxWidth: "100%", minHeight: "320px", flexShrink: 0, boxSizing: "border-box", padding: "48px 24px"}}><h2>Edited section</h2></section>';
 const old=source.replace('</main>',legacy+'</main>'),fixed=extend(old,'repair');const f=inspect(fixed);assert.equal(f.nodes.find(n=>n.attributes['data-studio-paper']==='section-legacy-0').parentId,f.nodes[0].id);assert.match(fixed,/Edited section/);assert.ok(fixed.includes(source.slice(source.indexOf('<div'))));
 assert.throws(()=>extend(source,'space',9000));
});

test('directional page sections form one ordered chain with vertical fallback and no branching',()=>{
 const source='const App=()=> <main><h1>Original</h1></main>';
 const append=(s,direction,from)=>{const d=inspect(s);return edit(s,{revision:d.revision,id:d.nodes[0].id,kind:'page-paper',value:'append',height:320,direction,from});};
 const get=s=>inspect(s).nodes.filter(n=>n.attributes['data-studio-paper']==='original'||String(n.attributes['data-studio-paper']).startsWith('section-'));
 const base=inspect(source),defaultDown=edit(source,{revision:base.revision,id:base.nodes[0].id,kind:'page-paper',value:'append',height:900,direction:'down',viewportSized:true});assert.equal(get(defaultDown)[1].style.height,'100vh');
 const a=append(source,'right','original'),last=get(a).at(-1).attributes['data-studio-paper'];
 assert.match(a,/view-timeline-name/);assert.doesNotMatch(a,/min-height: 100vh !important/);assert.match(a,/align-self: start/);assert.match(a,/animation-range: contain 0% contain 100%/);assert.match(a,/prefers-reduced-motion/);assert.match(a,/translate: 100% 0/);
 assert.throws(()=>append(a,'left','original'),/already has a successor/);
 const b=append(a,'left',last),c=append(b,'down',get(b).at(-1).attributes['data-studio-paper']);
 const panels=get(c);assert.equal(panels.length,4);assert.equal(panels[1].style.height,'100vh');assert.equal(panels[2].style.height,'100vh');assert.deepEqual(panels.slice(1).map(n=>n.attributes['data-studio-direction']??'down'),['right','left','down']);assert.equal(panels[0].parentId,panels[2].parentId);assert.notEqual(panels[2].parentId,panels[3].parentId);assert.match(c,/<main><h1>Original<\/h1><\/main>/);
 const d=inspect(c),extended=edit(c,{revision:d.revision,id:d.nodes[0].id,kind:'page-paper',value:'space',height:400});assert.equal(get(extended).length,4);assert.match(extended,/data-studio-paper="space"/);
 assert.throws(()=>append(c,'up',panels.at(-1).attributes['data-studio-paper']),/Invalid section direction/);
 assert.match(a,/height: 200vh;\s+box-sizing: border-box/);assert.match(a,/\{`\n\s+@supports/);
 assert.match(a,/data-studio-paper-version="5"/);
 // Repair previously generated scroll CSS without changing panel contents or saved white space.
 const older=extended.replace(/ data-studio-paper-version="5"/g,'').replace(/height: 300vh;\s+box-sizing: border-box;/,'padding-bottom: 200vh;');
 const legacyDoc=inspect(older),repaired=edit(older,{revision:legacyDoc.revision,id:legacyDoc.nodes[0].id,kind:'page-paper',value:'repair',height:0});
 assert.equal(repaired,extended);
});

test('managed section heights can shrink and grow independently by device; old constraints repair safely',()=>{
 const source='const App=()=> <main><h1>Keep</h1></main>';
 const append=(s,direction)=>{const d=inspect(s);return edit(s,{revision:d.revision,id:d.nodes[0].id,kind:'page-paper',value:'append',height:900,direction,viewportSized:true});};
 const panel=d=>d.nodes.find(n=>String(n.attributes['data-studio-paper']).startsWith('section-'));
 const base=append(source,'right'),d=inspect(base),n=panel(d);
 assert.equal(n.style.height,'100vh');
 const desktop=edit(base,{revision:d.revision,id:n.id,kind:'resize',width:1440,height:268,scope:'desktop',tailwind:4});
 assert.equal(panel(inspect(desktop)).responsive.desktop.height,'268px');assert.equal(panel(inspect(desktop)).style.height,'100vh');
 const resized=edit(desktop,{revision:inspect(desktop).revision,id:panel(inspect(desktop)).id,kind:'style',key:'height',value:'1400px'});
 assert.equal(panel(inspect(resized)).style.height,'1400px');
 const old=append(source,'down').replace('height: "100vh",','minHeight: "100vh",').replace('minHeight: "100vh",','minHeight: "100vh",');
 const oldDoc=inspect(old),oldPanel=panel(oldDoc);
 const legacy=edit(old,{revision:oldDoc.revision,id:oldPanel.id,kind:'style',key:'minHeight',value:'900px'});
 const ld=inspect(legacy),legacyPanel=panel(ld);
 const smaller=edit(legacy,{revision:ld.revision,id:legacyPanel.id,kind:'responsive-style',key:'height',value:'268px',scope:'desktop',tailwind:4});
 assert.equal(panel(inspect(smaller)).responsive.desktop.minHeight,'0px');
 assert.equal(panel(inspect(smaller)).responsive.desktop.height,'268px');
 const broken=legacy.replace('minHeight: "900px"','minHeight: "900px", height: "268px"'),bd=inspect(broken);
 const repaired=edit(broken,{revision:bd.revision,id:bd.nodes[0].id,kind:'page-paper',value:'repair',height:0});
 assert.equal(panel(inspect(repaired)).style.minHeight,'0px');
 assert.equal(panel(inspect(repaired)).style.height,'268px');assert.match(repaired,/<h1>Keep<\/h1>/);
});

test('section names persist in source across page extension and repair',()=>{
 const source='const App=()=> <main><h1>Keep</h1></main>';
 const d=inspect(source),named=edit(source,{revision:d.revision,id:d.nodes[0].id,kind:'section-name',value:'Hero'});
 const nd=inspect(named);assert.equal(nd.nodes[0].attributes['data-studio-section-name'],'Hero');
 const extended=edit(named,{revision:nd.revision,id:nd.nodes[0].id,kind:'page-paper',value:'append',height:900,direction:'right',viewportSized:true,sectionLabel:'Features & Pricing'});
 const en=inspect(extended),home=en.nodes.find(n=>n.attributes['data-studio-paper']==='original'),section=en.nodes.find(n=>String(n.attributes['data-studio-paper']).startsWith('section-'));
 assert.equal(home.attributes['data-studio-section-name'],'Hero');assert.equal(section.attributes['data-studio-section-name'],'Features & Pricing');
 const renamed=edit(extended,{revision:en.revision,id:section.id,kind:'section-name',value:'Our Services'});
 const rn=inspect(renamed),fixed=edit(renamed,{revision:rn.revision,id:rn.nodes[0].id,kind:'page-paper',value:'repair',height:0});
 assert.equal(inspect(fixed).nodes.find(n=>n.attributes['data-studio-paper']===section.attributes['data-studio-paper']).attributes['data-studio-section-name'],'Our Services');
 assert.throws(()=>edit(source,{revision:d.revision,id:d.nodes[1].id,kind:'section-name',value:'Not a section'}),/Select a page section/);
 assert.throws(()=>edit(source,{revision:d.revision,id:d.nodes[0].id,kind:'section-name',value:'   '}),/section name/);
});

test('layer ordering exposes safe contiguous sibling groups and protects the scroll path',()=>{
 const source='const App=()=> <main><div/><p>Text</p>{condition&&<aside/>}<button>Click</button><section data-studio-paper="section-a"/><div/></main>';
 const d=inspect(source),[root,a,b,c,button,section,last]=d.nodes;
 assert.equal(a.reorderGroup,b.reorderGroup);
 assert.notEqual(button.reorderGroup,b.reorderGroup);
 assert.equal(c.reorderGroup,null);assert.equal(section.reorderGroup,null);
 assert.notEqual(button.reorderGroup,last.reorderGroup);
 const next=edit(source,{revision:d.revision,id:a.id,kind:'reorder',targetId:b.id,placement:'after'});
 assert.match(next,/<p>Text<\/p><div\/>/);
 assert.throws(()=>edit(source,{revision:d.revision,id:button.id,kind:'reorder',targetId:last.id,placement:'after'}),/protected order/);
});

test('stacking changes only z-index and leaves source order, geometry and content intact',()=>{
 const source='const App=()=> <main style={{position:"relative"}}><div id="a" style={{position:"absolute",left:"10px",top:"20px",width:"80px"}}/><div id="b" style={{position:"absolute",left:"12px",top:"24px"}}/><div id="c" style={{position:"absolute",left:"15px",top:"25px"}}/></main>';
 const find=(d,name)=>d.nodes.find(n=>n.attributes.id===name);
 const stack=(s,id,target,placement,scope)=>{const d=inspect(s);return edit(s,{revision:d.revision,id:find(d,id).id,targetId:find(d,target).id,kind:'stack',placement,scope,tailwind:4});};
 const original=inspect(source);
 assert.ok(find(original,'a').stackable);
 const front=stack(source,'a','c','before');
 const fd=inspect(front);
 assert.ok(find(fd,'a').stackOrder.base>find(fd,'c').stackOrder.base);
 const middle=stack(front,'b','a','before');
 const md=inspect(middle);
 assert.ok(find(md,'b').stackOrder.base>find(md,'a').stackOrder.base);
 const back=stack(middle,'b','c','after');
 const bd=inspect(back);
 assert.ok(find(bd,'b').stackOrder.base<=find(bd,'c').stackOrder.base);
 const layout=d=>d.nodes.map(n=>({tag:n.tag,attributes:n.attributes,text:n.text,style:Object.fromEntries(Object.entries(n.style).filter(([k])=>k!=='zIndex'))}));
 assert.deepEqual(layout(bd),layout(original));
 const mobile=inspect(stack(front,'a','b','after','mobile'));
 assert.equal(find(mobile,'a').stackOrder.desktop,find(fd,'a').stackOrder.desktop);
 assert.ok(find(mobile,'a').stackOrder.mobile<=find(mobile,'b').stackOrder.mobile);
 const invalid='const App=()=> <main><div/><section data-studio-paper="section-a"/><div/></main>',d=inspect(invalid);
 assert.throws(()=>edit(invalid,{revision:d.revision,id:d.nodes[1].id,targetId:d.nodes[3].id,kind:'stack',placement:'before'}),/same editable container/);
});

test('layer clipboard duplicates, pastes and deletes real JSX without touching the original layer',()=>{
 const source='const App=()=> <main className="page"><section data-studio-paper="original"><div data-studio-drawn="shape" style={{position:"absolute",left:"20px",top:"40px",zIndex:"3"}}><span>Label</span></div><div className="destination"></div></section><section data-studio-paper="section-two"></section></main>';
 const d=inspect(source),shape=d.nodes.find(n=>n.attributes['data-studio-drawn']==='shape');
 assert.equal(shape.canCopy,true);assert.equal(shape.canRemove,true);
 assert.equal(d.nodes[0].canRemove,false);
 assert.equal(d.nodes.find(n=>n.attributes['data-studio-paper']==='original').canCopy,false);
 const duplicate=edit(source,{revision:d.revision,id:shape.id,kind:'duplicate-layer'});
 const dd=inspect(duplicate),original=dd.nodes.find(n=>n.attributes['data-studio-drawn']==='shape'),clone=dd.nodes.find(n=>n.attributes['data-studio-drawn']&&n.attributes['data-studio-drawn']!=='shape');
 assert.ok(clone);assert.equal(clone.parentId,original.parentId);assert.deepEqual(clone.style,shape.style);
 assert.ok(clone.attributes['data-studio-item']);assert.ok(dd.nodes.find(n=>n.parentId===clone.id).attributes['data-studio-item']);
 assert.ok(duplicate.includes(source.slice(shape.start,shape.end)));
 const raw=source.slice(shape.start,shape.end),dest=dd.nodes.find(n=>n.attributes.className==='destination');
 const pasted=edit(duplicate,{revision:dd.revision,id:dest.id,kind:'paste-layer',value:raw,placement:'inside'});
 const pd=inspect(pasted),inside=pd.nodes.find(n=>n.parentId===dest.id&&n.attributes['data-studio-drawn']);
 assert.ok(inside);assert.notEqual(inside.attributes['data-studio-item'],clone.attributes['data-studio-item']);
 const after=edit(pasted,{revision:pd.revision,id:dest.id,kind:'paste-layer',value:raw,placement:'after'});
 const ad=inspect(after);assert.equal(ad.nodes.filter(n=>n.parentId===dest.parentId&&n.attributes['data-studio-drawn']).length,3);
 const removed=edit(after,{revision:ad.revision,id:inside.id,kind:'delete-layer'});
 assert.equal(inspect(removed).nodes.some(n=>n.attributes['data-studio-item']===inside.attributes['data-studio-item']),false);
 assert.ok(removed.includes(source.slice(shape.start,shape.end)));
 assert.throws(()=>edit(source,{revision:d.revision,id:d.nodes[1].id,kind:'delete-layer'}),/protected/);
 assert.throws(()=>edit(source,{revision:d.revision,id:shape.id,kind:'paste-layer',value:'<div>{danger()}</div>'}),/static/);
 assert.throws(()=>edit(source,{revision:d.revision,id:shape.id,kind:'paste-layer',value:'<div id="unique"/>'}),/static/);
 const managed='const A=()=> <main data-studio-paper="page"><section data-studio-paper="original"/></main>',md=inspect(managed);
 assert.throws(()=>edit(managed,{revision:md.revision,id:md.nodes[0].id,kind:'paste-layer',value:'<div/>',placement:'inside'}),/editable container/);
});
