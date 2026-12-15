import {PDFDocument,PDFName,PDFDict,PDFArray,PDFRawStream} from 'pdf-lib';
import {zipSync,strToU8} from 'fflate';

const limits={input:60_000_000,page:400,links:16000,images:120,output:64_000_000};
function fail(message){throw new Error(message);}
const name=t=>PDFName.of(t);
function directJPEG(ctx,dict){
 let filter=ctx.lookup(dict.get(name('Filter')));
 if(filter instanceof PDFArray&&filter.size()===1)filter=filter.lookup(0);
 return filter instanceof PDFName&&filter.asString()==='/DCTDecode';
}
function jpegInfo(v){
 if(v.length<24||v[0]!==255||v[1]!==216||v.at(-2)!==255||v.at(-1)!==217)return null;
 let dimensions,scan=false,p=2;
 while(p<v.length){
  if(v[p++]!==255)return null;
  while(v[p]===255)p++;
  const m=v[p++];
  if(m===217)return scan&&p===v.length?dimensions:null;
  if(m===216||m===0||m>=208&&m<=215||p+2>v.length)return null;
  if(m===1)continue;
  const length=(v[p]<<8)+v[p+1];if(length<2||p+length>v.length)return null;
  if(m>=192&&m<=207&&![196,200,204].includes(m)){
   if(dimensions||length<11||length!==8+3*v[p+7])return null;
   dimensions={height:(v[p+3]<<8)+v[p+4],width:(v[p+5]<<8)+v[p+6]};
   if(!dimensions.width||!dimensions.height)return null;
  }
  p+=length;
  if(m===218){
   if(!dimensions||length<8)return null;
   scan=true;
   while(p<v.length){
    if(v[p]!==255){p++;continue;}
    let q=p+1;while(v[q]===255)q++;
    if(v[q]===0||v[q]>=208&&v[q]<=215){p=q+1;continue;}
    break;
   }
  }
 }
 return null;
}
export async function extractOriginalJpegs(file){
 if(!file||!file.size||file.size>limits.input)fail('Choose a PDF file up to 60 MB.');
 const buffer=await file.arrayBuffer(),u=new Uint8Array(buffer);
 if(!new TextDecoder().decode(u.subarray(0,1024)).includes('%PDF-'))fail('This file does not have a PDF header.');
 let pdf;
 try{pdf=await PDFDocument.load(buffer,{updateMetadata:false,throwOnInvalidObject:true});}
 catch{fail('This PDF could not be opened. Encrypted or damaged PDFs are not supported.');}
 const pages=pdf.getPages(),ctx=pdf.context;
 if(pages.length>limits.page)fail('Choose a PDF with at most 400 pages, or split it first.');
 const collected=new Map(),excluded=new Map();let links=0,total=0;
 const lookup=(object)=>ctx.lookup(object);
 for(const [pageIndex,page] of pages.entries()){
  const stack=[page.node.Resources()],seen=new Set();
  while(stack.length){
   const dictionary=stack.pop();
   if(!(dictionary instanceof PDFDict)||seen.has(dictionary))continue;
   seen.add(dictionary);
   const xobjects=lookup(dictionary.get(name('XObject')));
   if(!(xobjects instanceof PDFDict))continue;
   for(const [,ref] of xobjects.entries()){
    if(++links>limits.links)fail('The PDF refers to too many resources. Split it into smaller sections first.');
    const stream=lookup(ref);
    if(!(stream instanceof PDFRawStream))continue;
    const subtype=lookup(stream.dict.get(name('Subtype')));
    if(!(subtype instanceof PDFName))continue;
    if(subtype.asString()==='/Form'){stack.push(lookup(stream.dict.get(name('Resources'))));continue;}
    if(subtype.asString()!=='/Image')continue;
    if(collected.has(stream)){collected.get(stream).pages.add(pageIndex+1);continue;}
    if(excluded.has(stream))continue;
    if(!directJPEG(ctx,stream.dict)){excluded.set(stream,'not directly JPEG encoded');continue;}
    const bytes=stream.getContents();
    if(total+bytes.length>limits.output)fail('The original JPEGs would exceed the 64 MB output limit. Split the PDF first.');
    const dimensions=jpegInfo(bytes);
    if(!dimensions){excluded.set(stream,'JPEG marker structure not recognized');continue;}
    if(collected.size>=limits.images)fail('More than 120 JPEGs were found. Split the PDF first.');
    total+=bytes.length;
    collected.set(stream,{bytes,...dimensions,pages:new Set([pageIndex+1])});
   }
  }
 }
 if(!collected.size)fail('No supported original JPEGs were found. Only directly JPEG-encoded image resources are extracted; rendered pages, inline images, and other image formats are not included.');
 const entries={};
 const images=[...collected.values()].map(({bytes,width,height,pages},i)=>{
  const filename='image-'+String(i+1).padStart(3,'0')+'.jpg';entries[filename]=bytes;
  return {filename,bytes:bytes.length,width,height,resourcePages:[...pages]};
 });
 const report={images,excludedImageResources:excluded.size,scope:'Resources declared by pages and nested Form XObjects, not proof of on-page visibility. Inline images, annotations, masks, non-JPEG streams, and filter-wrapped JPEGs are not traversed or converted. Output is the stored JPEG byte stream; PDF-specific cropping, masks and color transforms are not applied.'};
 entries['report.json']=strToU8(JSON.stringify(report,null,2)+'\n');
 return {blob:new Blob([zipSync(entries,{level:0})],{type:'application/zip'}),name:'pdf-original-jpegs.zip',message:images.length+' original JPEG'+(images.length===1?'':'s')+' saved without re-encoding. Includes a report of the resource pages and extraction limits.',report};
}
export const originalJpegTools=[{
 id:'pdf-original-jpegs',name:'Extract original JPEG images from a PDF',group:'PDFs',sub:'Extract & convert',file:true,accept:'.pdf,application/pdf',example:'',
 aliases:'embedded photo jpg jpeg DCTDecode original image PDF export',
 hint:'Saves original JPEG bytes from PDF image resources. This does not render pages or recreate cropping, masks, or colors applied by the PDF.',
 run(files){if(!files||files.length!==1)fail('Choose one PDF.');return extractOriginalJpegs(files[0]);}
}];
