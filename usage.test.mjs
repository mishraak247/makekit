import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const usageSource=fs.readFileSync(new URL('./usage.js',import.meta.url),'utf8');
function usage(seed,{writable=true}={}){
 const storage=new Map([['makekit:recent-tools:v1',seed]]);
 const events=[];
 const window={localStorage:{getItem:k=>storage.get(k),setItem(k,v){if(!writable)throw Error('Blocked');storage.set(k,v);}},dispatchEvent:e=>events.push(e.type)};
 const c=vm.createContext({window,document:{addEventListener(){}},location:{protocol:'file:'},Event});
 vm.runInContext(usageSource,c);
 return {api:window.MakeKitUsage,storage,events};
}
test('recency keeps unlimited unique IDs, most recent first, and ignores no-ID callers',()=>{
 const seed=Array.from({length:125},(_,i)=>'tool-'+i),r=usage(JSON.stringify([...seed,seed[1],false]));
 r.api.record();r.api.record('tool-125');r.api.record('tool-1');r.api.record('tool-1');
 assert.equal(r.api.recentTools().length,126);
 assert.deepEqual(Array.from(r.api.recentTools().slice(0,4)),['tool-1','tool-125','tool-0','tool-2']);
 assert.deepEqual(r.events,['makekit:recent-tools','makekit:recent-tools']);
});
test('malformed or blocked storage does not prevent local in-session recency',()=>{
 const r=usage('{bad',{writable:false});
 r.api.record('a');r.api.record('b');r.api.record('a');
 assert.deepEqual(Array.from(r.api.recentTools()),['a','b']);
});
