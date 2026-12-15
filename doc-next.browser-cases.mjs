import {docNextTools,parseRedaction,parseBudget} from './doc-next.mjs';
function ok(v,m){if(!v)throw Error(m);}
async function rejects(f,re){try{await f();}catch(e){ok(re.test(e.message),'Unexpected rejection '+e.message);return;}throw Error('Expected rejection '+re);}
const tools=Object.fromEntries(docNextTools.map(x=>[x.id,x]));
const redact=tools['doc-next-pdf-blackout'];
const compress=tools['doc-next-pdf-image-compress'];
const compare=tools['doc-next-pdf-compare'];
const js=await import('./vendor/pdf.mjs');
js.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
const options={standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,useWasm:false};
async function load(blob){return js.getDocument({...options,data:new Uint8Array(await blob.arrayBuffer())}).promise;}
const {PDFDocument, PDFName, PDFString, StandardFonts,rgb,degrees}=globalThis.PDFLib;
const secret='SECRET-NOT-PRESENT-IN-FINAL-OBJECTS';
async function fixture(word,filename){
  const d=await PDFDocument.create(),p=d.addPage([360,440]),font=await d.embedFont(StandardFonts.Helvetica);
  p.setCropBox(30,40,260,300);p.setRotation(degrees(90));
  p.drawRectangle({x:60,y:105,width:65,height:70,color:rgb(1,0,0)});
  p.drawRectangle({x:200,y:230,width:70,height:66,color:rgb(0,1,0)});
  p.drawText(word,{x:60,y:85,size:9,font});
  d.setTitle(secret);d.setAuthor(secret);d.setSubject(secret);d.setKeywords([secret]);
  const c=d.context,n=PDFName.of,s=PDFString.of;
  const ann=c.register(c.obj({Type:n('Annot'),Subtype:n('Text'),Rect:[180,101,200,121],Contents:s(secret),F:4}));
  p.node.addAnnot(ann);
  const field=d.getForm().createTextField('Secret field');field.setText(secret);field.addToPage(p,{x:150,y:120,width:110,height:30});
  await d.attach(new TextEncoder().encode(secret),'private-attachment.txt',{description:secret,mimeType:'text/plain'});
  return new File([await d.save()],filename,{type:'application/pdf'});
}
async function snap(page){
  const v=page.getViewport({scale:1});const c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
  const g=c.getContext('2d',{willReadFrequently:true});await page.render({canvas:c,canvasContext:g,viewport:v,annotationMode:0}).promise;
  return {v,c,pixel:(x,y)=>Array.from(g.getImageData(Math.floor(x),Math.floor(y),1,1).data).slice(0,3)};
}
function is(c,k){return k==='red'?c[0]>230&&c[1]<10&&c[2]<10:k==='green'?c[1]>230&&c[0]<10&&c[2]<10:c.every(v=>v<5);}
function text(items){return items.map(i=>i.str||'').join(' ');}
async function checkMask(){
  const file=await fixture('Existing evidence','before.pdf');
  const original=await load(file),p=await original.getPage(1),a=await snap(p);
  ok(a.v.width===300&&a.v.height===260,'Original rotation/crop fixture incorrect '+a.v.width+'x'+a.v.height);
  const green=a.v.convertToViewportPoint(230,260),red=a.v.convertToViewportPoint(90,140);
  ok(is(a.pixel(...red),'red')&&is(a.pixel(...green),'green'),'Original colored regions are wrong.');
  ok((await original.getAttachments())?.size===1,'Missing original attachment fixture.');
  const corners=[a.v.convertToViewportPoint(57,102),a.v.convertToViewportPoint(128,179)];
  const [x1,x2]=corners.map(x=>x[0]).sort((a,b)=>a-b),[y1,y2]=corners.map(x=>x[1]).sort((a,b)=>a-b);
  const box='\n1: '+[(x1/a.v.width*100).toFixed(2),(y1/a.v.height*100).toFixed(2),(x2/a.v.width*100).toFixed(2),(y2/a.v.height*100).toFixed(2)].join(', ');
  await original.loadingTask.destroy();
  const preview=await redact.run([file],'PREVIEW 1'+box);
  ok(preview.blob.type==='image/png','Expected redacted PNG preview.');
  const img=await createImageBitmap(preview.blob),v=document.createElement('canvas');v.width=img.width;v.height=img.height;const ctx=v.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  const pix=(point)=>Array.from(ctx.getImageData(Math.floor(point[0]/a.v.width*v.width),Math.floor(point[1]/a.v.height*v.height),1,1).data).slice(0,3);
  ok(is(pix(red),'black')&&is(pix(green),'green'),'Preview mask location failed.');
  img.close();
  const clean=await redact.run([file],'CONFIRM BLACKOUT'+box),doc=await load(clean.blob),result=await doc.getPage(1),b=await snap(result);
  ok(b.v.width===300&&b.v.height===260,'Output dimensions do not reflect crop and rotation.');
  ok(is(b.pixel(...red),'black')&&is(b.pixel(...green),'green'),'Output mask location failed.');
  ok(text((await result.getTextContent()).items)==='','Redacted output retained selectable text.');
  ok((await result.getAnnotations()).length===0,'Redacted output retained annotations.');
  ok(!(await doc.getAttachments())?.size,'Redacted output retained attachments.');
  ok(!(await doc.getFieldObjects())?.size,'Redacted output retained interactive form fields.');
  ok(!JSON.stringify(await doc.getMetadata()).includes(secret),'Redacted output retained metadata.');
  const l=await PDFDocument.load(await clean.blob.arrayBuffer(),{updateMetadata:false});
  ok(!l.catalog.get(PDFName.of('AcroForm'))&&!l.catalog.get(PDFName.of('Metadata'))&&!l.catalog.get(PDFName.of('Names'))&&!l.catalog.get(PDFName.of('Outlines')),'Redacted output contains original-style interactive structures.');
  await doc.loadingTask.destroy();
  await rejects(()=>redact.run([file],'CONFIRM BLACKOUT\n2: 10,20,30,40'),/only 1 pages/);
  return 'redaction: verified PNG and PDF black pixels, preserved adjacent pixels, checked flattened pages, no text/forms/annotations/attachments or private metadata';
}
async function checkCompress(){
  const file=await fixture('Existing evidence','before.pdf');
  const max=100*1024,out=await compress.run([file],'100 KiB'),doc=await load(out.blob),p=await doc.getPage(1);
  ok(out.blob.size<=max,'PDF exceeded exact byte cap.');
  ok(text((await p.getTextContent()).items)==='','PDF still has selectable text.');
  ok((await p.getAnnotations()).length===0,'PDF annotations remain.');
  ok(!(await doc.getAttachments())?.size,'PDF attachments remain.');
  await doc.loadingTask.destroy();return 'compression: verified exact ceiling and image-only output';
}
async function checkCompare(){
  const a=await fixture('Existing evidence','before.pdf'),b=await fixture('Updated evidence','after.pdf'),result=await compare.run([a,b]),s=await result.blob.text();
  ok(s.includes('- Existing evidence')&&s.includes('+ Updated evidence'),'Unexpected comparison '+s);
  return 'comparison: prefixes for removed and added lines verified against two genuine PDFs';
}
try{
  ok(parseBudget('1.5 MiB')===1572864,'Fractional binary limit incorrect.');
  ok(parseRedaction('PREVIEW 3\n3: 2, 4, 15, 18').preview===3,'Preview syntax incorrect.');
  await rejects(()=>redact.run([new File(['x'],'a.pdf')],'CONFIRM BLACKOUT\n1: 20, 4, 15, 18'),/form a rectangle/);
  const all=[await checkMask(),await checkCompress(),await checkCompare()];
  globalThis.testResult={ok:true,all};
}catch(e){globalThis.testResult={ok:false,error:e.stack};}
document.getElementById('out').textContent=JSON.stringify(globalThis.testResult);
