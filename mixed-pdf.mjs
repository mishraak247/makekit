import {createWorker, OEM, PSM} from 'tesseract.js';
const MB=1024*1024, MAX_PAGES=15, MAX_OCR=10, MAX_PIXELS=21e6;
const base=typeof document==='undefined'?null:document.currentScript?.src||document.baseURI;
let libPromise,busy=false;
const check=s=>{if(s?.aborted)throw new DOMException('Mixed PDF extraction cancelled.','AbortError');};
function asset(p){const u=new URL(p,base);if(u.origin!==location.origin||!/^https?:$/.test(u.protocol))throw Error('Assets must come from MakeKit’s origin.');return u.href;}
function nativeText(content){
 let line='',lines=[],chars=0,y=null;
 if(content.items.length>35000)throw Error('A page has too many text elements.');
 for(const t of content.items){
   if(typeof t.str!=='string')continue;
   chars+=t.str.length+1;if(chars>180000)throw Error('A page has too much text.');
   const next=t.transform?.[5];
   if(line&&y!==null&&Number.isFinite(next)&&Math.abs(y-next)>3){lines.push(line.trim());line='';}
   line+=(line&&!/\s$/.test(line)&&!/^\s|^[,.!?:;)]/.test(t.str)?' ':'')+t.str;
   y=Number.isFinite(next)?next:null;if(t.hasEOL){lines.push(line.trim());line='';y=null;}
 }
 if(line.trim())lines.push(line.trim());return lines.filter(Boolean).join('\n');
}
export function mixedPolicy(value){
 const k=String(value??'').trim().toLowerCase();if(!k||k==='auto')return 'auto';if(k==='blank-only'||k==='ocr-all'||k==='native-only')return k;
 throw Error('Use auto, blank-only, ocr-all, or native-only.');
}
export function sourceFor(text,policy){
 if(policy==='ocr-all')return 'ocr';
 if(policy==='native-only')return 'native';
 const words=text.match(/[\p{L}\p{N}]+/gu)||[];
 if(policy==='blank-only')return text.trim()?'native':'ocr';
 return words.length>=5&&words.join('').length>=24?'native':'ocr';
}
async function imageFor(page,signal){
 const original=page.getViewport({scale:1}),{width,height}=original;
 if(!Number.isFinite(width)||!Number.isFinite(height)||Math.min(width,height)<40||Math.max(width,height)>2200||Math.max(width,height)/Math.min(width,height)>10)throw Error('An unusual page size cannot be rasterized safely.');
 const v=page.getViewport({scale:Math.min(3.5,1700/Math.max(width,height))});
 const widthPx=Math.ceil(v.width),heightPx=Math.ceil(v.height),pixels=widthPx*heightPx;
 return {pixels,async render(){
   check(signal);const c=document.createElement('canvas');c.width=widthPx;c.height=heightPx;let job;
   const cancel=()=>job?.cancel();
   try{job=page.render({canvas:c,canvasContext:c.getContext('2d',{alpha:false}),viewport:v,background:'#fff',annotationMode:0});
     signal?.addEventListener('abort',cancel,{once:true});check(signal);await job.promise;check(signal);
     const png=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Unable to prepare page for OCR.')),'image/png'));
     check(signal);return new Uint8Array(await png.arrayBuffer());
   }catch(e){check(signal);throw e;}finally{signal?.removeEventListener('abort',cancel);c.width=c.height=0;}
 }};
}
const stop=w=>{if(w)Promise.resolve(w.terminate()).catch(()=>{});};
async function run(files,value,{signal}={}){
 check(signal);
 if(!Array.isArray(files)||files.length!==1||!(files[0] instanceof Blob)||!files[0].size||files[0].size>14*MB)throw Error('Choose one nonempty PDF up to 14 MiB.');
 const policy=mixedPolicy(value);if(busy)throw Error('Another mixed PDF task is still running.');busy=true;
 let task,worker,active=true,onAbort,timer;
 const guard=()=>{check(signal);if(!active)throw Error('Mixed PDF extraction was stopped.');};
 try{
  const deadline=new Promise((_,reject)=>{
    onAbort=()=>reject(new DOMException('Mixed PDF extraction cancelled.','AbortError'));signal?.addEventListener('abort',onAbort,{once:true});if(signal?.aborted)onAbort();
    timer=setTimeout(()=>reject(Error('Mixed PDF extraction timed out. Split the PDF or choose native-only.')),100000);
  });
  const work=async()=>{
   const js=await (libPromise??=import(asset('vendor/pdf.mjs')).catch(e=>{libPromise=null;throw e;}));guard();
   js.GlobalWorkerOptions.workerSrc=asset('vendor/pdf.worker.mjs');
   const data=new Uint8Array(await files[0].arrayBuffer());guard();
   task=js.getDocument({data,cMapUrl:asset('vendor/cmaps/'),cMapPacked:true,standardFontDataUrl:asset('vendor/standard_fonts/'),wasmUrl:asset('vendor/wasm/'),iccUrl:asset('vendor/iccs/'),useWasm:false,enableXfa:false,isEvalSupported:false,stopAtErrors:true,canvasMaxAreaInBytes:32*MB});
   const doc=await task.promise;guard();if(doc.numPages<1||doc.numPages>MAX_PAGES)throw Error('Use a PDF with at most 15 pages.');
   const labels=await doc.getPageLabels().catch(()=>null)||[],sections=[];let rasterPages=0,pixels=0,length=0;
   for(let n=1;n<=doc.numPages;n++){
    guard();const p=await doc.getPage(n);
    try{
     const original=policy==='ocr-all'?'':nativeText(await p.getTextContent());guard();
     let result=original,kind=original?'native text':'no extractable text';
     if(sourceFor(original,policy)==='ocr'){
      const image=await imageFor(p,signal);pixels+=image.pixels;if(++rasterPages>MAX_OCR||pixels>MAX_PIXELS)throw Error('OCR is limited to 10 rendered pages and 21 megapixels per run. Split this PDF or choose a stricter policy.');
      if(!worker){
       const created=await createWorker('eng',OEM.LSTM_ONLY,{workerPath:asset('ocr/worker.min.js'),corePath:asset('ocr/tesseract-core-lstm.wasm.js'),langPath:asset('ocr/.'),workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
       if(!active){stop(created);guard();}
       worker=created;await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'0'});
      }
      guard();const bytes=await image.render();guard();
      const {data}=await worker.recognize(bytes,{}, {text:true});guard();
      const read=String(data.text||'').trim();
      if(read){result=read;kind='English OCR';}
      else if(original){kind='native fallback; OCR found no text';}
      else kind='OCR found no text';
     }
     const printed=String(labels[n-1]||'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,64);
     length+=result.length;if(length>240000)throw Error('Output exceeds 240,000 characters. Split the PDF.');
     sections.push('--- Page '+n+(printed&&printed!==String(n)?' (label '+printed+')':'')+' | '+kind+' ---\n'+(result||'[No text found]'));
    }finally{p.cleanup?.();}
   }
   return {blob:new Blob(['MakeKit mixed PDF transcript. Policy: '+policy+'. OCR is English only; verify against the source.\n\n'+sections.join('\n\n')],{type:'text/plain;charset=utf-8'}),name:'mixed-pdf-by-page.txt',message:doc.numPages+' pages extracted in order; '+rasterPages+' sent to local OCR. Verify names and numbers against your PDF.'};
  };
  return await Promise.race([deadline,work()]);
 }catch(e){if(e.name==='PasswordException')throw Error('Use an unlocked copy you are authorized to process.');if(e.name==='InvalidPDFException')throw Error('The file is not a readable PDF.');throw e;}
 finally{active=false;clearTimeout(timer);signal?.removeEventListener('abort',onAbort);stop(worker);if(task)await task.destroy().catch(()=>{});busy=false;}
}
export const mixedPdfTools=[{id:'mixed-pdf-native-ocr-text',name:'Extract text from a mixed scanned and digital PDF',group:'Document & research lab',sub:'PDF reading',file:true,accept:'.pdf,application/pdf',example:'auto',param:'Policy: auto, blank-only, ocr-all, or native-only',hint:'Auto preserves pages with enough native text and runs local English OCR on sparse pages. Blank-only preserves any native text; ocr-all ignores native layers; native-only never OCRs. One source per page, no duplicate layers. 14 MiB, 15 pages, up to 10 OCR pages or 21 MP.',aliases:['Mixed PDF OCR','PDF native and OCR text'],run}];
