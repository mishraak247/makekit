const {documentsBatchTools}=globalThis.MakeKitDocumentsBatch;
import {unzipSync,strFromU8} from 'fflate';
const ok=(x,m)=>{if(!x)throw Error(m);};
const [scan,xlsx,visual]=documentsBatchTools;
const js=await import('./vendor/pdf.mjs');js.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
const {PDFDocument,degrees,rgb}=globalThis.PDFLib;
async function file(change=false,finish=false){
 const c=document.createElement('canvas');c.width=980;c.height=580;const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black';g.font='bold 62px Arial';
 g.fillText('MakeKit reads this scan.',56,150);g.fillText('Privacy stays on this device.',56,265);
 g.fillStyle=change?'#ab2412':'#168142';g.fillRect(100,380,170,120);
 const blob=await new Promise(r=>c.toBlob(r));const pdf=await PDFDocument.create();
 const img=await pdf.embedPng(await blob.arrayBuffer()),p=pdf.addPage([350,545]);
 pdf.setTitle('Original secret metadata');p.setCropBox(20,30,290,490);p.setRotation(degrees(90));
 p.drawImage(img,{x:310,y:30,width:490,height:290,rotate:degrees(90)});
 if(finish)pdf.addPage([490,290]).drawRectangle({x:100,y:100,width:10,height:10,color:rgb(1,0,0)});
 return new File([await pdf.save()],'real.pdf',{type:'application/pdf'});
}
async function view(p){
 const v=p.getViewport({scale:1}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
 const g=c.getContext('2d',{willReadFrequently:true});await p.render({canvas:c,canvasContext:g,viewport:v,annotationMode:0}).promise;
 return {w:c.width,h:c.height,data:g.getImageData(0,0,c.width,c.height).data};
}
const open=async b=>js.getDocument({data:new Uint8Array(await b.arrayBuffer()),useWasm:false,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href}).promise;
try{
 const workbook=await xlsx.run([new File(['ID,Amount,InStock,Text\r\n00123,12.5,true,"=SUM(1,2)"\r\n00456,0,false,"line 1\nline 2"'],'table.csv')],'{"Amount":"number","InStock":"boolean"}');
 const xx=unzipSync(new Uint8Array(await workbook.blob.arrayBuffer())),sheet=strFromU8(xx['xl/worksheets/sheet1.xml']);
 ok(sheet.includes('00123')&&sheet.includes('t="n"><v>12.5')&&sheet.includes('t="b"><v>1')&&sheet.includes('=SUM(1,2)')&&!sheet.includes('<f>'),'Workbook typing or formula isolation failed.');
 const before=await file(),after=await file(true,true);
 const dif=await visual.run([before,after]);
 const dz=unzipSync(new Uint8Array(await dif.blob.arrayBuffer()));
 ok(dz['page-001.png']&&strFromU8(dz['report.txt']).includes('Page 2: only in second PDF'),'Visual diff missed chart or extra page.');
 const controls=await visual.run([before,before]);
 ok(Object.keys(unzipSync(new Uint8Array(await controls.blob.arrayBuffer()))).length===1,'Identical input incorrectly marked.');
 const src=await open(before),original=await view(await src.getPage(1));await src.loadingTask.destroy();
 const output=await scan.run([before]),doc=await open(output.blob),p=await doc.getPage(1),render=await view(p);
 const text=(await p.getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' ').trim();
 ok(/MakeKit reads this scan\. Privacy stays on this device\./i.test(text),'Could not extract OCR text: '+text);
 ok((text.match(/makekit/ig)||[]).length===1&&render.w===490&&render.h===290&&p.rotate===0,'Duplicate text or wrong dimensions.');
 let pix=0;for(let i=0;i<original.data.length;i++)pix+=Math.abs(original.data[i]-render.data[i]);
 ok(pix/original.data.length<3,'Rendered OCR output changed visible appearance.');
 ok(!(await doc.getMetadata()).info.Title,'Original metadata survived.');await doc.loadingTask.destroy();
 const pre=new AbortController();pre.abort();let cancel=false;try{await scan.run([before],'',{signal:pre.signal});}catch(e){cancel=e.name==='AbortError';}ok(cancel,'Cancellation not passed.');
 globalThis.testResult={ok:true,tools:3,text,meanPixelDelta:pix/original.data.length};
}catch(e){globalThis.testResult={ok:false,error:e.stack};}
document.getElementById('out').textContent=JSON.stringify(globalThis.testResult);
