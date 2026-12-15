import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as PDFLib from 'pdf-lib';
import {unzlibSync,strFromU8} from 'fflate';
import {dailyNextTools,splitReceipt,parseCards} from './daily-next.mjs';

globalThis.PDFLib=PDFLib;
const [receipt,flash]=dailyNextTools;
const sum=(arr,map)=>arr.reduce((s,x)=>s+map(x),0);
test('itemized receipt example is immediately copyable',()=>{
  const result=receipt.run(receipt.example);
  assert.match(result,/Grand total: 536.48 INR/);
  assert.match(result,/Anika: 225.22 INR/);
  assert.match(result,/Kiran: 155.63 INR/);
});
test('all rounded line shares and proportional extra charges preserve every cent',()=>{
  const r=splitReceipt({people:['A','B','C'],items:[{name:'shared',amount:'0.11',sharedBy:['C','B','A']},{name:'tea',amount:'0.01',sharedBy:['B']}],tax:'0.03',service:'0.02',tip:'0.07',receiptTotal:'0.24'});
  assert.equal(r.subtotal,12);assert.equal(r.total,24);
  assert.deepEqual(r.people.map(p=>p.items),[3,5,4]);
  assert.deepEqual(r.people.map(p=>p.charges.tax),[1,1,1]);
  assert.deepEqual(r.people.map(p=>p.charges.service),[0,1,1]);
  assert.deepEqual(r.people.map(p=>p.charges.tip),[2,3,2]);
  assert.equal(sum(r.people,p=>p.total),24);
});
test('huge products retain exact cents, leaving non-participants owing zero',()=>{
  const r=splitReceipt({people:['A','B','C'],items:[{name:'A share',amount:'999999998.99',sharedBy:['A']},{name:'B share',amount:'999999998.98',sharedBy:['B']}],tax:'999999999.99',service:'999999999.97',tip:'999999999.96'});
  assert.equal(sum(r.people,p=>p.total),r.total);
  for(const k of ['tax','service','tip'])assert.equal(sum(r.people,p=>p.charges[k]),r.fees[k]);
  assert.equal(r.people[2].total,0);
});
test('impossible, ambiguous, and nonreconciling receipts are rejected',()=>{
  const v={people:['A','B'],items:[{name:'Meal',amount:2,sharedBy:['A','B']}]};
  assert.throws(()=>splitReceipt({...v,receiptTotal:3}),/Receipt check/);
  assert.throws(()=>splitReceipt({...v,tax:0.001}),/two decimal places/);
  assert.throws(()=>splitReceipt({...v,items:[{name:'Meal',amount:2,sharedBy:['A','A']}]}),/must not repeat/);
  assert.throws(()=>splitReceipt({...v,items:[{name:'Meal',amount:2,sharedBy:['A','X']}]}),/Unknown participant/);
});
test('quoted CSV cells, tabs, multiline answers, header and blank prefix are parsed',()=>{
  assert.deepEqual(parseCards('\uFEFF\nQuestion,Answer\r\n"Term, place","It is ""here"".\nOn this line"'),[['Term, place','It is "here".\nOn this line']]);
  assert.deepEqual(parseCards('Front\tBack\nParis\tFrance\nNYC\tUnited States'),[['Paris','France'],['NYC','United States']]);
  assert.throws(()=>parseCards('Question,Answer\n"Oops,missing'),/closing quote/);
  assert.throws(()=>parseCards('x,y,z'),/exactly two/);
});
function operators(d,page){
  const list=page.node.Contents();
  return list.asArray().map(x=>strFromU8(unzlibSync(d.context.lookup(x).getContents()))).join('\n');
}
function cardCoordinates(d,page){
  const hex=/1 0 0 1 ([\d.]+) ([\d.]+) Tm\n<([A-Fa-f\d]+)> Tj/g;
  return [...operators(d,page).matchAll(hex)].map(m=>[Number(m[1]),Number(m[2]),Buffer.from(m[3],'hex').toString('ascii')])
    .filter(([, , s])=>/^\d+$/.test(s)).map(([x,y,s])=>[+s,x,y]);
}
async function doc(result){assert.equal(result.blob.type,'application/pdf');return PDFLib.PDFDocument.load(await result.blob.arrayBuffer());}
test('A4 long-edge PDF mirrors front and back columns and preserves row',async()=>{
  const r=await flash.run(flash.example,flash.example2),d=await doc(r),[front,back]=d.getPages(),f=cardCoordinates(d,front),b=cardCoordinates(d,back);
  assert.equal(d.getPageCount(),2);assert.equal(front.getWidth(),595.28);
  assert.deepEqual(f.map(x=>x[0]),[1,2,3]);assert.deepEqual(b.map(x=>x[0]),[1,2,3]);
  assert.equal(b[0][1],f[1][1]);assert.equal(b[1][1],f[0][1]);assert.equal(b[0][2],f[0][2]);assert.equal(b[2][2],f[2][2]);
  assert.match(operators(d,front),/<576861742069732070686F746F73796E7468657369733F>/);
  assert.equal(d.catalog.getViewerPreferences().getDuplex(),PDFLib.Duplex.DuplexFlipLongEdge);
});
test('Letter short-edge PDF mirrors front/back rows, preserves columns and leaves blanks paired',async()=>{
  const r=await flash.run('Q1\tA1\nQ2\tA2\nQ3\tA3\nQ4\tA4\nQ5\tA5','{"paper":"Letter","flip":"short","rows":2,"columns":2}');
  const d=await doc(r),[front,back,front2,back2]=d.getPages(),f=cardCoordinates(d,front),b=cardCoordinates(d,back);
  assert.equal(d.getPageCount(),4);assert.deepEqual(front.getSize(),{width:612,height:792});
  assert.deepEqual(b.map(x=>x[1]),f.map(x=>x[1]));assert.equal(b[0][2],f[2][2]);assert.equal(b[2][2],f[0][2]);
  assert.deepEqual(cardCoordinates(d,front2).map(x=>x[0]),[5]);assert.deepEqual(cardCoordinates(d,back2).map(x=>x[0]),[5]);
  assert.equal(d.catalog.getViewerPreferences().getDuplex(),PDFLib.Duplex.DuplexFlipShortEdge);
});
test('PDF refuses oversized card copy or unsupported characters instead of clipping',async()=>{
  await assert.rejects(()=>flash.run('Question,Answer\n"'+('word '.repeat(230))+'","A"','{"columns":3,"rows":5,"fontSize":22}'),/does not fit/);
  await assert.rejects(()=>flash.run('Q\t😀','{}'),/embedded PDF font/);
});
