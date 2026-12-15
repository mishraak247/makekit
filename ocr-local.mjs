import {createWorker, OEM, PSM} from 'tesseract.js';

export const ocrLocalAssets=[
 ['node_modules/tesseract.js/dist/worker.min.js','ocr/worker.min.js'],
 ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js','ocr/tesseract-core-lstm.wasm.js'],
 ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','ocr/eng.traineddata.gz']
];
const MAX_BYTES=12*1024*1024, MAX_PIXELS=8_000_000, MAX_DIM=6000;
const abortError=()=>new DOMException('Recognition cancelled.','AbortError');
const check=(signal)=>{if(signal?.aborted)throw abortError();};
const validDimensions=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=MAX_DIM&&h<=MAX_DIM&&w*h<=MAX_PIXELS;
const imageError=()=>new Error('Use a valid PNG or JPEG image. PDF files are not supported.');
function dimensions(buf){
 const v=new DataView(buf);
 if(v.byteLength>=24&&v.getUint32(0)===0x89504E47&&v.getUint32(4)===0x0D0A1A0A&&v.getUint32(8)===13&&v.getUint32(12)===0x49484452)return {type:'image/png',width:v.getUint32(16),height:v.getUint32(20)};
 if(v.byteLength<6||v.getUint16(0)!==0xFFD8)throw imageError();
 let i=2;
 while(i+3<v.byteLength){
   if(v.getUint8(i++)!==0xff)break;
   while(i<v.byteLength&&v.getUint8(i)===0xff)i++;
   if(i+2>=v.byteLength)break;
   const code=v.getUint8(i++);
   if(code===0xda||code===0xd9||code===0)break;
   if(code===0x01||(code>=0xd0&&code<=0xd7))continue;
   const len=v.getUint16(i);
   if(len<2||i+len>v.byteLength)break;
   if([0xc0,0xc1,0xc2].includes(code)&&len>=8)return {type:'image/jpeg',width:v.getUint16(i+5),height:v.getUint16(i+3)};
   i+=len;
 }
 throw imageError();
}
async function localRaster(files,signal){
 check(signal);
 if(!Array.isArray(files)||files.length!==1||!(files[0] instanceof Blob)||files[0].size===0)throw imageError();
 if(files[0].size>MAX_BYTES)throw Error('Choose an image no larger than 12 MiB.');
 const raw=await files[0].arrayBuffer();
 check(signal);
 const {type,width,height}=dimensions(raw);
 if(!validDimensions(width,height))throw Error('Choose an image under 8 megapixels and no more than 6000 pixels per side.');
 const blob=new Blob([raw],{type});
 let img,url;
 const canvas=document.createElement('canvas');
 try {
   if(typeof createImageBitmap==='function'){
     try {img=await createImageBitmap(blob);}catch{throw imageError();}
     check(signal);
   }else{
     url=URL.createObjectURL(blob);
     img=new Image();img.src=url;
     try{await img.decode();}catch{throw imageError();}
     check(signal);
   }
   const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
   if(!validDimensions(w,h))throw Error('Decoded image exceeds the OCR pixel limit.');
   canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('This browser could not open a local canvas.');
   ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0);
   const raster=await new Promise((resolve,reject)=>canvas.toBlob(x=>x?resolve(x):reject(Error('Could not prepare the image for OCR.')),'image/png'));
   check(signal);
   return {bytes:new Uint8Array(await raster.arrayBuffer()),width:w,height:h};
 }finally{if(url)URL.revokeObjectURL(url);img?.close?.();canvas.width=canvas.height=0;}
}
const terminate=w=>{if(w)try{Promise.resolve(w.terminate()).catch(()=>{});}catch{}};
let busy=false;
function endpoint(p){
 const url=new URL('ocr/'+p,globalThis.location?.href);
 if(!['https:','http:','chrome-extension:','moz-extension:'].includes(url.protocol)||url.origin!==globalThis.location?.origin)throw Error('OCR requires MakeKit assets served from the same origin.');
 return url.href;
}
const failTimeout=()=>Error('OCR took too long on this device. Try a smaller, sharper image.');
const failLoad=()=>Error('Could not start or run the local OCR engine. Reload MakeKit and try again.');
async function recognize(files,{boxes=false,signal}={}){
 check(signal);
 if(busy)throw Error('Another OCR run is still finishing. Try again in a moment.');
 busy=true;
 let worker,clock,abort,active=true;
 try{
   const {bytes,width,height}=await localRaster(files,signal);
   const gates=new Promise((_,reject)=>{
     abort=()=>reject(abortError());clock=setTimeout(()=>reject(failTimeout()),75000);
     signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
   });
   const job=new Promise((resolve,reject)=>{
     const options={workerPath:endpoint('worker.min.js'),corePath:endpoint('tesseract-core-lstm.wasm.js'),langPath:endpoint('.'),workerBlobURL:false,cacheMethod:'none',errorHandler:()=>reject(failLoad())};
     createWorker('eng',OEM.LSTM_ONLY,options).then(async w=>{
       if(!active){terminate(w);return;}
       worker=w;
       await w.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'0'});
       const {data}=await w.recognize(bytes,{},boxes?{text:true,blocks:true}:{text:true});
       if(!boxes){const text=data.text.trim();if(!text)throw Error('No English text detected. Try a sharper crop and make the text upright.');return text;}
       const words=[];
       for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[])for(const word of line.words||[]){
          if(!word.text?.trim())continue;
          if(words.length===25000)throw Error('The image contains too many words to export. Try splitting it.');
          const {x0,y0,x1,y1}=word.bbox;
          words.push({text:word.text,confidence:word.confidence,box:{x0,y0,x1,y1}});
       }
       if(!words.length)throw Error('No English text detected. Try a sharper crop and make the text upright.');
       const content=JSON.stringify({width,height,language:'eng',coordinates:'pixel, zero-based; origin at top left',confidenceScale:'0–100; not a probability',words},null,2);
       return {blob:new Blob([content],{type:'application/json'}),name:'ocr-word-boxes.json',message:words.length+' words detected. JSON includes positions and confidence.'};
     }).then(resolve,reject);
   });
   return await Promise.race([gates,job]);
 }finally{active=false;clearTimeout(clock);if(abort)signal?.removeEventListener('abort',abort);terminate(worker);busy=false;}
}
const hint='English OCR for PNG or JPEG, up to 12 MiB and 8 megapixels. Images stay on this device. Engine assets load from MakeKit; not a PDF tool.';
export const ocrLocalTools=[
 {id:'ocr-local-image-text',name:'Copy text from a photo or screenshot (OCR)',group:'Images',sub:'Text recognition',file:true,accept:'image/png,image/jpeg,.png,.jpg,.jpeg',provider:'MakeKit',hint,run:(files,_unused,options)=>recognize(files,options)},
 {id:'ocr-local-word-boxes',name:'Export OCR word positions and confidence as JSON',group:'Images',sub:'Text recognition',file:true,accept:'image/png,image/jpeg,.png,.jpg,.jpeg',provider:'MakeKit',hint:hint+' Export pixel bounding boxes and confidence for each detected word.',run:(files,_unused,options)=>recognize(files,{...options,boxes:true})}
];
