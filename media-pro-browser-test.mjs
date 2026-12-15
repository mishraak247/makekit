// Run with Node 22+, Chromium and FFmpeg: node media-pro-browser-test.mjs
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const temp=await mkdtemp(join(tmpdir(),'makekit-media-test-'));
let chrome,ws;
try {
const video=join(temp,'fixture.webm'),audio=join(temp,'stereo.wav');
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=duration=0.95:size=128x96:rate=24','-f','lavfi','-i','sine=frequency=580:duration=0.95','-c:v','libvpx','-c:a','libopus','-shortest','-y',video]);
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','aevalsrc=0.5*sin(2*PI*440*t)|0.25*sin(2*PI*660*t):s=44100:d=1','-y',audio]);
const bundled=await build({entryPoints:[fileURLToPath(new URL('./media-pro.mjs',import.meta.url))],bundle:true,write:false,globalName:'MediaPro',format:'iife',platform:'browser'});
const fromBytes = (s,type,name) => `new File([Uint8Array.from(atob(${JSON.stringify(s)}),c=>c.charCodeAt(0))],${JSON.stringify(name)},{type:${JSON.stringify(type)}})`;
await writeFile(join(temp,'runner.html'),`<!doctype html><meta charset=utf-8><script>${bundled.outputFiles[0].text}</script>`);
const program=`(async ()=>{
  const audio=${fromBytes((await readFile(audio)).toString('base64'),'audio/wav','stereo.wav')};
  const video=${fromBytes((await readFile(video)).toString('base64'),'video/webm','fixture.webm')};
  const imageFixture=async(f)=>{const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d');g.fillStyle=f?'#229944':'#5888ee';g.fillRect(4,4,40,40);g.fillStyle='#ffeecc';g.fillRect(16,16,10,10);return new File([await new Promise(resolve=>c.toBlob(resolve,'image/png'))],f?'b.png':'a.png',{type:'image/png'});}
  const images=await Promise.all([imageFixture(false),imageFixture(true)]),out=[];
  for(const t of MediaPro.mediaProTools){
    const files=t.accept?.startsWith('video/')?[video]:t.accept?.startsWith('audio/')?[audio]:images.slice(0,t.multiple?2:1);
    try{const r=await t.run(files,t.example);if(r?.blob){const b=new Uint8Array((await r.blob.slice(0,16).arrayBuffer()));if(r.blob.size<24)throw Error('empty file');
      if(r.name.endsWith('.png')){if(b[0]!==137 || b[1]!==80)throw Error('not a PNG');const p=await createImageBitmap(r.blob);if(!p.width||!p.height)throw Error('empty dimensions');if(t.id.endsWith('alpha-crop')&&(p.width!==40||p.height!==40))throw Error('alpha crop dimensions wrong');p.close();}
      if(r.name.endsWith('.wav')&&String.fromCharCode(...b.slice(0,4))!=='RIFF')throw Error('not a WAV');
      if(r.name.endsWith('.zip')&&(b[0]!==80||b[1]!==75))throw Error('not a ZIP');
      if(r.name.endsWith('.ico')&&(b[2]!==1||b[4]!==6))throw Error('unexpected ICO header');
      if(r.name.endsWith('.webm')&&b[0]!==26)throw Error('not WebM');
      if(r.name.endsWith('.mp4')&&String.fromCharCode(...b.slice(4,8))!=='ftyp')throw Error('not MP4');
      if(r.name.endsWith('.webm')||r.name.endsWith('.mp4')){const v=document.createElement('video'),u=URL.createObjectURL(r.blob);try{await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(Error('cannot decode video export'));v.src=u;});if(!v.videoWidth||!v.videoHeight)throw Error('video export has no dimensions');}finally{v.src='';URL.revokeObjectURL(u);}}
      out.push({id:t.id,ok:true,artifact:r.name});
    }else{JSON.parse(r);out.push({id:t.id,ok:true,artifact:'report'});}
    }catch(e){out.push({id:t.id,ok:false,error:e.message});}
  }return out;
})()`;
const profile=join(temp,'profile');
chrome=spawn(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+profile,pathToFileURL(join(temp,'runner.html')).href],{stdio:'ignore'});
let endpoint;
for(let i=0;i<150;i++){try{const p=(await readFile(join(profile,'DevToolsActivePort'),'utf-8')).split('\n')[0];const tabs=await (await fetch('http://127.0.0.1:'+p+'/json')).json();endpoint=tabs.find(t=>t.url.includes('runner.html'))?.webSocketDebuggerUrl;if(endpoint)break;}catch{}await new Promise(r=>setTimeout(r,70));}
if(!endpoint)throw Error('Chromium target was not reachable.');
ws=new WebSocket(endpoint);
await new Promise((yes,no)=>{ws.onopen=yes;ws.onerror=no;});
const outcome=await new Promise((ok,no)=>{const timeout=setTimeout(()=>no(Error('Browser suite timed out.')),70000);ws.onmessage=e=>{const j=JSON.parse(e.data);if(j.id!==1)return;clearTimeout(timeout);if(j.error||j.result.exceptionDetails)no(Error(JSON.stringify(j.error||j.result.exceptionDetails)));else ok(j.result.result.value);};ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{awaitPromise:true,returnByValue:true,expression:program}}));});
console.log(outcome.filter(x=>x.ok).length+' / '+outcome.length+' native Chromium media tests passed.');
for(const x of outcome.filter(x=>!x.ok))console.error(x.id+': '+x.error);
assert.equal(outcome.filter(x=>!x.ok).length,0);
} finally {ws?.close();chrome?.kill();if(chrome)await new Promise(r=>setTimeout(r,350));await rm(temp,{recursive:true,force:true});}
