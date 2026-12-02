const fs=require('node:fs');
const path=require('node:path');
const directory=path.join(__dirname,'../src/component-library');
const files=fs.readdirSync(directory).filter(file=>/^\d{2}[a-z0-9]*-[a-z-]+\.json$/.test(file)).sort();
const through=prefix=>files.filter(file=>file.startsWith(prefix)).flatMap(file=>require(path.join(directory,file)));
const headerLibrary=through('01');
const sectionLibrary=through('02');
const designLibrary=files.filter(file=>Number(file.slice(0,2))>=3).flatMap(file=>require(path.join(directory,file)));
const headerIds=new Set(headerLibrary.map(preset=>preset.id));
const all=[...headerLibrary,...sectionLibrary,...designLibrary];
const trees=new Map(all.map(preset=>[preset.id,preset.tree]));
if(trees.size!==all.length)throw Error('Component library contains duplicate preset IDs.');

const voidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const escapeText=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\{/g,'&#123;').replace(/\}/g,'&#125;');
function presetJsx(tree){
 const attrs=Object.entries(tree.props??{}).map(([key,value])=>key==='style'?'style={{'+Object.entries(value).map(([k,v])=>k+': '+JSON.stringify(v)).join(', ')+'}}':typeof value==='string'?key+'="'+escapeText(value).replace(/"/g,'&quot;')+'"':key+'={'+JSON.stringify(value)+'}').join(' ');
 const start='<'+tree.tag+(attrs?' '+attrs:'');
 if(voidTags.has(tree.tag))return start+' />';
 const children=typeof tree.children==='string'?escapeText(tree.children):(tree.children??[]).map(presetJsx).join('');
 return start+'>'+children+'</'+tree.tag+'>';
}
function isHeaderPreset(id){return headerIds.has(id);}
function isLibraryPreset(id){return trees.has(id);}
function getPresetTree(id){return trees.get(id);}

module.exports={headerLibrary,sectionLibrary,designLibrary,isHeaderPreset,isLibraryPreset,getPresetTree,presetJsx};
