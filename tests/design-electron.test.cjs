// tests/design-electron.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
test('real Electron canvas maps selection and drag to source patches',{skip:process.platform!=='darwin',timeout:30000},async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'studio-design-browser-'));
 try{
  const output=await new Promise((resolve,reject)=>{
   const env={...process.env,STUDIO_DESIGN_SMOKE_DATA:dir};delete env.ELECTRON_RUN_AS_NODE;
   const child=spawn(require('electron'),[path.join(__dirname,'design-electron-smoke.cjs')],{env,stdio:['ignore','pipe','pipe']});
   let out='';const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Electron smoke timeout: '+out));},24000);
   child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);
   child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('close',code=>{clearTimeout(timer);if(code===0)resolve(out);else reject(Error(out));});
  });
  assert.match(output,/PASS: isolated Chromium selection/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
