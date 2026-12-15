import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from 'pdf-lib';
import {makeFillablePdf,fillablePdfTools} from './fillable-pdf.mjs';
const input=async doc=>new Blob([await doc.save()],{type:'application/pdf'});
const fixture=async()=>{const doc=await api.PDFDocument.create();doc.addPage([400,500]);return doc;};

test('adds editable required text and checkbox fields; content stays on original page',async()=>{
 const source=await fixture();
 source.getPage(0).drawText('Registration',{x:60,y:450});
 const original=await input(source);
 const r=await makeFillablePdf(api,[original],fillablePdfTools[0].example);
 const created=await api.PDFDocument.load(await r.blob.arrayBuffer());
 assert.equal(created.getPageCount(),1);assert.equal(created.getPage(0).getWidth(),400);
 const f=created.getForm();
 assert.equal(f.getTextField('full_name').isRequired(),true);
 f.getTextField('full_name').setText('Sample name');f.getCheckBox('confirmed').check();
 const again=await api.PDFDocument.load(await created.save());
 assert.equal(again.getForm().getTextField('full_name').getText(),'Sample name');
 assert.equal(again.getForm().getCheckBox('confirmed').isChecked(),true);
});
test('rejects malformed or off-page geometry and existing field names',async()=>{
 const source=await fixture(),original=await input(source);
 const ex=JSON.parse(fillablePdfTools[0].example);
 await assert.rejects(makeFillablePdf(api,[original],'{bad'),/JSON/);
 await assert.rejects(makeFillablePdf(api,[original],JSON.stringify([{...ex[0],page:2}])),/does not exist/);
 await assert.rejects(makeFillablePdf(api,[original],JSON.stringify([{...ex[0],left:390}])),/must fit/);
 const first=await makeFillablePdf(api,[original],fillablePdfTools[0].example);
 await assert.rejects(makeFillablePdf(api,[first.blob],fillablePdfTools[0].example),/already exists/);
});
test('rejects cropped and rotated targets without producing an output file',async()=>{
 const rotated=await fixture();rotated.getPage(0).setRotation(api.degrees(90));
 const cropped=await fixture();cropped.getPage(0).setCropBox(10,10,390,490);
 for(const doc of [rotated,cropped])await assert.rejects(makeFillablePdf(api,[await input(doc)],fillablePdfTools[0].example),/rotated or cropped/);
});
