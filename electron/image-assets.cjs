// electron/image-assets.cjs
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const MAX_IMAGE_BYTES=25*1024*1024;
function imageExtension(data){
 if(data.length>=24&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&data.toString('ascii',12,16)==='IHDR')return '.png';
 if(data.length>=4&&data[0]===255&&data[1]===216&&data[2]===255)return '.jpg';
 if(data.length>=13&&['GIF87a','GIF89a'].includes(data.toString('ascii',0,6)))return '.gif';
 if(data.length>=16&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP')return '.webp';
 if(data.length>=16&&data.toString('ascii',4,8)==='ftyp'&&['avif','avis'].includes(data.toString('ascii',8,12)))return '.avif';
 throw Error('Choose a PNG, JPEG, GIF, WebP or AVIF image. SVG and other formats are not imported automatically.');
}
async function assetFolder(root){
 const real=await fs.realpath(root);let dir=real;
 for(const part of ['public','images']){
  dir=path.join(dir,part);
  try{await fs.mkdir(dir);}catch(e){if(e.code!=='EEXIST')throw e;}
  const st=await fs.lstat(dir);
  if(!st.isDirectory()||st.isSymbolicLink()||await fs.realpath(dir)!==dir)throw Error('Image asset directory must be a real folder inside the project.');
 }
 return dir;
}
async function importImage(root,name,bytes){
 const data=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
 if(!data.length||data.length>MAX_IMAGE_BYTES)throw Error('Images must be at most 25 MB.');
 const ext=imageExtension(data),folder=await assetFolder(root);
 const stem=path.basename(String(name),path.extname(String(name))).normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64)||'image';
 const digest=crypto.createHash('sha256').update(data).digest('hex').slice(0,12);
 const filename=stem+'-'+digest+ext,file=path.join(folder,filename);
 let created=false;
 try{await fs.writeFile(file,data,{flag:'wx',mode:0o644});created=true;}
 catch(e){if(e.code!=='EEXIST')throw e;const st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size!==data.length||!(await fs.readFile(file)).equals(data))throw Error('An existing asset conflicts with this image.');}
 return {file,relative:'public/images/'+filename,url:'/images/'+filename,created};
}
async function readChosenImage(file){const st=await fs.stat(file);if(!st.isFile()||st.size>MAX_IMAGE_BYTES||!st.size)throw Error('Choose an image smaller than 25 MB.');return fs.readFile(file);}
module.exports={importImage,readChosenImage,imageExtension,MAX_IMAGE_BYTES};
