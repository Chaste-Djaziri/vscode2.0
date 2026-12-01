// tests/component-definition.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {inspect}=require('../electron/source-engine.cjs');
const {resolveComponent,exportedLine}=require('../electron/component-definition.cjs');
test('resolve a real local component through the project TypeScript alias',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'studio-component-'));try{await fs.mkdir(path.join(root,'src'));const file=path.join(root,'src','page.tsx');await fs.writeFile(path.join(root,'tsconfig.json'),JSON.stringify({compilerOptions:{baseUrl:'.',paths:{'@/*':['src/*']},moduleResolution:'bundler'}}));const source='import Card from "@/Card"; export default function Page(){return <Card/>}';await fs.writeFile(file,source);await fs.writeFile(path.join(root,'src','Card.tsx'),'// component\nexport default function Card(){return <div/>}');const reference=inspect(source).nodes[0].reference;assert.deepEqual(await resolveComponent(root,file,reference),{file:path.join('src','Card.tsx'),line:2});assert.equal(exportedLine('const X=()=>null;\nexport {X as Card};','Card.tsx','Card'),1);}finally{await fs.rm(root,{recursive:true,force:true});}});
