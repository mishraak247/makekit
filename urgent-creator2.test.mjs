import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectApng,pngCrc,layerContrast,urgentCreator2Tools} from './urgent-creator2.mjs';
import {makeApng,makePng} from './urgent-creator2.fixtures.mjs';
test('standard CRC32 check vector',()=>assert.equal(pngCrc(Buffer.from('123456789')),0xcbf43926));
test('reads real animated PNG with encoded zero denominator, offset and compositing',()=>{
  const r=inspectApng(makeApng());
  assert.equal(r.encodedDelayMs,350);assert.equal(r.loop,'infinite');
  assert.equal(r.frames[1].delayDenominator,100);assert.equal(r.frames[1].encodedDenominator,0);
  assert.equal(r.frames[1].x,1);assert.equal(r.frames[1].blend,'over');assert.equal(r.frames[1].dispose,'background');
  assert.equal(r.defaultImageIsAnimationFrame,true);
});
test('separate APNG fallback and finite plays, plus ordinary still PNG',()=>{
  const r=inspectApng(makeApng({fallback:true,playCount:3}));
  assert.equal(r.frameCount,1);assert.equal(r.defaultImageIsAnimationFrame,false);assert.equal(r.playCount,3);
  const png=inspectApng(makePng());assert.equal(png.animated,false);assert.equal(png.frameCount,0);
});
test('rejects sequence, CRC, truncation and trailing bytes',()=>{
  assert.throws(()=>inspectApng(makeApng({badSeq:true})));
  const corrupt=makeApng();corrupt[45]^=1;assert.throws(()=>inspectApng(corrupt),/checksum/);
  assert.throws(()=>inspectApng(makeApng().subarray(0,-1)));
  assert.throws(()=>inspectApng(Buffer.concat([makeApng(),Buffer.from([0])])));
});
test('opaque black on white meets all thresholds; alpha does not',()=>{
  const contrast=(text,panel)=>layerContrast(JSON.stringify({text,panel,background:'#FFFFFF'}));
  assert.equal(contrast('#000000').contrastRatio,'21.0000:1');
  const mean=contrast('#00000080');assert.equal(mean.renderedText,'#7F7F7F');
  assert.equal(mean.comparison.normalTextAA,false);assert.equal(mean.comparison.largeTextAA,true);
  const two=contrast('#00000080','#00000080');assert.equal(two.renderedText,'#3F3F3F');assert.equal(two.renderedBackground,'#7F7F7F');
  assert.throws(()=>layerContrast('{"text":"#000000","background":"#FFFFFFFF"}'));
});
test('actual tool run produces JSON blob with correct content',async()=>{
  const r=await urgentCreator2Tools[0].run([new Blob([makeApng()])]);
  assert.equal(r.name,'apng-timing-report.json');
  assert.equal(JSON.parse(await r.blob.text()).frameCount,2);
  assert.match(urgentCreator2Tools[1].run('{"text":"#000000","background":"#ffffff"}'),/21\.0000/);
});
