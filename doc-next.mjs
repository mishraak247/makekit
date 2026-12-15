import {diffLines} from 'diff';
const MB=1024*1024, MAX_BYTES=20*MB, PDF_ACCEPT='.pdf,application/pdf';
const fail=s=>{throw new Error(s);};
const pageBase=typeof document==='undefined'?null:document.currentScript?.src||document.baseURI;
let engine;
async function start(f){
  if(!pageBase)fail('This PDF tool needs a browser.');
  const vendor=new URL('./vendor/',pageBase);
  const pdfjs=await (engine??=import(new URL('pdf.mjs',vendor).href).catch(e=>{engine=null;throw e;}));
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.mjs',vendor).href;
  const task=pdfjs.getDocument({data:new Uint8Array(await f.arrayBuffer()),
    cMapUrl:new URL('cmaps/',vendor).href,cMapPacked:true,
    standardFontDataUrl:new URL('standard_fonts/',vendor).href,
    wasmUrl:new URL('wasm/',vendor).href,iccUrl:new URL('iccs/',vendor).href,
    isEvalSupported:false,enableXfa:false,useWasm:false,stopAtErrors:true,
  });
  try{return await task.promise;}catch(e){await task.destroy().catch(()=>{});throw e;}
}
function validateFiles(files,n){
  if(!Array.isArray(files)||files.length!==n)fail('Choose exactly '+n+(n===1?' PDF.':' PDFs.'));
  if(files.some(f=>!f||!Number.isFinite(f.size)||f.size<1||f.size>MAX_BYTES))fail('Choose nonempty PDFs no larger than 20 MiB each.');
}
async function open(f,max,fn){
  let doc;
  try{doc=await start(f);if(doc.numPages<1||doc.numPages>max)fail('Choose a PDF with at most '+max+' pages.');return await fn(doc);}
  catch(e){if(e.name==='PasswordException')fail('This PDF is password-protected. Use an unlocked copy you are authorized to edit.');if(e.name==='InvalidPDFException')fail('Unable to read this PDF.');throw e;}
  finally{if(doc)await doc.loadingTask.destroy();}
}
function surface(){
  const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:false});
  if(!ctx)fail('This browser could not allocate a raster canvas.');return {canvas,ctx};
}
async function renderPage(doc,n,longEdge){
  const page=await doc.getPage(n);
  let canvas;
  try{
    const natural=page.getViewport({scale:1});
    const w=natural.width,h=natural.height;
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<12||h<12||w>3000||h>3000||Math.max(w,h)/Math.min(w,h)>30)fail('An unusually sized page cannot be processed safely.');
    const viewport=page.getViewport({scale:Math.min(3,longEdge/Math.max(w,h))});
    const s=surface();canvas=s.canvas;canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    // PDF.js resolves default cropping and rotation; all rectangles refer to this rendered view.
    await page.render({canvas,canvasContext:s.ctx,viewport,background:'#fff',annotationMode:0}).promise;
    return {...s,w,h};
  }catch(e){if(canvas)canvas.width=canvas.height=1;throw e;}
  finally{page.cleanup?.();}
}
function canvasBlob(canvas,type,q){
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?.type===type?resolve(b):reject(new Error('This browser could not encode '+type+'.')),type,q));
}
function pdfResult(bytes,name,message){return {blob:new Blob([bytes],{type:'application/pdf'}),name,message};}
function outDoc(){
  const p=globalThis.PDFLib;if(!p)fail('The PDF writing library could not be loaded.');return p.PDFDocument.create({updateMetadata:false});
}
async function copyAsImages(doc,{longEdge,q,limit=Infinity,boxes=null}){
  const out=await outDoc();let sum=0;
  for(let i=1;i<=doc.numPages;i++){
    const r=await renderPage(doc,i,longEdge);
    try{
      if(boxes)paint(r,boxes.get(i)||[]);
      if(q){const blob=await canvasBlob(r.canvas,'image/jpeg',q);sum+=blob.size;if(sum>limit)return null;const image=await out.embedJpg(await blob.arrayBuffer());out.addPage([r.w,r.h]).drawImage(image,{x:0,y:0,width:r.w,height:r.h});}
      else{const blob=await canvasBlob(r.canvas,'image/png');sum+=blob.size;if(sum>limit)fail('The redacted PDF would be too large. Split the PDF and retry.');const image=await out.embedPng(await blob.arrayBuffer());out.addPage([r.w,r.h]).drawImage(image,{x:0,y:0,width:r.w,height:r.h});}
    }finally{r.canvas.width=r.canvas.height=1;}
  }
  return out.save({useObjectStreams:true});
}
export function parseBudget(s){
  const m=/^([0-9]+(?:\.[0-9]{1,2})?)\s*(kib|mib)$/i.exec(String(s??'').trim());
  if(!m)fail('Enter a target such as 600 KiB or 2 MiB.');
  const bytes=Math.floor(Number(m[1])*(m[2].toLowerCase()==='mib'?MB:1024));
  if(bytes<100*1024||bytes>MAX_BYTES)fail('Choose a target from 100 KiB to 20 MiB.');return bytes;
}
const fmt=n=>n>=MB?(n/MB).toFixed(2)+' MiB':Math.ceil(n/1024)+' KiB';
async function compress(files,input){
  validateFiles(files,1);const goal=parseBudget(input);
  return open(files[0],36,async doc=>{
    // Progressive retries. Never return an output that exceeds the requested exact byte ceiling.
    for(const [longEdge,q] of [[1500,.83],[1230,.71],[1000,.61],[820,.50],[680,.39],[560,.28]]){
      const bytes=await copyAsImages(doc,{longEdge,q,limit:goal});
      if(bytes&&bytes.length<=goal)return pdfResult(bytes,'compressed-image-only.pdf','Image-only PDF ready: '+fmt(bytes.length)+' ('+bytes.length.toLocaleString('en-US')+' bytes), within the target. Open the copy to check readability. Text, links, forms and annotations are no longer interactive.');
    }
    fail('This PDF would not fit '+fmt(goal)+' without dropping below this tool’s image-quality floor. Raise the limit or split the file.');
  });
}
export function parseRedaction(input){
  const s=String(input??'');if(s.length>18000)fail('Specify no more than 200 rectangles.');
  const [command,...more]=s.trim().split(/\r?\n/);
  const preview=/^PREVIEW\s+(\d+)$/i.exec(command||'');
  if(!preview&&command!=='CONFIRM BLACKOUT')fail('First line must be PREVIEW 1 (replace 1 with the page) or CONFIRM BLACKOUT to export the whole file.');
  const boxes=new Map();let count=0;
  for(const line of more){
    if(!line.trim())continue;
    const m=/^(\d+)\s*:\s*([0-9]+(?:\.[0-9]{1,3})?)\s*,\s*([0-9]+(?:\.[0-9]{1,3})?)\s*,\s*([0-9]+(?:\.[0-9]{1,3})?)\s*,\s*([0-9]+(?:\.[0-9]{1,3})?)\s*$/.exec(line.trim());
    if(!m)fail('Each rectangle must be page: left, top, right, bottom, using 0–100 percentages.');
    const [page,l,t,r,b]=m.slice(1).map(Number);
    if(!Number.isSafeInteger(page)||page<1||page>1000||l<0||t<0||r>100||b>100||r-l<.2||b-t<.2)fail('Coordinates must form a rectangle of at least 0.2% in both dimensions within the page.');
    if(++count>200)fail('Specify no more than 200 rectangles.');
    if(!boxes.has(page))boxes.set(page,[]);boxes.get(page).push([l,t,r,b]);
  }
  if(!count)fail('Add at least one blackout rectangle.');
  const p=preview?Number(preview[1]):null;
  if(preview&&(!Number.isSafeInteger(p)||!boxes.has(p)))fail('The preview page must have at least one blackout rectangle.');
  return {preview:p,boxes};
}
function paint({canvas,ctx},rects){
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
  const w=canvas.width,h=canvas.height;
  for(const [l,t,r,b] of rects){
    // Round outward so no partial boundary pixels retain the original.
    const x=Math.max(0,Math.floor(w*l/100)-1),y=Math.max(0,Math.floor(h*t/100)-1);
    const x2=Math.min(w,Math.ceil(w*r/100)+1),y2=Math.min(h,Math.ceil(h*b/100)+1);
    ctx.fillRect(x,y,x2-x,y2-y);
  }
  ctx.restore();
}
async function redact(files,input){
  validateFiles(files,1);const {preview,boxes}=parseRedaction(input);
  return open(files[0],30,async doc=>{
    for(const n of boxes.keys())if(n>doc.numPages)fail('Rectangle references page '+n+', but this PDF has only '+doc.numPages+' pages.');
    if(preview){
      const p=await renderPage(doc,preview,1550);try{paint(p,boxes.get(preview));const blob=await canvasBlob(p.canvas,'image/png');return {blob,name:'blackout-preview-page-'+preview+'.png',message:'Blacked-out preview ('+p.canvas.width+' × '+p.canvas.height+' px). Review every marked page, then use CONFIRM BLACKOUT to build a fresh flattened PDF.'};}finally{p.canvas.width=p.canvas.height=1;}
    }
    const bytes=await copyAsImages(doc,{longEdge:1550,q:0,limit:26*MB,boxes});if(bytes.length>30*MB)fail('The generated PDF exceeds 30 MiB. Split it and retry.');
    return pdfResult(bytes,'blacked-out-image-only.pdf','New image-only PDF ready. Inspect every page before sharing. Only the specified rectangles were blacked out; copies of sensitive information elsewhere could still be visible.');
  });
}
async function textFor(doc){
  const pages=[];let chars=0,empty=0;
  for(let n=1;n<=doc.numPages;n++){
    const p=await doc.getPage(n);
    try{
      const {items}=await p.getTextContent();if(items.length>30000)fail('A page has too many text elements.');
      let s='',lastY=null;
      for(const t of items){
        if(typeof t.str!=='string')continue;
        const y=t.transform?.[5];chars+=t.str.length+1;
        if(chars>160000)fail('Choose PDFs with at most 160,000 text characters each.');
        const breakLine=lastY!==null&&Number.isFinite(y)&&Math.abs(y-lastY)>3&&!s.endsWith('\n');
        s+=(breakLine?'\n':s&&!s.endsWith('\n')?' ':'')+t.str.replace(/[\r\n\t]/g,' ')+(t.hasEOL?'\n':'');
        lastY=Number.isFinite(y)?y:null;
      }
      s=s.split('\n').map(l=>l.trim().replace(/\s+/g,' ')).filter(Boolean).join('\n');
      if(!s)empty++;
      pages.push(s);
    }finally{p.cleanup?.();}
  }
  return {pages,empty};
}
const label=(f)=>String(f.name||'document.pdf').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,110);
async function compare(files){
  validateFiles(files,2);
  const [a,b]=await Promise.all(files.map(f=>open(f,100,textFor)));
  if(a.empty===a.pages.length||b.empty===b.pages.length)fail('At least one PDF has no selectable text. Run OCR first; visual or scanned pages are not compared.');
  const toText=d=>d.pages.map((s,i)=>'[Page '+(i+1)+']\n'+(s||'[No selectable text]')+'\n').join('');
  const changes=diffLines(toText(a),toText(b),{ignoreWhitespace:false,newlineIsToken:false,timeout:1500,maxEditLength:7000});
  if(!changes)fail('The PDFs differ too much for bounded text comparison. Compare smaller page ranges.');
  const added=changes.reduce((n,c)=>n+(c.added?c.count:0),0),removed=changes.reduce((n,c)=>n+(c.removed?c.count:0),0);
  const header=['PDF text comparison','Before: '+label(files[0]),'After: '+label(files[1]),'Added lines: '+added+'; removed lines: '+removed,'No-selectable-text pages: before '+a.empty+', after '+b.empty,'Compares extracted lines and page markers only, not formatting, images or scans. Page reorder and extraction quirks can produce false differences.',''];
  const lines=[];
  for(const x of changes){
    if(x.added||x.removed){lines.push(...x.value.trimEnd().split('\n').map(l=>(x.added?'+ ':'- ')+l));}
    else{const c=x.value.trimEnd().split('\n').filter(Boolean);if(c.length){lines.push(...c.slice(0,Math.min(2,c.length)).map(l=>'  '+l));if(c.length>2)lines.push('  … '+(c.length-2)+' unchanged line(s) hidden');}}
  }
  const s=header.concat(lines).join('\n');if(s.length>365000)fail('The comparison output is too large. Compare smaller page ranges.');
  return {blob:new Blob([s],{type:'text/plain;charset=utf-8'}),name:'pdf-text-comparison.txt',message:'Text comparison ready. Formatting and scanned images were not compared.'};
}
const file=(id,name,sub,run,info={})=>({id,name,group:'Document & research lab',sub,file:true,accept:PDF_ACCEPT,example:'',run,...info});
export const docNextTools=[
  file('doc-next-pdf-image-compress','Compress PDF to a size limit (image-only)','PDF production',compress,{
    pdf:true,param:'Maximum size in KiB or MiB',example:'500 KiB',
    hint:'Creates a JPEG-based copy. Selectable text, links, forms, annotations and signatures are not preserved. Never returns a file over the requested size. Check readability before submitting.',
    aliases:['PDF compressor','reduce PDF size','PDF file-size limit'],
  }),
  file('doc-next-pdf-blackout','Black out PDF areas and export an image-only copy','PDF production',redact,{
    pdf:true,param:'First line PREVIEW 1 or CONFIRM BLACKOUT; then page: left, top, right, bottom (%)',
    example:'PREVIEW 1\n1: 10, 20, 40, 26',
    hint:'Coordinates use percentages from the top-left of the displayed, rotated crop. Preview each affected page. Export rebuilds every page from pixels and drops original text, links, forms, annotations, metadata and attachments. Review the output and other occurrences before sharing. Do not overwrite the original.',
    aliases:['PDF redaction','redact rectangular regions','permanent PDF blackout'],
  }),
  file('doc-next-pdf-compare','Compare text between two PDFs','PDF reading',compare,{
    multiple:true,minFiles:2,
    hint:'Upload the old PDF first and the new PDF second. Finds extracted text differences; does not compare formatting, scans, or graphics.',
    aliases:['PDF text diff','compare PDF versions'],
  }),
];
