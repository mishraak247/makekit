import test from 'node:test';
import assert from 'node:assert/strict';
import {dataProTools as tools} from './data-pro.mjs';
const thunk=(name,a,b)=>JSON.parse(tools.find(x=>x.id==='lab-pro-'+name).run(JSON.stringify(a),JSON.stringify(b)));
test('all 56 examples run and all IDs and names are unique',()=>{
 assert.equal(tools.length,56);
 for(const k of ['id','name'])assert.equal(new Set(tools.map(t=>t[k])).size,56);
 for(const t of tools)assert.doesNotThrow(()=>JSON.parse(t.run(t.example,t.example2)),t.id);
});
test('pointer honors escapes and requires canonical array tokens',()=>{
 assert.deepEqual(thunk('pointer-extract',{'a/b':{'m~n':[4]}},['/a~1b/m~0n/0']),[{pointer:'/a~1b/m~0n/0',value:4}]);
 assert.throws(()=>thunk('pointer-extract',[4],['/00']),/not found/);
 assert.throws(()=>thunk('pointer-extract',{a:4},['/~2']),/valid RFC/);
});
test('merge patch uses RFC semantics and does not mutate prototypes',()=>{
 assert.deepEqual(thunk('merge-patch',{x:{a:5,b:6},z:[1,2]},{x:{a:null},z:[3]}),{x:{b:6},z:[3]});
 const r=thunk('merge-patch',{},JSON.parse('{"__proto__":{"polluted":true}}'));
 assert.equal(({}).polluted,undefined);
 assert.equal(r.__proto__.polluted,true);
});
test('JSON Schema subset checks enum, array bounds, escaped properties, requiredness',()=>{
 const s={type:'object',required:['a/b'],properties:{'a/b':{type:'array',minItems:2,items:{enum:['x']}}}};
 assert.deepEqual(thunk('schema-validate',{'a/b':['y']},s),{valid:false,issues:[{pointer:'/a~1b',rule:'minItems'},{pointer:'/a~1b/0',rule:'enum'}]});
 assert.throws(()=>thunk('schema-validate',[],{not:{type:'string'}}),/Unsupported/);
 assert.deepEqual(thunk('schema-defaults',{n:null},{properties:{n:{default:4},p:{default:false}}}),{n:null,p:false});
 assert.deepEqual(thunk('schema-infer',[{x:1,y:null},{x:'text'}]).properties.x.type,['integer','string']);
});
test('OpenAPI local parameters override path parameters and missing params are flagged',()=>{
 const doc={paths:{'/demo/{id}':{parameters:[{in:'path',name:'id',required:true,schema:{type:'string'}}],get:{parameters:[{$ref:'#/components/parameters/ID'}]}}},components:{parameters:{ID:{in:'path',name:'id',required:false,schema:{type:'integer'}}}}};
 assert.equal(thunk('api-parameters',doc)[0].parameters[0].type,'integer');
 assert.deepEqual(thunk('api-path-audit',doc)[0].optional,['id']);
 assert.deepEqual(thunk('api-references',{x:{$ref:'#/missing'},y:{$ref:'https://example.test/openapi.json'}}).map(x=>x.resolves),[false,undefined]);
 assert.deepEqual(thunk('api-components',{paths:{},components:{schemas:{A:{$ref:'#/components/schemas/B'},B:{$ref:'#/components/schemas/A'}}}}),['#/components/schemas/A','#/components/schemas/B']);
});
test('rank ties, candidate key, missingness, weighted calculation and earliest funnel steps',()=>{
 const a=[{c:'a',v:2,id:1},{c:'a',v:2,id:2},{c:'a',v:4,id:3}];
 assert.deepEqual(thunk('rank-within-group',a,{group:['c'],score:'v',mode:'competition',ascending:true}).map(x=>x.rank),[1,1,3]);
 assert.deepEqual(thunk('candidate-keys',a,['c','v','id']),[['id']]);
 assert.equal(thunk('weighted-rollup',a,{group:['c'],value:'v',weight:'id'})[0].average,3);
 assert.equal(thunk('missing-patterns',[{x:null},{x:0},{}],{fields:['x']})[0].count,2);
 assert.deepEqual(thunk('funnel',{steps:['a','b'],events:[{user:'u',event:'b'},{user:'u',event:'a'}]}).map(r=>r.count),[1,0]);
});
test('classification metrics, tied PR scores and survival censoring',()=>{
 assert.equal(thunk('confusion-matrix',{truth:['A','B','A'],prediction:['A','A','A']}).accuracy,2/3);
 assert.equal(thunk('pr-curve',{truth:[1,0],scores:[.5,.5]}).averagePrecision,.5);
 assert.equal(thunk('cohen-kappa',{a:['a','b'],b:['a','b']}).kappa,1);
 assert.deepEqual(thunk('kaplan-meier',[{time:1,event:1},{time:1,event:0},{time:2,event:1}]).map(x=>[x.atRisk,x.events,x.censored]),[[3,1,1],[1,1,0]]);
 assert.equal(thunk('regression-errors',{actual:[0,5],forecast:[0,3]}).mae,1);
 assert.equal(thunk('gini',[1,1]).gini,0);
});
test('chart specs contain data and validate invalid temporal and shape cases',()=>{
 assert.equal(thunk('chart-calendar',{date:'d',value:'v',data:[{d:'2021-01-01',v:1}]}).data.values[0].week,53);
 assert.throws(()=>thunk('chart-calendar',{date:'d',value:'v',data:[{d:'2026-02-30',v:1}]}),/calendar dates/);
 assert.throws(()=>thunk('chart-gantt',{label:'l',start:'s',end:'e',data:[{l:'a',s:'2026-01-09',e:'2026-01-01'}]}),/at or after/);
 assert.throws(()=>thunk('chart-scatter',{x:'a.b',y:'y',data:[{'a.b':1,y:1}]}),/periods/);
});
test('limits reject oversized, too-deep, non-finite output, and unsupported input',()=>{
 const run=tools.find(x=>x.id==='lab-pro-pointer-index').run;
 assert.throws(()=>run(JSON.stringify('x'.repeat(200001))),/200,000/);
 assert.throws(()=>run('['.repeat(31)+'0'+']'.repeat(31)),/30 levels/);
 assert.throws(()=>run('1e999'),/finite/);
 assert.throws(()=>thunk('regression-errors',{actual:[1e308],forecast:[-1e308]}),/numeric range/);
});
