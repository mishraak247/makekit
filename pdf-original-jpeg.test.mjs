import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PDFDocument,PDFName} from 'pdf-lib';
import {unzipSync,strFromU8} from 'fflate';
import {originalJpegTools} from './pdf-original-jpeg.mjs';

const run=file=>originalJpegTools[0].run([file]);
const jpg=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wgARCAAMABADAREAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAAAAYH/8QAFwEBAQEBAAAAAAAAAAAAAAAAAAcECP/aAAwDAQACEAMQAAABybfaxMdFwUf/xAAXEAEAAwAAAAAAAAAAAAAAAAAAAhMU/9oACAEBAAEFAtLSsksk/8QAGREAAQUAAAAAAAAAAAAAAAAAAAMVFlFh/9oACAEDAQE/AZTpKdHBexwXs//EABkRAAEFAAAAAAAAAAAAAAAAAAAEFRZRYv/aAAgBAgEBPwGIZIhkbU9Dano//8QAFRABAQAAAAAAAAAAAAAAAAAAADH/2gAIAQEABj8Cqqr/xAAUEAEAAAAAAAAAAAAAAAAAAAAg/9oACAEBAAE/IRSX/9oADAMBAAIAAwAAABAC3//EABcRAAMBAAAAAAAAAAAAAAAAAAAR8BD/2gAIAQMBAT8Qlkvf/wD/xAAUEQEAAAAAAAAAAAAAAAAAAAAg/9oACAECAQE/EAH/AP/EABcQAAMBAAAAAAAAAAAAAAAAAABxkRD/2gAIAQEAAT8QVRV0D//Z','base64');
test('catalog action preserves actual progressive JPEG bytes and deduplicates shared XObjects',async()=>{
 const pdf=await PDFDocument.create(),img=await pdf.embedJpg(Uint8Array.from(jpg));
 for(const page of [pdf.addPage(),pdf.addPage()])page.drawImage(img);
 const form=pdf.context.stream('',{Type:'XObject',Subtype:'Form',BBox:[0,0,100,100],Resources:{XObject:{NestedImage:img.ref}}});
 const p=pdf.addPage(),ref=pdf.context.register(form);p.node.Resources().set(PDFName.of('XObject'),pdf.context.obj({Form:ref}));
 const out=await run(new Blob([await pdf.save()]));
 const archive=unzipSync(new Uint8Array(await out.blob.arrayBuffer()));
 assert.deepEqual(Buffer.from(archive['image-001.jpg']),jpg);
 const r=JSON.parse(strFromU8(archive['report.json']));
 assert.deepEqual(r.images,[{filename:'image-001.jpg',width:16,height:12,bytes:jpg.length,resourcePages:[1,2,3]}]);
});
test('rejects invalid DCT, non-JPEG image streams, file size and empty catalog selection',async()=>{
 const pdf=await PDFDocument.create(),p=pdf.addPage(),bad=pdf.context.stream('not JPEG',{Type:'XObject',Subtype:'Image',Width:16,Height:12,Filter:'DCTDecode'});
 const wrap=pdf.context.stream(jpg,{Type:'XObject',Subtype:'Image',Width:16,Height:12,Filter:['FlateDecode','DCTDecode']});
 p.node.Resources().set(PDFName.of('XObject'),pdf.context.obj({Bad:pdf.context.register(bad),Wrap:pdf.context.register(wrap)}));
 await assert.rejects(run(new Blob([await pdf.save()])),/No supported original JPEGs/);
 await assert.rejects(run(new Blob(['not a PDF'])),/PDF header/);
 await assert.rejects(run({size:60000001}),/60 MB/);
 assert.throws(()=>originalJpegTools[0].run([]),/Choose one PDF/);
});
