import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {moreTools} from './engines.mjs';
import {runPipeline,valid,miniHTML,skill} from './mini-builder.mjs';
import {buildExport} from './exports.mjs';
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
const spec={name:'Clean List',steps:['trim','unique']};
const html=await buildExport({kind:'standalone',spec});
assert.match(html.data,/Clean List/);
const custom=await buildExport({kind:'custom-edge',spec});
const customBundle=unzipSync(custom.data);
const customManifest=JSON.parse(strFromU8(customBundle['manifest.json']));
assert.equal(customManifest.manifest_version,3);assert.equal(customManifest.permissions,undefined);
assert.ok(customBundle['mini.js']);
const assets=async name=>fs.readFile('dist/'+name);
const edge=await buildExport({kind:'tool-edge',id:'json-formatter'},assets);
const built=unzipSync(edge.data);
assert.match(strFromU8(built['launch.html']),/index\.html\?tool=json-formatter/);
assert.ok(built['exports.js']&&built['engines.js']&&built['LICENSE']&&built['THIRD-PARTY-NOTICES.txt']);
await assert.rejects(buildExport({kind:'tool-edge',id:'not-a-tool'},assets),/not in the catalog/);
for(const page of ['index.html','builders.html','research.html']){
 const source=await fs.readFile('dist/'+page,'utf8');
 assert.ok(!/supabase|sign in|signup|sign-up|account is required/i.test(source),page);
}
console.log('PASS: 300 additional tools, builders and no-account downloadable HTML and Edge ZIPs.');
