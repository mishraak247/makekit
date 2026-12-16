import {urgentDocTools} from './urgent-docs.mjs';
import {zipSync,strToU8} from 'fflate';
import {createWorker,OEM,PSM} from 'tesseract.js';
const MB=1048576,assetBase=typeof document==='undefined'?null:document.currentScript?.src||document.baseURI,accept='.pdf,application/pdf';
const fail=s=>{throw Error(s)}, check=s=>{if(s?.aborted)throw new DOMException('Cancelled.','AbortError')};
const done=(b,name,type,message)=>({blob:new Blob([b],{type}),name,message});
function asset(p){const u=new URL(p,assetBase);if(u.origin!==location.origin||!/^https?:$/.test(u.protocol))fail('MakeKit assets must be same-origin.');return u.href;}
function filesOK(fs,min,max=min,bytes=20*MB){if(!Array.isArray(fs)||fs.length<min||fs.length>max||fs.some(f=>!f?.size)||fs.reduce((n,f)=>n+f.size,0)>bytes)fail('Choose '+(min===max?min:min+'–'+max)+' non-empty file(s), up to '+bytes/MB+' MiB total.');}
let lp;
async function reader(f){
 const l=await (lp??=import(asset('vendor/pdf.mjs')).catch(e=>{lp=null;throw e;}));l.GlobalWorkerOptions.workerSrc=asset('vendor/pdf.worker.mjs');
 return l.getDocument({data:new Uint8Array(await f.arrayBuffer()),cMapUrl:asset('vendor/cmaps/'),cMapPacked:true,standardFontDataUrl:asset('vendor/standard_fonts/'),iccUrl:asset('vendor/iccs/'),wasmUrl:asset('vendor/wasm/'),stopAtErrors:true,enableXfa:false,useWasm:false,isEvalSupported:false,canvasMaxAreaInBytes:32*MB});
}
async function raster(doc,n,edge,signal){
 const p=await doc.getPage(n),natural=p.getViewport({scale:1});let c,abort;
 try{
 check(signal);const {width:w,height:h}=natural;if(Math.min(w,h)<24||Math.max(w,h)>2500||Math.max(w,h)/Math.min(w,h)>15)fail('This PDF has an unusually sized page.');
 const v=p.getViewport({scale:Math.min(3.5,edge/Math.max(w,h))});
 c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);const g=c.getContext('2d',{alpha:false,willReadFrequently:true});
 const t=p.render({canvas:c,canvasContext:g,viewport:v,annotationMode:0,background:'#fff'});abort=()=>t.cancel();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();await t.promise;check(signal);return {c,g,w,h};
 }catch(e){if(c)c.width=c.height=0;check(signal);throw e;}finally{if(abort)signal?.removeEventListener('abort',abort);p.cleanup?.();}
}
const png=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Unable to encode canvas PNG.')),'image/png'));
const xml=x=>String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function tabularRows(text,sep){
 const rows=[];let row=[],v='',quoted=false,closed=false;
 function cell(){if(v.length>32767)fail('A cell exceeds 32,767 characters.');row.push(v);v='';closed=false;}
 function next(){cell();rows.push(row);row=[];if(rows.length>10000)fail('Use a file with at most 10,000 rows.');}
 for(let i=0;i<text.length;i++){
   const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){v+='"';i++;}else{quoted=false;closed=true;}}else v+=c;continue;}
   if(c===sep){cell();continue;}if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;next();continue;}
   if(closed)fail('Unexpected characters after a quoted field.');
   if(c==='"'){if(v)fail('Unexpected quote in an unquoted field.');quoted=true;}else v+=c;
 }
 if(quoted)fail('A quoted cell is not closed.');if(row.length||v||closed)next();
 if(!rows.length||rows[0].length<1||rows[0].length>140||rows.some(r=>r.length!==rows[0].length))fail('Use a rectangular table of up to 140 columns.');
 return rows;
}
function col(i){let s='';for(++i;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
const types='http://schemas.openxmlformats.org/package/2006/content-types',rels='http://schemas.openxmlformats.org/package/2006/relationships',office='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const hdr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
async function xlsx(fs,input){
 filesOK(fs,1,1,3*MB);
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(await fs[0].arrayBuffer()),sep=/\.tsv$/i.test(fs[0].name)?'\t':',',a=tabularRows(raw,sep);
 let spec;try{spec=input?.trim()?JSON.parse(input):{};}catch{fail('Use an optional JSON column type map, such as {"Amount":"number"}.');}
 if(!spec||Array.isArray(spec)||typeof spec!=='object'||Object.entries(spec).some(([k,v])=>!['text','number','boolean'].includes(v)||a[0].filter(c=>c===k).length!==1))fail('Each typed column header must occur once; types are text, number or boolean.');
 const rows=a.map((r,y)=>'<row r="'+(y+1)+'">'+r.map((v,x)=>{
 const id=col(x)+(y+1),type=y&&Object.hasOwn(spec,a[0][x])?spec[a[0][x]]:'text';
 if(!v)return '<c r="'+id+'"/>';
 if(type==='number'){if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)||!Number.isFinite(+v)||v.replace(/[-+.e]/gi,'').replace(/^0+/,'').length>15)fail('Invalid or imprecise number at '+id+'. Leave IDs and high precision numbers as text.');return '<c r="'+id+'" t="n"><v>'+String(+v)+'</v></c>';}
 if(type==='boolean'){if(!/^(true|false)$/i.test(v))fail('Expected true or false at '+id+'.');return '<c r="'+id+'" t="b"><v>'+(/^true$/i.test(v)?1:0)+'</v></c>';}
 return '<c r="'+id+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v.replace(/_x([a-fA-F0-9]{4})_/g,'_x005F_x$1_'))+'</t></is></c>';
 }).join('')+'</row>').join('');
 const obj={
  '[Content_Types].xml':'<Types xmlns="'+types+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+office+'officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+office.slice(0,-1)+'"><sheets><sheet name="Table" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+office+'worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><sheetData>'+rows+'</sheetData></worksheet>',
 };
 return done(zipSync(Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,strToU8(hdr+v)]))),'table.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Editable workbook ready. Untyped columns are text; formula-like entries do not execute.');
}
async function compare(fs,input,{signal}={}){
 filesOK(fs,2);const n=input?.trim()?Number(input):18;if(!Number.isInteger(n)||n<0||n>120)fail('Choose a pixel tolerance from 0 to 120.');
 let jobs=[];try{
  for(const f of fs){check(signal);jobs.push(await reader(f));}
  const [a,b]=await Promise.all(jobs.map(t=>t.promise)),max=Math.max(a.numPages,b.numPages);
  if(max>25)fail('Compare at most 25 pages per PDF.');
  const report=['Visual PDF comparison at up to 1000px per page (annotations disabled).','Tolerance '+n+' color levels. Pixels compare by page number; shifted content can highlight a large area.','Not a proof of identical underlying content.',''],assets={};let used=0,delta=0;
  for(let i=1;i<=max;i++){
   check(signal);if(i>a.numPages||i>b.numPages){report.push('Page '+i+': only in '+(i>a.numPages?'second':'first')+' PDF.');delta++;continue;}
   let aa,bb,c;try{aa=await raster(a,i,1000,signal);bb=await raster(b,i,1000,signal);
    const A=aa.c,B=bb.c,w=Math.max(A.width,B.width),h=Math.max(A.height,B.height);
    if(Math.abs(aa.w-bb.w)>.1||Math.abs(aa.h-bb.h)>.1){delta++;report.push('Page '+i+': page dimensions differ; canvases aligned top-left.');}
    const oa=aa.g.getImageData(0,0,A.width,A.height).data,ob=bb.g.getImageData(0,0,B.width,B.height).data;
    c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),out=g.createImageData(w,h);let count=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const ia=4*(y*A.width+x),ib=4*(y*B.width+x),k=4*(y*w+x),av=x<A.width&&y<A.height,bv=x<B.width&&y<B.height,rr=av?oa[ia]:255,gg=av?oa[ia+1]:255,bl=av?oa[ia+2]:255;
     const different=Math.max(Math.abs(rr-(bv?ob[ib]:255)),Math.abs(gg-(bv?ob[ib+1]:255)),Math.abs(bl-(bv?ob[ib+2]:255)))>n;
     if(different){count++;out.data.set([237,0,111,255],k);}else{const gray=215+Math.round((rr+gg+bl)/3*40/255);out.data.set([gray,gray,gray,255],k);}
    }
    if(count){delta++;report.push('Page '+i+': '+count+' changed pixels ('+(100*count/(w*h)).toFixed(2)+'%).');g.putImageData(out,0,0);const p=await png(c);used+=p.size;if(used>26*MB)fail('Difference images exceed 26 MiB; compare a smaller page range.');assets['page-'+String(i).padStart(3,'0')+'.png']=new Uint8Array(await p.arrayBuffer());}
    else report.push('Page '+i+': no pixel changes above tolerance.');
   }finally{for(const q of [aa?.c,bb?.c,c])if(q)q.width=q.height=0;}
  }
  assets['report.txt']=strToU8(report.join('\n'));return done(zipSync(assets,{level:0}),'pdf-visual-differences.zip','application/zip',delta?'Visual comparison ready. Pink marks changed rendered pixels.':'No rendered changes above tolerance in this comparison.');
 }finally{await Promise.allSettled(jobs.map(j=>j.destroy()));}
}
let ocrBusy=false;
async function scan(fs,_input,{signal}={}){
 filesOK(fs,1,1,14*MB);check(signal);if(ocrBusy)fail('Another scanned PDF is still being processed.');ocrBusy=true;
 let job,worker,timer,abort,active=true;
 const release=w=>{if(w)Promise.resolve(w.terminate()).catch(()=>{});};
 const guard=()=>{check(signal);if(!active)fail('OCR stopped.');};
 try{
 const cap=new Promise((_,no)=>{abort=()=>no(new DOMException('Cancelled.','AbortError'));signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>no(Error('OCR timed out. Split the PDF.')),95000);});
 const work=(async()=>{
  const j=await reader(fs[0]);if(!active){await j.destroy();guard();}job=j;const src=await job.promise;guard();if(src.numPages>9||src.numPages<1)fail('Use a scan with 1–9 pages.');
  for(let i=1;i<=src.numPages;i++){guard();const p=await src.getPage(i);try{if((await p.getTextContent()).items.some(x=>x.str?.trim()))fail('Page '+i+' already contains selectable text. Use the mixed PDF text extractor or isolate image-only pages.');}finally{p.cleanup?.();}}
  const instance=await createWorker('eng',OEM.LSTM_ONLY,{workerPath:asset('ocr/worker.min.js'),corePath:asset('ocr/tesseract-core-lstm.wasm.js'),langPath:asset('ocr/.'),workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}});
  if(!active){release(instance);guard();}worker=instance;await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO,preserve_interword_spaces:'0'});
  const l=globalThis.PDFLib;if(!l)fail('PDF writing library unavailable.');
  const doc=await l.PDFDocument.create({updateMetadata:false}),font=await doc.embedFont(l.StandardFonts.Helvetica);
  let px=0,bytes=0,total=0,failed=0,blank=0;
  for(let i=1;i<=src.numPages;i++){
   guard();const s=await raster(src,i,1700,signal),w=s.c.width,h=s.c.height;
   try{
    px+=w*h;if(px>19e6)fail('OCR render budget exceeds 19 megapixels. Split the scan.');
    const im=await png(s.c);bytes+=im.size;if(bytes>26*MB)fail('The scan would exceed 26 MiB. Split it.');
    const p=doc.addPage([s.w,s.h]);p.drawImage(await doc.embedPng(await im.arrayBuffer()),{x:0,y:0,width:s.w,height:s.h});
    const {data}=await worker.recognize(new Uint8Array(await im.arrayBuffer()),{},{text:true,blocks:true});guard();
    const key=p.node.newFontDictionary(font.name,font.ref),ops=[];let mapped=0;
    for(const block of data.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[])for(const word of line.words||[]){
     const text=String(word.text||'').trim(),{x0,y0,x1,y1}=word.bbox||{},a=[x0,y0,x1,y1];
     if(!text||text.length>140||!a.every(Number.isFinite)||x0<0||y0<0||x1>w||y1>h||x1<=x0||y1<=y0){failed++;continue;}
     let t,f,hh=(y1-y0)*s.h/h;const size=Math.max(.5,hh*.96);
     try{t=font.encodeText(text);f=font.widthOfTextAtSize(text,size);}catch{failed++;continue;}
     const k=(x1-x0)*s.w/w/f;if(k<.08||k>7||!Number.isFinite(k)){failed++;continue;}
     if(++mapped>4500)fail('A page has too many OCR words.');
     ops.push(l.setFontAndSize(key,size),l.setTextMatrix(k,0,0,1,x0*s.w/w,s.h-y1*s.h/h+hh*.14),l.showText(t));
    }
    if(mapped)p.pushOperators(l.pushGraphicsState(),l.beginText(),l.setTextRenderingMode(l.TextRenderingMode.Invisible),...ops,l.endText(),l.popGraphicsState());
    if(data.text?.trim()&&!mapped)fail('No reliable OCR positions on page '+i+'. Use mixed PDF text extraction.');
    if(!mapped)blank++;total+=mapped;
   }finally{s.c.width=s.c.height=0;}
  }
  if(!total)fail('No English text was recognized.');
  const b=await doc.save();if(b.length>26*MB)fail('The OCR copy exceeds 26 MiB.');
  return done(b,'scan-searchable-copy.pdf','application/pdf','Searchable image-based copy ready. OCR can miss words; review it. Original metadata, forms and links were not retained.'+(blank?' Pages without text: '+blank+'.':'')+(failed?' Some detected words could not be mapped.':''));
 })();
 return await Promise.race([cap,work]);
 }finally{active=false;clearTimeout(timer);signal?.removeEventListener('abort',abort);release(worker);if(job)await job.destroy().catch(()=>{});ocrBusy=false;}
}
const tool=(id,name,sub,run,o={})=>({id,name,group:'Document & research lab',sub,file:true,accept,example:'',run,...o});
export const documentsBatchTools=[
 tool('batch-scan-searchable-pdf','Make a scanned PDF searchable (OCR)','PDF reading',scan,{pdf:true,hint:'English image-only PDFs, up to 9 pages and 14 MiB. Makes a new PDF from pixels and an invisible English OCR layer. Loses original annotations, forms, links, bookmarks, signatures, and metadata. Review recognition.'}),
 tool('batch-csv-typed-xlsx','Export CSV or TSV as a typed Excel workbook','Spreadsheets',xlsx,{accept:'.csv,.tsv,text/csv,text/tab-separated-values',param:'Optional JSON types keyed by column header',example:'',hint:'Unspecified columns stay literal text, including formula-like values. Explicit types: number, boolean, or text. Supply a UTF-8 CSV or .tsv file.'}),
 tool('batch-pdf-visual-compare','Compare two PDFs visually','PDF reading',compare,{multiple:true,minFiles:2,param:'Pixel color tolerance from 0 to 120 (default 18)',hint:'Downloads a ZIP with the report and pink pixel masks. Compares page images in order at reduced resolution; does not compare annotations or prove identical PDF content.'}),
];

documentsBatchTools.push(...urgentDocTools);
