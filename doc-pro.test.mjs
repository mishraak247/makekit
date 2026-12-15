import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import * as PDFLib from 'pdf-lib';
import {docProTools} from './doc-pro.mjs';
import {zipSync, unzipSync, strFromU8, strToU8} from 'fflate';
globalThis.PDFLib=PDFLib;
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const make=(s,n,t='text/plain')=>new File([s],n,{type:t});
const pkg=(o,n)=>make(zipSync(Object.fromEntries(Object.entries(o).map(([k,v])=>[k,strToU8(v)]))),n,'application/zip');
const d=await PDFLib.PDFDocument.create(),f=await d.embedFont(PDFLib.StandardFonts.Helvetica);
for(let i=0;i<4;i++){const p=d.addPage([300,410]);p.drawText('Page '+i,{x:40,y:55,font:f});}
const field=d.getForm().createTextField('Name');field.setText('AK');field.addToPage(d.getPage(0),{x:40,y:30,width:100,height:25});d.setTitle('Test document');
const ctx=d.context, link=ctx.register(ctx.obj({Type:PDFLib.PDFName.of('Annot'),Subtype:PDFLib.PDFName.of('Link'),Rect:[40,40,80,80],A:{S:PDFLib.PDFName.of('URI'),URI:PDFLib.PDFString.of('https://example.org')}}));d.getPage(0).node.addAnnot(link);
await d.attach(strToU8('hello world'),'source.txt',{mimeType:'text/plain'});
const pdf=make(await d.save(),'example.pdf','application/pdf');
const word=pkg({
 'word/document.xml':'<w:document><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Overview</w:t></w:r><w:commentRangeStart w:id="9"/><w:r><w:t>Cited</w:t></w:r><w:commentRangeEnd w:id="9"/></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Data</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>&amp; more</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:ins w:author="Ed" w:id="1"><w:r><w:t>Change</w:t></w:r></w:ins></w:document>',
 'word/comments.xml':'<w:comments><w:comment w:id="9" w:author="Ada"><w:p><w:r><w:t>Check source</w:t></w:r></w:p></w:comment></w:comments>',
 'word/media/image1.png':'image-bytes',
 'docProps/core.xml':'<cp:coreProperties><dc:title>Example Word</dc:title><cp:lastModifiedBy>Writer</cp:lastModifiedBy></cp:coreProperties>'
},'example.docx');
const ppt=pkg({
 'ppt/presentation.xml':'<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst></p:presentation>',
 'ppt/_rels/presentation.xml.rels':'<Relationships><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
 'ppt/slides/slide2.xml':'<p:sld><a:p><a:r><a:t>Presentation title</a:t></a:r></a:p></p:sld>',
 'ppt/notesSlides/notesSlide1.xml':'<p:notes><p:sp><p:ph type="body"/><a:p><a:t>Talking point</a:t></a:p></p:sp></p:notes>'
},'example.pptx');
const xlsx=pkg({
 'xl/workbook.xml':'<workbook><sheets><sheet name="Data" r:id="rId1" state="hidden"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':'<worksheet><dimension ref="A1:C5"/><sheetData><row><c r="A1"><f>SUM(B1:C1)</f><v>7</v></c></row></sheetData></worksheet>'
},'example.xlsx');
const epub=pkg({'META-INF/container.xml':'<container><rootfiles><rootfile full-path="OEBPS/book.opf" /></rootfiles></container>','OEBPS/book.opf':'<package><metadata><dc:title>Book title</dc:title></metadata><manifest><item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>'},'example.epub');
const odt=pkg({'content.xml':'<office:document-content><text:h>Title</text:h><text:p>OpenDocument content</text:p></office:document-content>'},'example.odt');
const plain=make(Array.from({length:120},(_,i)=>'Line '+(i+1)).join('\n'),'notes.txt');
const plainCopy=make(await plain.text(),'copy.txt');
const all=new Map();
const find=id=>docProTools.find(t=>t.id==='pro-doc-'+id);
assert.equal(docProTools.length,47);assert.equal(new Set(docProTools.map(t=>t.id)).size,47);
for(const t of docProTools){
 try{
  const id=t.id.slice('pro-doc-'.length);
  const files=t.pdf?(t.multiple?[pdf,plain]:[pdf]):/^docx-|office-privacy/.test(id)?[word]:/^pptx-/.test(id)?[ppt]:/^xlsx-/.test(id)?[xlsx]:id==='epub-metadata'?[epub]:id==='odt-text'?[odt]:[plain,plainCopy];
  const out=t.file?await t.run(files,t.example):await t.run(t.example,t.example2);
  if(typeof out==='string'){assert.ok(out.length);all.set(id,out);continue;}
  assert.ok(out.blob instanceof Blob && out.blob.size>0 && out.name);
  if(out.name.endsWith('.pdf')){const v=await PDFLib.PDFDocument.load(await out.blob.arrayBuffer());assert.ok(v.getPageCount()>0);all.set(id,v);}
  else if(/\.(zip|docx)$/.test(out.name)){const v=unzipSync(new Uint8Array(await out.blob.arrayBuffer()));assert.ok(Object.keys(v).length>0);all.set(id,v);}
  else all.set(id,await out.blob.text());
 }catch(e){throw new Error(t.name+': '+e.message,{cause:e});}
}
assert.equal(all.get('trim-edges').getPage(0).getCropBox().width,264);
assert.equal(all.get('crop-reset').getPage(0).getCropBox().width,300);
assert.equal(all.get('print-marks').getPage(0).getTrimBox().width,264);
assert.equal(all.get('booklet').getPageCount(),2);
assert.equal(JSON.parse(all.get('links'))[0].url,'https://example.org');
assert.equal(JSON.parse(all.get('details')).title,'Test document');
assert.equal(JSON.parse(all.get('form-export')).Name,'AK');
assert.equal(strFromU8(all.get('extract-attached')['1-source.txt']),'hello world');
assert.match(all.get('docx-text'),/Cited/);
assert.equal(strFromU8(all.get('docx-tables')['table-1.csv']),'Data,& more');
assert.equal(JSON.parse(all.get('docx-comments'))[0].selected,'Cited');
assert.equal(JSON.parse(all.get('docx-changes'))[0].text,'Change');
assert.match(all.get('pptx-notes'),/Talking point/);
assert.match(all.get('pptx-text'),/Presentation title/);
assert.equal(JSON.parse(all.get('xlsx-sheets'))[0].usedRange,'A1:C5');
assert.match(all.get('xlsx-formula-inventory'),/SUM\(B1:C1\)/);
assert.ok(Object.hasOwn(all.get('markdown-docx'),'word/document.xml'));
assert.equal(JSON.parse(all.get('epub-metadata')).readingOrder[0].href,'chapter1.xhtml');
assert.equal(JSON.parse(all.get('dedupe-bib')).records.length,1);
assert.deepEqual(JSON.parse(all.get('citation-crossref')).missing,['unknown']);
assert.equal(JSON.parse(all.get('isbn-check'))[2].valid,false);
assert.equal(JSON.parse(all.get('screen-agreement')).cohensKappa,.5);
assert.match(all.get('heading-extractor'),/Details/);
assert.doesNotMatch(all.get('heading-extractor'),/Results/);
assert.match(all.get('lines-ranges'),/Line 110/);
assert.equal(JSON.parse(all.get('find-duplicate-files')).potentialReclaimBytes,plain.size);
const b=await find('add-bookmarks').run([pdf],find('add-bookmarks').example);
const outline=JSON.parse(await find('outline').run([make(await b.blob.arrayBuffer(),'bookmarks.pdf','application/pdf')],''));
assert.equal(outline[1].children[0].title,'Evidence');
assert.equal(outline[1].children[0].page,3);
await assert.rejects(find('trim-edges').run([pdf],'150,0,150,0'),/entire page/);
await assert.rejects(find('extract-attached').run([make(await all.get('remove-attached').save(),'clean.pdf','application/pdf')],''),/No supported/);
console.log('47 document productivity tools passed fixture/example checks.');
