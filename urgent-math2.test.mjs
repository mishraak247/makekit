import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {circular,cramers,windows,hold,urgentMath2Tools} from './urgent-math2.mjs';
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,actual+' != '+expected);
test('circular wraparound, opposing inputs and radians',()=>{
 const a=circular('{"unit":"degrees","angles":[350,10]}');
 assert.equal(a.mean,0);near(a.r,Math.cos(Math.PI/18));
 assert.equal(circular('{"unit":"degrees","angles":[0,180]}').mean,null);
 near(circular(JSON.stringify({unit:'radians',angles:[-Math.PI/2]})).mean,3*Math.PI/2);
 assert.throws(()=>circular('{"unit":"turns","angles":[0]}'),/unit/);
});
test('expected count matrix, independent and non-square cases',()=>{
 assert.equal(cramers('[[10,10],[5,5]]').v,0);
 assert.equal(cramers('[[10,0],[0,10]]').v,1);
 assert.equal(cramers('[[10,1,0],[0,1,10]]').df,2);
 assert.throws(()=>cramers('[[1,0],[1,0]]'),/all-zero/);
 assert.throws(()=>cramers('[[1,2],[1,2,3]]'),/wrong number/);
 assert.throws(()=>cramers('[[1.2,2],[1,2]]'),/integer/);
});
test('periodic coefficients equal longer symmetric window minus final bin',()=>{
 for(const kind of ['hann','blackman']){
  const win=(length,mode)=>windows(JSON.stringify({kind,length,mode}));
  assert.deepEqual(win(4,'periodic'),win(5,'symmetric').slice(0,4));
  assert.deepEqual(win(1,'symmetric'),[[0,1]]);
 }
 const b=windows('{"kind":"blackman","mode":"symmetric","length":5}');
 [0,0.34,1,0.34,0].forEach((e,i)=>near(b[i][1],e));
 assert.throws(()=>windows('{"kind":"hann","mode":"periodic","length":10001}'),/Length/);
});
test('hold query order, boundaries, duplicate rejection, input bounds',()=>{
 assert.deepEqual(hold('{"samples":[[0,7],[3,8]],"times":[3,-1,2,5,-1]}'),[[3,3,8],[-1,'',''],[2,0,7],[5,3,8],[-1,'','']]);
 assert.throws(()=>hold('{"samples":[[0,7],[0,8]],"times":[1]}'),/strictly/);
 assert.throws(()=>hold('{"samples":[[0,7]],"times":[1e101]}'),/finite/);
 assert.throws(()=>hold(' '.repeat(200001)),/200,000/);
});
test('browser fixtures and CSV export bytes',async()=>{
 const cases=JSON.parse(fs.readFileSync(new URL('./urgent-math2.qa.json',import.meta.url)));
 for(const fixture of cases){
  const tool=urgentMath2Tools.find(t=>t.id===fixture.id);
  assert.equal(tool.name,fixture.name);
  const result=tool.run(fixture.input);
  assert.match(result.name,/\.csv$/);
  assert.equal(result.blob.type,'text/csv;charset=utf-8');
  assert.equal(await result.blob.text(),fixture.exact);
 }
});
