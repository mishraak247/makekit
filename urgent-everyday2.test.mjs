import test from 'node:test';
import assert from 'node:assert/strict';
import {nonogram,coverage,binding,urgentEveryday2Tools} from './urgent-everyday2.mjs';
test('nonogram clues account for runs at each edge and blank lines',()=>{
 const r=nonogram('1100111\r\n0000000\r\n#.#.#.#\r\n');
 assert.deepEqual(r.rowClues,[[2,3],[],[1,1,1,1]]);
 assert.deepEqual(r.columnClues,[[1,1],[1],[1],[],[1,1],[1],[1,1]]);
 assert.deepEqual(nonogram('000\n010\n010').columnClues,[[],[2],[]]);
 assert.deepEqual(nonogram('1').rowClues,[[1]]);
 assert.throws(()=>nonogram('11\n1'),/same width/);
 assert.throws(()=>nonogram('1\n\n1'),/same width/);
 assert.throws(()=>nonogram('1x'),/same width/);
 assert.throws(()=>nonogram('1'.repeat(81)),/1–80/);
});
test('coverage clips shifts, removes breaks, merges contiguous deficits, avoids duplicate headcount',()=>{
 const r=coverage({start:'09:00',end:'12:00',minimum:2,shifts:[
  {person:'A',start:'08:00',end:'12:00',breaks:[{start:'10:00',end:'10:30'}]},
  {person:'B',start:'09:00',end:'11:30'},{person:'B',start:'09:30',end:'10:15'},
 ]});
 assert.deepEqual(r.gaps,[{from:'10:00',to:'10:30',present:1,missing:1},{from:'11:30',to:'12:00',present:1,missing:1}]);
 assert.equal(r.shortfallPersonMinutes,60);assert.equal(r.uncoveredMinutes,60);assert.equal(r.minObserved,1);
 const empty=coverage({start:'22:00',end:'24:00',minimum:3,shifts:[]});
 assert.equal(empty.shortfallPersonMinutes,360);assert.equal(empty.uncoveredMinutes,120);
});
test('coverage handles back-to-back handover and rejects invalid break, time and midnight usage',()=>{
 const o={start:'09:00',end:'12:00',minimum:1,shifts:[{person:'A',start:'09:00',end:'10:00'},{person:'B',start:'10:00',end:'12:00'}]};
 assert.deepEqual(coverage(o).gaps,[]);
 assert.throws(()=>coverage({...o,start:'24:00'}),/HH:MM/);
 assert.throws(()=>coverage({...o,shifts:[{...o.shifts[0],breaks:[{start:'08:00',end:'09:05'}]}]}),/inside/);
 assert.throws(()=>coverage({...o,shifts:[{...o.shifts[0],breaks:[{start:'09:05',end:'09:20'},{start:'09:15',end:'09:25'}]}]}),/overlap/);
});
test('binding returns exact equal end margin and independent millimetre measurements',()=>{
 assert.deepEqual(binding({edgeMm:210,marginMm:15,holes:5}).marks.map(r=>r.fromTopMm),[15,60,105,150,195]);
 assert.deepEqual(binding({edgeMm:10,marginMm:1,holes:4}).marks.map(r=>r.fromTopMm),[1,3.67,6.33,9]);
 assert.equal(binding({edgeMm:10,marginMm:0,holes:2}).spacingMm,10);
 assert.throws(()=>binding({edgeMm:10,marginMm:5,holes:2}),/margins/);
 assert.throws(()=>binding({edgeMm:10,marginMm:4,holes:5}),/1 mm/);
 assert.throws(()=>binding({edgeMm:210,marginMm:15,holes:1}),/2 to 200/);
});
test('catalog example runners return actual output, and JSON validation is human-readable',()=>{
 for(const tool of urgentEveryday2Tools)assert.ok(JSON.parse(tool.run(tool.example)));
 assert.throws(()=>urgentEveryday2Tools[1].run('{oops}'),/JSON object/);
});
