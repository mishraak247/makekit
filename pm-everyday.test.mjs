import test from 'node:test';
import assert from 'node:assert/strict';
import {timetable,stripeChart,stripeCsv,wordFit,pmEverydayTools} from './pm-everyday.mjs';
const [time,stripes,tiles]=pmEverydayTools;
const event=(title,location,start,end,day='2026-12-16')=>({title,location,start,end,day});
test('per-route overrides preserve direction, exact gap, and no false touching overlap',()=>{
 const o={defaultTransfer:12,routes:[{from:'A',to:'B',minutes:0}],
 events:[event('Third','A','11:05','12:00'),event('First','A','09:00','10:00'),event('Second','B','10:00','11:00')]};
 const r=timetable(o);assert.equal(r.overlapPairs,0);assert.equal(r.transferDeficits.length,1);
 assert.deepEqual(r.transferDeficits[0],{day:'2026-12-16',first:3,second:1,firstTitle:'Second',secondTitle:'Third',from:'B',to:'A',availableMinutes:5,requiredMinutes:12,deficitMinutes:7});
});
test('includes nested overlaps, excludes ambiguous transfers, separates calendar dates',()=>{
 const r=timetable({defaultTransfer:240,events:[event('Outer','A','09:00','11:00'),event('Nested','B','09:30','10:00'),event('After','C','10:00','11:15'),event('Tmr','D','10:00','11:15','2026-12-17')]});
 assert.deepEqual(r.overlaps.map(x=>x.overlapMinutes),[30,60]);assert.equal(r.transferDeficits.length,0);
 assert.throws(()=>timetable({events:[event('No','A','09:00','10:00','2026-02-29')]}),/existing calendar/);
 assert.throws(()=>timetable({events:[event('No','A','23:00','01:00')]}),/same date/);
 assert.equal(timetable({events:[event('Valid','A','23:00','24:00','2028-02-29')]}).events,1);
 assert.throws(()=>timetable({events:[event('No','A','09:00','10:00')],routes:[{from:'A',to:'B',minutes:8},{from:'A',to:'B',minutes:7}]}),/cannot repeat/);
});
test('large overlap reports exact pair count while sample is bounded',()=>{
 const r=timetable({events:Array.from({length:100},(_,i)=>event('Item '+i,'A','09:00','10:00'))});
 assert.equal(r.overlapPairs,4950);assert.equal(r.overlaps.length,1000);assert.equal(r.overlapsTruncated,true);
});
test('stripe chart partial repeats, same label aggregation, CSV bytes and formula hardening',async()=>{
 const r=stripeChart(JSON.parse(stripes.example));
 assert.deepEqual(r.totals,[{color:'A',rows:4},{color:'B',rows:5},{color:'C',rows:1}]);
 assert.deepEqual(r.segments.at(-1),{fromRow:9,toRow:10,color:'B',rows:2,repeat:2});
 const r2=stripeChart({totalRows:2,repeat:[{color:'=TEST("x")',rows:1},{color:'=TEST("x")',rows:1}]});
 assert.equal(r2.totals[0].rows,2);assert.ok(stripeCsv(r2).includes(`"'=TEST(""x"")"`));
 assert.throws(()=>stripeChart({totalRows:5001,repeat:[{color:'A',rows:1}]}),/Total rows/);
 const x=stripes.run(stripes.example);assert.equal(x.name,'yarn-stripe-rows.csv');assert.equal(x.blob.type,'text/csv;charset=utf-8');
 assert.deepEqual([...new Uint8Array(await x.blob.arrayBuffer()).slice(0,3)],[0xef,0xbb,0xbf]);
});
test('word fit respects multiplicity, blanks, case, duplicate and invalid lines',()=>{
 const r=wordFit('ab?', 'CAB\nBBAA\nAB\nba\nCab\nété\nACD\nABA');
 assert.deepEqual(r.matches,[{word:'ABA',blanksAs:['A']},{word:'CAB',blanksAs:['C']},{word:'AB',blanksAs:[]},{word:'BA',blanksAs:[]}]);assert.equal(r.invalidLines,1);assert.equal(r.duplicateLines,1);
 assert.throws(()=>wordFit('🇦🇧','AB'),/A–Z/);
 assert.throws(()=>wordFit('A','a\n'.repeat(10000)),/dictionary lines/);
 const dic=Array.from({length:600},(_,i)=>String.fromCharCode(65+i/26)+String.fromCharCode(65+i%26)).join('\n');
 const cap=wordFit('??',dic);assert.equal(cap.matchCount,600);assert.equal(cap.matches.length,500);
});
test('catalog examples return consumable values',()=>{
 assert.equal(JSON.parse(time.run(time.example)).transferDeficits[0].deficitMinutes,4);
 assert.equal(JSON.parse(tiles.run(tiles.example,tiles.example2)).matchCount,3);
});
