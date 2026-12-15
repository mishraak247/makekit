const assert=require('node:assert/strict');
const {tools}=require('./core.js');
const {variants}=require('./expansion.js');
const {fileTools,pdfOperation,pageNumbers}=require('./files.js');
const api=require('pdf-lib');
const all=[...tools,...variants,...fileTools];
const id=new Map(all.map(t=>[t.id,t]));
const run=(k,s)=>id.get(k).run(s);
(async()=>{
  assert.equal(tools.length+fileTools.length,100);
  assert.equal(all.length,200);assert.equal(id.size,200);
  assert.equal(variants.filter(x=>x.workflow).length,0);
  for(const x of all.filter(x=>!x.file)){const result=await x.run(x.example);assert.ok(String(result).length>0,x.id);}
  assert.equal(run('word-count',' one \n two '),2);
  assert.equal(run('estimated-reading-time',Array(225).fill('word').join(' ')),'1 min');
  assert.equal(run('days-between-dates','2024-02-28\n2024-03-01'),2);
  assert.throws(()=>run('add-or-subtract-days','2026-02-31\n1'));
  assert.equal(run('iso-week-number','2021-01-01'),'2020-W53');
  assert.equal(run('html-entity-unescape','&#x1f44b; &lt;'),'👋 <');
  assert.equal(run('base64-decode-text',run('base64-encode-text','हαʀsʜ 🧰')),'हαʀsʜ 🧰');
  assert.equal(run('color-contrast-ratio','#fff\n#000').split('\n')[0],'21.000:1');
  assert.equal(JSON.parse(run('csv-to-json','title,letter\n"one\ntwo","a""b"'))[0].letter,'a"b');
  assert.throws(()=>run('csv-to-json','a,a\n1,2'));
  assert.equal(run('aspect-ratio','3840 2160'),'16:9');
  const a=variants.find(x=>x.name==='Megabytes (MB) to mebibytes (MiB)');
  const b=variants.find(x=>x.name==='Mebibytes (MiB) to megabytes (MB)');
  assert.ok(Math.abs(parseFloat(b.run(String(parseFloat(a.run('1')))))-1)<1e-10);
  assert.deepEqual(pageNumbers('3,1-2',3),[2,0,1]);
  assert.throws(()=>pageNumbers('1-5',3));
  async function fixture(count){const p=await api.PDFDocument.create();for(let i=0;i<count;i++)p.addPage([350+i*10,400]);const b=Buffer.from(await p.save());return {size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}}
  const aPdf=await fixture(3),bPdf=await fixture(1);
  for(const [op,files,params,pages] of [['merge',[aPdf,bPdf],'',4],['extract',[aPdf],'3,1',2],['delete',[aPdf],'1,3',1],['reverse',[aPdf],'',3],['rotate',[aPdf],'90',3]]){
    const result=await pdfOperation(api,op,files,params);
    const p=await api.PDFDocument.load(await result.blob.arrayBuffer());
    assert.equal(p.getPageCount(),pages,op);
    if(['reverse','extract'].includes(op))assert.equal(p.getPage(0).getWidth(),370);
    if(op==='rotate')assert.equal(p.getPage(0).getRotation().angle,90);
  }
  assert.match(await pdfOperation(api,'stats',[aPdf]),/^Pages: 3/);
  console.log('PASS: 186 text/conversion examples, 6 PDF operations, and targeted edge cases; 200 unique entries.');
})().catch(e=>{console.error(e);process.exitCode=1});
