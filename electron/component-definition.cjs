// electron/component-definition.cjs
const ts=require('typescript');
const fs=require('node:fs/promises');
const path=require('node:path');
function inside(root,file){const rel=path.relative(root,file);return !!rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)&&!rel.split(path.sep).includes('node_modules');}
function exportedLine(source,file,exported){
 const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
 const bindings=new Map();const line=n=>tree.getLineAndCharacterOfPosition(n.getStart(tree)).line+1;
 for(const node of tree.statements){if((ts.isFunctionDeclaration(node)||ts.isClassDeclaration(node))&&node.name)bindings.set(node.name.text,node);if(ts.isVariableStatement(node))for(const d of node.declarationList.declarations)if(ts.isIdentifier(d.name))bindings.set(d.name.text,d);}
 for(const node of tree.statements){
  const mods=ts.canHaveModifiers(node)?ts.getModifiers(node)??[]:[];
  const exportedNode=mods.some(m=>m.kind===ts.SyntaxKind.ExportKeyword);
  if(exported==='default'&&exportedNode&&mods.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword))return line(node);
  if(exported==='default'&&ts.isExportAssignment(node))return ts.isIdentifier(node.expression)&&bindings.has(node.expression.text)?line(bindings.get(node.expression.text)):line(node);
  if(exportedNode&&node.name?.text===exported)return line(node);
  if(exportedNode&&ts.isVariableStatement(node))for(const d of node.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.name.text===exported)return line(d);
  if(ts.isExportDeclaration(node)&&!node.moduleSpecifier&&node.exportClause&&ts.isNamedExports(node.exportClause)){for(const spec of node.exportClause.elements)if(spec.name.text===exported){const local=(spec.propertyName??spec.name).text;if(bindings.has(local))return line(bindings.get(local));}}
 }
 return null;
}
async function resolveComponent(root,importer,reference){
 root=await fs.realpath(root);importer=await fs.realpath(importer);if(!inside(root,importer))throw Error('Importer is outside the editable project.');
 if(reference?.kind==='local')return {file:path.relative(root,importer),line:reference.line};
 if(reference?.kind!=='import'||typeof reference.module!=='string')throw Error('No static component binding.');
 const config=ts.findConfigFile(path.dirname(importer),ts.sys.fileExists,'tsconfig.json')??ts.findConfigFile(path.dirname(importer),ts.sys.fileExists,'jsconfig.json');
 let options={moduleResolution:ts.ModuleResolutionKind.Bundler,allowJs:true,jsx:ts.JsxEmit.Preserve};
 if(config&&inside(root,config)){const data=ts.readConfigFile(config,ts.sys.readFile);if(!data.error){const parsed=ts.parseJsonConfigFileContent(data.config,ts.sys,path.dirname(config));options={...options,...parsed.options};}}
 const found=ts.resolveModuleName(reference.module,importer,options,ts.sys).resolvedModule;
 if(!found||found.isExternalLibraryImport)throw Error('No local component definition could be resolved.');
 const target=await fs.realpath(found.resolvedFileName);
 if(!inside(root,target)||! /\.(tsx|jsx|ts|js)$/.test(target)||/\.d\.ts$/.test(target))throw Error('Definition is outside the editable project.');
 const source=await fs.readFile(target,'utf8');
 const line=exportedLine(source,target,reference.exported);
 if(line===null)throw Error('Re-exported or dynamic component definition is not supported.');
 return {file:path.relative(root,target),line};
}
module.exports={resolveComponent,exportedLine};
