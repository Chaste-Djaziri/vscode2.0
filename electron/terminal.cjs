// electron/terminal.cjs
const {spawn}=require('node:child_process');
const {StringDecoder}=require('node:string_decoder');
const path=require('node:path');
function validId(id){return typeof id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(id);}
function size(cols,rows){if(!Number.isInteger(cols)||!Number.isInteger(rows))throw Error('Invalid terminal size.');return [Math.max(2,Math.min(500,cols)),Math.max(2,Math.min(300,rows))];}
function spawnTerminal(root,cols,rows,spawnFn=spawn){
 const [c,r]=size(cols,rows);
 const env={...process.env,PATH:[process.env.PATH,'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin'].filter(Boolean).join(path.delimiter),TERM:'xterm-256color',COLORTERM:'truecolor'};
 delete env.ELECTRON_RUN_AS_NODE;
 return spawnFn('python3',['-u',path.join(__dirname,'pty-bridge.py'),'/bin/zsh',String(c),String(r)],{cwd:root,env,shell:false,stdio:['pipe','pipe','pipe']});
}
class LocalTerminal{
 constructor(emit){this.emit=emit;this.current=null;}
 start(root,id,cols,rows){
  if(process.platform!=='darwin')throw Error('Integrated terminal currently supports macOS.');
  if(!root||!validId(id))throw Error('Open a project before starting a terminal.');
  this.stop();const child=spawnTerminal(root,cols,rows),decoder=new StringDecoder('utf8');
  const current={id,child};this.current=current;
  const output=data=>{if(this.current===current)this.emit({id,kind:'data',data});};
  child.stdout.on('data',chunk=>output(decoder.write(chunk)));
  child.stderr.on('data',chunk=>output(chunk.toString()));
  child.stdin.on('error',()=>{});
  child.once('error',e=>{if(this.current!==current)return;this.current=null;this.emit({id,kind:'exit',message:'Unable to start local terminal: '+e.message+'. Install Python 3 if it is missing.'});});
  child.once('close',(code,signal)=>{if(this.current!==current)return;output(decoder.end());this.current=null;this.emit({id,kind:'exit',message:'Terminal exited ('+(code??signal)+').'});});
  return id;
 }
 send(id,message){const run=this.current;if(!run||run.id!==id)return;if(run.child.stdin.writableLength>1024*1024)throw Error('Terminal input buffer is full.');run.child.stdin.write(JSON.stringify(message)+'\n');}
 input(id,data){if(typeof data!=='string'||data.length>65536)throw Error('Invalid terminal input.');this.send(id,{kind:'input',data});}
 resize(id,cols,rows){const [c,r]=size(cols,rows);this.send(id,{kind:'resize',cols:c,rows:r});}
 stop(id){const run=this.current;if(!run||id&&run.id!==id)return;this.current=null;run.child.stdin.end();try{run.child.kill('SIGTERM');}catch{}this.emit({id:run.id,kind:'exit',message:'Terminal stopped.'});}
}
module.exports={LocalTerminal,spawnTerminal,size};
