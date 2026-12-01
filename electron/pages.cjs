// electron/pages.cjs
const fs=require('node:fs/promises');
const path=require('node:path');
const explorer=require('./explorer.cjs');
const engine=require('./source-engine.cjs');

const title=route=>route==='/'?'Home':route.split('/').filter(Boolean).map(part=>part.split('-').filter(Boolean).map(word=>word[0].toUpperCase()+word.slice(1)).join(' ')).join(' / ');
function staticRoute(file){
 let match=file.match(/^(?:src\/)?app\/((?:[^/]+\/)*)page\.(?:tsx|jsx|js)$/);
 if(match){
  const parts=match[1].split('/').filter(Boolean);
  if(parts.some(p=>p.startsWith('@')||p.startsWith('_')||p.includes('[')||p.startsWith('(')&&!/^\([^().]+\)$/.test(p)))return null;
  return '/'+parts.filter(p=>!p.startsWith('(')).join('/');
 }
 match=file.match(/^(?:src\/)?pages\/(.+)\.(?:tsx|jsx|js)$/);
 if(match&&!/^(api(?:\/|$)|_)/.test(match[1])&&!match[1].includes('['))return '/'+match[1].replace(/(?:^|\/)index$/,'').replace(/\/$/,'');
 return null;
}
function outline(nodes,label='Home'){
 const panels=nodes.filter(n=>n.attributes?.['data-studio-paper']==='original'||String(n.attributes?.['data-studio-paper']??'').startsWith('section-'));
 const root=nodes.find(n=>!n.parentId&&['main','div','section','article'].includes(n.tag));
 if(!panels.some(n=>n.attributes['data-studio-paper']==='original')&&root)panels.unshift(root);
 return panels.map((n,i)=>({id:String(n.attributes?.['data-studio-paper']??'original'),label:String(n.attributes?.['data-studio-section-name']??(i===0?label:'Section '+(i+1))),direction:n.attributes?.['data-studio-direction']==='left'?'left':n.attributes?.['data-studio-direction']==='right'?'right':'down'}));
}
async function projectKind(root){
 let pkg={};try{pkg=JSON.parse(await fs.readFile(await explorer.resolve(root,'package.json'),'utf8'));}catch{}
 if(!pkg.dependencies?.next&&!pkg.devDependencies?.next)return null;
 for(const dir of ['app','src/app','pages','src/pages']){
  try{const actual=await explorer.resolve(root,dir);if((await fs.stat(actual)).isDirectory())return dir;}catch{}
 }
 return null;
}
async function discover(root,files){
 if(!root)throw Error('Open a project first.');
 const router=await projectKind(root);
 let candidates=files.map(file=>({file,route:staticRoute(file)})).filter(p=>p.route!==null);
 if(router){
  // Next prefers a root router directory over its src counterpart.
  const active=new Set();for(const kind of ['app','pages'])for(const dir of [kind,'src/'+kind]){try{if((await fs.stat(await explorer.resolve(root,dir))).isDirectory()){active.add(dir);break;}}catch{}}
  candidates=candidates.filter(p=>[...active].some(dir=>p.file.startsWith(dir+'/')));
 }else {
  const app=files.find(f=>/^(?:src\/)?App\.(tsx|jsx|js)$/.test(f));
  candidates=app?[{file:app,route:'/'}]:[];
 }
 const pages=[];
 for(const p of candidates){
  let nodes=[];try{const file=await explorer.resolve(root,p.file);if((await fs.stat(file)).size<=5*1024*1024)nodes=engine.inspect(await fs.readFile(file,'utf8')).nodes;}catch{}
  const label=title(p.route);
  pages.push({...p,label,sections:outline(nodes,label)});
 }
 pages.sort((a,b)=>a.route.localeCompare(b.route)||a.file.localeCompare(b.file));
 return {router,pages};
}
async function createPage(root,files,{route}){
 const {router,pages}=await discover(root,files);
 if(!router)throw Error('Page creation requires a Next.js file-based router. No routing framework will be installed automatically.');
 if(typeof route!=='string'||route.length>160||!/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(route))throw Error('Use a lowercase route such as /about or /services/design.');
 if(route.split('/').includes('api')&&router.endsWith('pages'))throw Error('Choose a page route outside /api.');
 if(pages.some(p=>p.route.toLowerCase()===route.toLowerCase()))throw Error('A page with this route already exists.');
 const suffix=files.some(f=>f.startsWith(router+'/')&&/\.tsx$/.test(f))||files.includes('tsconfig.json')?'tsx':files.some(f=>f.startsWith(router+'/')&&/\.jsx$/.test(f))?'jsx':'js';
 const rel=router+route+(router.endsWith('app')?'/page.'+suffix:'.'+suffix);
 explorer.mutable(rel);
 let parent='';
 for(const part of rel.split('/').slice(0,-1)){
  const next=parent?parent+'/'+part:part;
  try{const existing=await explorer.resolve(root,next);if(!(await fs.stat(existing)).isDirectory())throw Error('Page parent is not a folder.');}catch(e){if(e.code!=='ENOENT')throw e;await explorer.create(root,parent,part,'directory');}
  parent=next;
 }
 const directory=await explorer.resolve(root,parent);
 const source='export default function Page() {\n  return (\n    <main data-studio-paper="page" style={{ width: "100%", minWidth: 0 }}>\n      <section\n        data-studio-paper="original"\n        style={{\n          width: "100%",\n          height: "100vh",\n          backgroundColor: "#ffffff",\n          color: "#171717",\n          position: "relative",\n          boxSizing: "border-box",\n        }}\n      >\n      </section>\n    </main>\n  );\n}\n';
 await fs.writeFile(path.join(directory,path.posix.basename(rel)),source,{flag:'wx'});
 return {file:rel,route,label:title(route),sections:outline(engine.inspect(source).nodes,title(route))};
}
module.exports={staticRoute,title,outline,discover,createPage};
