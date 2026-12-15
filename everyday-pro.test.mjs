import { test } from 'node:test';
import assert from 'node:assert/strict';
import { everydayProTools as tools } from './everyday-pro.mjs';
const run=(id,x)=>JSON.parse(tools.find(t=>t.id==='pro-everyday-'+id).run(JSON.stringify(x)));
test('all 47 browser utility examples run with distinct IDs',()=>{
  assert.equal(tools.length,47);
  assert.equal(new Set(tools.map(t=>t.id)).size,47);
  for(const t of tools) assert.notEqual(JSON.parse(t.run(t.example)),null,t.id);
});
test('exact minimum package cost can include excess',()=>{
  const r=run('ingredient-package',{required:5,options:[{size:5,cost:3},{size:3,cost:1}]});
  assert.equal(r.excess,1);assert.equal(r.total,2);
});
test('group settlement handles rounding and balances transfers',()=>{
  const r=run('settle-expenses',{people:['A','B','C'],expenses:[{payer:'A',amount:.10,sharedBy:['A','B','C']}]});
  assert.deepEqual(r.transfers,[{from:'B',to:'A',amount:.03},{from:'C',to:'A',amount:.03}]);
});
test('round robin covers every unique pair once',()=>{
  const r=run('round-robin',{players:['a','b','c','d','e']});
  const matches=r.flatMap(x=>x.matches).map(p=>[...p].sort().join(''));
  assert.equal(new Set(matches).size,10);assert.equal(matches.length,10);assert.equal(new Set(r.flatMap(x=>x.bye)).size,5);
});
test('hypergeometric probability vs simple exact value',()=>{
  const r=run('draw-without-replacement',{total:5,targetTokens:2,draws:2,atLeast:2});
  assert.equal(r.chanceAtLeast,.1);assert.deepEqual(r.distribution,[.3,.6,.1]);
});
test('food timeline crosses midnight correctly',()=>{
  const r=run('cooking-parallel',{serve:'00:10',dishes:[{name:'Test',steps:[{name:'Start',minutes:20}]}]});
  assert.deepEqual(r[0],{dish:'Test',step:'Start',start:'23:50',startDayOffset:-1,end:'00:10',endDayOffset:0});
});
test('time board reflects seasonal DST',()=>{
  const a=run('world-time-board',{instant:'2026-01-01T10:00Z',zones:['Europe/London']});
  const b=run('world-time-board',{instant:'2026-07-01T10:00Z',zones:['Europe/London']});
  assert.match(a[0].local,/10:00 GMT\b/);assert.match(b[0].local,/11:00 GMT\+1$/);
});
test('ranked choice leaves elimination tied instead of guessing',()=>{
  const r=run('ranked-choice',{candidates:['a','b','c'],ballots:[['a'],['b'],['c']]});
  assert.equal(r.winner,null);assert.deepEqual(r.tieForElimination,['a','b','c']);
});
test('catchment clamps overflow and aggregates sequentially',()=>{
  const t=run('rain-capture',{roofM2:10,rainfallMm:[2,20],capturePercent:100,tankLiters:50,startingLiters:0});
  assert.deepEqual(t,[{collected:20,overflow:0,stored:20},{collected:200,overflow:170,stored:50}]);
});
