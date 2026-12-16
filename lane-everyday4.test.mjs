import {test} from 'node:test';
import assert from 'node:assert/strict';
import {everyday4Tools,telCollisions,meterIntervals} from './lane-everyday4.mjs';
const card=(tel,v='4.0')=>['BEGIN:VCARD','VERSION:'+v,'FN:Private fixture',...tel,'END:VCARD'].join('\r\n');
test('compares folded and formatted global numbers while masking values',()=>{
 const r=telCollisions([card(['item1.TEL;TYPE="voice:home":tel:+1-202-555-0100;ext=1',' 2','TEL:tel:+12025550100;EXT=12']),card(['TEL:tel:+1(202)5550100;ext=12'])].join('\r\n'));
 assert.deepEqual(r.collisionGroups,[{group:1,cardPositions:[1,2]}]);
 assert.equal(r.eligibleTelProperties,3);
 assert.doesNotMatch(JSON.stringify(r),/202|555|Private fixture/);
});
test('rejects future param meaning, local and legacy formats; extension affects equality',()=>{
 const r=telCollisions([card(['TEL:tel:+1-202-555-0100;ext=2','TEL;VALUE=text:tel:+12025550100','TEL:tel:2025550100;phone-context=example.test']),card(['TEL:tel:+12025550100','TEL:tel:+12025550100;xyz=1']),card(['TEL:tel:+12025550100'],'3.0')].join('\r\n'));
 assert.equal(r.eligibleTelProperties,2);
 assert.equal(r.skippedTelProperties,4);
 assert.equal(r.unsupportedVersionCards,1);
 assert.equal(r.collisionGroups.length,0);
 assert.throws(()=>telCollisions('BEGIN:VCARD'),/END:VCARD/);
 assert.throws(()=>telCollisions(' '.repeat(500001)),/500,000/);
});
test('rollover and uneven intervals use exact calculated differences',()=>{
 const [,{example}]=everyday4Tools;
 const r=meterIntervals(example);
 assert.equal(r.totalUsage,'5.75');
 assert.equal(r.days,3);
 assert.deepEqual(r.intervals.map(x=>[x.usage,x.usagePerDay]),[['3.5','1.75'],['2.25','2.25']]);
});
test('no inferred resets, coerced numeric strings or invalid date repairs',()=>{
 const read=(i,j)=>JSON.stringify({readings:[{date:i,reading:'50'},{date:j,reading:'20'}]});
 assert.throws(()=>meterIntervals(read('2026-01-01','2026-01-03')),/Counter decreased/);
 assert.throws(()=>meterIntervals(read('2026-02-30','2026-03-03')),/invalid calendar date/);
 assert.throws(()=>meterIntervals(read('2026-03-03','2026-03-03')),/increasing/);
 assert.throws(()=>meterIntervals(read('2026-03-03','2026-03-04').replace('"50"','50')),/decimal strings/);
});
