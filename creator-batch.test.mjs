import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {creatorBatchTools,printSizing} from './creator-batch.mjs';

test('actual chapter entry produces valid YouTube text and WebVTT; rejects unusable chapters',async()=>{
 const t=creatorBatchTools[0],r=t.run(t.example);
 const f=unzipSync(new Uint8Array(await r.blob.arrayBuffer()));
 assert.equal(strFromU8(f['youtube-chapters.txt']).split('\n').at(0),'00:00 Welcome');
 assert.match(strFromU8(f['chapters.vtt']),/00:01:20.000 --> 00:03:30.000/);
 const o=JSON.parse(t.example);o.chapters[1].start=5;
 assert.throws(()=>t.run(JSON.stringify(o)),/at least 10 seconds/);
});
test('print calculation differs for crop and contain',()=>{
 const p=printSizing(3000,1500,{width:10,height:8,targetPpi:240});
 assert.equal(p.cropToFillPpi,187.5);assert.equal(p.fitWithBordersPpi,300);assert.equal(p.estimatedCropOrBorderPercent,37.5);
});
