import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationCodes as validate} from './lane-reference4.mjs';
test('keeps leading zeros and checks different formats separately',()=>{
 assert.deepEqual(validate('ISSN 0317-8471\nISMN 979-0-2600-0043-8'),[
 {line:1,type:'ISSN',valid:true,normalized:'0317-8471'},{line:2,type:'ISMN',valid:true,normalized:'9790260000438'}]);
});
test('verifies X and rejects mismatched identifiers and unrelated ISBN13',()=>{
 assert.equal(validate('2434-561x')[0].valid,true);
 assert.equal(validate('ISSN 0317-847X')[0].error,'Checksum mismatch.');
 assert.equal(validate('979-1-2600-0043-8')[0].valid,false);
 assert.equal(validate('ISSN 9790260000438')[0].valid,false);
});
test('reports original lines and refuses oversized input',()=>{
 assert.equal(validate('bad\n\n03178471')[1].line,3);
 assert.throws(()=>validate('00000000\n'.repeat(251)),/250/);
});
