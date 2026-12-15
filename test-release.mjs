import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {moreTools} from './engines.mjs';
import {runPipeline,valid,miniHTML,skill} from './mini-builder.mjs';
import {onRequestPost} from './functions/api/export.js';
assert.equal(moreTools.length,300);
for(const tool of moreTools){assert.ok(String(await tool.run(tool.example)).length,tool.name);}
const find=n=>moreTools.find(t=>t.name===n);
assert.match(find('Count o200k text tokens').run('["Example"]'),/^1$/);
assert.match(find('Distance between coordinates').run('[[0,0],[0,1]]'),/^111\.19/);
assert.equal(find('Matrix rank').run('[[[1,2],[2,4]]]'),'1');
assert.ok(Number(find('Pearson correlation').run('[[1,2,3],[2,4,6]]'))>.9999);
assert.equal(runPipeline('b\nA\nb',['unique','lower','sort']),'a\nb');
assert.throws(()=>valid({name:'bad',steps:['eval']}));
assert.match(miniHTML({name:'<img src=x>',steps:['trim']}),/&lt;img src=x&gt;/);
assert.match(skill('review-files','Review selected files','Open a file\nCheck its source'),/name: review-files/);
const sessionURL='https://exampleproj.supabase.co';
const env={SUPABASE_URL:sessionURL,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_example',
 ASSETS:{fetch:async r=>{const path=new URL(r.url).pathname.slice(1);return new Response(await fs.readFile('dist/'+path));}}};
const fake=(kind,data,token)=>new Request('https://project.test/api/export',{method:'POST',headers:token?{authorization:'Bearer '+token}:{},body:JSON.stringify({kind,...data})});
const spec={name:'Clean List',steps:['trim','unique']};
assert.equal((await onRequestPost({request:fake('standalone',{spec}),env})).status,401);
assert.equal((await onRequestPost({request:fake('standalone',{spec},'token'),env:{}})).status,503);
const original=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{assert.equal(url,sessionURL+'/auth/v1/user');return new Response('',{status:opts.headers.authorization==='Bearer mock-verified-token'?200:401});};
try{
 const rejected=await onRequestPost({request:fake('standalone',{spec},'fake'),env});
 assert.equal(rejected.status,401);
 const html=await onRequestPost({request:fake('standalone',{spec},'mock-verified-token'),env});
 assert.equal(html.status,200);assert.match(await html.text(),/Clean List/);
 const custom=await onRequestPost({request:fake('custom-edge',{spec},'mock-verified-token'),env});
 assert.equal(custom.status,200);
 const customBundle=unzipSync(new Uint8Array(await custom.arrayBuffer()));
 const customManifest=JSON.parse(strFromU8(customBundle['manifest.json']));
 assert.equal(customManifest.manifest_version,3);assert.equal(customManifest.permissions,undefined);
 assert.ok(customBundle['mini.js']);
 const edge=await onRequestPost({request:fake('tool-edge',{id:'json-formatter'},'mock-verified-token'),env});
 assert.equal(edge.status,200);const built=unzipSync(new Uint8Array(await edge.arrayBuffer()));
 assert.match(strFromU8(built['launch.html']),/index\.html\?tool=json-formatter/);
 assert.ok(built['engines.js']&&built['LICENSE']&&built['THIRD-PARTY-NOTICES.txt']);
 const missing=await onRequestPost({request:fake('tool-edge',{id:'not-a-tool'},'mock-verified-token'),env});
 assert.equal(missing.status,404);
 console.log('PASS: 300 added tools ran; extra builders and authenticated export logic passed with a mocked identity provider.');
}finally{globalThis.fetch=original;}
