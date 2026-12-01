// tests/explorer-menu.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contextActions,copiedPath}=require('../electron/explorer-menu.cjs');
const items=(rel,dir,edit=true,dispatch=()=>{})=>contextActions(rel,dir,edit,dispatch).filter(x=>x.click);
test('root and directory menus create in the selected context and protect the root',()=>{
 const actions=[];const root=items('',true,true,a=>actions.push(a));
 assert.deepEqual(root.map(x=>x.label),['New File…','New Folder…','Reveal in Finder','Copy Path','Copy Relative Path']);
 root[0].click();root[1].click();assert.deepEqual(actions,['file','directory']);
 assert.ok(items('src',true).find(x=>x.label==='Rename…').enabled);
});
test('read-only and generated directories cannot be mutated',()=>{
 for(const item of items('node_modules/pkg',true))if(!['Reveal in Finder','Copy Path','Copy Relative Path'].includes(item.label))assert.equal(item.enabled,false);
 assert.equal(items('src/page.tsx',false,false)[0].enabled,false);
});

test('absolute and relative clipboard paths preserve the selected item, including the root',()=>{
 const root='/Users/example/project',target=root+'/src/page.tsx';
 assert.equal(copiedPath(root,target,'copy-path'),target);
 assert.equal(copiedPath(root,target,'copy-relative-path'),'src/page.tsx');
 assert.equal(copiedPath(root,root,'copy-path'),root);
 assert.equal(copiedPath(root,root,'copy-relative-path'),'.');
 assert.ok(items('src',true,false).find(x=>x.label==='Copy Path').enabled);
});
