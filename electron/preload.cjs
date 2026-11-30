// electron/preload.cjs
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('studio',{
 previewStart:()=>ipcRenderer.invoke('preview:start'),
 previewStop:()=>ipcRenderer.invoke('preview:stop'),
 previewBounds:rect=>ipcRenderer.invoke('preview:bounds',rect),
 previewShow:visible=>ipcRenderer.invoke('preview:show',visible),
 previewReload:()=>ipcRenderer.invoke('preview:reload'),
 onPreview:callback=>{const listener=(_event,data)=>callback(data);ipcRenderer.on('preview:state',listener);return ()=>ipcRenderer.removeListener('preview:state',listener);},
 recent:()=>ipcRenderer.invoke('project:recent'),
 openRecent:folder=>ipcRenderer.invoke('project:open-recent',folder),
 destination:()=>ipcRenderer.invoke('project:destination'),
 create:options=>ipcRenderer.invoke('project:create',options),
 onSetup:callback=>{const listener=(_event,data)=>callback(data);ipcRenderer.on('project:setup-progress',listener);return ()=>ipcRenderer.removeListener('project:setup-progress',listener);},
 close:()=>ipcRenderer.invoke('project:close'),
 open:()=>ipcRenderer.invoke('project:open'),
 demo:()=>ipcRenderer.invoke('project:demo'),
 createEntry:options=>ipcRenderer.invoke('explorer:create',options),
 renameEntry:options=>ipcRenderer.invoke('explorer:rename',options),
 trashEntry:rel=>ipcRenderer.invoke('explorer:trash',rel),
 revealEntry:rel=>ipcRenderer.invoke('explorer:reveal',rel),
 entries:folder=>ipcRenderer.invoke('explorer:entries',folder),
 list:()=>ipcRenderer.invoke('project:list'),
 diagnostics:(rel,source)=>ipcRenderer.invoke('project:diagnostics',{rel,source}),
 read:path=>ipcRenderer.invoke('project:read',path),
 write:(path,source,revision)=>ipcRenderer.invoke('project:write',{path,source,revision}),
 edit:(path,operation)=>ipcRenderer.invoke('project:edit',{path,operation})
});
