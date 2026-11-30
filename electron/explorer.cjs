// electron/explorer.cjs
const fs=require('node:fs/promises');
const path=require('node:path');
const hidden=new Set(['.git','.DS_Store','.env','.env.local','.env.production','.env.development']);
const generated=new Set(['node_modules','.next','dist','build','.npm-cache','.turbo','coverage']);
const editable=name=>/\.(tsx|jsx|ts|js|mjs|cjs|css|scss|sass|less|json|jsonc|md|mdx|html|htm|txt|svg|xml|yaml|yml|toml|graphql|sql|sh|py|vue|svelte|ini|conf|lock|gitignore|npmignore|editorconfig|prettierrc|eslintrc)$/i.test(name)||['README','LICENSE','Dockerfile','Makefile','.gitignore','.npmignore','.editorconfig','.prettierrc','.eslintrc'].includes(name);
function validate(rel){if(typeof rel!=='string'||path.isAbsolute(rel)||rel.includes('\\')||rel.includes('\0')||rel.split('/').some(s=>!s||s==='.'||s==='..'||hidden.has(s)||/^\.env(?:\.|$)/.test(s)))throw Error('Invalid or protected project path.');return rel;}
async function resolve(root,rel){if(!root)throw Error('Open a project first.');validate(rel);const base=await fs.realpath(root);let current=base;for(const part of rel.split('/')){current=path.join(current,part);const s=await fs.lstat(current);if(s.isSymbolicLink())throw Error('Symbolic links are not supported.');}if(!current.startsWith(base+path.sep))throw Error('Outside workspace.');return current;}
async function entries(root,rel=''){if(!root)throw Error('Open a project first.');const folder=rel?await resolve(root,rel):root;const list=await fs.readdir(folder,{withFileTypes:true});return list.filter(e=>!hidden.has(e.name)&&!/^\.env(?:\.|$)/.test(e.name)&&!e.isSymbolicLink()&&(e.isDirectory()||e.isFile())).map(e=>({name:e.name,path:rel?rel+'/'+e.name:e.name,type:e.isDirectory()?'directory':'file',generated:generated.has(e.name),editable:e.isFile()&&editable(e.name)})).sort((a,b)=>a.type!==b.type?(a.type==='directory'?-1:1):a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));}
module.exports={entries,resolve,validate,editable,generated};
