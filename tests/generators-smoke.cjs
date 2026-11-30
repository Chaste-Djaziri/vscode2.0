// tests/generators-smoke.cjs
// Explicit network-enabled smoke test; no dependency installation or Git.
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createProject}=require('../electron/project-templates.cjs');
async function main(){
 const parent=await fs.mkdtemp(path.join(process.cwd(),'.generator-smoke-'));
 const base={language:'ts',compiler:false,install:false,git:false,linter:'eslint',bundler:'turbopack',alias:'@/*',tailwind:true,srcDir:false,appRouter:true,cacheComponents:false,empty:false};
 try{
  for(const [framework,name,entry] of [['vite','vite-smoke','src/App.tsx'],['next','next-smoke','app/page.tsx']]){
   const root=await createProject(parent,{...base,framework,name},{cache:path.join(process.cwd(),'.npm-cache'),emit:e=>process.stdout.write(e.message+'\n')});
   assert.ok((await fs.stat(path.join(root,entry))).isFile());
   console.log('PASS: '+framework+' official starter');
  }
 }finally{await fs.rm(parent,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
