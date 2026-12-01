// tests/application-menu.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {applicationMenu}=require('../electron/application-menu.cjs');
test('native File menu dispatches all project commands with distinct shortcuts',()=>{
 const actions=[],menu=applicationMenu(action=>actions.push(action),'darwin');
 assert.equal(menu[0].role,'appMenu');
 const items=menu.find(item=>item.label==='File').submenu.filter(item=>item.click);
 assert.deepEqual(items.map(item=>item.label),['New Project…','Open Project…','Open Demo Workspace']);
 for(const item of items)item.click();
 assert.deepEqual(actions,['new','open','demo']);
 assert.deepEqual(items.filter(item=>item.accelerator).map(item=>item.accelerator),['CommandOrControl+Shift+N','CommandOrControl+O']);
 assert.ok(menu.some(item=>item.role==='editMenu'));
});
