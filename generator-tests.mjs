import assert from 'node:assert/strict';
import {strFromU8,unzipSync} from 'fflate';
import {generateSkill,skillArchive,skillTargets} from './skills-generator.mjs';
import {sharedURL, sharedSpec, toTool, savePrivate, listPrivate, cleanPublic} from './custom-tools.mjs';
const task='Review a research report and verify claims using original sources.';
for(const agent of Object.keys(skillTargets)){
 const s=generateSkill({task,agent,recipe:'auto'});
 assert.equal(s.recipe,'Research and fact-checking');
 const z=unzipSync(skillArchive(s));assert.ok(z[s.destination]);assert.match(strFromU8(z['MAKEKIT-INSTALL.md']),/Review SKILL.md/);assert.match(s.body,/^---\nname:/);
}
assert.throws(()=>generateSkill({agent:'codex',recipe:'auto',task:'tiny'}));
assert.throws(()=>generateSkill({agent:'codex',recipe:'auto',task:'Review use of ghp_abcdefghijklmnopqrst'}));
assert.throws(()=>cleanPublic({name:'Official MakeKit checkout',steps:['trim']}));
const a={name:'Clean my list',steps:['unique','sort']};
const url=new URL(sharedURL(a,'https://example.com/builders.html'));
assert.deepEqual(sharedSpec(url.searchParams.get('custom')),a);
assert.equal(toTool(a).run('beta\nalpha\nbeta'),'alpha\nbeta');
let cache;const mem={getItem:()=>cache,setItem:(_,v)=>cache=v};
savePrivate(a,mem);assert.equal(listPrivate(mem).length,1);
savePrivate({...a,steps:['trim']},mem);assert.equal(listPrivate(mem).length,1);
const {onRequestPost,onRequestGet}=await import('./functions/api/community-tools.js');
assert.deepEqual(await (await onRequestGet({env:{}})).json(),{tools:[],queueReady:false});
const request=new Request('https://example.com/api/community-tools',{method:'POST',headers:{origin:'https://example.com','content-type':'application/json','cf-connecting-ip':'192.0.2.1'},body:JSON.stringify(a)});
const mockDB={prepare(sql){assert.match(sql,/INSERT INTO tools/);return {bind(...args){assert.equal(args[1],a.name);assert.equal(JSON.parse(args[2])[0],'unique');return {run:async()=>({meta:{changes:1}})};}}}};
const posted=await onRequestPost({request,env:{COMMUNITY_DB:mockDB,COMMUNITY_RATE_SALT:'test-only'}});
assert.equal(posted.status,202);assert.ok((await posted.json()).pending);
console.log('PASS: skill ZIPs for five targets, private/share tools, and community validation and review queue contract.');
