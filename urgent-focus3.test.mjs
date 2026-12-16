import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ringCheck} from './urgent-focus3.mjs';
const spec={width:100,height:40,thickness:3,offset:2,background:'#ffffff',outline:'#000000'};
const run=(change={})=>ringCheck(JSON.stringify({...spec,...change}));
test('black and white ring meets model reference and has correct expanded area',()=>{
 const r=run();assert.equal(r.contrast,21);assert.equal(r.areaPx2,924);assert.equal(r.referenceAreaPx2,560);
 assert.equal(r.contrastAtLeast3,true);assert.equal(r.areaAtLeastReference,true);
});
test('thin and low-contrast designs fail different properties',()=>{
 assert.equal(run({thickness:1,offset:0}).areaAtLeastReference,false);
 assert.equal(run({outline:'#cccccc'}).contrastAtLeast3,false);
 assert.equal(run({outline:'#ffffff'}).contrast,1);
});
test('reject unsupported nonrectangular inputs and numeric strings',()=>{
 assert.throws(()=>run({outline:'#fff'}),/#RRGGBB/);assert.throws(()=>run({offset:-1}),/offset/i);
 assert.throws(()=>run({width:'100'}),/sizes/);
});
