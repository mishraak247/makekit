import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {unzipSync,strFromU8} from 'fflate';
import {validateCreator,createPack,creatorLimits} from './workbench-creator.mjs';

assert.deepEqual(validateCreator({maxWidth:'100',format:' JPG ',prefix:'../../ Câmera > ROLL 1'}),{maxWidth:100,maxHeight:1600,format:'jpeg',quality:.85,prefix:'camera-roll-1'});
assert.throws(()=>validateCreator({maxHeight:1.5}),/whole number/);
assert.throws(()=>validateCreator({format:'__proto__'}),/Choose JPEG/);
assert.throws(()=>validateCreator({quality:Infinity}),/Quality/);
assert.throws(()=>validateCreator({prefix:'a'.repeat(257)}),/shorter/);
await assert.rejects(createPack([]),/Choose 1/);
await assert.rejects(createPack(Array(31).fill(new File(['0'],'x.png'))),/Choose 1/);
const fake={size:creatorLimits.maxInputBytes+1,slice(){throw Error('Should not read oversized batch');}};
await assert.rejects(createPack([fake]),/100 MB/);
const stop=new AbortController();stop.abort();
await assert.rejects(createPack([new File(['0'],'x.png')],{}, {signal:stop.signal}),{name:'AbortError'});

const fakePng=new Uint8Array(33),d=new DataView(fakePng.buffer);
for(const [p,n] of [[0,0x89504e47],[4,0x0d0a1a0a],[8,13],[12,0x49484452],[16,16000],[20,16000]])d.setUint32(p,n);
const failSet=await createPack([new File([''],'empty.png'),new File(['<svg/>'],'malicious.png',{type:'image/png'}),new File([fakePng],'oversized.png')]);
assert.deepEqual(failSet.rows.map(x=>x.status),['failed','failed','failed']);
assert.match(failSet.rows[0].error,/empty/);
assert.match(failSet.rows[1].error,/SVG/);
assert.match(failSet.rows[2].error,/megapixel/);
const unpack=unzipSync(new Uint8Array(await failSet.blob.arrayBuffer()));
assert.deepEqual(Object.keys(unpack),['report.json']);
assert.equal(JSON.parse(strFromU8(unpack['report.json'])).failed,3);
console.log('Creator Pack Node validation, cancellation, batch bounds and corrupt-header tests passed.');

if(!process.env.CHROMIUM){console.log('Set CHROMIUM to test real resizing, formats, pixels, and ZIP in the browser.');process.exit(0);}
const temp=await mkdtemp(join(tmpdir(),'makekit-creator-'));
let chrome,ws;
try{
 const built=await build({stdin:{contents:`export * from './workbench-creator.mjs'; export {unzipSync,strFromU8} from 'fflate';`,resolveDir:fileURLToPath(new URL('.',import.meta.url))},bundle:true,write:false,platform:'browser',format:'iife',globalName:'TestKit'});
 await writeFile(join(temp,'runner.html'),`<!doctype html><meta charset=utf-8><script>${built.outputFiles[0].text}</script>`);
 const program=`(async()=>{
  const fixture=async(w,h,name='input.png',type='image/png')=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
   g.fillStyle='#4488cc';g.fillRect(w/2,0,w/2,h);
   const b=await new Promise(y=>c.toBlob(y,type));return new File([b],name,{type});
  };
  const a=await fixture(80,40,'first.png'),b=await fixture(20,40,'second.png'),bad=new File(['<svg/>'],'unsupported.svg');
  const progress=[];
  const p=await TestKit.createPack([a,bad,b],{maxWidth:40,maxHeight:40,format:'png',prefix:'../Câmera'}, {onProgress:x=>progress.push(x)});
  if(progress.length!==3||progress[0].done!==1||progress.at(-1).done!==3||p.report.succeeded!==2||p.report.failed!==1)throw Error('Bad progressive result');
  if(p.rows[0].width!==40||p.rows[0].height!==20||p.rows[2].width!==20||p.rows[2].height!==40)throw Error('Bad fit or upscaling');
  const zip=TestKit.unzipSync(new Uint8Array(await p.blob.arrayBuffer())),keys=Object.keys(zip);
  if(keys.join(',')!=='camera-001.png,camera-003.png,report.json')throw Error('Bad ZIP names');
  const embedded=JSON.parse(TestKit.strFromU8(zip['report.json']));
  if(p.outputBytes!==zip[keys[0]].length+zip[keys[1]].length||embedded.rows[1].status!=='failed')throw Error('Bad ZIP report');
  for(const format of ['jpeg','webp','png']){
   const r=await TestKit.createPack([a],{format});const row=r.rows[0];
   if(row.status!=='ok'||row.format!==format)throw Error('Bad '+format+' '+row.error);
   const z=TestKit.unzipSync(new Uint8Array(await r.blob.arrayBuffer()));
   const bmp=await createImageBitmap(new Blob([z[row.outputName]],{type:'image/'+format}));
   const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const g=c.getContext('2d');g.drawImage(bmp,0,0);bmp.close();
   const pixel=g.getImageData(1,1,1,1).data;
   if(format==='jpeg'&&pixel[0]<245)throw Error('JPEG must matte transparency to white');
   if(format!=='jpeg'&&pixel[3]!==0)throw Error('Alpha was lost');
   if(format!=='png'){
    const again=await TestKit.createPack([new File([z[row.outputName]],row.outputName,{type:'application/octet-stream'})],{format:'png'});
    if(again.report.failed)throw Error('Failed input header parsing for '+format);
   }
  }
  const normal=HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob=function(cb){return normal.call(this,cb,'image/png');};
  try{const r=await TestKit.createPack([a],{format:'webp'});if(r.rows[0].format!=='png'||!r.rows[0].warning.includes('instead of WEBP'))throw Error('Format fallback was not reported');}
  finally{HTMLCanvasElement.prototype.toBlob=normal;}
  const ctrl=new AbortController();let canceled=false;
  try{await TestKit.createPack([a,b],{}, {signal:ctrl.signal,onProgress:()=>ctrl.abort()});}
  catch(e){canceled=e.name==='AbortError';}
  if(!canceled)throw Error('Cancel during batch must reject');
  return 'fit, transparency, 3 formats, format fallback, ZIP, per-file reporting, cancellation';
 })()`;
 const profile=join(temp,'profile');
 chrome=spawn(process.env.CHROMIUM,['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,pathToFileURL(join(temp,'runner.html')).href],{stdio:'ignore'});
 let socket;
 for(let i=0;i<100;i++){try{const p=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];const tabs=await(await fetch('http://127.0.0.1:'+p+'/json')).json();socket=tabs.find(t=>t.url.endsWith('/runner.html'))?.webSocketDebuggerUrl;if(socket)break;}catch{}await new Promise(r=>setTimeout(r,70));}
 assert.ok(socket,'Chromium target was not reachable.');
 ws=new WebSocket(socket);
 await new Promise((yes,no)=>{ws.onopen=yes;ws.onerror=no;});
 const outcome=await new Promise((yes,no)=>{const timeout=setTimeout(()=>no(Error('Chromium test timed out.')),20000);ws.onmessage=e=>{const r=JSON.parse(e.data);if(r.id!==1)return;clearTimeout(timeout);if(r.error||r.result.exceptionDetails)no(Error(JSON.stringify(r.error||r.result.exceptionDetails)));else yes(r.result.result.value);};ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:program,awaitPromise:true,returnByValue:true}}));});
 console.log('Creator Pack native Chromium passed: '+outcome+'.');
}finally{ws?.close();chrome?.kill();if(chrome)await new Promise(r=>setTimeout(r,400));await rm(temp,{force:true,recursive:true});}
