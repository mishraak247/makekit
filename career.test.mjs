import assert from 'node:assert/strict';
import {careerTools} from './career.mjs';
for(const t of careerTools){const out=await t.run(t.example,t.example2||'');assert(out instanceof Object ? out.blob.size>0 : out.length>0,t.name);}
const run=(id,x,y)=>careerTools.find(t=>t.id==='career-'+id).run(typeof x==='string'?x:JSON.stringify(x),y);
assert.equal(careerTools.length,34);
assert.deepEqual(JSON.parse(run('job-overlap','SQL Python SQL','SQL')).notFound,['python']);
assert.equal(JSON.parse(run('decision-window',{asOf:'2026-12-20',offers:[{name:'A',deadline:'2026-12-20'}]}))[0].status,'due today');
assert.equal(JSON.parse(run('remote-hours',{yourStartUtc:'22:00',yourEndUtc:'03:00',teamStartUtc:'01:00',teamEndUtc:'08:00'})).overlapMinutes,120);
assert.throws(()=>run('offer-calendar',{noticeDate:'2026-02-30',calendarDays:30}));
assert.match(await run('application-backup-csv',{version:1,roles:[{company:'=1+2'}]}).blob.text(),/"'=1\+2"/);
console.log('PASS: 34 Job Search examples and known-answer assertions');
