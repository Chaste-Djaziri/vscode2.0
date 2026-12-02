const assert=require('node:assert/strict');
const {designLibrary}=require('../electron/component-library.cjs');
const {edit}=require('../electron/source-engine.cjs');
const {descriptors}=require('../electron/design-mapping.cjs');
const {matchElements}=require('../electron/design-runtime.cjs');

const geometry=`(()=>{
 const root=document.querySelector('main > [data-studio-item]'),bounds=root.getBoundingClientRect();
 return {width:innerWidth,scroll:document.documentElement.scrollWidth,height:bounds.height,
  overflow:Array.from(root.querySelectorAll('[data-studio-item]')).filter(node=>{
   if(node.tagName==='OPTION'||node.tagName==='LEGEND')return false;
   const box=node.getBoundingClientRect();
   return box.width>0&&(box.left<bounds.left-1||box.right>bounds.right+1);
  }).map(node=>node.getAttribute('data-studio-name'))};
})()`;
async function verifyCatalog(wc,fixture,htmlFor,update){
 const doc=descriptors(fixture);
 const viewport=width=>wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
 const load=source=>wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(htmlFor(source)));
 for(const preset of designLibrary){
  const source=edit(fixture,{revision:doc.revision,id:doc.nodes[0].id,kind:'insert',value:preset.id});
  const mapping=descriptors(source);
  await load(source);
  for(const width of [1440,960,768,390,320]){
   await viewport(width);
   const result=await wc.executeJavaScript(geometry);
   assert.equal(result.width,width);
   assert.ok(result.height>0&&result.scroll<=width+1&&result.overflow.length===0,preset.id+' at '+width+': '+JSON.stringify(result));
  }
  const ids=await wc.executeJavaScript('Array.from(('+matchElements.toString()+')('+JSON.stringify(mapping.nodes)+',document).keys())');
  assert.equal(ids.length,mapping.nodes.length,preset.id+' maps every named layer');
 }
 await viewport(800);
 for(const [preset,selector] of [['layoutautogrid','[data-studio-name="Auto-fit grid"]'],['formcontact','form input[type="email"]'],['mediavideo','figure video[controls]']]){
  await load(fixture);await update();
  const data={items:[{mimeType:'application/x-studio-component',data:preset}],dragOperationsMask:1};
  for(const type of ['dragEnter','dragOver','drop'])await wc.debugger.sendCommand('Input.dispatchDragEvent',{type,x:120,y:80,data});
  const event=(await update()).find(e=>e.kind==='insert');assert.equal(event?.value,preset,preset+' drag event');assert.equal(event?.id,doc.nodes[0].id);
  await load(edit(fixture,{...event,revision:doc.revision}));
  assert.ok(await wc.executeJavaScript('!!document.querySelector('+JSON.stringify(selector)+')'),preset+' rendered after drag');
 }
 console.log('PASS: 63 catalog presets at five viewport widths, mapped JSX, and trusted drops for layouts, forms and media');
}
module.exports={verifyCatalog};
