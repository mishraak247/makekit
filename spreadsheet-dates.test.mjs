import assert from 'node:assert/strict';
import test from 'node:test';
import {convertExcelSerialDates,excelSerialDate} from './spreadsheet-dates.mjs';

test('Excel 1900 discontinuity is visible and fractional time is preserved',()=>{
 assert.equal(excelSerialDate(59,'1900').date,'1900-02-28');
 assert.match(excelSerialDate(60,'1900').warning,/Fictitious 1900-02-29/);
 assert.equal(excelSerialDate('60.25','1900').time,'06:00:00.000');
 assert.deepEqual(excelSerialDate('61.5','1900'),{date:'1900-03-01',time:'12:00:00.000',warning:''});
});
test('1904 origin and fractional milliseconds are timezone-independent',()=>{
 assert.deepEqual(excelSerialDate(0,'1904'),{date:'1904-01-01',time:'00:00:00.000',warning:''});
 assert.equal(excelSerialDate('1.125','1904').time,'03:00:00.000');
 assert.equal(excelSerialDate('0.99999999999','1904').date,'1904-01-01');
});
test('batch errors identify invalid input, not a fabricated date',()=>{
 assert.match(convertExcelSerialDates('1900\n59,60;61.5'),/61\.5\t1900-03-01\t12:00/);
 assert.throws(()=>convertExcelSerialDates('1904\n1,-1'),/Value 2/);
 assert.throws(()=>convertExcelSerialDates('1980\n1'),/1900 or 1904/);
 assert.throws(()=>excelSerialDate(2999999,'1904'),/outside/);
 assert.throws(()=>convertExcelSerialDates('1900'),/one or more/);
});
