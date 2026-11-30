// electron/diagnostics-worker.cjs
const {parentPort,workerData}=require('node:worker_threads');
try{parentPort.postMessage({problems:require('./diagnostics.cjs').checkFile(workerData.root,workerData.file,workerData.source)});}catch(e){parentPort.postMessage({error:e.message});}
