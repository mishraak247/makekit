import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPackageZip,pmDocTools } from './pm-doc-tools.mjs';
import { archive,docx,epub,wordXml } from './pm-doc-tools.fixtures.mjs';
test('selectively inflates real DOCX/EPUB members and checks metadata',()=>{
 assert.equal(new TextDecoder().decode(inspectPackageZip(docx).read('word/document.xml')),wordXml);
 assert.equal(new TextDecoder().decode(inspectPackageZip(epub).read('mimetype')),'application/epub+zip');
 assert.equal(inspectPackageZip(epub).read('missing.xml'),null);
});
test('rejects unsafe member names and corrupted/truncated archives',()=>{
 assert.throws(()=>inspectPackageZip(archive({'../secret.xml':'x'})),/unsafe/);
 assert.throws(()=>inspectPackageZip(epub.slice(0,-5)),/malformed/i);
});
test('archive cap holds against understated sizes and oversized real entries',()=>{
 const small=archive({'a.xml':'A'.repeat(90000)});
 const view=new DataView(small.buffer,small.byteOffset,small.byteLength);
 for(let i=0;i<small.length-46;i++)if(view.getUint32(i,true)===0x02014b50){view.setUint32(i+24,1,true);break;}
 assert.throws(()=>inspectPackageZip(small).read('a.xml'),/beyond/);
 const big=archive({'oversize.xml':'x'.repeat(1000001)});
 assert.throws(()=>inspectPackageZip(big).read('oversize.xml'),/inspection limit/);
});
test('only deterministic local file entry points',()=>{
 assert.deepEqual(pmDocTools.map(t=>[t.id,t.file]),[['docx-hyperlink-inventory',true],['epub-manifest-spine-audit',true]]);
});
