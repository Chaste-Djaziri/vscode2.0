// tests/project-templates.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {plan,createProject}=require('../electron/project-templates.cjs');
const base={name:'my-site',framework:'vite',language:'ts',compiler:false,install:true,git:false};
const next={...base,framework:'next',linter:'biome',bundler:'webpack',alias:'@/*',tailwind:false,srcDir:true,appRouter:true,cacheComponents:false,empty:false};
test('uses official Vite generator and selected template',()=>{assert.ok(plan(base).includes('create-vite@latest')||plan(base).includes('--package=create-vite@latest'));assert.ok(plan(base).includes('react-ts'));assert.ok(plan({...base,language:'js',compiler:true}).includes('react-compiler'));});
test('uses official Next generator and selected flags',()=>{const a=plan(next);for(const flag of ['--package=create-next-app@latest','--biome','--webpack','--no-tailwind','--src-dir','--app','--no-cache-components','--skip-install','--no-agent-feedback'])assert.ok(a.includes(flag),flag);});
test('rejects invalid names, frameworks and aliases',()=>{assert.throws(()=>plan({...base,name:'../bad'}));assert.throws(()=>plan({...base,framework:'other'}));assert.throws(()=>plan({...next,alias:'--bad;foo'}));});
test('runs generator then installation, emits progress and protects existing folders',async()=>{const parent=await fs.mkdtemp(path.join(os.tmpdir(),'studio-test-'));try{const calls=[],events=[];const runner=async(cmd,args,cwd)=>{calls.push([cmd,...args]);if(args[0]==='exec')await fs.writeFile(path.join(cwd,'package.json'),JSON.stringify({scripts:{dev:'vite'}}));};const root=await createProject(parent,base,{runner,emit:e=>events.push(e)});assert.equal(root,path.join(await fs.realpath(parent),base.name));assert.equal(calls[0][1],'exec');assert.equal(calls[1][1],'install');assert.deepEqual(events.map(e=>e.stage),['scaffold','install','open']);await assert.rejects(createProject(parent,base,{runner}),{code:'EEXIST'});}finally{await fs.rm(parent,{recursive:true,force:true});}});
test('preserves partial project on failure',async()=>{const parent=await fs.mkdtemp(path.join(os.tmpdir(),'studio-test-'));try{await assert.rejects(createProject(parent,base,{runner:async()=>{throw Error('network error')}}),/Partial files/);assert.ok((await fs.stat(path.join(parent,base.name))).isDirectory());}finally{await fs.rm(parent,{recursive:true,force:true});}});
