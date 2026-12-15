import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build} from 'esbuild';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'makekit-ocr-'));
const nodeModules=process.env.OCR_TEST_NODE_MODULES||path.resolve('node_modules');
const chromium=process.env.CHROMIUM_BIN||'chromium';
const allRequests=[];
const server=createServer(async (req,res)=>{
 allRequests.push(req.url);
 try{
  const location=new URL(req.url,'http://localhost').pathname;
  const file=location==='/'?'index.html':location.slice(1);
  if(!['index.html','fixture.js','ocr/worker.min.js','ocr/tesseract-core-lstm.wasm.js','ocr/eng.traineddata.gz'].includes(file)){res.writeHead(404).end();return;}
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' blob:; style-src 'self'");
  res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.gz')?'application/octet-stream':'text/html');
  res.end(await fs.readFile(path.join(root,file)));
 }catch{res.writeHead(404).end();}
});
let proc,socket,lastError;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 await fs.mkdir(path.join(root,'ocr'));
 for(const [pkg,source,output] of [
 ['tesseract.js','dist/worker.min.js','worker.min.js'],
 ['tesseract.js-core','tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm.js'],
 ['@tesseract.js-data/eng','4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz']
 ])await fs.copyFile(path.join(nodeModules,pkg,source),path.join(root,'ocr',output));
 await fs.writeFile(path.join(root,'index.html'),'<!doctype html><meta charset="UTF-8"><script defer src="fixture.js"></script>');
 await build({stdin:{sourcefile:'fixture.mjs',resolveDir:process.cwd(),contents:`
import {ocrLocalTools as tools} from './ocr-local.mjs';
(async()=>{
const c=document.createElement('canvas'); c.width=1000;c.height=300;
const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,1000,300);
g.fillStyle='black';g.font='bold 60px Arial';
g.fillText('MakeKit reads this image.',50,115);
g.fillText('Privacy stays on your device.',50,215);
const blob=await new Promise(r=>c.toBlob(r,'image/png'));
const png=new File([blob],'test.png',{type:blob.type});
const text=await tools[0].run([png]);
const jsonResult=await tools[1].run([png]);
const json=JSON.parse(await jsonResult.blob.text());
const pre=new AbortController(); pre.abort();
let cancellation='',duringRun='',invalid='',pixels='';
try{await tools[0].run([png],'',{signal:pre.signal});}catch(e){cancellation=e.name;}
const active=new AbortController();
const cancelTimer=setTimeout(()=>active.abort(),45);
try{await tools[0].run([png],'',{signal:active.signal});}catch(e){duringRun=e.name;}finally{clearTimeout(cancelTimer);}
try{await tools[0].run([new File(['%PDF-1.7'],'test.png',{type:'image/png'})]);}catch(e){invalid=e.message;}
const oversized=new Uint8Array(await blob.arrayBuffer());
const hdr=new DataView(oversized.buffer);hdr.setUint32(16,6500);hdr.setUint32(20,6500);
try{await tools[0].run([new File([oversized],'huge.png',{type:'image/png'})]);}catch(e){pixels=e.message;}
window.done={text,json,cancellation,duringRun,invalid,pixels};
})().catch(e=>window.done={failure:e.stack});
`},nodePaths:[nodeModules],outfile:path.join(root,'fixture.js'),bundle:true,platform:'browser'});
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 proc=spawn(chromium,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--user-data-dir='+path.join(root,'profile'),'--remote-debugging-port=0',url],{stdio:'ignore'});
 proc.on('error',e=>lastError=e);
 let ports='';
 for(let i=0;i<120&&!ports;i++){if(lastError)throw lastError;ports=await fs.readFile(path.join(root,'profile','DevToolsActivePort'),'utf8').catch(()=>'');if(!ports)await pause(50);}
 assert.ok(ports,'Chromium debugging port');
 const tabs=await (await fetch('http://127.0.0.1:'+ports.split('\n')[0]+'/json/list')).json();
 socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let id=0;const pending=new Map(),external=[];
 socket.onmessage=event=>{const m=JSON.parse(event.data);if(m.method==='Network.requestWillBeSent'&&m.params.request.url.startsWith('http')&&!m.params.request.url.startsWith(url))external.push(m.params.request.url);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
 const call=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}));});
 await call('Network.enable');
 let result;
 for(let i=0;i<720&&!result;i++){const response=await call('Runtime.evaluate',{expression:'window.done',returnByValue:true});result=response.result?.result?.value;if(!result)await pause(100);}
 assert.ok(result,'OCR did not complete');
 assert.equal(result.failure,undefined,result.failure);
 assert.match(result.text,/MakeKit reads this image\./i);
 assert.match(result.text,/Privacy stays on your device\./i);
 assert.equal(result.json.width,1000);
 assert.equal(result.json.height,300);
 assert.ok(result.json.words.length>=8);
 for(const {box,confidence} of result.json.words){assert.ok(box.x0>=0&&box.y0>=0&&box.x1>box.x0&&box.y1>box.y0&&box.x1<=1000&&box.y1<=300);assert.ok(Number.isFinite(confidence)&&confidence>=0&&confidence<=100);}
 assert.equal(result.cancellation,'AbortError');
 assert.equal(result.duringRun,'AbortError');
 assert.match(result.invalid,/PDF files are not supported/);
 assert.match(result.pixels,/8 megapixels/);
 for(const req of ['/ocr/eng.traineddata.gz','/ocr/worker.min.js','/ocr/tesseract-core-lstm.wasm.js'])assert.ok(allRequests.includes(req),JSON.stringify(allRequests));
 assert.deepEqual(external,[]);
 console.log('PASS: Chromium English OCR, generated-text fixture, word boxes/confidence, PDF and oversized rejection, cancellation, and same-origin assets');
}finally{socket?.close();proc?.kill();server.close();await pause(300);await fs.rm(root,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{});}
