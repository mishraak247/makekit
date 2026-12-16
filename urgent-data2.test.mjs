import test from 'node:test';
import assert from 'node:assert/strict';
import {urgentData2Tools,npmPreview,jsonSequenceToLines,fixedWidthRows,compareSha256Manifests} from './urgent-data2.mjs';
import {fixtureCases} from './urgent-data2.fixtures.mjs';
for(const tool of urgentData2Tools){
 test(tool.name+' sample, alternate input and validation',()=>{
  const f=fixtureCases[tool.id];
  assert.ok(tool.run(tool.example,tool.example2));
  assert.ok(f.verify(tool.run(f.a,f.b)));
  assert.throws(()=>tool.run(f.badA,f.badB),new RegExp(f.needle));
 });
}
test('npm preview preserves but never dispatches commands and excludes missing named script hooks',()=>{
 const p='{"scripts":{"preqa":"throw Error(1)","preinstall":"node -e test","prepare":"npm run build"}}';
 assert.equal(npmPreview(p,'npm run qa').missingNamedScript,true);
 assert.deepEqual(npmPreview(p,'npm run qa').declaredSteps,[]);
 assert.deepEqual(npmPreview(p,'npm install').declaredSteps.map(x=>x.name),['preinstall','prepare']);
 assert.throws(()=>npmPreview(p,'npm ci --ignore-scripts'),/without flags/);
});
test('sequence syntax rejects malformed JSON, empty frames, and over-limit input',()=>{
 assert.throws(()=>jsonSequenceToLines('[]\n'),/actual ASCII/);
 assert.throws(()=>jsonSequenceToLines('\x1e{broken}\n'),/valid JSON/);
 assert.throws(()=>jsonSequenceToLines('\x1e\n'),/valid JSON/);
 assert.throws(()=>jsonSequenceToLines('\x1e1\n'.repeat(2001)),/2,000/);
 assert.equal(jsonSequenceToLines('\x1e {"a" : "\\u001e \\\\ \\""}\n'),'{"a":"\\u001e \\\\ \\""}\n');
});
test('fixed widths reject zero widths, short lines, tab offsets, and excessively wide rows',()=>{
 assert.throws(()=>fixedWidthRows('ab','0,2'),/positive/);
 assert.throws(()=>fixedWidthRows('a','2'),/expected 2/);
 assert.throws(()=>fixedWidthRows('a\tb','3'),/tab/);
 assert.throws(()=>fixedWidthRows('a','4001'),/4,000/);
 assert.deepEqual(fixedWidthRows('  ab\r\n    \r\n','2,2').rows,[['  ','ab'],['  ','  ']]);
});
test('manifest refuses malformed hex and escaped paths; remains exact and safe for hostile property names',()=>{
 const line='0'.repeat(64)+' *constructor';
 assert.equal(compareSha256Manifests(line,line.replace(' *','  ')).unchanged,1);
 assert.throws(()=>compareSha256Manifests('bad  x',line),/GNU sha256sum/);
 assert.throws(()=>compareSha256Manifests('\\'+line,line),/escaped filenames/);
 assert.equal(compareSha256Manifests(line,line.replace('constructor','Constructor')).added[0],'Constructor');
});
