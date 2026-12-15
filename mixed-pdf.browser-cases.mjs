const ok=(x,m)=>{if(!x)throw Error(m);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(predicate){for(let i=0;i<600;i++){const x=predicate();if(x)return x;await sleep(100);}throw Error('Timed out: '+document.querySelector('#result-state').textContent);}
async function fixture(){
 await new Promise((ok,no)=>{const s=document.createElement("script");s.src="/vendor/pdf-lib.min.js";s.onload=ok;s.onerror=no;document.head.append(s);});
 const {PDFDocument,StandardFonts}=globalThis.PDFLib;
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
 pdf.addPage([500,350]).drawText('Native source is kept exactly once.',{x:35,y:270,size:25,font});
 const c=document.createElement('canvas');c.width=1050;c.height=550;const g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black';g.font='bold 62px Arial';g.fillText('Scanned sibling is recognized.',45,220);
 const im=await pdf.embedPng(await (await new Promise(r=>c.toBlob(r))).arrayBuffer());
 pdf.addPage([500,350]).drawImage(im,{x:20,y:25,width:460,height:290});
 pdf.addPage([500,350]);
 pdf.addPage([500,350]).drawText('Appendix',{x:35,y:270,size:25,font});
 return new File([await pdf.save()],'mixed-fixture.pdf',{type:'application/pdf'});
}
try{
 const held=new Map(),make=URL.createObjectURL;URL.createObjectURL=function(blob){const u=make.call(URL,blob);held.set(u,blob);return u;};
 const file=await fixture(),search=document.querySelector('#search');search.value='mixed scanned and digital';search.dispatchEvent(new Event('input',{bubbles:true}));
 const card=await ready(()=>[...document.querySelectorAll('#cards .card')].find(b=>b.textContent.includes('Extract text from a mixed scanned and digital PDF')));card.click();
 const picker=document.querySelector('#files'),param=document.querySelector('#input'),run=document.querySelector('#run'),link=document.querySelector('#download');
 const dt=new DataTransfer();dt.items.add(file);picker.files=dt.files;picker.dispatchEvent(new Event('change',{bubbles:true}));
 const invoke=async v=>{param.value=v;run.click();const url=await ready(()=>!link.hidden&&link.href);return await held.get(url).text();};
 const never=await invoke('native-only');
 ok(never.includes('Page 2 | no extractable text')&&!performance.getEntries().some(e=>e.name.includes('/ocr/')),'Native-only loaded OCR assets or mislabelled scan.');
 const auto=await invoke('auto');
 ok(/Page 1 \| native text ---\nNative source is kept exactly once\./.test(auto),auto);
 ok(/Page 2 \| English OCR ---\nScanned sibling is recognized/i.test(auto),auto);
 ok(/Page 3 \| OCR found no text/.test(auto),auto);
 ok(/Page 4 \| English OCR ---\nAppendix/i.test(auto),auto);
 ok((auto.match(/Native source/g)||[]).length===1,auto);
 const strict=await invoke('blank-only');
 ok(/Page 4 \| native text ---\nAppendix/i.test(strict),strict);
 const forced=await invoke('ocr-all');
 ok(/Page 1 \| English OCR/.test(forced),forced);
 globalThis.testResult={ok:true,policies:['native-only','auto','blank-only','ocr-all'],pageOrder:[1,2,3,4],autoOcrOutput:auto};
}catch(e){globalThis.testResult={ok:false,error:e.stack};}
