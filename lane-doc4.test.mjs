import {test} from 'node:test';import assert from 'node:assert/strict';
import {reviewMbox} from './lane-doc4.mjs';
const envelope='From generated@example.test Mon Jan  1 01:02:03 2024\n';
const mail=(h,b='')=>envelope+h+'\n\n'+b+'\n';
const run=s=>reviewMbox(new TextEncoder().encode(s));
test('groups exact IDs, counts escaped body lines as body, not headers',()=>{
 const report=run(mail('Message-ID: <one@example.test>','>From generated@example.test Mon Jan  1 01:02:03 2024\nMessage-ID: <fake@example.test>')+mail('MESSAGE-ID:\n\t<one@example.test>')+mail('Subject: missing')+mail('Message-ID: <One@example.test>'));
 assert.equal(report.messageCount,4);assert.equal(report.missingMessageId,1);
 assert.deepEqual(report.duplicates,[{messageId:'<one@example.test>',messageNumbers:[1,2]}]);
});
test('ignores repeated and malformed IDs; does not expose other headers/body',()=>{
 const report=run(mail('Subject: private\nMessage-ID: bad','PRIVATE')+mail('Message-ID: <one@example.test>\nMessage-ID: <two@example.test>'));
 assert.equal(report.unsupportedMessageId,2);assert.equal(report.duplicateGroups,0);
 assert.doesNotMatch(JSON.stringify(report),/Subject|PRIVATE|one@example|two@example/);
});
test('rejects malformed envelopes and header block with only one LF',()=>{
 assert.throws(()=>run(mail('Message-ID: <one@example.test>','From home')),/ambiguous/);
 assert.throws(()=>run(envelope+'Subject: lone\n'),/header block/);
 assert.throws(()=>run('Subject: no envelope\n\n'),/envelope/);
});
test('CRLF, capped allocation, and binary rejected',()=>{
 assert.equal(run(mail('Message-ID: <one@example.test>').replace(/\n/g,'\r\n')).messageCount,1);
 assert.throws(()=>reviewMbox(new Uint8Array(2*1024*1024+1)),/2 MB/);
 assert.throws(()=>run(mail('Subject: binary','\0')),/binary/);
});
