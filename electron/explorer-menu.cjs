// electron/explorer-menu.cjs
const path=require('node:path');
const explorer=require('./explorer.cjs');
function contextActions(rel,isDirectory,allowEdit,dispatch){
 const root=rel==='';
 const parent=isDirectory?rel:path.posix.dirname(rel)==='.'?'':path.posix.dirname(rel);
 const mutable=p=>{try{if(p)explorer.mutable(p);return true;}catch{return false;}};
 const canCreate=allowEdit&&mutable(parent),canChange=allowEdit&&!root&&mutable(rel);
 const item=(label,action,enabled=true)=>({label,enabled,click:()=>dispatch(action)});
 return [
  item('New File…','file',canCreate),
  item('New Folder…','directory',canCreate),
  {type:'separator'},
  item('Reveal in Finder','reveal'),
  item('Copy Path','copy-path'),
  item('Copy Relative Path','copy-relative-path'),
  ...(!root?[{type:'separator'},item('Rename…','rename',canChange),item('Move to Trash','trash',canChange)]:[])
 ];
}
function copiedPath(root,target,action){
 if(action==='copy-path')return target;
 if(action==='copy-relative-path')return path.relative(root,target)||'.';
 throw Error('Unsupported clipboard action.');
}
module.exports={contextActions,copiedPath};
