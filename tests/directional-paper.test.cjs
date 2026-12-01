// tests/workspace-shell.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {existsSync}=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
test('directional sections use real vertical scroll and persist across reopening',{skip:process.platform!=='darwin'||!existsSync(path.join(__dirname,'../dist/index.html')),timeout:75000},async()=>{
 const data=await fs.mkdtemp(path.join(os.tmpdir(),'studio-direction-'));
 try{const output=await new Promise((resolve,reject)=>{
  const env={...process.env,STUDIO_SHELL_SMOKE_DATA:data};delete env.ELECTRON_RUN_AS_NODE;delete env.STUDIO_DEV;
  const child=spawn(require('electron'),[path.join(__dirname,'directional-paper-smoke.cjs')],{env,stdio:['ignore','pipe','pipe']});
  let out='';const timer=setTimeout(()=>{child.kill('SIGTERM');reject(Error('Directional smoke timeout: '+out));},70000);
  child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>out+=b);child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('close',code=>{clearTimeout(timer);if(code===0)resolve(out);else reject(Error(out));});
 });assert.match(output,/PASS: directional scroll path/);}finally{await fs.rm(data,{recursive:true,force:true});}
});
