import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectWheelFilename,summarizeNumstat,pmDataTools} from './pm-data-tools.mjs';

test('wheel parser shows distribution, normalized version and all compressed combinations',()=>{
  const r=inspectWheelFilename('Demo_Pkg-1!1.2rc3.post1.dev2+local.1-7test-cp310.cp311-abi3.none-manylinux_2_17_x86_64.whl');
  assert.equal(r.distribution,'Demo_Pkg');
  assert.equal(r.version,'1!1.2rc3.post1.dev2+local.1');
  assert.equal(r.buildTag,'7test');
  assert.deepEqual(r.advertisedTags,['cp310-abi3-manylinux_2_17_x86_64','cp310-none-manylinux_2_17_x86_64','cp311-abi3-manylinux_2_17_x86_64','cp311-none-manylinux_2_17_x86_64']);
  assert.match(r.note,/not checked/);
});
test('wheel parser accepts the standard pure Python filename without build suffix',()=>{
  const r=inspectWheelFilename('demo-2.0-py3-none-any.whl');
  assert.equal(r.buildTag,null);
  assert.deepEqual(r.advertisedTags,['py3-none-any']);
});
test('wheel parser rejects extra segments, paths, malformed versions/tags and oversized expansions',()=>{
  for(const x of ['https://p.invalid/some.whl','./demo-1-py3-none-any.whl','demo-1-bad-py3-none-any.whl','demo-v1-py3-none-any.whl','demo-1-py3..py2-none-any.whl','demo-1-py3-abi3-.whl','demo-1-py3-none-any.whl\n','x'.repeat(513)])
    assert.throws(()=>inspectWheelFilename(x),Error,x);
  const tags='a.b.c.d.e.f';
  assert.throws(()=>inspectWheelFilename('demo-1-'+tags+'-'+tags+'-'+tags+'.whl'),/128/);
});
test('numstat summary handles zero, binary, CRLF, quoted paths and Git rename notation',()=>{
  const r=summarizeNumstat('9\t2\tsrc/{old => new}/entry.js\r\n-\t-\tlogo.png\r\n0\t0\t"weird\\tfile"\r\n');
  assert.equal(r.rows,3);
  assert.equal(r.binaryRows,1);
  assert.equal(r.textRows,2);
  assert.deepEqual([r.addedLines,r.deletedLines,r.netLines],[9,2,7]);
  assert.equal(r.files[0].path,'src/{old => new}/entry.js');
  assert.equal(r.files[1].added,null);
  assert.equal(r.files[2].path,'"weird\\tfile"');
});
test('numstat validates tab-separated fields and refuses unsupported NUL output',()=>{
  for(const x of ['','1 2 file','-\t1\tfile','1\t2\t','1\t2\tfoo\tbar','1e3\t1\tf','1\t2\tname\rstrange','1\t2\tpath\0'])
    assert.throws(()=>summarizeNumstat(x),Error);
});
test('numstat refuses overflow rather than rounding or returning partial totals',()=>{
  const u=Number.MAX_SAFE_INTEGER;
  assert.equal(summarizeNumstat(u+'\t0\ta').addedLines,u);
  assert.throws(()=>summarizeNumstat(u+'\t0\ta\n1\t0\tb'),/integer limit/);
  assert.throws(()=>summarizeNumstat('1\t0\tx\n'.repeat(2001)),/2,000/);
  assert.throws(()=>summarizeNumstat('a'.repeat(150001)),/150,000/);
});
test('actual exported catalog handlers return JSON for the built-in samples',()=>{
  assert.equal(pmDataTools.length,2);
  assert.equal(new Set(pmDataTools.map(t=>t.id)).size,2);
  for(const t of pmDataTools)assert.equal(typeof JSON.parse(t.run(t.example)).note,'string');
});
