import { zipSync, strToU8 } from 'fflate';

export const creatorLimits=Object.freeze({maxFiles:30,maxFileBytes:24_000_000,maxInputBytes:100_000_000,maxOutputBytes:100_000_000,maxSourcePixels:24_000_000,maxSourceSide:16384,maxOutputSide:4096});
const formats={jpeg:{mime:'image/jpeg',extension:'jpg'},webp:{mime:'image/webp',extension:'webp'},png:{mime:'image/png',extension:'png'}};
const {maxSourceSide,maxSourcePixels}=creatorLimits;
const check=(cond,msg)=>{if(!cond)throw Error(msg)};
const aborted=signal=>{if(signal?.aborted)throw signal.reason??new DOMException('Creator Pack was canceled.','AbortError')};
const dimension=(v,name)=>{const n=Number(v);check(typeof v!=='boolean'&&Number.isInteger(n)&&n>=1&&n<=creatorLimits.maxOutputSide,name+' must be a whole number from 1 to '+creatorLimits.maxOutputSide+'.');return n};
export function validateCreator(options={}){
 check(options&&typeof options==='object'&&!Array.isArray(options),'Choose valid Creator Pack options.');
 const {maxWidth=1600,maxHeight=1600,quality=.85}=options;
 let format=String(options.format??'jpeg').toLowerCase().trim();if(format==='jpg')format='jpeg';
 check(Object.hasOwn(formats,format),'Choose JPEG, WebP or PNG.');
 const q=Number(quality);check(typeof quality!=='boolean'&&q>=.1&&q<=1,'Quality must be from 0.1 to 1.');
 const raw=String(options.prefix??'image');
 check(raw.length<=256,'Use a shorter file-name prefix.');
 const prefix=raw.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48).replace(/-+$/,'')||'image';
 return {maxWidth:dimension(maxWidth,'Maximum width'),maxHeight:dimension(maxHeight,'Maximum height'),format,quality:q,prefix};
}

function verifyDimensions(w,h){check(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=maxSourceSide&&h<=maxSourceSide&&w*h<=maxSourcePixels,'Image exceeds the 24 megapixel or 16,384-pixel-per-side source limit.');}
function parseImageHeader(bytes){
 const d=new DataView(bytes),n=d.byteLength;
 const ascii=(offset,t)=>offset+t.length<=n&&[...t].every((c,i)=>d.getUint8(offset+i)===c.charCodeAt(0));
 const u32=(p)=>d.getUint32(p,true),u16=(p)=>d.getUint16(p,true),u24=p=>d.getUint8(p)+(d.getUint8(p+1)<<8)+(d.getUint8(p+2)<<16);
 if(n>=33&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&d.getUint32(8)===13&&ascii(12,'IHDR'))return ['png',d.getUint32(16),d.getUint32(20)];
 if(n>=13&&(ascii(0,'GIF89a')||ascii(0,'GIF87a')))return ['gif',u16(6),u16(8)];
 if(n>=26&&ascii(0,'BM')){const len=u32(14);if(len===12)return ['bmp',u16(18),u16(20)];if(len>=40)return ['bmp',d.getInt32(18,true),Math.abs(d.getInt32(22,true))];}
 if(n>=30&&ascii(0,'RIFF')&&ascii(8,'WEBP')){
  if(ascii(12,'VP8X')&&u32(16)>=10)return ['webp',1+u24(24),1+u24(27)];
  if(ascii(12,'VP8 ')&&u32(16)>=10&&d.getUint8(23)===157&&d.getUint8(24)===1&&d.getUint8(25)===42)return ['webp',u16(26)&16383,u16(28)&16383];
  if(ascii(12,'VP8L')&&u32(16)>=5&&d.getUint8(20)===47){const a=u32(21);return ['webp',1+(a&16383),1+((a>>>14)&16383)];}
 }
 if(n>=4&&d.getUint16(0)===0xffd8){
  for(let p=2;p+4<=n;){
   if(d.getUint8(p++)!==255)break;
   while(p<n&&d.getUint8(p)===255)p++;
   if(p>=n)break;const marker=d.getUint8(p++);if(marker===0xd9||marker===0xda)break;
   if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
   if(p+2>n)break;const length=d.getUint16(p);if(length<2||p+length>n)break;
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)&&length>=8)return ['jpeg',d.getUint16(p+5),d.getUint16(p+3)];
   p+=length;
  }
 }
 throw Error('Use a readable JPEG, PNG, WebP, GIF or BMP image (SVG and HEIC are not supported).');
}
async function decode(file,mime,signal){
 // Treat reported MIME/extension as untrusted; the header above determines what to decode.
 const typed=file.slice(0,file.size,mime);
 if(typeof globalThis.createImageBitmap==='function'){
  let bitmap;
  try{bitmap=await createImageBitmap(typed,{imageOrientation:'from-image'});}catch{}
  if(bitmap){
   if(signal?.aborted){bitmap.close();aborted(signal);}
   return {source:bitmap,w:bitmap.width,h:bitmap.height,dispose:()=>bitmap.close()};
  }
 }
 check(typeof Image==='function'&&globalThis.URL?.createObjectURL,'This browser cannot decode local images.');
 const u=URL.createObjectURL(typed),img=new Image();let cleanup;
 try{
  await new Promise((yes,no)=>{
   const abort=()=>no(signal.reason??new DOMException('Creator Pack was canceled.','AbortError'));
   cleanup=()=>{signal?.removeEventListener('abort',abort);img.onload=null;img.onerror=null;};
   img.onload=yes;img.onerror=()=>no(Error('The browser could not decode this image.'));
   if(signal?.aborted){abort();return}
   signal?.addEventListener('abort',abort,{once:true});img.src=u;
  });
  return {source:img,w:img.naturalWidth,h:img.naturalHeight,dispose:()=>{img.src='';URL.revokeObjectURL(u)}};
 }catch(e){img.src='';URL.revokeObjectURL(u);throw e;}finally{cleanup?.();}
}
function pngOrEncoding(canvas,type,q){
 if(typeof canvas.convertToBlob==='function')return canvas.convertToBlob({type,quality:q});
 return new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('The browser could not export this image.')),type,q));
}
async function processImage(file,row,options,signal){
 const header=await file.slice(0,Math.min(file.size,4_000_000)).arrayBuffer();aborted(signal);
 const [ext,w,h]=parseImageHeader(header);
 row.inputWidth=w;row.inputHeight=h;verifyDimensions(w,h);
 const mime=formats[ext]?.mime??'image/'+ext;
 const img=await decode(file,mime,signal);let c;
 try{
  verifyDimensions(img.w,img.h);row.inputWidth=img.w;row.inputHeight=img.h;
  const scale=Math.min(1,options.maxWidth/img.w,options.maxHeight/img.h);
  row.width=Math.max(1,Math.min(options.maxWidth,Math.round(img.w*scale)));
  row.height=Math.max(1,Math.min(options.maxHeight,Math.round(img.h*scale)));
  if(globalThis.document?.createElement){c=document.createElement('canvas');c.width=row.width;c.height=row.height;}
  else if(typeof OffscreenCanvas==='function')c=new OffscreenCanvas(row.width,row.height);
  else throw Error('This browser does not support Canvas export.');
  const ctx=c.getContext('2d');check(ctx,'Could not allocate an image canvas.');
  if(options.format==='jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,row.width,row.height);}
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img.source,0,0,row.width,row.height);
  aborted(signal);
  const out=await pngOrEncoding(c,formats[options.format].mime,options.quality);
  aborted(signal);
  const actual=Object.keys(formats).find(f=>formats[f].mime===out.type);
  check(actual,'The browser produced an unsupported image format.');
  row.format=actual;
  const notes=[];
  if(actual!==options.format)notes.push('Browser exported '+actual.toUpperCase()+' instead of '+options.format.toUpperCase()+'.');
  if(ext==='gif')notes.push('GIF converted to a still frame.');
  if(actual==='jpeg')notes.push('JPEG does not preserve transparency; transparent areas use white.');
  row.warning=notes.join(' ');
  return out;
 }finally{
  img.dispose();
  if(c){c.width=1;c.height=1;}
 }
}
export async function createPack(files,options,{onProgress,signal}={}){
 const opts=validateCreator(options);aborted(signal);
 const list=Array.from(files??[]);
 check(list.length>=1&&list.length<=creatorLimits.maxFiles,'Choose 1–'+creatorLimits.maxFiles+' images.');
 check(list.every(file=>file&&Number.isSafeInteger(file.size)&&file.size>=0&&typeof file.slice==='function'),'Choose local files.');
 const inputBytes=list.reduce((sum,file)=>sum+file.size,0);
 check(inputBytes<=creatorLimits.maxInputBytes,'The input batch exceeds 100 MB total.');
 const rows=[],entries={};let outputBytes=0;
 for(const [i,file] of list.entries()){
  aborted(signal);
  const row={index:i+1,sourceName:String(file.name??'image').slice(0,255),outputName:null,status:'failed',inputBytes:file.size,outputBytes:0,inputWidth:null,inputHeight:null,width:null,height:null,format:null,error:null,warning:''};
  try{
   check(file.size>0,'The file is empty.');
   check(file.size<=creatorLimits.maxFileBytes,'This file exceeds the 24 MB per-file limit.');
   const out=await processImage(file,row,opts,signal);
   check(out.size>0,'The encoded image was empty.');
   check(outputBytes+out.size<=creatorLimits.maxOutputBytes,'Adding this image would exceed the 100 MB output limit.');
   const extension=formats[row.format].extension;
   const name=opts.prefix+'-'+String(i+1).padStart(Math.max(3,String(list.length).length),'0')+'.'+extension;
   const bytes=new Uint8Array(await out.arrayBuffer());aborted(signal);
   entries[name]=bytes;row.outputName=name;row.outputBytes=bytes.length;row.status='ok';outputBytes+=bytes.length;
  }catch(e){aborted(signal);row.error=e instanceof Error?e.message:'Image processing failed.';}
  rows.push(row);onProgress?.({done:i+1,total:list.length,row:{...row}});
 }
 aborted(signal);
 const report={schema:'makekit.creator-pack.v1',options:opts,inputBytes,outputBytes,succeeded:rows.filter(r=>r.status==='ok').length,failed:rows.filter(r=>r.status==='failed').length,rows};
 entries['report.json']=strToU8(JSON.stringify(report,null,2)+'\n');
 const zip=zipSync(entries,{level:0});aborted(signal);
 return {blob:new Blob([zip],{type:'application/zip'}),rows,report,inputBytes,outputBytes};
}
