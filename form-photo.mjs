// Local JPEG preparation for user-entered form specifications. No presets or upload.
export const formPhotoLimits=Object.freeze({inputBytes:24_000_000,sourceSide:16384,sourcePixels:24_000_000,targetSide:4096,targetPixels:8_000_000,maxBytes:15_000_000,attempts:30});
export class FormPhotoError extends Error {
 constructor(message,report=null){super(message);this.name='FormPhotoError';this.report=report;}
}
function require(condition,message){if(!condition)throw new FormPhotoError(message);}
const abort=signal=>{if(signal?.aborted)throw signal.reason??new DOMException('The photo preparation was cancelled.','AbortError');};
const integer=(value,name,min,max)=>{
 const v=typeof value==='number'?value:typeof value==='string'&&/^\d+$/.test(value.trim())?Number(value):NaN;
 require(Number.isSafeInteger(v)&&v>=min&&v<=max,name+' must be a whole number from '+min+' to '+max+'.');return v;
};
export function validateFormPhoto(options={}){
 require(options&&typeof options==='object'&&!Array.isArray(options),'Enter the form’s photo requirements.');
 const width=integer(options.width,'Width',1,formPhotoLimits.targetSide),height=integer(options.height,'Height',1,formPhotoLimits.targetSide);
 require(width*height<=formPhotoLimits.targetPixels,'The requested dimensions must not exceed 8 megapixels.');
 const minBytes=integer(options.minBytes??0,'Minimum bytes',0,formPhotoLimits.maxBytes);
 const maxBytes=integer(options.maxBytes??formPhotoLimits.maxBytes,'Maximum bytes',1,formPhotoLimits.maxBytes);
 require(minBytes<=maxBytes,'The minimum file size cannot exceed the maximum.');
 const fit=options.fit??'exact',background=String(options.background??'#ffffff').toLowerCase();
 require(['exact','contain','cover'].includes(fit),'Choose exact aspect, contain, or cover.');
 require(/^#[a-f0-9]{6}$/.test(background),'Enter a six-digit hex background color, such as #ffffff.');
 return {width,height,minBytes,maxBytes,fit,background};
}
function JPEG(d){
 let p=2,frame=null;const n=d.byteLength;
 while(p+2<n){
  if(d.getUint8(p++)!==0xff)return null;
  while(p<n&&d.getUint8(p)===0xff)p++;
  if(p>=n)return null;
  const marker=d.getUint8(p++);
  if(marker===0xd9||marker===0x00)return null;
  if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
  if(p+2>n)return null;
  const len=d.getUint16(p);
  if(len<2||p+len>n)return null;
  if(marker===0xda)return len>=8&&p+len<n?frame:null;
  if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)){
   if(len<11)return null;
   const channels=d.getUint8(p+7);
   if(channels<1||channels>4||len!==8+3*channels)return null;
   if(frame)return null;frame={mime:'image/jpeg',w:d.getUint16(p+5),h:d.getUint16(p+3)};
  }
  p+=len;
 }
 return null;
}
function imageHeader(buf){
 const d=new DataView(buf),n=d.byteLength,u32=p=>d.getUint32(p,true),u16=p=>d.getUint16(p,true);
 const ascii=(offset,t)=>offset+t.length<=n&&[...t].every((c,i)=>d.getUint8(offset+i)===c.charCodeAt(0));
 if(n<24)return null;
 if(d.getUint16(0)===0xffd8)return JPEG(d);
 if(n>=33&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&d.getUint32(8)===13&&ascii(12,'IHDR'))return {mime:'image/png',w:d.getUint32(16),h:d.getUint32(20)};
 if(n>=30&&ascii(0,'RIFF')&&ascii(8,'WEBP')){
  const u24=p=>d.getUint8(p)+(d.getUint8(p+1)<<8)+(d.getUint8(p+2)<<16);let w,h,animated=false;
  if(ascii(12,'VP8X')&&u32(16)>=10){w=1+u24(24);h=1+u24(27);animated=!!(d.getUint8(20)&2);}
  else if(ascii(12,'VP8 ')&&u32(16)>=10&&d.getUint8(23)===157&&d.getUint8(24)===1&&d.getUint8(25)===42){w=u16(26)&16383;h=u16(28)&16383;}
  else if(ascii(12,'VP8L')&&u32(16)>=5&&d.getUint8(20)===47){const v=u32(21);w=1+(v&16383);h=1+((v>>>14)&16383);}
  if(w&&h)return {mime:'image/webp',w,h,animated};
 }
 return null;
}
function boundDimensions(w,h){require(w>0&&h>0&&w<=formPhotoLimits.sourceSide&&h<=formPhotoLimits.sourceSide&&w*h<=formPhotoLimits.sourcePixels,'Use a source image under 24 megapixels and no more than 16,384 pixels on either side.');}
function boundFile(blob){require(blob&&typeof blob.slice==='function'&&Number.isSafeInteger(blob.size)&&blob.size>0,'Choose a nonempty image file.');require(blob.size<=formPhotoLimits.inputBytes,'Choose an image no larger than 24 MB.');}
async function header(blob,signal){
 const h=imageHeader(await blob.slice(0,Math.min(blob.size,4_000_000)).arrayBuffer());abort(signal);
 require(h,'Choose a readable JPEG, PNG or WebP image. HEIC, GIF and SVG are not supported.');
 boundDimensions(h.w,h.h);require(!h.animated,'Choose a still image rather than an animated WebP.');
 return h;
}
async function requireJpegEnd(blob,signal){
 const b=new Uint8Array(await blob.slice(-2).arrayBuffer());abort(signal);
 require(b[0]===0xff&&b[1]===0xd9,'JPEG data is incomplete or has extra bytes after the JPEG end marker.');
}
async function decode(blob,mime,signal){
 const f=blob.slice(0,blob.size,mime);abort(signal);
 if(typeof createImageBitmap==='function'){
  let bmp;
  try{bmp=await createImageBitmap(f,{imageOrientation:'from-image'});}catch{}
  if(bmp){
   if(signal?.aborted){bmp.close();abort(signal);}
   return {image:bmp,w:bmp.width,h:bmp.height,release:()=>bmp.close()};
  }
 }
 require(typeof Image==='function'&&globalThis.URL?.createObjectURL,'Your browser cannot decode that image.');
 const u=URL.createObjectURL(f),image=new Image();
 try{
  await new Promise((resolve,reject)=>{
   const stop=()=>{clean();reject(signal.reason??new DOMException('The photo preparation was cancelled.','AbortError'));};
   const clean=()=>{image.onload=null;image.onerror=null;signal?.removeEventListener('abort',stop);};
   image.onload=()=>{clean();resolve();};
   image.onerror=()=>{clean();reject(new FormPhotoError('The browser could not decode the image. It may be corrupt.'));};
   if(signal?.aborted){stop();return;}
   signal?.addEventListener('abort',stop,{once:true});image.src=u;
  });
  return {image,w:image.naturalWidth,h:image.naturalHeight,release:()=>{image.src='';URL.revokeObjectURL(u);}};
 }catch(e){image.src='';URL.revokeObjectURL(u);throw e;}
}
function makeCanvas(w,h){
 if(globalThis.document?.createElement){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
 throw new FormPhotoError('This browser does not support local image preparation.');
}
function jpeg(c,quality){
 if(typeof c.convertToBlob==='function')return c.convertToBlob({type:'image/jpeg',quality});
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new FormPhotoError('The browser could not encode this photo.')),'image/jpeg',quality));
}
function plan(sw,sh,options){
 const {width:w,height:h,fit}=options;
 if(fit==='exact'){require(sw*h===sh*w,'The source aspect ratio differs from the required dimensions. Choose Contain to add a background or Cover to crop the center.');return {x:0,y:0,w,h};}
 const scale=fit==='contain'?Math.min(w/sw,h/sh):Math.max(w/sw,h/sh);
 return {x:(w-sw*scale)/2,y:(h-sh*scale)/2,w:sw*scale,h:sh*scale};
}
/** Check actual JPEG structure, dimensions, and bytes against the supplied limit. */
export async function verifyFormPhoto(blob,options,{signal}={}){
 const p=validateFormPhoto(options);abort(signal);boundFile(blob);
 const {mime,w,h}=await header(blob,signal);
 require(mime==='image/jpeg','The selected file is not a JPEG.');
 await requireJpegEnd(blob,signal);
 const dims=w===p.width&&h===p.height,band=blob.size>=p.minBytes&&blob.size<=p.maxBytes;
 return {ok:dims&&band,width:w,height:h,bytes:blob.size,dimensionsMatch:dims,withinByteBand:band,mime,minBytes:p.minBytes,maxBytes:p.maxBytes};
}
function filename(file){
 const raw=String(file.name??'form-photo').replace(/\.[^.]+$/,'').slice(0,160);
 const stem=raw.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48).replace(/-$/,'');
 return (stem||'form-photo')+'-ready.jpg';
}
export async function prepareFormPhoto(file,options,{signal,onProgress}={}){
 const opts=validateFormPhoto(options);abort(signal);boundFile(file);
 const source=await header(file,signal);
 if(source.mime==='image/jpeg')await requireJpegEnd(file,signal);
 const decoded=await decode(file,source.mime,signal);
 let c;
 try{
  boundDimensions(decoded.w,decoded.h);
  const frame=plan(decoded.w,decoded.h,opts);
  c=makeCanvas(opts.width,opts.height);const ctx=c.getContext('2d');require(ctx,'Could not allocate an image canvas.');
  ctx.fillStyle=opts.background;ctx.fillRect(0,0,c.width,c.height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(decoded.image,frame.x,frame.y,frame.w,frame.h);
  const entries=new Map();
  let nearest=null,highest=null,lowest=null;
  function report(x){
   return {sourceWidth:decoded.w,sourceHeight:decoded.h,width:opts.width,height:opts.height,bytes:x?.bytes??null,minBytes:opts.minBytes,maxBytes:opts.maxBytes,fit:opts.fit,quality:x?x.q/100:null,attempts:entries.size,mime:'image/jpeg',smallestTriedBytes:lowest?.bytes??null,largestTriedBytes:highest?.bytes??null};
  }
  async function tryQuality(q){
   if(entries.has(q)||entries.size>=formPhotoLimits.attempts)return null;
   abort(signal);const blob=await jpeg(c,q/100);abort(signal);
   require(blob.type==='image/jpeg','This browser did not produce a JPEG.');
   const row={q,bytes:blob.size},d=Math.max(opts.minBytes-row.bytes,row.bytes-opts.maxBytes,0);
   entries.set(q,row);
   if(!lowest||row.bytes<lowest.bytes)lowest=row;
   if(!highest||row.bytes>highest.bytes)highest=row;
   if(!nearest||d<nearest.d||(d===nearest.d&&q>nearest.q))nearest={...row,d};
   onProgress?.({...report(row),withinByteBand:d===0});
   if(d)return null;
   const verified=await verifyFormPhoto(blob,opts,{signal});
   require(verified.ok,'The browser output did not pass the final JPEG verification.');
   return {blob,name:filename(file),report:report(row)};
  }
  // Begin at full quality. Sample the range rather than assuming JPEG sizes are
  // perfectly monotonic, then prioritize intervals that might cross a byte bound.
  for(const q of [100,90,80,70,60,50,40,30,20,10,0]){
   const hit=await tryQuality(q);if(hit)return hit;
  }
  while(entries.size<formPhotoLimits.attempts){
   const sorted=[...entries.values()].sort((a,b)=>a.q-b.q),intervals=[];
   for(let j=1;j<sorted.length;j++){
    const a=sorted[j-1],b=sorted[j],span=b.q-a.q;
    if(span<2)continue;
    const low=Math.min(a.bytes,b.bytes),high=Math.max(a.bytes,b.bytes);
    const gap=Math.max(opts.minBytes-high,low-opts.maxBytes,0);
    intervals.push({q:Math.floor((a.q+b.q)/2),gap,span});
   }
   if(!intervals.length)break;
   intervals.sort((a,b)=>a.gap-b.gap||b.span-a.span||b.q-a.q);
   const hit=await tryQuality(intervals[0].q);if(hit)return hit;
  }
  const r=report(nearest);
  throw new FormPhotoError('No tested JPEG encoding met both byte limits at those dimensions. Closest result: '+r.bytes+' bytes. Try a wider size band or different source image. No padding was added.',r);
 }finally{
  decoded.release();if(c){c.width=1;c.height=1;}
 }
}

const requestExample=JSON.stringify({width:300,height:400,minBytes:10000,maxBytes:50000,fit:'contain',background:'#ffffff'},null,2);
const verifyExample=JSON.stringify({width:300,height:400,minBytes:10000,maxBytes:50000},null,2);
function parseRequested(s){
 try{return JSON.parse(s);}catch{throw new FormPhotoError('Enter valid JSON using the example. Width and height are pixels; minBytes and maxBytes are exact bytes.');}
}
function one(files){require(files?.length===1,'Choose one image file.');return files[0];}
export const formPhotoTools=[
 {
  id:'form-photo-prepare',
  name:'Prepare a form photo or signature to exact requirements',
  group:'Images',sub:'Forms & applications',
  file:true,accept:'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
  param:'Requirements in JSON (pixels and exact bytes)',labelA:'Photo requirements',example:requestExample,
  aliases:'application upload kilobytes kb filesize passport signature dimensions jpeg size limit photo resize min max form',
  hint:'Enter the dimensions and byte limits shown by your form. Use “exact” to reject different aspect ratios, “contain” to add a background, or “cover” to crop the center. No uploads or added padding bytes.',
  async run(files,s){
   const {blob,name,report:r}=await prepareFormPhoto(one(files),parseRequested(s));
   return {blob,name,preview:true,message:'Verified JPEG: '+r.width+' × '+r.height+' px · '+r.bytes.toLocaleString()+' bytes within '+r.minBytes.toLocaleString()+'–'+r.maxBytes.toLocaleString()+' bytes.'};
  },
 },
 {
  id:'form-photo-verify',
  name:'Verify a JPEG photo’s dimensions and file-size limit',
  group:'Images',sub:'Forms & applications',
  file:true,accept:'image/jpeg,.jpg,.jpeg',
  param:'Requirements in JSON (pixels and exact bytes)',labelA:'Photo requirements',example:verifyExample,
  aliases:'jpeg verify inspection photo size file bytes dimensions form document requirements check',
  hint:'Checks the JPEG header for encoded dimensions and compares the actual file size with your form’s limits. Does not edit the file or assess its contents.',
  async run(files,s){
   const opts=parseRequested(s);
   const r=await verifyFormPhoto(one(files),opts);
   return [r.ok?'PASS: JPEG dimensions and file size match.':'FAIL: The JPEG does not meet all requirements.','Actual dimensions: '+r.width+' × '+r.height+' px ('+(r.dimensionsMatch?'match':'does not match')+')','Actual file size: '+r.bytes.toLocaleString()+' bytes (required: '+r.minBytes.toLocaleString()+'–'+r.maxBytes.toLocaleString()+' bytes)'].join('\n');
  },
 },
];
