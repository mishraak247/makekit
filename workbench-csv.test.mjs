import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCsv,rescueCsv,validateCsvRecipe} from './workbench-csv.mjs';
const named=(bytes,name)=>{const f=new Blob([bytes]);Object.defineProperty(f,'name',{value:name});return f;};
test('RFC-style fields: quotes/commas, escaped quotes, quoted CRLF, endings and previews', async()=>{
 const original='ID,Note,Date\r\n0001,"He said ""hello"", hi\r\nthere",2026-01-02\r\n0002,,\r\n';
 const x=await inspectCsv(named(original,'report 2026.csv'));
 assert.equal(x.delimiter,',');
 assert.deepEqual(x.headers,['ID','Note','Date']);
 assert.deepEqual(x.preview,[['0001','He said "hello", hi\r\nthere','2026-01-02'],['0002','','']]);
 const y=rescueCsv(x);
 assert.equal(y.csv,original);
 assert.equal(y.fileName,'report 2026-clean.csv');
 assert.deepEqual(y.report,{inputRows:2,outputRows:2,trimmedCells:0,duplicateRows:0,normalizedCells:0,skippedNormalizations:0,escapedCells:0});
 assert.ok(Object.isFrozen(x.rows[0]));
});
test('detects tab, semicolon, pipe, UTF-8 BOM and UTF-16 BOM',async()=>{
 const data=await inspectCsv('﻿First\t"Last, name"\tActive\nAda\tLovelace\tYes');
 assert.equal(data.delimiter,'\t');
 assert.deepEqual(data.rows[0],['Ada','Lovelace','Yes']);
 assert.equal((await inspectCsv('a;b;c\n"one|two";27;true')).delimiter,';');
 assert.equal((await inspectCsv('a|b\nx|y')).delimiter,'|');
 const chars='City\tYear\nदिल्ली\t2026';
 const buffer=new Uint8Array(2+2*chars.length);buffer.set([255,254]);
 for(let i=0;i<chars.length;i++){buffer[2+2*i]=chars.charCodeAt(i)&255;buffer[3+2*i]=chars.charCodeAt(i)>>8}
 const utf16=await inspectCsv(named(buffer,'cities.tsv'));
 assert.deepEqual(utf16.rows[0],['दिल्ली','2026']);
 assert.equal(utf16.sourceName,'cities.tsv');
});
test('rejects ragged rows, malformed quotes, trailing text, and binary encoding',async()=>{
 await assert.rejects(inspectCsv('a,b\n1,2,3'),/Record 2 has 3 columns; expected 2/);
 await assert.rejects(inspectCsv('a,b\n"x,y'),/Unclosed quoted field/);
 await assert.rejects(inspectCsv('a,b\n1,"x"z'),/Unexpected character after a closing quote/);
 await assert.rejects(inspectCsv('a,b\n1,a"b'),/Unexpected quote/);
 await assert.rejects(inspectCsv(named(Uint8Array.of(255,20,3),'binary.csv')),/not valid UTF-8/);
 await assert.rejects(inspectCsv('c\u0000,d\n1,2'),/null characters/);
});
test('dedup follows trim/normalization and preserves unselected ID precision', async()=>{
 const x=await inspectCsv('id,Price,Date,Paid,Name\n00002,001.20,2024/2/29,YES, Ada \n00002,1.2,2024-02-29,true,Ada\n00999,9999999999999999999,2025-02-29,unknown,BOB');
 const a=rescueCsv(x,{trim:true,dedup:true,normalize:{Price:'number',Date:'date',Paid:'boolean',Name:'lowercase'}});
 assert.deepEqual(a.rows,[['00002','1.2','2024-02-29','true','ada'],['00999','9999999999999999999','2025-02-29','unknown','bob']]);
 assert.equal(a.report.trimmedCells,1);
 assert.equal(a.report.duplicateRows,1);
 assert.equal(a.report.normalizedCells,6);
 assert.equal(a.report.skippedNormalizations,2);
 assert.equal(a.report.outputRows,2);
 assert.deepEqual((await inspectCsv(a.csv)).rows,a.rows);
});
test('neutralizes obvious formula strings and unicode variants by default but preserves inert numbers',async()=>{
 const x=await inspectCsv('=x,data\n0005,+SUM(A1)\n-5, @test\n+DDE,"\r=hidden"\n＝X,-2.50e+3\n" \tText",safe');
 const a=rescueCsv(x);
 assert.deepEqual(a.headers,["'=x",'data']);
 assert.deepEqual(a.rows,[['0005',"'+SUM(A1)"],['-5',"' @test"],["'+DDE","'\r=hidden"],["'＝X",'-2.50e+3'],["' \tText",'safe']]);
 assert.equal(a.report.escapedCells,7);
 const b=rescueCsv(x,{escapeFormulas:false});
 assert.deepEqual(b.rows,x.rows);
 assert.equal(b.report.escapedCells,0);
});
test('explicit input guards, duplicate headers and protected normalization maps',async()=>{
 const x=await inspectCsv('Name,Name,,__proto__\nx,y,z,OK');
 assert.equal(x.warnings.length,2);
 assert.throws(()=>rescueCsv(x,{normalize:{Name:'lowercase'}}),/unique existing column/);
 assert.throws(()=>rescueCsv(x,{normalize:{Missing:'lowercase'}}),/unique existing column/);
 assert.deepEqual(rescueCsv(x,{normalize:JSON.parse('{"__proto__":"lowercase"}')}).rows,[['x','y','z','ok']]);
 assert.equal(({}).polluted,undefined);
 assert.throws(()=>validateCsvRecipe({trim:'true'}),/true or false/);
 assert.throws(()=>validateCsvRecipe({normalize:{x:'unsafe'}}),/Invalid/);
 assert.throws(()=>validateCsvRecipe({irrelevant:true}),/Unknown/);
 assert.throws(()=>rescueCsv({...x}),/Inspect/);
 await assert.rejects(inspectCsv('a'.repeat(4*1024*1024+1)),/4 MB/);
 await assert.rejects(inspectCsv('a\n'+'1\n'.repeat(30001)),/30,000/);
 await assert.rejects(inspectCsv(Array.from({length:251},(_,i)=>'col'+i).join(',')),/250 columns/);
});
test('empty inputs and header-only files',async()=>{
 await assert.rejects(inspectCsv(''),/empty/);
 await assert.rejects(inspectCsv(','),/column heading/);
 const x=await inspectCsv('one,two\r\n');
 assert.equal(x.totalRows,0);
 assert.equal(rescueCsv(x).csv,'one,two\r\n');
});
