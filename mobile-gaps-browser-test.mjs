import QRCode from 'qrcode';
import {mobileGapTools} from './mobile-gaps.mjs';

const tool=id=>mobileGapTools.find(t=>t.id===id);
function assert(ok,message){if(!ok)throw Error(message);}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
const png=c=>new Promise(ok=>c.toBlob(ok,'image/png'));
const file=(blob,name='fixture.png')=>new File([blob],name,{type:'image/png'});
const reject=async(fn,needle)=>{try{await fn()}catch(e){assert(needle.test(e.message),e.message);return;}throw Error('Expected input rejection.');};
function pngChunks(bytes){const out=[],view=new DataView(bytes.buffer);for(let a=8;a+12<=bytes.length;){const end=a+12+view.getUint32(a);out.push({name:String.fromCharCode(...bytes.slice(a+4,a+8)),at:a,end});a=end;}return out;}
function textChunk(content){
  const bytes=new TextEncoder().encode('tEXt'+content),out=new Uint8Array(bytes.length+8),d=new DataView(out.buffer);
  let crc=0xffffffff;
  for(const x of bytes){crc^=x;for(let j=0;j<8;j++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1;}
  d.setUint32(0,bytes.length-4);out.set(bytes,4);d.setUint32(out.length-4,(crc^0xffffffff)>>>0);
  return out;
}
export async function runMobileGapTests(){
  const results=[];
  const test=async(label,callback)=>{try{await callback();results.push({label,passed:true});}catch(e){results.push({label,passed:false,error:e.message});}};
  const qr=tool('mobile-qr-reader'),redact=tool('mobile-screenshot-blackout');
  await test('QR code decodes raw URL without navigation',async()=>{
    const c=canvas(350,350),text='https://example.invalid/?a=unopened&b=%3Csvg%3E';
    await QRCode.toCanvas(c,text,{width:350,margin:5});
    const originalLocation=location.href;
    assert(await qr.run([file(await png(c))])===text,'Incorrect QR payload.');
    assert(location.href===originalLocation,'Output unexpectedly navigated.');
  });
  await test('Blank QR image raises useful error',async()=>{
    const c=canvas(300,300);c.getContext('2d').fillRect(0,0,300,300);const f=file(await png(c));
    await reject(()=>qr.run([f]),/No readable QR code/);
  });
  await test('Blackout replaces actual pixels and only retains PNG decode chunks',async()=>{
    const c=canvas(36,24),g=c.getContext('2d');g.fillStyle='#ff4455';g.fillRect(3,5,27,15);
    const original=new Uint8Array(await (await png(c)).arrayBuffer()),point=pngChunks(original).find(x=>x.name==='IEND').at;
    const marker=textChunk('Description\x00PRIVATE DESCRIPTION SHOULD NEVER SURVIVE');
    const source=file(new Blob([original.slice(0,point),marker,original.slice(point)]));
    const r=await redact.run([source],'[[7, 6, 11, 9],[25, 10, 4, 4]]');
    assert(r.blob.type==='image/png'&&r.preview===true&&r.name==='blackout.png','Expected a flattened PNG preview.');
    const chunks=pngChunks(new Uint8Array(await r.blob.arrayBuffer()));
    assert(chunks.every(x=>['IHDR','PLTE','IDAT','IEND','tRNS'].includes(x.name)),'Unexpected output metadata.');
    const bmp=await createImageBitmap(r.blob);const check=canvas(36,24).getContext('2d');
    check.drawImage(bmp,0,0);bmp.close();
    const xy=(x,y)=>[...check.getImageData(x,y,1,1).data].join(',');
    assert(xy(7,6)==='0,0,0,255'&&xy(17,14)==='0,0,0,255'&&xy(25,10)==='0,0,0,255','Covered pixels were not made opaque black.');
    assert(xy(18,14)==='255,68,85,255'&&xy(0,0)==='255,255,255,255','Non-covered pixels or background changed.');
  });
  await test('Blackout rejects out-of-bounds boxes and non-images',async()=>{
    const c=canvas(24,24),f=file(await png(c));
    await reject(()=>redact.run([f],'[[20,20,6,6]]'),/fit inside this/);
    await reject(()=>redact.run([f],'[[1.5,2,6,6]]'),/whole pixels/);
    await reject(()=>redact.run([f],'[]'),/one to 80/);
    await reject(()=>redact.run([file('not an image')],'[[0,0,2,2]]'),/Renaming another format/);
  });
  const stitch=tool('mobile-screenshot-stitch');
  await test('Stitch finds a 91-row overlap and checks actual seam pixels',async()=>{
    const src=canvas(95,310),g=src.getContext('2d');
    let seed=825;
    const roll=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>20)%256};
    for(let y=0;y<310;y++){
      g.fillStyle='rgb('+roll()+','+roll()+','+roll()+')';g.fillRect(0,y,95,1);
    }
    const frame=async(y,h)=>{const c=canvas(95,h);c.getContext('2d').drawImage(src,0,y,95,h,0,0,95,h);return file(await png(c));};
    const r=await stitch.run([await frame(0,179),await frame(88,222)],stitch.example);
    const b=await createImageBitmap(r.blob);assert(b.width===95&&b.height===310,'Expected one unduplicated screenshot.');
    const c=canvas(95,310).getContext('2d');c.drawImage(b,0,0);b.close();
    const sample=(ctx,y)=>[...ctx.getImageData(12,y,1,1).data].join(',');
    for(let y of [0,87,88,90,178,179,309])assert(sample(c,y)===sample(g,y),'Incorrect reconstructed pixel at row '+y+'.');
  });
  await test('Stitch rejects ambiguous blank images until an overlap is entered',async()=>{
    const c=canvas(72,170);const f=file(await png(c));
    await reject(()=>stitch.run([f,f],stitch.example),/No reliable overlap/);
    const r=await stitch.run([f,f],'{"top":0,"bottom":0,"overlaps":[45]}');
    const b=await createImageBitmap(r.blob);assert(b.height===295,'Manual overlap should remove 45 rows.');b.close();
  });
  return results;
}
