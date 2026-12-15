import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const root=mkdtemp(join(tmpdir(),'makekit-batch-doc-test-'));
const profile=await root;
const packed=(await build({entryPoints:['documents-batch.browser-cases.mjs'],bundle:true,platform:'browser',format:'esm',write:false,external:['./vendor/*']})).outputFiles[0].contents;
const pack=(await build({entryPoints:['documents-batch.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitDocumentsBatch',write:false})).outputFiles[0].contents;
const html='<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'wasm-unsafe-eval\'; style-src \'self\'; img-src \'self\' blob: data:; connect-src \'self\'; worker-src \'self\'; object-src \'none\'; base-uri \'none\'"></head><body><pre id="out"></pre><script src="/error.js"></script><script src="/vendor/pdf-lib.min.js"></script><script src="/documents-batch.js"></script><script type="module" src="/test.mjs"></script></body></html>';
const requests=[];
const types={'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname; requests.push(path);
 try{
   if(path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}
   else if(path==='/error.js'){res.setHeader('Content-Type','application/javascript');res.end("window.addEventListener('error',e=>{testResult={ok:false,error:e.error?.stack||e.message||e.target?.src||'page error'}},true); window.addEventListener('unhandledrejection',e=>{testResult={ok:false,error:e.reason?.stack||String(e.reason)}});");}
   else if(path==='/documents-batch.js'){res.setHeader('Content-Type','application/javascript');res.end(pack);}
   else if(path==='/test.mjs'){res.setHeader('Content-Type','application/javascript');res.end(packed);}
   else if(/^\/(vendor|ocr)\/[A-Za-z0-9_./-]+$/.test(path)&&!path.includes('..')){res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');if(path.startsWith('/ocr/'))res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");res.end(await readFile(resolve('dist'+path)));}
   else{res.statusCode=404;res.end('not found');}
 }catch{res.statusCode=404;res.end('not found');}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const testUrl='http://127.0.0.1:'+server.address().port+'/';
const exe=process.env.MAKEKIT_TEST_CHROMIUM||'chromium';
const child=spawn(exe,['--headless','--no-sandbox','--disable-dev-shm-usage','--no-proxy-server','--remote-debugging-port=0','--user-data-dir='+profile,testUrl],{stdio:['ignore','ignore','pipe']});
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
let logs='',childSpawnError;child.once('error',e=>{childSpawnError=e;});child.stderr.on('data',d=>{logs+=d;});
let ws;
try{
 let port;
 for(let i=0;i<140;i++){if(childSpawnError)throw childSpawnError;try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(port)break;}catch{}await wait(100);}
 assert.ok(port,'Chromium did not start: '+logs.slice(-2000));
 let target;
 for(let i=0;i<200;i++){const data=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());target=data.find(t=>t.type==='page'&&t.url===testUrl);if(target)break;await wait(100);}
 assert.ok(target,'No browser page for '+testUrl);
 ws=new WebSocket(target.webSocketDebuggerUrl);await once(ws,'open');
 async function call(id,expression){
   return await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{ws.removeEventListener('message',listen);reject(Error('DevTools timed out'));},3500);
     function listen(e){const x=JSON.parse(e.data);if(x.id===id){clearTimeout(timer);ws.removeEventListener('message',listen);resolve(x.result?.result?.value);}}
     ws.addEventListener('message',listen);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));
   });
 }
 let result;
 for(let i=1;i<751;i++){result=await call(i,'globalThis.testResult');if(result)break;await wait(100);}
 if(!result)console.log({requests,body:await call(1000,'document.body?.innerText')});
 assert.ok(result?.ok,result?.error||'No browser test result: '+logs.slice(-2200));
 console.log(JSON.stringify(result,null,2));
}finally{
 ws?.close();child.kill();if(child.pid&&child.exitCode===null&&child.signalCode===null)await Promise.race([once(child,'exit'),wait(3000)]);server.close();await rm(profile,{recursive:true,force:true,maxRetries:6});
}
