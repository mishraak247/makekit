import assert from 'node:assert/strict';
import * as PDFLib from 'pdf-lib';
import {docTools} from './doc-lab.mjs';
import {unzipSync} from 'fflate';
globalThis.PDFLib=PDFLib;
const d=await PDFLib.PDFDocument.create(), font=await d.embedFont(PDFLib.StandardFonts.Helvetica);
for(let i=0;i<3;i++){const p=d.addPage([300+i*10,410]);p.drawText('Sample '+i,{x:15,y:100,font});}
const field=d.getForm().createTextField('Name');field.addToPage(d.getPage(0),{x:15,y:30,width:100,height:25});
const a=new File([await d.save()],'document.pdf',{type:'application/pdf'}), b=new File(['hello'],'hello.txt',{type:'text/plain'});
assert.equal(new Set(docTools.map(t=>t.id)).size,50);
for(const t of docTools){try{const x=t.file?await t.run(t.pdf?(t.multiple?[a,a]:[a]):[b,b],t.example):await t.run(t.example,t.example2||'');assert.ok(typeof x==='string'||x.blob instanceof Blob);if(x.blob?.type==='application/pdf'){const dest=await PDFLib.PDFDocument.load(await x.blob.arrayBuffer());assert.ok(dest.getPageCount());}if(x.blob?.type==='application/zip')assert.equal(Object.keys(unzipSync(new Uint8Array(await x.blob.arrayBuffer()))).length,2);}catch(e){throw new Error(t.name+': '+e.message,{cause:e});}}
console.log('50 document tools passed example checks.');
