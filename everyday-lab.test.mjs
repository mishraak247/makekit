import { test } from 'node:test';
import assert from 'node:assert/strict';
import { everydayTools } from './everyday-lab.mjs';
const get = name => everydayTools.find(t => t.id === 'lab-everyday-' + name);
const run = (name, value) => JSON.parse(get(name).run(JSON.stringify(value)));
test('43 uniquely identifiable executable tools', () => {
  assert.equal(everydayTools.length,43);
  assert.equal(new Set(everydayTools.map(t=>t.id)).size,43);
  for (const t of everydayTools) assert.notEqual(JSON.parse(t.run(t.example)),null,t.id);
});
test('booking grid merges overlaps and clips to range', () => {
  assert.deepEqual(run('booking-grid',{between:['09:00','17:00'],busy:[['08:00','09:30'],['11:00','12:00'],['11:30','16:45']],minimumMinutes:30}),[{start:'09:30',end:'11:00',minutes:90}]);
});
test('meeting intersection merges adjacent windows', () => {
  assert.deepEqual(run('meeting-overlap',{people:[[['09:00','10:00'],['10:00','13:00']],[['09:50','10:10']]],minimumMinutes:20}),[{start:'09:50',end:'10:10',minutes:20}]);
});
test('travel day offset crosses midnight',()=>{
  assert.equal(run('journey-time',{depart:'23:55',legs:[{name:'Train',minutes:30}]}).legs[0].arrivalDayOffset,1);
});
test('circular project raises meaningful error',()=>{
  assert.throws(()=>run('project-dependencies',{tasks:[{id:'A',days:3,after:['B']},{id:'B',days:3,after:['A']}]}),/cycle/);
});
test('household weighted allocation preserves total',()=>{
  assert.deepEqual(run('household-share',{amount:0.03,shares:[{name:'a',weight:2},{name:'b',weight:1},{name:'c',weight:1}]}).allocations.map(x=>x.amount),[0.01,0.01,0.01]);
});
test('rectangular packing checks orientation and boxes required',()=>{
  const r=run('storage-box-fill',{inner:[6,4,2],item:[4,2,3],quantity:9});
  assert.equal(r.count,2);
  assert.equal(r.boxesForQuantity,5);
});
