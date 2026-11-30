// tests/design-runtime.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {matchElements,script}=require('../electron/design-runtime.cjs');
const el=(attrs={},text='',parentElement=null)=>({getAttribute:k=>attrs[k]??null,textContent:text,childElementCount:0,parentElement});
test('matches unique literal DOM signatures and normalizes class order',()=>{const a=el({class:'gap-4 flex'}),b=el({},'Hello',a);const doc={querySelectorAll:t=>t==='main'?[a]:[b]};const nodes=[{id:'1',tag:'main',attrs:{class:'flex gap-4'}},{id:'2',tag:'h1',attrs:{},text:'Hello',parentId:'1'}];assert.equal(matchElements(nodes,doc).get('2'),b);assert.equal(matchElements(nodes,doc).get('1'),a);});
test('rejects repeated DOM matches and competing source nodes',()=>{const a=el({},'Same'),b=el({},'Same');const n={id:'1',tag:'p',attrs:{},text:'Same'};assert.equal(matchElements([n],{querySelectorAll:()=>[a,b]}).size,0);assert.equal(matchElements([n,{...n,id:'2'}],{querySelectorAll:()=>[a]}).size,0);});
test('isolated script is valid JavaScript',()=>assert.doesNotThrow(()=>new Function(script({enabled:true,version:1,nodes:[]}))));
