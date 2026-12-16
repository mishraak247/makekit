import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectGif,convertDropFrame,creatorInspectTools} from './creator-inspect.mjs';
import {gifFixture,gifBlockBomb} from './creator-inspect.fixtures.mjs';

test('valid GIF metadata tracks encoded duration, transparency, loop and disposal',()=>{
  const a=inspectGif(gifFixture());
  assert.deepEqual([a.version,a.width,a.height,a.frameCount,a.encodedImageDelayMs],['GIF89a',1,1,2,150]);
  assert.deepEqual(a.frames.map(f=>[f.delayMs,f.disposal,f.transparentIndex]),[[50,2,1],[100,3,null]]);
  assert.equal(a.loop.mode,'infinite');
  const b=inspectGif(gifFixture(1,{control:false,repeat:null}));
  assert.equal(b.frames[0].delayMs,null);
  assert.equal(b.loop.mode,'not-declared');
  assert.equal(inspectGif(gifFixture(2,{repeat:3})).loop.rawRepeatCount,3);
  assert.equal(inspectGif(gifFixture(2,{repeat:3,secondLoop:1})).loop.mode,'conflicting');
});
test('GIF bounds, malformed block structure and no-work reject oversized inputs before read',async()=>{
  assert.throws(()=>inspectGif(gifFixture(2,{trailer:false})),/malformed/);
  assert.throws(()=>inspectGif(Uint8Array.of(1,2,3,4,5,6)),/GIF87a/);
  assert.throws(()=>inspectGif(gifFixture(1001)),/1,000/);
  assert.throws(()=>inspectGif(gifBlockBomb()),/too many data blocks/);
  assert.throws(()=>inspectGif(new Uint8Array(10_000_001)),/10 MB/);
  const dummy={size:10_000_001,arrayBuffer(){assert.fail('oversized file cannot be read');}};
  await assert.rejects(creatorInspectTools[0].run([dummy]),/10 MB/);
  const malformed=gifFixture();malformed[6]=0;
  assert.throws(()=>inspectGif(malformed),/malformed/);
});
test('GIF downloadable result contains report bytes with real field values',async()=>{
  const b=gifFixture(),tool=creatorInspectTools[0];
  const r=await tool.run([{size:b.length,arrayBuffer:async()=>b.buffer}]);
  assert.equal(r.blob.type,'application/json');assert.equal(r.name,'gif-timing-report.json');
  assert.equal(JSON.parse(await r.blob.text()).encodedImageDelayMs,150);
});
test('known drop-frame boundaries for both rates, display and elapsed time',()=>{
  for (const [rate,mult] of [['29.97',1],['59.94',2]]) {
    assert.equal(convertDropFrame('00:10:00;00',rate).frame,17982*mult);
    assert.equal(convertDropFrame(String(17982*mult),rate).timecode,'00:10:00;00');
    assert.equal(convertDropFrame(String(1800*mult),rate).timecode,'00:01:00;0'+2*mult);
    assert.equal(convertDropFrame(String(2589408*mult-1),rate).timecode,'23:59:59;'+(30*mult-1));
    assert.throws(()=>convertDropFrame(String(2589408*mult),rate),/24-hour/);
    assert.throws(()=>convertDropFrame('00:01:00;00',rate),/skipped/);
    assert.throws(()=>convertDropFrame('00:01:00;0'+(2*mult-1),rate),/skipped/);
  }
  assert.equal(convertDropFrame('30000','30000/1001').elapsedSeconds,1001);
  assert.equal(convertDropFrame('60000','60000/1001').elapsedSeconds,1001);
});
test('drop-frame minute boundaries and deterministic large sample round-trip both ways',()=>{
  for (const [rate,fps,drop] of [['29.97',30,2],['59.94',60,4]]) {
    const limit=(fps*600-drop*9)*144;
    for(let minute=0;minute<24*60;minute++){
      const h=String(Math.floor(minute/60)).padStart(2,'0'), m=String(minute%60).padStart(2,'0');
      const tc=h+':'+m+':00;'+(minute%10?'0'+drop:'00'),n=convertDropFrame(tc,rate).frame;
      assert.equal(convertDropFrame(n,rate).timecode,tc);
      if(n){const ph=String(Math.floor((minute-1)/60)).padStart(2,'0'),pm=String((minute-1)%60).padStart(2,'0');assert.equal(convertDropFrame(n-1,rate).timecode,ph+':'+pm+':59;'+(fps-1));}
    }
    let x=661133;
    for(let i=0;i<6400;i++){
      x=(Math.imul(x,1664525)+1013904223)>>>0;
      const f=x%limit,tc=convertDropFrame(f,rate).timecode;
      assert.equal(convertDropFrame(tc,rate).frame,f);
    }
  }
});
test('drop-frame rejects invalid rate, unsupported wrap, mixed FPS semantics and malformed input',()=>{
  assert.throws(()=>convertDropFrame('0','60'),/29.97/);
  assert.throws(()=>convertDropFrame('0','__proto__'),/29.97/);
  assert.throws(()=>convertDropFrame('24:00:00;00','29.97'),/24-hour/);
  assert.throws(()=>convertDropFrame('00:00:00;30','29.97'),/between 00 and 29/);
  for(const value of ['-1','0.5','1e3','00:01:00:00','0'.repeat(100_000)])
    assert.throws(()=>convertDropFrame(value,'29.97'),/zero-based/);
});
