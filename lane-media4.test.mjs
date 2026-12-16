import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectMatroska,media4Tools} from './lane-media4.mjs';
import {fixture} from './lane-media4.fixtures.mjs';
const blob=opts=>new Blob([fixture(opts)]);
test('stored and omitted flags, exact timestamps, languages, nested chapters',async()=>{
 const r=await inspectMatroska(blob());
 assert.equal(r.complete,true);
 assert.deepEqual(r.tracks.map(t=>[t.type,t.default,t.forced,t.defaultStored,t.forcedStored]),[['audio',true,false,false,false],['subtitles',false,true,true,true]]);
 assert.equal(r.tracks[1].languageTag,'fr-CA');
 assert.deepEqual(r.editions[0].chapters[0].titles.map(x=>x.title),['Opening','Ouverture']);
 assert.equal(r.editions[0].chapters[0].startNs,'9007199254740993');
 assert.equal(r.editions[0].chapters[0].children[0].titles[0].title,'Inside');
});
test('does not read bulk Cluster payload and finds Chapters past it',async()=>{
 const b=blob({clusterBytes:1_000_000,unknownSegment:true});
 let read=0;
 const r=await inspectMatroska({size:b.size,slice(a,z){read+=z-a;return b.slice(a,z);}});
 assert.equal(r.editions.length,1);assert.ok(read<40000);
});
test('unknown-sized Cluster emits an explicit partial result',async()=>{
 const r=await inspectMatroska(blob({unknownCluster:true}));
 assert.equal(r.complete,false);assert.equal(r.tracks.length,2);assert.deepEqual(r.editions,[]);
 assert.match(r.warnings[0],/unknown-sized media Cluster/);
});
test('rejects WebM and truncated bounds',async()=>{
 await assert.rejects(inspectMatroska(blob({doc:'webm'})),/Only native Matroska/);
 await assert.rejects(inspectMatroska(new Blob([fixture().subarray(0,-1)])),/past its parent/);
 await assert.rejects(media4Tools[0].run([]),/exactly one/);
});
