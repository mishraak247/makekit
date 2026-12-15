import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {mediaTools} from './media-lab.mjs';
const by=id=>mediaTools.find(x=>x.id===('lab-media-'+id));
const gen=await by('sine-tone').run('440 2');
const wave=new File([gen.blob],'tone.wav',{type:'audio/wav'});
const orig=Buffer.from(await gen.blob.arrayBuffer()), stereo=Buffer.alloc(44+2*(orig.length-44));
orig.copy(stereo,0,0,44);stereo.writeUInt32LE(stereo.length-8,4);stereo.writeUInt16LE(2,22);stereo.writeUInt32LE(22050*4,28);stereo.writeUInt16LE(4,32);stereo.writeUInt32LE(stereo.length-44,40);
for(let i=44,n=44;i<orig.length;i+=2,n+=4){const s=orig.readInt16LE(i);stereo.writeInt16LE(s,n);stereo.writeInt16LE(Math.round(s/2),n+2);}
const stereoWave=new File([stereo],'two-channels.wav',{type:'audio/wav'});
const db=JSON.parse(await by('audio-inspector').run([wave],''));
assert.equal(db.seconds,2);assert.equal(db.sampleRate,22050);assert.equal(db.channels.length,1);
let passed=0;
for(const t of mediaTools.filter(x=>x.group!=='Images')){
  const out=await(t.file?t.run(t.multiple?[wave,wave]:t.id==='lab-media-stereo-swap'?[stereoWave]:[wave],t.example):t.run(t.example,t.example2));
  if(out?.blob){
    const bytes=new Uint8Array(await out.blob.arrayBuffer());
    if(out.name.endsWith('.zip')){
      const members=Object.values(unzipSync(bytes));assert.ok(members.length>0,t.id);assert.equal(Buffer.from(members[0].subarray(0,4)).toString(),'RIFF',t.id);
    }else{assert.equal(Buffer.from(bytes.subarray(0,4)).toString(),'RIFF',t.id);assert.equal(Buffer.from(bytes.subarray(8,12)).toString(),'WAVE',t.id);}
  }else assert.ok(typeof out==='string'&&out.length,t.id);
  passed++;
}
const info=(b)=>by('audio-inspector').run([new File([b.blob],'edited.wav')],'').then(JSON.parse);
assert.equal((await info(await by('trim-audio').run([wave],'0.25 1.25'))).seconds,1);
assert.equal((await info(await by('join-audio').run([wave,wave],''))).seconds,4);
assert.equal((await info(await by('mix-audio').run([wave,wave],''))).seconds,2);
assert.equal((await info(await by('audio-resample').run([wave],'16000'))).sampleRate,16000);
assert.equal((await info(await by('audio-speed').run([wave],'2'))).seconds,1);
assert.match(await by('srt-to-vtt').run(by('srt-to-vtt').example),/^WEBVTT/g);
assert.match(await by('vtt-to-srt').run(by('vtt-to-srt').example),/00:00:00,200 --> /g);
assert.throws(()=>by('subtitle-offset').run('not captions','0.4'));
assert.throws(()=>by('subtitle-offset').run('1\n00:00:02,000 --> 00:00:01,000\nBad','0.4'));
assert.equal(new Set(mediaTools.map(x=>x.id)).size,47);
console.log(passed+' media entries ran under Node with real WAV/ZIP/subtitle checks; 9 Canvas browser routes require native browser fixtures.');
