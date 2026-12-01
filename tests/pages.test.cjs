// tests/pages.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {staticRoute,outline,discover,createPage}=require('../electron/pages.cjs');
const {inspect}=require('../electron/source-engine.cjs');
test('static page discovery handles app route groups, nested pages, and ignores non-page modules',()=>{
 assert.equal(staticRoute('src/app/(site)/about/page.tsx'),'/about');
 assert.equal(staticRoute('app/page.tsx'),'/');
 assert.equal(staticRoute('pages/services/index.jsx'),'/services');
 for(const f of ['app/notpage.tsx','app/[id]/page.tsx','app/@modal/page.tsx','app/_private/page.tsx','app/(.)photo/page.tsx','app/layout.tsx','pages/api/test.js','pages/_app.tsx'])assert.equal(staticRoute(f),null,f);
 assert.deepEqual(outline(inspect('const A=()=> <main><h1>Hero</h1></main>').nodes,'About'),[{id:'original',label:'About',direction:'down'}]);
});
test('create a real Next page, retain source hierarchy, reject duplicate paths and symlink escapes',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-pages-'));
 try{
  await fs.mkdir(path.join(root,'app'));await fs.writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{next:'16'}}));
  await fs.writeFile(path.join(root,'app/page.tsx'),'export default function Home(){return <main>Home</main>}');
  const files=['package.json','app/page.tsx'];
  const first=await discover(root,files);assert.equal(first.router,'app');assert.equal(first.pages[0].label,'Home');
  const result=await createPage(root,files,{route:'/services/design'});
  assert.equal(result.file,'app/services/design/page.tsx');assert.equal(result.sections[0].label,'Services / Design');
  const source=await fs.readFile(path.join(root,result.file),'utf8');assert.equal(inspect(source).nodes[1].attributes['data-studio-paper'],'original');assert.equal(inspect(source).nodes[1].canInsert,true,'new page starts with an editable container');
  await assert.rejects(createPage(root,[...files,result.file],{route:'/services/design'}),/already exists/);
  await assert.rejects(createPage(root,files,{route:'/../escape'}),/lowercase route/);
  await fs.symlink(os.tmpdir(),path.join(root,'app/escape'));
  await assert.rejects(createPage(root,files,{route:'/escape/nested'}),/Symbolic/);
  await fs.writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{vite:'6'}}));
  await fs.writeFile(path.join(root,'App.jsx'),'const App=()=> <main/>');
  assert.equal((await discover(root,['App.jsx',...files])).pages[0].file,'App.jsx');
  await assert.rejects(createPage(root,files,{route:'/about'}),/Next.js/);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
