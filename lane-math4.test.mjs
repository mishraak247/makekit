import {test} from 'node:test';
import assert from 'node:assert/strict';
import {math4Tools,bhAdjustment,rollingMedian,markovProjection} from './lane-math4.mjs';
test('BH preserves original order, tied values, and extreme cases',()=>{
 assert.deepEqual(bhAdjustment('[1,0,0.15,0.15]'),[[1,1,1],[2,0,0],[3,0.15,0.19999999999999998],[4,0.15,0.19999999999999998]]);
 assert.deepEqual(bhAdjustment('[0.005]'),[[1,0.005,0.005]]);
 assert.throws(()=>bhAdjustment('[0.1,"0.2"]'),/P-value 2/);
 assert.throws(()=>bhAdjustment('[1.01]'),/P-value 1/);
});
test('rolling median uses a complete centered window, with no padding',()=>{
 assert.deepEqual(rollingMedian('{"values":[4,10,-1],"window":3}'),[[1,4,''],[2,10,4],[3,-1,'']]);
 assert.deepEqual(rollingMedian('{"values":[2],"window":1}'),[[1,2,2]]);
 assert.throws(()=>rollingMedian('{"values":[1,2,3],"window":2}'),/odd window/);
});
test('Markov non-symmetric rows map from state and preserve mass',()=>{
 assert.deepEqual(markovProjection('{"initial":[1,0],"transition":[[0,1],[1,0]],"steps":2}'),[[0,1,0],[1,0,1],[2,1,0]]);
 const rows=markovProjection('{"initial":[1,0],"transition":[[0.1,0.9],[0.8,0.2]],"steps":400}');
 assert.ok(rows.every(([,x,y])=>Math.abs(x+y-1)<1e-10));
 assert.throws(()=>markovProjection('{"initial":[1,0],"transition":[[0.5,0.5],[0.8,0.3]],"steps":1}'),/Transition row 2/);
});
test('all three tools return exact known-answer CSV downloads',async()=>{
 const cases=[
  ['[0.01,0.2,0.02,1]','input_index,p_value,bh_adjusted_p_value\n1,0.01,0.04\n2,0.2,0.266666666666667\n3,0.02,0.04\n4,1,1\n'],
  ['{"values":[1,2,99,3,4],"window":3}','input_index,value,centered_rolling_median\n1,1,\n2,2,2\n3,99,3\n4,3,4\n5,4,\n'],
  ['{"initial":[1,0],"transition":[[0.5,0.5],[0,1]],"steps":3}','step,state_1,state_2\n0,1,0\n1,0.5,0.5\n2,0.25,0.75\n3,0.125,0.875\n']
 ];
 for(const [i,[input,expected]] of cases.entries())assert.equal(await math4Tools[i].run(input).blob.text(),expected);
});
