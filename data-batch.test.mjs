import assert from 'node:assert/strict';
import test from 'node:test';
import {applyJsonPatch,compareEnv,duplicateKeys,fragmentAudit,dataBatchTools} from './data-batch.mjs';
test('all six public tool entry points execute JSON examples',()=>{assert.equal(dataBatchTools.length,6);for(const t of dataBatchTools)assert.doesNotThrow(()=>JSON.parse(t.run(t.example,t.example2)),t.id);});
test('duplicate JSON keys are decoded and scoped to their original object',()=>{
 assert.deepEqual(duplicateKeys('{"a/b":{"x":1,"\\u0078":2},"q":{"x":3}}'),[{pointer:'/a~1b/x',first:{line:1,column:9},duplicate:{line:1,column:15}}]);
 assert.throws(()=>duplicateKeys('{"a":}'),SyntaxError);
 assert.throws(()=>duplicateKeys('['.repeat(37)+'0'+']'.repeat(37)),/nesting/);
});
test('dotenv does not expose actual values and reports blanks, extras and malformed lines',()=>{
 const r=compareEnv('A=\nB=', 'A=dummy-secret\nA="other-secret"\nA= # blank\nB="" # blank\nEXTRA=x');
 assert.deepEqual(r.blank,[{key:'A',lines:[3]},{key:'B',lines:[4]}]);assert.deepEqual(r.undocumented,['EXTRA']);
 assert.deepEqual(r.configured.duplicates,[{key:'A',lines:[1,2,3]}]);
 assert.ok(!JSON.stringify(r).includes('secret'));
 const partial=compareEnv('A=','A="missing close\nKEY=pretend');
 assert.ok(partial.partial);assert.equal(partial.missing,null);
 assert.ok(!JSON.stringify(partial).includes('KEY'));
});
test('Markdown anchors handle repeats, percent encoding and fences',()=>{
 const r=fragmentAudit('# Café\n\n[A](#caf%C3%A9) [B](#café-1) [C](#fake)\n\n# Café\n\n```md\n# Fake\n```');
 assert.deepEqual(r.headings.map(h=>h.slug),['café','café-1']);
 assert.deepEqual(r.broken.map(b=>b.href),['#fake']);
});
test('RFC 6902 array insertion, escaped pointer, copy, replace, remove, move, test',()=>{
 const value={'a/b':[10,20],output:{}};
 const x=applyJsonPatch(value,[{op:'add',path:'/a~1b/-',value:30},{op:'copy',from:'/a~1b/0',path:'/output/~0key'},{op:'move',from:'/a~1b/0',path:'/a~1b/2'},{op:'replace',path:'/a~1b/1',value:31},{op:'remove',path:'/a~1b/0'},{op:'test',path:'/output/~0key',value:10}]);
 assert.deepEqual(x,{'a/b':[31,10],output:{'~key':10}});assert.deepEqual(value,{'a/b':[10,20],output:{}});
});
test('failed patch is atomic and prototype-looking names remain isolated data',()=>{
 const o={x:1};assert.throws(()=>applyJsonPatch(o,[{op:'replace',path:'/x',value:2},{op:'test',path:'/x',value:3}]),/Operation 2/);assert.equal(o.x,1);
 const r=applyJsonPatch({},[{op:'add',path:'/__proto__',value:{example:true}}]);
 assert.equal({}.example,undefined);assert.ok(Object.hasOwn(r,'__proto__'));
 assert.throws(()=>applyJsonPatch({a:{}},[{op:'move',from:'/a',path:'/a/b'}]),/inside itself/);
 assert.throws(()=>applyJsonPatch([1],[{op:'remove',path:'/01'}]),/Invalid array index/);
});
