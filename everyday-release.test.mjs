import {test} from 'node:test';
import assert from 'node:assert/strict';
import {everydayReleaseTools as t} from './everyday-release.mjs';
const cast=(name,s)=>new File([s],name), text=async(v)=>await (await v).blob.text(), arg=o=>JSON.stringify(o);
test('interactive examples and stock distinction',async()=>{
 const output=await text(t[0].run(arg({expected:[{sku:'=1',bin:'A',qty:7},{sku:'B',bin:'B',qty:2}],counted:[{sku:'B',bin:'B',qty:0},{sku:'C',bin:'A',qty:4}]})));
 assert.match(output,/"'=1","A","7","","","not counted"/);
 assert.match(output,/"B","B","2","0","-2","variance"/);
 assert.match(output,/"C","A","0","4","4","unexpected bin"/);
});
test('GTIN known forms and wrong checksum',()=>{
 assert.deepEqual(JSON.parse(t[1].run(t[1].example)).map(o=>o.valid),[true,true,true,false]);
});
test('return reminders retain dates, escape ICS, and fold UTF-8',async()=>{
 const output=await text(t[2].run(arg({leadDays:2,items:[{item:'É'.repeat(70)+', item;',deadline:'2027-01-01'}]})));
 assert.match(output,/DTSTART;VALUE=DATE:20261230/);assert.match(output,/DTEND;VALUE=DATE:20261231/);
 assert.ok(output.replace(/\r\n /g,'').includes('\\, item\\;'));
 for(const row of output.split('\r\n'))assert.ok(new TextEncoder().encode(row).length<=75);
});
test('agenda preserves all-day ends and folded titles but excludes invitation details',async()=>{
 const src='BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270102\r\nSUMMARY:Studio \\\, day\r\n continued\r\nDESCRIPTION:secret\r\nLOCATION:secret\r\nATTENDEE:mailto:secret\r\nRRULE:FREQ=YEARLY\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;TZID="America/New_York":20260308T090000\r\nSUMMARY:=External\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
 const output=await text(t[3].run([cast('in.ics',src)]));
 assert.match(output,/"2026-12-31","all-day","2027-01-02","all-day"/);
 assert.match(output,/"2026-03-08T09:00:00","America\/New_York","","","'=External"/);
 assert.match(output,/Recurrence or override not expanded/);assert.doesNotMatch(output,/secret/);
 await assert.rejects(t[3].run([cast('in.ics',src.replace('20261231','20260231'))]),/Invalid date/);
});
test('contact minimization and explicit field opt in',async()=>{
 const src='BEGIN:VCARD\nVERSION:4.0\nFN:Anika Test\n EMAIL continued\nitem1.TEL;TYPE=cell:tel:+123456789\nEMAIL:person@example.invalid\nNOTE:secret\nPHOTO:https://whatever.invalid\nADR:street\nEND:VCARD';
 const file=cast('in.vcf',src);
 const safe=await text(t[4].run([file],''));
 assert.match(safe,/"Name"\r\n"Anika TestEMAIL continued"/);
 assert.doesNotMatch(safe,/example.invalid|secret|street|whatever/);
 const withEmail=await text(t[4].run([file],arg({email:true})));
 assert.match(withEmail,/"Email"\r\n"person@example.invalid"/);assert.doesNotMatch(withEmail,/123456789|Anika/);
 await assert.rejects(t[4].run([cast('legacy.vcf',src.replace('4.0','2.1'))],''),/vCard 3.0 or 4.0/);
});
