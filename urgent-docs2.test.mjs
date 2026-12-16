import {test} from 'node:test';
import assert from 'node:assert/strict';
import {urgentDocs2Tools} from './urgent-docs2.mjs';
import {inspectPackageZip} from './pm-doc-tools.mjs';
import {deck,word,cases} from './urgent-docs2.fixtures.mjs';
test('both catalog tools expose one local file and mapped actions',()=> {
 assert.deepEqual(urgentDocs2Tools.map(t=>t.id),cases.map(c=>c.id));
 assert.ok(urgentDocs2Tools.every(t=>t.file&&!t.multiple&&typeof t.run==='function'));
});
test('malformed and oversized file input blocked before XML',async()=>{
 for(const t of urgentDocs2Tools){
  await assert.rejects(t.run([]),/Choose one/);
  await assert.rejects(t.run([{size:10_000_001}]),/Choose one/);
  await assert.rejects(t.run([new Blob(['bad'])]),/ZIP/);
 }
});
test('archive fixtures include nonnumeric deck-order relationships, orphan slide, and revision metadata',()=>{
 const dec=new TextDecoder();
 const w=inspectPackageZip(word());
 assert.deepEqual([...w.paths.keys()],['word/document.xml','word/header1.xml']);
 assert.match(dec.decode(w.read('word/document.xml')),/w:ins.*w:del.*x:ins/);
 const p=inspectPackageZip(deck());
 assert.match(dec.decode(p.read('ppt/presentation.xml')),/r:id="b".*r:id="a".*r:id="x".*r:id="c"/);
 assert.ok(p.paths.has('ppt/slides/slide4.xml'));
 assert.match(dec.decode(inspectPackageZip(deck({dtd:true})).read('ppt/slides/slide2.xml')),/DOCTYPE/);
});
