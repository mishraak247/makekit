import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewEmlAlternatives,urgentEmlTools} from './urgent-eml3.mjs';
import {emlSample} from './urgent-eml3.fixtures.mjs';
const run=s=>reviewEmlAlternatives(new TextEncoder().encode(s));
test('decodes independent alternatives while leaving HTML as inert string and skipping attachment',()=>{
 const x=run(emlSample);
 assert.equal(x.partCount,3);
 assert.equal(x.parts[0].preview,'café\n--mk:bound-NOT-A-DELIMITER\nSoftBreak.');
 assert.match(x.parts[1].preview,/<script>alert\(2\)/);
 assert.equal(x.parts[2].status,'skipped');
 assert.ok(!JSON.stringify(x).includes('SHOULD NOT APPEAR'));
});
test('single body, default body, truncation and UTF-16 charset',()=>{
 assert.equal(run('Content-Type: text/plain\n\nHi').parts[0].preview,'Hi');
 assert.equal(run('\nHi').parts[0].preview,'Hi');
 assert.equal(run('\n'+'a'.repeat(30001)).parts[0].truncated,true);
 assert.equal(run('Content-Type: text/plain; charset=utf-16le\nContent-Transfer-Encoding: base64\n\nSABpAA==').parts[0].preview,'Hi');
});
test('malformed and unsupported inputs are rejected or isolated',()=>{
 assert.throws(()=>run(emlSample.replace('--mk:bound--','not-a-boundary')),/complete multipart/);
 assert.throws(()=>run('Content-Type: multipart/mixed; boundary=x\n\nbody'),/Only top-level/);
 assert.throws(()=>run('Content-Type: text/plain\nContent-Type: text/html\n\nbody'),/Duplicate/);
 assert.throws(()=>run(''.padEnd(2_000_001)),/2 MB/);
 assert.equal(run('Content-Transfer-Encoding: base64\n\nHT*=!').parts[0].status,'undecodable');
 assert.equal(run('Content-Transfer-Encoding: quoted-printable\n\nfoo=zz').parts[0].status,'undecodable');
});
test('uses production file handler shape',async()=>{
 const tool=urgentEmlTools[0];
 assert.equal(tool.id,'eml-alternative-reviewer');assert.equal(tool.file,true);
 assert.equal(JSON.parse(await tool.run([new Blob([emlSample])])).partCount,3);
 assert.rejects(tool.run([]),/Choose one EML file/);
});
