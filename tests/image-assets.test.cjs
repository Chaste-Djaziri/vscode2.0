// tests/image-assets.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {importImage,imageExtension}=require('../electron/image-assets.cjs');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
test('image imports create safe public assets without overwriting existing files',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-assets-'));try{const a=await importImage(root,'../../My picture.png',png);assert.match(a.relative,/^public\/images\/My-picture-[0-9a-f]{12}\.png$/);assert.equal(a.url,'/'+a.relative.slice(7));assert.deepEqual(await fs.readFile(a.file),png);assert.equal(a.created,true);assert.equal((await importImage(root,'My picture.png',png)).created,false);await assert.rejects(importImage(root,'fake.png',Buffer.from('<svg onload="alert(1)"/>')));assert.equal(imageExtension(png),'.png');}finally{await fs.rm(root,{recursive:true,force:true});}});
test('image import refuses a symlinked public directory',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-assets-')),outside=await fs.mkdtemp(path.join(os.tmpdir(),'studio-outside-'));try{await fs.symlink(outside,path.join(root,'public'),'dir');await assert.rejects(importImage(root,'picture.png',png));assert.deepEqual(await fs.readdir(outside),[]);}finally{await fs.rm(root,{recursive:true,force:true});await fs.rm(outside,{recursive:true,force:true});}});

test('video imports use separate collision-safe public assets and reject non-video signatures',async()=>{
 const {importVideo}=require('../electron/image-assets.cjs'),root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-video-'));
 try{const bytes=Buffer.from('000000186674797069736f6d00000000','hex');const a=await importVideo(root,'../clip.mp4',bytes);assert.match(a.relative,/^public\/videos\/clip-[0-9a-f]{12}\.mp4$/);assert.deepEqual(await fs.readFile(a.file),bytes);await assert.rejects(importVideo(root,'fake.mp4',png));}finally{await fs.rm(root,{recursive:true,force:true});}
});
