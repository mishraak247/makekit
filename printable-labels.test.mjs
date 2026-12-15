import assert from 'node:assert/strict';
import * as pdf from 'pdf-lib';
import {test} from 'node:test';
import {labelLayout,makePrintableLabels,printableLabelTools} from './printable-labels.mjs';
test('A4 and Letter are measured in mm and partial sheets preserve slots',async()=>{
 const text='Letter,10,12,50,25,4,2,3,2,6\nFirst\nSecond';
 const l=labelLayout(text);
 assert.deepEqual(l.page.map(x=>Math.round(x)),[612,792]);assert.equal(l.total,2);
 assert.equal(Math.round(l.placement[0].x*25.4/72),118);
 assert.equal(l.placement[1].page,1);
 const x=await makePrintableLabels(text,pdf);assert.equal(x.name,'makekit-label-sheets.pdf');
 const d=await pdf.PDFDocument.load(await x.blob.arrayBuffer());assert.equal(d.getPageCount(),2);
 assert.equal(Math.round(d.getPage(1).getHeight()),792);
});
test('refuses off-page geometry, impossible text, and missing data',async()=>{
 assert.throws(()=>labelLayout('A4,0,0,205,25,2,2,2,1,1\nTest'),/do not fit/);
 assert.throws(()=>labelLayout('A4,0,0,30,25,2,2,1,1,2\nTest'),/first slot/);
 await assert.rejects(makePrintableLabels('A4,0,0,30,25,2,2,1,1,1\n'+ 'x'.repeat(150),pdf),/does not fit/);
 await assert.rejects(makePrintableLabels('A4,0,0,30,25,2,2,1,1,1\n🎉',pdf),/not supported/);
 assert.equal(labelLayout(printableLabelTools[0].example).placement.length,3);
});
