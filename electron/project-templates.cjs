// electron/project-templates.cjs
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const validName=name=>typeof name==='string'&&name.length<=64&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
function plan(o){
 if(!o||!validName(o.name)||!['vite','next'].includes(o.framework)||!['ts','js'].includes(o.language))throw Error('Invalid project configuration.');
 if(typeof o.install!=='boolean'||typeof o.git!=='boolean')throw Error('Invalid installation options.');
 const bool=(v)=>{if(typeof v!=='boolean')throw Error('Invalid framework option.');return v;};
 let args;
 if(o.framework==='vite'){
   const compiler=bool(o.compiler);
   const variant='react'+(compiler?'-compiler':'')+(o.language==='ts'?'-ts':'');
   args=['exec','--yes','--package=create-vite@latest','--','create-vite','.','--template',variant,'--no-interactive'];
 }else{
   if(!['eslint','biome','none'].includes(o.linter)||!['turbopack','webpack'].includes(o.bundler)||typeof o.alias!=='string'||!/^[@a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/\*$/.test(o.alias))throw Error('Invalid Next.js options or import alias (example: @/*).');
   args=['exec','--yes','--package=create-next-app@latest','--','create-next-app','.','--yes','--use-npm','--skip-install','--disable-git','--'+o.language,o.linter==='none'?'--no-linter':'--'+o.linter,bool(o.tailwind)?'--tailwind':'--no-tailwind',bool(o.compiler)?'--react-compiler':'--no-react-compiler',bool(o.srcDir)?'--src-dir':'--no-src-dir',bool(o.appRouter)?'--app':'--no-app',o.appRouter&&bool(o.cacheComponents)?'--cache-components':'--no-cache-components','--'+o.bundler,'--import-alias',o.alias,bool(o.empty)?'--empty':'--no-empty','--no-agent-feedback'];
 }
 return args;
}
function run(command,args,cwd,env,emit){
 return new Promise((resolve,reject)=>{
  emit({kind:'log',message:'$ '+[command,...args].join(' ')+'\n'});
  const child=spawn(command,args,{cwd,env,shell:false,stdio:['ignore','pipe','pipe']});
  let timer;let timedOut=false;
  timer=setTimeout(()=>{timedOut=true;child.kill('SIGTERM');},15*60*1000);
  const output=chunk=>emit({kind:'log',message:chunk.toString().replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/\r/g,'\n')});
  child.stdout.on('data',output);child.stderr.on('data',output);
  child.on('error',e=>{clearTimeout(timer);reject(Error('Could not launch '+command+': '+e.message));});
  child.on('close',(code,signal)=>{clearTimeout(timer);if(code===0&&!timedOut)resolve();else reject(Error(timedOut?'Setup timed out.':command+' exited with '+(code??signal)));});
 });
}
async function createProject(parent,o,{cache,emit=()=>{},runner=run}={}){
 const args=plan(o);const dest=path.join(await fs.realpath(parent),o.name);
 // Reserve the directory exclusively; never pass an existing project to a generator.
 await fs.mkdir(dest);
 const env={...process.env,PATH:[process.env.PATH,'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].filter(Boolean).join(path.delimiter),CI:'1',FORCE_COLOR:'0',NEXT_TELEMETRY_DISABLED:'1',npm_config_yes:'true',...(cache?{npm_config_cache:cache}:{})};
 try{
  emit({kind:'stage',stage:'scaffold',message:'Downloading and running the official starter…'});
  await runner('npm',args,dest,env,emit);
  const pkg=JSON.parse(await fs.readFile(path.join(dest,'package.json'),'utf8'));
  if(!pkg.scripts?.dev)throw Error('Generator did not create a runnable starter.');
  if(o.install){emit({kind:'stage',stage:'install',message:'Installing project dependencies…'});await runner('npm',['install'],dest,env,emit);}
  if(o.git){emit({kind:'stage',stage:'git',message:'Initializing Git…'});await runner('git',['init'],dest,env,emit);}
  emit({kind:'stage',stage:'open',message:'Opening your workspace…'});return dest;
 }catch(e){throw Error(e.message+' — Partial files, if any, remain at '+dest+'. Choose another name or inspect the folder before retrying.');}
}
module.exports={validName,plan,createProject,run};
