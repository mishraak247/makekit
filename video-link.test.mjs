import assert from 'node:assert/strict';
import test from 'node:test';
import {downloadVideo,inspectVideoLink,VIDEO_LIMIT} from './video-link.mjs';
const ftyp=new Uint8Array([0,0,0,16,102,116,121,112,109,112,52,50,0,0,0,0]);
const f='https://media.example.com/test.mp4?token=123';
const fetchOk=async()=>new Response(ftyp,{headers:{'content-type':'video/mp4','content-length':'16'}});
test('accepts only public HTTPS URLs without credentials or playlists',()=>{
 assert.equal(inspectVideoLink(f+'#skip').href,f);
 for(const bad of ['http://host.com/a.mp4','https://user:pass@host.com/a.mp4','https://host.com:99/a.mp4','https://localhost/file.mp4','https://192.168.1.1/a.mp4','https://[::1]/x','https://data.local/a','https://instagram.com/reel/x','https://foo.youtube.com/a','https://host.com/a.m3u8'])assert.throws(()=>inspectVideoLink(bad));
});
test('fetches only on demand without credentials, referrer, or redirects and returns a named video',async()=>{
 let args;const x=await downloadVideo(f,{request:async(...a)=>{args=a;return fetchOk()}});
 assert.equal(args[0],f);assert.equal(args[1].credentials,'omit');assert.equal(args[1].redirect,'error');assert.equal(args[1].referrerPolicy,'no-referrer');
 assert.equal(x.blob.type,'video/mp4');assert.equal(x.name,'test.mp4');assert.equal(x.size,16);
});
test('rejects HTML, fake or empty video, incomplete responses, and oversize headers',async()=>{
 for(const req of [
  async()=>new Response('<html>',{headers:{'content-type':'text/html'}}),
  async()=>new Response('not video',{headers:{'content-type':'video/mp4'}}),
  async()=>new Response('',{headers:{'content-type':'video/mp4'}}),
  async()=>new Response(ftyp,{status:206,headers:{'content-type':'video/mp4'}}),
  async()=>new Response(ftyp,{headers:{'content-type':'video/mp4','content-length':String(VIDEO_LIMIT+1)}})
 ])await assert.rejects(()=>downloadVideo(f,{request:req}));
});
test('enforces the actual stream limit despite a missing length header',async()=>{
 const chunk=new Uint8Array(1024*1024);chunk.set(ftyp);let count=0,cancelled=false;
 const stream=new ReadableStream({pull(controller){if(count++<66)controller.enqueue(chunk);else controller.close()},cancel(){cancelled=true}});
 await assert.rejects(()=>downloadVideo(f,{request:async()=>new Response(stream,{headers:{'content-type':'video/mp4'}})}),/64 MiB/);
 assert(cancelled);
});
test('supports binary HTTPS files with a known extension and reports blocked connections',async()=>{
 const x=await downloadVideo(f,{request:async()=>new Response(ftyp,{headers:{'content-type':'application/octet-stream'}})});
 assert.equal(x.size,16);
 await assert.rejects(()=>downloadVideo(f,{request:async()=>{throw TypeError('Fetch blocked')}}),/host did not allow/);
});
