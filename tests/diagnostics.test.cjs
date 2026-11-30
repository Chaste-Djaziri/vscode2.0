// tests/diagnostics.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {checkFile}=require('../electron/diagnostics.cjs');
test('uses project JSX settings and resolves local imports while checking unsaved text',async()=>{const r=await fs.mkdtemp(path.join(os.tmpdir(),'studio-diag-'));try{await fs.writeFile(path.join(r,'tsconfig.json'),JSON.stringify({compilerOptions:{jsx:'preserve',strict:true,noEmit:true},include:['*.tsx','*.ts']}));await fs.writeFile(path.join(r,'types.ts'),'export const title: string = "hello"; declare global { namespace JSX { interface IntrinsicElements { div: any } } }');const f=path.join(r,'App.tsx');await fs.writeFile(f,'');const ok=checkFile(r,f,'import {title} from "./types"; export const app=<div>{title}</div>;');assert.deepEqual(ok,[]);const bad=checkFile(r,f,'import {title} from "./types"; const n: number=title; export const app=<div>{n}</div>;');assert.ok(bad.some(x=>x.code==='2322'));assert.ok(!bad.some(x=>x.code==='17004'));}finally{await fs.rm(r,{recursive:true,force:true});}});
