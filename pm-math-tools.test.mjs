import assert from 'node:assert/strict';
import test from 'node:test';
import {empiricalCdf,cumulativeTrapezoid,pmMathTools} from './pm-math-tools.mjs';
test('ECDF orders values and aggregates ties; probabilities use inclusive thresholds',()=>{
 assert.deepEqual(empiricalCdf('[3,1,1,-1]'),[[-1,1,1,4,.25],[1,2,3,4,.75],[3,1,4,4,1]]);
 assert.deepEqual(empiricalCdf('[0,0]'),[[0,2,2,2,1]]);
 assert.throws(()=>empiricalCdf('[1e999]'),/finite/);
 assert.throws(()=>empiricalCdf('["1"]'),/finite/);
});
test('cumulative trapezoids use actual spacings, start at zero, preserve area sign',()=>{
 assert.deepEqual(cumulativeTrapezoid('[[0,0],[2,2],[3,2]]'),[[0,0,0],[2,2,2],[3,2,4]]);
 assert.deepEqual(cumulativeTrapezoid('[[5,-4],[7,0],[8,2]]'),[[5,-4,0],[7,0,-4],[8,2,-3]]);
 assert.throws(()=>cumulativeTrapezoid('[[7,4],[7,2]]'),/strictly larger/);
 assert.throws(()=>cumulativeTrapezoid('[[7,4],[6,2]]'),/strictly larger/);
 assert.throws(()=>cumulativeTrapezoid('[[1,0],[2]]'),/pair/);
});
test('cumulative sum compensates representable cancellations',()=>{
 assert.equal(cumulativeTrapezoid('[[0,2e16],[1,0],[2,2],[3,0],[4,-2e16]]').at(-1)[2],2);
});
test('bounds and malformed input throw without partial output',()=>{
 for(const fn of [empiricalCdf,cumulativeTrapezoid]){
  assert.throws(()=>fn('[1,]'),/valid JSON/);
  assert.throws(()=>fn('[]'),/10,000/);
  assert.throws(()=>fn(' '.repeat(200001)),/200,000/);
  assert.throws(()=>fn(JSON.stringify(Array(10001).fill(2))),/10,000/);
 }
 assert.throws(()=>cumulativeTrapezoid('[[0,0],[1e101,2]]'),/magnitude/);
});
test('catalog returns named CSV bytes for normal browser examples',async()=>{
 const expected=['value,count,cumulative_count,total,ecdf\n1,2,2,3,0.6666666666666666\n3,1,3,3,1\n','x,y,cumulative_area\n0,0,0\n2,2,2\n3,2,4\n'];
 const names=['empirical-cdf.csv','cumulative-trapezoids.csv'];
 for(const [i,tool] of pmMathTools.entries()){
  const x=tool.run(tool.example);
  assert.equal(x.name,names[i]);
  assert.equal(x.blob.type,'text/csv;charset=utf-8');
  assert.equal(await x.blob.text(),expected[i]);
 }
});
