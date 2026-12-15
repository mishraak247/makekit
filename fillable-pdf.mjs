const limit=25*1024*1024;
const example=JSON.stringify([{page:1,type:'text',name:'full_name',left:60,top:90,width:210,height:25,required:true},{page:1,type:'checkbox',name:'confirmed',left:60,top:130,width:20,height:20}],null,2);

function parseFields(text){
 if(String(text).length>12000)throw Error('Keep the field instructions under 12,000 characters.');
 let fields;try{fields=JSON.parse(text)}catch{throw Error('Use a JSON list, or select the example.');}
 if(!Array.isArray(fields)||fields.length<1||fields.length>30)throw Error('Add between 1 and 30 fields.');
 const names=new Set();
 for(const [i,f] of fields.entries()){
  if(!f||!['text','checkbox'].includes(f.type)||typeof f.name!=='string'||!/^[-\w]{1,60}$/.test(f.name)||names.has(f.name)
    ||!Number.isInteger(f.page)||f.page<1||![f.left,f.top,f.width,f.height].every(Number.isFinite)
    ||f.left<1||f.top<1||f.width<16||f.height<16||('required'in f&&typeof f.required!=='boolean'))
   throw Error('Field '+(i+1)+': use a unique name, a valid page, and a text or checkbox rectangle at least 16 points wide and high.');
  names.add(f.name);
 }
 return fields;
}

export async function makeFillablePdf(api,files,params){
 if(files.length!==1||!files[0]?.size||files[0].size>limit)throw Error('Choose one PDF up to 25 MiB.');
 const fields=parseFields(params);
 const pdf=await api.PDFDocument.load(await files[0].arrayBuffer(),{updateMetadata:false});
 if(pdf.getPageCount()>200)throw Error('Choose a PDF with no more than 200 pages.');
 const form=pdf.getForm();
 if(form.hasXFA()||form.getFields().some(field=>field instanceof api.PDFSignature))throw Error('This tool does not modify signed, signature-enabled, or XFA forms.');
 for(const f of fields){
  const page=pdf.getPages()[f.page-1];
  if(!page)throw Error('Page '+f.page+' does not exist.');
  const m=page.getMediaBox(),c=page.getCropBox();
  if(page.getRotation().angle%360||m.x||m.y||c.x||c.y||m.width!==c.width||m.height!==c.height)
   throw Error('Page '+f.page+' is rotated or cropped. Normalize the page before adding fields.');
  if(f.left+f.width>=m.width||f.top+f.height>=m.height)throw Error('Field '+f.name+' must fit on page '+f.page+'.');
  if(form.getFieldMaybe(f.name))throw Error('A field named '+f.name+' already exists.');
 }
 for(const f of fields){
  const page=pdf.getPages()[f.page-1];
  const field=f.type==='text'?form.createTextField(f.name):form.createCheckBox(f.name);
  field.addToPage(page,{x:f.left,y:page.getHeight()-f.top-f.height,width:f.width,height:f.height,borderWidth:1});
  if(f.required)field.enableRequired();
 }
 const bytes=await pdf.save();
 return {name:'fillable-form.pdf',blob:new Blob([bytes],{type:'application/pdf'}),message:fields.length+' form fields added. Save a copy and test it in your PDF viewer.'};
}

export const fillablePdfTools=[{
 id:'make-pdf-fillable',name:'Make a PDF fillable',group:'PDFs',sub:'Forms',file:true,pdf:true,offlineExport:false,accept:'application/pdf,.pdf',
 param:'Field list (JSON; positions in points from the top-left)',example,
 hint:'Add text fields and checkboxes to an unrotated, uncropped PDF. Use the example to get started. The original stays unchanged. Not for signed or XFA files.',
 run:(files,params)=>{if(!globalThis.PDFLib)throw Error('PDF library not loaded.');return makeFillablePdf(globalThis.PDFLib,files,params)}
}];
