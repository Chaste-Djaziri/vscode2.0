// tests/explorer.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {entries,resolve,validate,create,rename}=require('../electron/explorer.cjs');
test('explorer lists real directories first, includes assets and safe dotfiles',async()=>{const r=await fs.mkdtemp(path.join(os.tmpdir(),'explorer-'));try{await fs.mkdir(path.join(r,'app'));await fs.mkdir(path.join(r,'node_modules'));for(const n of ['logo.png','.gitignore','.env.local','page.tsx'])await fs.writeFile(path.join(r,n),'');const e=await entries(r);assert.deepEqual(e.map(x=>x.name),['app','node_modules','.gitignore','logo.png','page.tsx']);assert.equal(e[1].generated,true);assert.equal(e[3].editable,false);}finally{await fs.rm(r,{recursive:true,force:true});}});
test('rejects traversal, protected paths and symlink escapes',async()=>{const r=await fs.mkdtemp(path.join(os.tmpdir(),'explorer-'));try{for(const p of ['../foo','/tmp/foo','.git/config','.env.test','a//b'])assert.throws(()=>validate(p));await fs.symlink(os.tmpdir(),path.join(r,'escape'));await assert.rejects(resolve(r,'escape'),/Symbolic/);}finally{await fs.rm(r,{recursive:true,force:true});}});

test('creates and renames entries without overwriting existing files',async()=>{const r=await fs.mkdtemp(path.join(os.tmpdir(),'explorer-'));try{assert.equal(await create(r,'','src','directory'),'src');assert.equal(await create(r,'src','a.tsx','file'),'src/a.tsx');await assert.rejects(create(r,'src','a.tsx','file'),{code:'EEXIST'});await create(r,'src','b.tsx','file');await assert.rejects(rename(r,'src/a.tsx','b.tsx'),/already exists/);assert.equal(await rename(r,'src/a.tsx','c.tsx'),'src/c.tsx');assert.ok((await fs.stat(path.join(r,'src/c.tsx'))).isFile());await assert.rejects(create(r,'src','../bad','file'));await assert.rejects(create(r,'','node_modules','directory'));}finally{await fs.rm(r,{recursive:true,force:true});}});
