import assert from 'node:assert/strict';
import {test} from 'node:test';
import {speakerRoster,snapSubtitle,parseSubtitle,subtitleCreatorTools} from './subtitle-creator.mjs';
import {vtt,srt,collapse} from './subtitle-creator.fixtures.mjs';

test('WebVTT roster measures union of cue ranges and recognizes safe voice annotations',()=>{
 const r=speakerRoster(vtt);
 assert.deepEqual(r.speakers,[{label:'Bob',cues:2,cueCoveredMs:505},{label:'Alice & Co',cues:1,cueCoveredMs:285}]);
 assert.deepEqual(r.unlabeled,{cues:1,cueCoveredMs:200});assert.equal(r.multiLabelCues,1);
 assert.equal(speakerRoster('WEBVTT\n\nNOTE an inert note\n<v Fake>ignore\n\n00:00.100 --> 00:00.600\n<v Real>mention\n').speakers[0].label,'Real');
});
test('SRT roster recognizes bracket and ordinary labels without inferring identities',()=>{
 const r=speakerRoster(srt);
 assert.deepEqual(r.speakers,[{label:'Alice',cues:1,cueCoveredMs:285},{label:'Bob',cues:1,cueCoveredMs:285}]);
 assert.equal(r.unlabeled.cues,1);
});
test('snap WebVTT preserves UTF-8 BOM, CRLF, comments, cue IDs/settings and literal text',()=>{
 const r=snapSubtitle(vtt,'25');
 assert.equal(r.text,vtt.replace('00:00.105 --> 00:00.390','00:00.120 --> 00:00.400').replace('00:00.330 --> 00:00.610','00:00.320 --> 00:00.600'));
 assert.deepEqual([r.moved,r.maxShiftMs,r.overlaps,r.previous],[2,15,1,1]);
});
test('snap SRT uses exact NTSC rational and preserves separator and format; ties go later',()=>{
 const r=snapSubtitle(srt,'30000/1001');
 assert.equal(r.text,srt.replace('00:00:00,105 --> 00:00:00,390','00:00:00,100 --> 00:00:00,400').replace('00:00:00,800 --> 00:00:01,000','00:00:00,801 --> 00:00:01,001'));
 const ties=snapSubtitle('1\n00:00:00,020 --> 00:00:00,100\nWord\n','25');
 assert.match(ties.text,/00:00:00,040 --> 00:00:00,120/);
 assert.equal(snapSubtitle(r.text,'29.97').text,r.text);
});
test('collapsed cues, crossed karaoke markers, invalid inputs, caps and unsafe rate keys reject',()=>{
 assert.throws(()=>snapSubtitle(collapse,'25'),/collapse/);
 assert.throws(()=>snapSubtitle('WEBVTT\n\n00:00.105 --> 00:00.400\n<v A>Hi<00:00.109>!’\n','25'),/inline WebVTT/);
 assert.throws(()=>snapSubtitle(vtt,'constructor'),/supported rate/);
 assert.throws(()=>parseSubtitle('WEBVTT\n00:00.100 --> 00:01.000\nabc'),/blank line/);
 assert.throws(()=>parseSubtitle('1\n00:00:01,000 --> 00:00:01,000\nabc'),/end after/);
 assert.throws(()=>parseSubtitle('X'.repeat(2_000_001)),/2 MB/);
 assert.throws(()=>parseSubtitle('1\n00:00:00,000 --> 00:00:01,000\nX\n\n'.repeat(6001)),/6,000 cues/);
});
test('actual output blobs keep expected MIME, file extensions, BOM, and local read limits',async()=>{
 const f=text=>new Blob([text]);
 const roster=await subtitleCreatorTools[0].run([f(srt)]);
 const snap=await subtitleCreatorTools[1].run([f(vtt)],'25');
 assert.deepEqual([roster.name,roster.blob.type,snap.name,snap.blob.type],['subtitle-speakers.json','application/json','subtitles-frame-grid.vtt','text/vtt;charset=utf-8']);
 assert.deepEqual([...new Uint8Array(await snap.blob.arrayBuffer()).slice(0,3)],[239,187,191]);
 assert.match(await roster.blob.text(),/"Alice"/);
 await assert.rejects(subtitleCreatorTools[0].run([new Blob([Uint8Array.of(255,254)])]),/well-formed UTF-8/);
 await assert.rejects(subtitleCreatorTools[0].run([{size:2_000_001,arrayBuffer(){assert.fail('oversized input read');}}]),/2 MB/);
});
