// electron/application-menu.cjs
function applicationMenu(dispatch,platform=process.platform){
 const command=(label,action,accelerator)=>({label,accelerator,click:()=>dispatch(action)});
 return [
  ...(platform==='darwin'?[{role:'appMenu'}]:[]),
  {label:'File',submenu:[
   command('New Project…','new','CommandOrControl+Shift+N'),
   command('Open Project…','open','CommandOrControl+O'),
   {type:'separator'},
   command('Open Demo Workspace','demo'),
   ...(platform!=='darwin'?[{type:'separator'},{role:'quit'}]:[])
  ]},
  {role:'editMenu'},{role:'viewMenu'},{role:'windowMenu'}
 ];
}
module.exports={applicationMenu};
