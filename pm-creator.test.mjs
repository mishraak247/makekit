import {test} from 'node:test';
import assert from 'node:assert/strict';
import {svgViewBoxFit,frameRateDrift,pmCreatorTools} from './pm-creator.mjs';
test('meet alignment centers the fitted box and respects a non-zero source origin',()=>{
 assert.deepEqual(svgViewBoxFit([0,0,100,100],[300,200]).cssMatrix,[2,0,0,2,50,0]);
 assert.deepEqual(svgViewBoxFit([-10,5,100,100],[300,200],'xMaxYMid').cssMatrix,[2,0,0,2,120,-10]);
});
test('slice alignment and nonuniform fitting calculate correct transformed bounds',()=>{
 const a=svgViewBoxFit([0,0,100,100],[300,200],'xMinYMax','slice');
 assert.deepEqual(a.fittedBounds,{left:0,top:-100,right:300,bottom:200});
 assert.deepEqual(svgViewBoxFit([1,2,100,100],[300,200],'none').cssMatrix,[3,0,0,2,-3,-4]);
});
test('SVG input rejects markup, dimensions outside bounds and invalid transforms',()=>{
 const run=pmCreatorTools[0].run;
 assert.throws(()=>run('<svg viewBox="0 0 10 10"></svg>'),/JSON/);
 assert.throws(()=>svgViewBoxFit([0,0,1,0],[20,20]),/dimensions/);
 assert.throws(()=>svgViewBoxFit([0,0,1,1],[20,20],'xMidYFoo'),/align|YMax/);
 assert.throws(()=>svgViewBoxFit([0,0,1,1],[Infinity,20]),/dimensions/);
});
test('exact one-second NTSC conform difference, signed inverse and zero frame cases',()=>{
 const r=frameRateDrift(24000,'24000/1001','24');
 assert.deepEqual(r.sourceSeconds,{exact:'1001/1',approx:1001});
 assert.equal(r.driftSeconds.exact,'-1/1');
 assert.equal(frameRateDrift(24000,'24','24000/1001').driftSeconds.exact,'1/1');
 assert.equal(frameRateDrift(0,'24','25').direction,'same duration');
});
test('decimal frame rates remain literal and oversized or invalid values fail',()=>{
 assert.equal(frameRateDrift(1,'23.976','24000/1001').driftSeconds.exact,'-1/23976000');
 for(const v of ['24/0','-24','1001','1e1','0.0005','NaN']) assert.throws(()=>frameRateDrift(100,v,'24'),/rate|positive/i);
 assert.throws(()=>frameRateDrift(1.5,'24','25'),/whole/);
});
test('all example entry points return JSON reports without evaluating code',()=>{
 for(const t of pmCreatorTools) assert.doesNotThrow(()=>JSON.parse(t.run(t.example)));
 assert.throws(()=>pmCreatorTools[1].run('{"frames":1,"source":"24","playback":"25","extra":3}'),/fields/);
});
