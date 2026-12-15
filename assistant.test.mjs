import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import {createFinder,looksSecret} from './assistant-core.mjs';
import {onRequestGet,onRequestPost} from './functions/api/assistant.js';
const data=JSON.parse(await fs.readFile('dist/catalog.json','utf8')),find=createFinder(data);
const endpoint='https://makekit.example/api/assistant';
const request=(question,origin='https://makekit.example')=>new Request(endpoint,{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({question,consent:true})});
const makeEnv=(enabled=true,budget=1)=>({ASSISTANT_GEMINI_ENABLED:enabled?'1':'0',GEMINI_API_KEY:'fixture-not-a-real-key-0000000',GEMINI_MODEL:'gemini-fixture',ASSETS:{async fetch(){return Response.json(data)}},COMMUNITY_DB:{prepare(sql){assert.match(sql,/ON CONFLICT\(day\).*WHERE used < \?/);return {bind(day,cap){assert.match(day,/^\d{4}-\d\d-\d\d$/);assert.equal(cap,15);return {async first(){return budget?{used:1}:null}}}}}}});
test('tool recommendations prioritize actual tools and workspace destinations',()=>{
 const cases=[['Merge three PDFs','merge-pdfs'],['Read a QR code from a screenshot','mobile-qr-reader'],['Batch resize photos','creator-pack'],['Clean duplicate rows in a CSV','csv-rescue'],['Extract text from a PDF','discovery-pdf-text'],['Show GitHub repositories','repo-finder'],['download mp4 video','direct-video-download']];
 for(const [q,id] of cases)assert.equal(find(q)[0]?.id,id,q);
 assert(find('rename files in a ZIP').some(x=>x.href.startsWith('./?tool=')));
 assert.deepEqual(find('please can you give me a tool'),[]);
 assert.deepEqual(find(''),[]);
});
test('potential credentials are blocked locally and in the API',async()=>{
 const q='AIza'+ 'Z'.repeat(26);
 assert(looksSecret(q));assert.deepEqual(find(q),[]);
 assert.equal((await onRequestPost({request:request(q),env:makeEnv()})).status,400);
});
test('Gemini is off by default and rejects cross-origin requests',async()=>{
 assert.deepEqual(await onRequestGet({env:{}}).json(),{geminiEnabled:false});
 assert.equal((await onRequestPost({request:request('merge pdf'),env:makeEnv(false)})).status,503);
 assert.equal((await onRequestPost({request:request('merge pdf','https://other.example'),env:makeEnv()})).status,403);
 assert.deepEqual(await onRequestGet({env:makeEnv()}).json(),{geminiEnabled:true});
});
test('enforces one atomic budget reservation, no calls when exhausted',async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;throw Error('not expected')};
 try{
  const r=await onRequestPost({request:request('merge pdf'),env:makeEnv(true,0)});assert.equal(r.status,429);assert.equal(calls,0);
 }finally{globalThis.fetch=old;}
});
test('keeps the key server-side and sends only question plus grounded tool matches',async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async(url,o)=>{
  calls++;assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-fixture:generateContent');
  assert.equal(new Headers(o.headers).get('x-goog-api-key'),makeEnv().GEMINI_API_KEY);assert.equal(o.redirect,'error');
  const body=JSON.parse(o.body);const p=JSON.parse(body.contents.at(-1).parts[0].text);
  assert.equal(p.question,'merge pdf');assert.match(p.catalogMatches[0].name,/Merge PDFs/);assert(!o.body.includes(makeEnv().GEMINI_API_KEY));
  return Response.json({candidates:[{index:0,finishReason:'STOP',content:{role:'model',parts:[{thought:true,text:'thought not shown'},{text:'Open Merge PDFs.'}]}}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:5,totalTokenCount:15}});
 };
 try {
  const r=await onRequestPost({request:request('merge pdf'),env:makeEnv()});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{answer:'Open Merge PDFs.'});assert.equal(calls,1);
 }finally{globalThis.fetch=old;}
});
