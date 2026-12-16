import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compareWeight, declaredWeight, readWeightAxis, urgentAudit3Tools} from './urgent-audit3.mjs';
import {axisFixture, browserCases} from './urgent-audit3.fixtures.mjs';
test('reports both sides of an unsupported range and passes a matching range',()=> {
 for(const {css,expected} of browserCases) assert.deepEqual(compareWeight(axisFixture(),css),expected);
});
test('handles single weights, named weights and exact endpoints',()=>{
 assert.deepEqual(declaredWeight('bold'),{min:700,max:700});
 assert.deepEqual(declaredWeight('font-weight: normal 725.5;'),{min:400,max:725.5});
 assert.equal(compareWeight(axisFixture(),'200 800').fits,true);
});
test('rejects ambiguous invalid CSS or unsupported expressions instead of guessing',()=>{
 for(const s of ['1000.1','800 200','0 400','inherit','bolder','300 400 500','calc(400 + 10)','400; x: 1','400 var(--weight)']) assert.throws(()=>declaredWeight(s));
});
test('rejects wrong format, truncated directory and malformed axis bounds',()=>{
 for(const s of [axisFixture().slice(0,20),axisFixture().slice(0,50),new Uint8Array(100),axisFixture({def:100}),axisFixture({max:1001})]) assert.throws(()=>readWeightAxis(s));
});
test('distinguishes static fonts and variable fonts with no weight axis',()=>{
 assert.throws(()=>readWeightAxis(axisFixture({tag:'wdth'})),/does not have a wght axis/);
 const font=axisFixture();font[12]=88;
 assert.throws(()=>readWeightAxis(font),/No font variations table/);
});
test('keeps fractional 16.16 bounds and reads a sliced buffer correctly',()=>{
 const target=new Uint8Array(100);target.set(axisFixture({min:200.5,max:789.25}),10);
 assert.deepEqual(readWeightAxis(target.subarray(10,74)),{min:200.5,default:400,max:789.25});
});
test('catalog adapter returns parseable text and rejects excess files',async()=>{
 const f=new Blob([axisFixture()]);
 assert.deepEqual(JSON.parse(await urgentAudit3Tools[0].run([f],'300 700')),browserCases[1].expected);
 await assert.rejects(urgentAudit3Tools[0].run([f,f],'300 700'),/one local/);
});
