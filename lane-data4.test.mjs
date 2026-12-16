import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectLocalJsonLd,inspectUtf8Lines,data4Tools} from './lane-data4.mjs';
test('literal ID grouping ignores contexts and JSON literals; respects array paths',()=>{
 const result=inspectLocalJsonLd(JSON.stringify({'@context':{'t':{'@id':'unread'}},'@graph':[{'@id':'#thing','a/b~c':{'@id':'#person'}},{'@id':'#person',name:'A'},{'@id':'#person','@index':'second'},{'@id':'#bad',junk:{'@value':{'@id':'unread'},'@type':'@json'}}]}));
 assert.equal(result.contextsSkipped,1);
 assert.deepEqual(result.ids.find(x=>x.id==='#person'),{id:'#person',declarationLike:['/@graph/1'],referenceOnly:['/@graph/0/a~1b~0c','/@graph/2'],hasLocalDeclaration:true});
 assert.equal(result.distinctLiteralIds,3);
});
test('references are lexical and stable; unsafe object names stay data',()=>{
 const r=inspectLocalJsonLd('[{"@id":"__proto__"},{"@id":"#x","name":"X"},{"@id":"https://example.invalid/#x"},{"@id":0}]');
 assert.equal(r.invalidIds,1);assert.equal(r.ids[0].hasLocalDeclaration,false);assert.equal(r.ids[2].hasLocalDeclaration,false);
 assert.throws(()=>inspectLocalJsonLd('1'),/object or array/);
 assert.throws(()=>inspectLocalJsonLd('{'),/valid JSON/);
});
test('newline count and original byte offsets preserved across BOM and multibyte text',()=>{
 const r=inspectUtf8Lines(new TextEncoder().encode('\ufeffa\r\nあ\nb\rc'));
 assert.equal(r.utf8Bom,true);assert.equal(r.mixed,true);assert.equal(r.finalTerminator,null);
 assert.deepEqual(r.counts,{LF:1,CRLF:1,CR:1});
 assert.deepEqual(r.firstLocations,{LF:[{line:2,offset:9}],CRLF:[{line:1,offset:4}],CR:[{line:3,offset:11}]});
});
test('empty and final terminators, invalid UTF-8 and obvious binary',()=>{
 const e=new TextEncoder();
 assert.equal(inspectUtf8Lines(e.encode('')).finalTerminator,null);
 assert.equal(inspectUtf8Lines(e.encode('a\r\n')).finalTerminator,'CRLF');
 assert.throws(()=>inspectUtf8Lines(Uint8Array.of(0xff,0xfe)),/UTF-16/);
 assert.throws(()=>inspectUtf8Lines(Uint8Array.of(0xff)),/UTF-8/);
 assert.throws(()=>inspectUtf8Lines(Uint8Array.of(0)),/NUL/);
});
test('file entry point keeps raw bytes',async()=>{
 const report=JSON.parse(await data4Tools[1].run([new File(['x\r\n'],'sample.txt')]));
 assert.equal(report.finalTerminator,'CRLF');
});
