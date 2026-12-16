import assert from 'node:assert/strict';
import test from 'node:test';
import * as pdf from 'pdf-lib';
import {printLayoutTools} from './print-layout.mjs';
globalThis.PDFLib=pdf;
const get=id=>printLayoutTools.find(x=>x.id===id);
const file=bytes=>new File([bytes],'source.pdf',{type:'application/pdf'});
const output=async(id,fs,s)=>pdf.PDFDocument.load(await (await get(id).run(fs,JSON.stringify(s))).blob.arrayBuffer());
async function fixture(n,{crop=false,rotate=false,unit=false}={}){
 const d=await pdf.PDFDocument.create();
 for(let i=0;i<n;i++){
  const p=d.addPage([360,220]);
  if(crop){p.setMediaBox(-12,-13,360,220);p.setCropBox(20,16,300,180);}
  if(rotate)p.setRotation(pdf.degrees(90));
  if(unit)p.node.set(pdf.PDFName.of('UserUnit'),pdf.PDFNumber.of(2));
  p.drawText('Page '+(i+1),{x:30,y:140});
 }
 return file(await d.save());
}
test('fit standard paper keeps the count, produces Letter landscape and discards rotation metadata',async()=>{
 const d=await output('pdf-fit-standard-paper',[await fixture(2,{rotate:true,crop:true})],{paper:'Letter',orientation:'landscape'});
 assert.deepEqual(d.getPages().map(p=>p.getSize()),Array(2).fill({width:792,height:612}));
 assert.deepEqual(d.getPages().map(p=>p.getRotation().angle),[0,0]);
 const blank=await pdf.PDFDocument.create();blank.addPage([200,300]);
 const printed=await output('pdf-fit-standard-paper',[file(await blank.save())],{});
 assert.equal(printed.getPageCount(),1);
});
test('creates five real PDF pages as a two-sheet handout',async()=>{
 const d=await output('pdf-nup-handout',[await fixture(5)],{paper:'Letter',rows:2,columns:2});
 assert.equal(d.getPageCount(),2);
 assert.deepEqual(d.getPage(0).getSize(),{width:612,height:792});
});
test('splits nonzero visible rectangle and preserves correct left/right widths',async()=>{
 const fs=[await fixture(1,{crop:true})], left=await output('pdf-split-spreads',fs,{splitPercent:60});
 const right=await output('pdf-split-spreads',fs,{splitPercent:60,order:'right-first'});
 assert.deepEqual(left.getPages().map(p=>p.getSize()),[{width:180,height:180},{width:120,height:180}]);
 assert.deepEqual(right.getPages().map(p=>p.getSize()),[{width:120,height:180},{width:180,height:180}]);
 await assert.rejects(output('pdf-split-spreads',[await fixture(1,{rotate:true})],{}),/unrotated/);
});
test('one-page poster has a 2-column layout at 400% and rejects excessive sheets',async()=>{
 const fs=[await fixture(1)];
 const d=await output('pdf-poster-tiles',fs,{paper:'Tabloid',marginMm:0,overlapMm:0,scalePercent:400});
 assert.equal(d.getPageCount(),2);
 assert.deepEqual(d.getPage(0).getSize(),{width:792,height:1224});
 const huge=await pdf.PDFDocument.create();huge.addPage([2000,2000]).drawText('Large');
 await assert.rejects(output('pdf-poster-tiles',[file(await huge.save())],{scalePercent:800}),/exceed 36/);
 await assert.rejects(output('pdf-poster-tiles',[await fixture(2)],{}),/exactly one/);
});
test('reject unknown settings, strange page units or illegal fit parameters',async()=>{
 const fs=[await fixture(1)];
 await assert.rejects(output('pdf-fit-standard-paper',fs,{extra:true}),/Allowed/);
 await assert.rejects(output('pdf-fit-standard-paper',fs,{paper:'constructor'}),/Choose A3/);
 await assert.rejects(output('pdf-fit-standard-paper',[await fixture(1,{unit:true})],{}),/Custom PDF page units/);
 await assert.rejects(output('pdf-fit-standard-paper',fs,{allowEnlarge:'yes'}),/true or false/);
});
