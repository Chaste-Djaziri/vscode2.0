// tests/live-preview.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {devCommand}=require('../electron/live-preview.cjs');
test('Next dev server uses explicit loopback and port',()=>assert.deepEqual(devCommand({scripts:{dev:'next dev'},dependencies:{next:'16'}},4000),['run','dev','--','--hostname','127.0.0.1','--port','4000']));
test('Vite dev server requires the chosen port',()=>assert.deepEqual(devCommand({scripts:{dev:'vite'},devDependencies:{vite:'7'}},4001),['run','dev','--','--host','127.0.0.1','--port','4001','--strictPort']));
test('unsupported projects and missing dev scripts are rejected',()=>{assert.throws(()=>devCommand({scripts:{dev:'custom'}},4000),/supports/);assert.throws(()=>devCommand({dependencies:{next:'16'}},4000),/no npm dev/);});

test('canvas routes are restricted to the running loopback origin',()=>{const {localRoute}=require('../electron/live-preview.cjs');const origin='http://127.0.0.1:4000';assert.equal(localRoute(origin,'/about?x=1#top'),origin+'/about?x=1#top');for(const r of ['//example.com','/\\example.com','https://example.com','/a b'])assert.throws(()=>localRoute(origin,r));});
