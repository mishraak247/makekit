import test from 'node:test';
import a from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {inspectFlac,urgentFlac3Tools} from './urgent-flac3.mjs';
import {flac,artwork} from './urgent-flac3.fixtures.mjs';
test('parse stream, cue tracks and index offsets, preserve art, ignore links',()=>{
 const {report,files}=inspectFlac(flac());
 a.equal(report.stream.sampleRate,44100);a.equal(report.stream.channels,2);a.equal(report.stream.durationSeconds,4);
 a.equal(report.cuesheet.tracks[0].offsetSamples,'44100');
 a.equal(report.cuesheet.tracks[0].indexPoints[1].absoluteSamples,'44982');
 a.equal(report.cuesheet.tracks[1].leadOut,true);
 a.deepEqual(Buffer.from(files['picture-001.png']),artwork);
 a.equal(report.pictures[1].disposition,'linked picture ignored');
 a.equal(JSON.stringify(report).includes('invalid.example'),false);
});
test('delivers a ZIP with only the metadata and matching original image',async()=>{
 const o=await urgentFlac3Tools[0].run([new Blob([flac()])]);
 a.match(o.message,/1 cue tracks · 1 embedded art file/);
 a.equal(o.name,'flac-inspection.zip');
 const z=unzipSync(new Uint8Array(await o.blob.arrayBuffer()));
 a.deepEqual(Object.keys(z).sort(),['flac-metadata.json','picture-001.png']);
 a.deepEqual(Buffer.from(z['picture-001.png']),artwork);
 a.equal(JSON.parse(strFromU8(z['flac-metadata.json'])).stream.bitsPerSample,16);
});
test('preserves 64-bit cue offsets precisely and handles metadata with no extraction candidates',()=>{
 const v=9007199254740993n;
 const {report,files}=inspectFlac(flac({noArtwork:true,offset:v}));
 a.equal(report.cuesheet.tracks[0].offsetSamples,String(v));
 a.deepEqual(Object.keys(files),[]);
 const bad=inspectFlac(flac({mime:'image/svg+xml'}));a.equal(bad.report.pictures[0].disposition,'unrecognized or mismatched image not exported');
 a.deepEqual(Object.keys(bad.files),[]);
});
test('rejects bad magic, truncation, wrong lead-out, and excessive buffer',()=>{
 a.throws(()=>inspectFlac(Buffer.from('OggS')),/native FLAC/);
 a.throws(()=>inspectFlac(flac().subarray(0,-1)),/truncated/);
 a.throws(()=>inspectFlac(flac({last255:false})),/Malformed/);
 a.throws(()=>inspectFlac(new Uint8Array(32*1024*1024+1)),/limit/);
});
