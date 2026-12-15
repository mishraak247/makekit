import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {validateFormPhoto,verifyFormPhoto,prepareFormPhoto} from './form-photo.mjs';

assert.deepEqual(validateFormPhoto({width:' 120 ',height:180,minBytes:'2000',maxBytes:10_000}),{width:120,height:180,minBytes:2000,maxBytes:10000,fit:'exact',background:'#ffffff'});
assert.throws(()=>validateFormPhoto({width:'12.1',height:100}),/Width/);
assert.throws(()=>validateFormPhoto({width:4000,height:3000}),/megapixels/);
assert.throws(()=>validateFormPhoto({width:2,height:2,minBytes:100,maxBytes:50}),/minimum/);
assert.throws(()=>validateFormPhoto({width:2,height:2,fit:'stretch'}),/Choose exact/);
const opts={width:2,height:2};const ctrl=new AbortController();ctrl.abort();
await assert.rejects(prepareFormPhoto(new Blob(['x']),opts,{signal:ctrl.signal}),{name:'AbortError'});
await assert.rejects(prepareFormPhoto(new Blob([]),opts),/nonempty/);
await assert.rejects(prepareFormPhoto(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'],{type:'image/jpeg'}),opts),/readable/);
await assert.rejects(verifyFormPhoto(new Blob(['\xff\xd8corrupt-jpeg\xff\xd9']),opts),/readable/);
console.log('Form Photo Node validation, malformed input and cancellation checks passed.');
if(!process.env.CHROMIUM)process.exit(0);

const temp=await mkdtemp(join(tmpdir(),'makekit-form-photo-'));let chrome,ws;
try{
 const built=await build({entryPoints:[fileURLToPath(new URL('./form-photo.mjs',import.meta.url))],bundle:true,write:false,platform:'browser',format:'iife',globalName:'PhotoTool'});
 await writeFile(join(temp,'runner.html'),`<!doctype html><meta charset=utf-8><script>${built.outputFiles[0].text}</script>`);
 const program=`(async()=>{
  const fixture=async(w,h,noise=false)=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
   if(noise){const d=g.createImageData(w,h);let z=10;for(let i=0;i<d.data.length;i+=4){for(let j=0;j<3;j++){z=(Math.imul(1664525,z)+1013904223)|0;d.data[i+j]=z>>>24;}d.data[i+3]=255;}g.putImageData(d,0,0);}
   else{g.fillStyle='#ff0000';g.fillRect(0,0,w/4,h);g.fillStyle='#009900';g.fillRect(w/4,0,w/2,h);g.fillStyle='#0000ff';g.fillRect(w*3/4,0,w/4,h);}
   return new File([await new Promise(y=>c.toBlob(y,'image/png'))],'../Profile Photo.png',{type:'image/png'});
  };
  const tile=await fixture(80,40),exact={width:80,height:40,fit:'exact'},small={width:50,height:50};
  let refused=false;try{await PhotoTool.prepareFormPhoto(tile,small);}catch(e){refused=e.message.includes('aspect ratio');}
  if(!refused)throw Error('Aspect mismatch was accepted.');
  for(const fit of ['contain','cover']){
   const r=await PhotoTool.prepareFormPhoto(tile,{...small,fit});
   if(r.name!=='profile-photo-ready.jpg'||r.report.width!==50||r.report.height!==50)throw Error('Unexpected name or output geometry');
   const p=await PhotoTool.verifyFormPhoto(r.blob,{...small,fit});if(!p.ok||p.bytes!==r.blob.size)throw Error('Output did not verify.');
   const bitmap=await createImageBitmap(r.blob),c=document.createElement('canvas');c.width=50;c.height=50;
   const g=c.getContext('2d');g.drawImage(bitmap,0,0);bitmap.close();
   const top=g.getImageData(25,2,1,1).data;
   if(fit==='contain'&&top.slice(0,3).some(x=>x<245))throw Error('Contain must have a white matte.');
   if(fit==='cover'&&!(top[1]>125&&top[0]<40&&top[2]<40))throw Error('Cover must fill using the cropped source center.');
   if((await PhotoTool.verifyFormPhoto(r.blob,{width:51,height:50})).ok)throw Error('Wrong dimensions verified');
   if((await PhotoTool.verifyFormPhoto(r.blob,{...small,minBytes:r.blob.size+1})).ok)throw Error('Wrong byte length verified');
   try{await PhotoTool.verifyFormPhoto(r.blob.slice(0,-2),small);throw Error('Truncated JPEG verified');}catch(e){if(!e.message.includes('end marker'))throw e;}
  }
  const raw=await PhotoTool.prepareFormPhoto(tile,exact);
  const reused=await PhotoTool.prepareFormPhoto(new File([raw.blob],'a.jpg',{type:'application/octet-stream'}),exact);
  if(reused.report.sourceWidth!==80)throw Error('JPEG source not detected by data.');
  const noisy=await fixture(160,120,true),o={width:160,height:120,minBytes:3000,maxBytes:12000},progress=[];
  const result=await PhotoTool.prepareFormPhoto(noisy,o,{onProgress:x=>progress.push(x)});
  if(result.blob.size<3000||result.blob.size>12000||progress.length<=1||result.report.quality>=1)throw Error('Quality search did not fit both limits.');
  try{await PhotoTool.prepareFormPhoto(tile,{...exact,maxBytes:10});throw Error('An impossible max was accepted.');}
  catch(e){if(e.name!=='FormPhotoError'||!e.report||!e.message.includes('No padding'))throw e;}
  try{await PhotoTool.prepareFormPhoto(tile,{...exact,minBytes:50000,maxBytes:50001});throw Error('An impossible min was accepted.');}
  catch(e){if(e.name!=='FormPhotoError'||!(e.report.largestTriedBytes<50000))throw e;}
  const a=new AbortController();
  try{await PhotoTool.prepareFormPhoto(noisy,o,{signal:a.signal,onProgress:()=>a.abort()});throw Error('Cancel was ignored');}
  catch(e){if(e.name!=='AbortError')throw e;}
  return 'exact refusal, contain matte, cover crop, JPEG reimport, byte-band search, impossible min/max, encoded header verification, truncation, and cancellation';
 })()`;
 const profile=join(temp,'profile');
 chrome=spawn(process.env.CHROMIUM,['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,pathToFileURL(join(temp,'runner.html')).href],{stdio:'ignore'});
 let socket;
 for(let i=0;i<100;i++){try{const p=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];const tabs=await(await fetch('http://127.0.0.1:'+p+'/json')).json();socket=tabs.find(t=>t.url.endsWith('/runner.html'))?.webSocketDebuggerUrl;if(socket)break;}catch{}await new Promise(r=>setTimeout(r,70));}
 assert.ok(socket,'Chromium target was not reachable.');
 ws=new WebSocket(socket);
 await new Promise((yes,no)=>{ws.onopen=yes;ws.onerror=no;});
 const result=await new Promise((yes,no)=>{const timeout=setTimeout(()=>no(Error('Chromium timed out.')),25000);ws.onmessage=e=>{const r=JSON.parse(e.data);if(r.id!==1)return;clearTimeout(timeout);if(r.error||r.result.exceptionDetails)no(Error(JSON.stringify(r.error||r.result.exceptionDetails)));else yes(r.result.result.value);};ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:program,awaitPromise:true,returnByValue:true}}));});
 console.log('Form Photo native Chromium passed: '+result+'.');
}finally{ws?.close();chrome?.kill();if(chrome)await new Promise(r=>setTimeout(r,350));await rm(temp,{force:true,recursive:true});}
