// tests/terminal.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnTerminal,size}=require('../electron/terminal.cjs');
test('validates terminal dimensions',()=>{assert.deepEqual(size(1000,1),[500,2]);assert.throws(()=>size('80',20));});
test('macOS PTY starts a real shell in the selected directory',{skip:process.platform!=='darwin',timeout:15000},async()=>{
 const child=spawnTerminal(process.cwd(),80,24);
 let output='';
 try{
  await new Promise((resolve,reject)=>{
   child.stdout.on('data',b=>{output+=b;});child.stderr.on('data',b=>{output+=b;});
   child.once('error',reject);child.once('close',code=>code===0?resolve():reject(Error(output)));
   child.stdin.on('error',reject);
   child.stdin.write(JSON.stringify({kind:'input',data:"printf 'STUDIO_%s\\n' PTY_OK; tty; exit\\n".replace(/exit\\n$/,'exit\n')})+'\n');
  });
  assert.match(output,/STUDIO_PTY_OK/);assert.match(output,/\/dev\/tty/);
 }finally{child.stdin.end();child.kill();}
});
