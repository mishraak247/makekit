import {unzipSync,zipSync,strFromU8,strToU8,unzlibSync} from 'fflate';
export const docProTools=[];
const e=m=>{throw new Error(m)}, j=x=>JSON.stringify(x,null,2);
const add=(id,name,sub,example,run,opts={})=>docProTools.push({id:'pro-doc-'+id,name,group:'Document & research lab',sub,example,run,hint:'Processes locally in your browser.',...opts});
const bin=(data,name,type)=>({blob:new Blob([data],{type}),name,message:name+' is ready to save.'});
const txt=(data,name)=>bin(data,name,'text/plain;charset=utf-8');
const zip=(data,name)=>bin(zipSync(data,{level:0}),name,'application/zip');
const pdfFile=(param,more={})=>({pdf:true,file:true,accept:'.pdf,application/pdf',...(param?{param}:{}),...more});
const pair=(example2,labelB)=>({paired:true,example2,labelB});
const str=(s,max=250000)=>{if(typeof s!=='string'||s.length>max)e('Input is too large.');return s;};
const tlines=s=>str(s).replace(/\r\n?/g,'\n').split('\n');
const json=s=>JSON.parse(str(s));
const clean=(s,max=80)=>String(s||'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^\.+/,'').slice(0,max)||'document';
const number=(x,min,max)=>{const n=Number(x);if(String(x).trim()===''||!Number.isFinite(n)||n<min||n>max)e('Enter a number from '+min+' to '+max+'.');return n;};
const integer=(x,min,max)=>{const n=number(x,min,max);if(!Number.isInteger(n))e('Use a whole number.');return n;};
const fileBytes=async(f,max=25e6)=>{if(!f||!f.size||f.size>max)e('Choose a non-empty file smaller than '+max/1e6+' MB.');return new Uint8Array(await f.arrayBuffer());};
const pdf=async f=>{
 const lib=globalThis.PDFLib;if(!lib)e('PDF library was not loaded.');
 const d=await lib.PDFDocument.load(await fileBytes(f),{updateMetadata:false});
 if(d.getPageCount()<1||d.getPageCount()>300)e('Choose a PDF with 1–300 pages.');
 return [lib,d];
};
const save=async(d,name)=>bin(await d.save(),name+'.pdf','application/pdf');
const ascii=(s,max=100)=>{s=s.trim();if(!s||s.length>max||/[^\x20-\x7e]/.test(s))e('Use 1–'+max+' plain Latin characters.');return s;};
const choose=(s,len)=>{if(!s.trim())return Array.from({length:len},(_,i)=>i);const result=new Set();
 for(const token of s.trim().split(/\s*,\s*/)){const m=/^(\d+)(?:-(\d+))?$/.exec(token);if(!m)e('Use comma-separated page numbers or ranges.');const a=integer(m[1],1,len),b=integer(m[2]||a,a,len);for(let i=a;i<=b;i++)result.add(i-1);}return [...result];};
const pdfOp=(id,name,sub,example,param,run,more)=>add(id,name,sub,example,async(fs,s)=>run(...await pdf(fs[0]),s||'',fs),pdfFile(param,more));
pdfOp('trim-edges','Trim PDF page margins','PDF production','18,18,18,18','Left, top, right, bottom in PDF points',(_l,d,s)=>{
 const [l,t,r,b,...extra]=s.split(',').map(x=>number(x,0,2000));if(b===undefined||extra.length)e('Enter exactly four margin values.');
 for(const p of d.getPages()){const q=p.getCropBox();if(q.width-l-r<1||q.height-t-b<1)e('The requested trim would remove an entire page.');p.setCropBox(q.x+l,q.y+b,q.width-l-r,q.height-t-b);}
 return save(d,'trimmed-margins');
},{hint:'Changes visible bounds only. Content outside the bounds is still in the PDF. Not a redaction tool.'});
pdfOp('crop-reset','Restore hidden PDF margins','PDF production','','',(_l,d)=>{
 for(const p of d.getPages()){const q=p.getMediaBox();p.setCropBox(q.x,q.y,q.width,q.height);}return save(d,'restored-page-bounds');
});
pdfOp('print-marks','Add PDF printer crop marks','PDF production','18','Margin to mark in points',(l,d,s)=>{
 const n=number(s,9,100);
 for(const p of d.getPages()){const b=p.getMediaBox();if(b.width<=2*n+10||b.height<=2*n+10)e('Margin is too large for a page.');
 const left=b.x+n,right=b.x+b.width-n,bottom=b.y+n,top=b.y+b.height-n;
 for(const x of [left,right])for(const y of [bottom,top]){
 const dx=x===left?-1:1,dy=y===bottom?-1:1;
 p.drawLine({start:{x:x+dx*3,y},end:{x:x+dx*(n-2),y},thickness:.5,color:l.rgb(0,0,0)});
 p.drawLine({start:{x,y:y+dy*3},end:{x,y:y+dy*(n-2)},thickness:.5,color:l.rgb(0,0,0)});
 }
 p.setTrimBox(left,bottom,b.width-2*n,b.height-2*n);
 }return save(d,'print-crop-marks');
},{hint:'Marks a trim region inside existing page margins; does not add printing bleed.'});
pdfOp('booklet','Impose PDF for folded booklet printing','PDF production','','',async(l,d)=>{
 const o=await l.PDFDocument.create(),pages=d.getPages(),total=Math.ceil(pages.length/4)*4;
 if(pages.some(p=>p.getRotation().angle%360))e('Normalize rotated PDF pages before imposing a booklet.');
 async function side(ids){const p=o.addPage([841.89,595.28]);for(const [col,i] of ids.entries()){if(i>=pages.length)continue;const src=pages[i];if(!src.node.Contents())continue;const q=src.getCropBox(),emb=await o.embedPage(src,{left:q.x,bottom:q.y,right:q.x+q.width,top:q.y+q.height}),k=Math.min(403/emb.width,574/emb.height);p.drawPage(emb,{x:col*420.945+(420.945-emb.width*k)/2,y:(595.28-emb.height*k)/2,xScale:k,yScale:k});}}
 for(let a=0;a<total/2;a+=2){await side([total-a-1,a]);await side([a+1,total-a-2]);}return save(o,'printable-booklet');
},{hint:'Print landscape, double-sided, flip on short edge. Blank slots pad the source to a multiple of four.'});
pdfOp('outline','Read PDF bookmarks and outline','PDF investigation','','',(l,d)=>{
 const get=(obj,k)=>obj?.get?.(l.PDFName.of(k));
 const seen=new Set();let count=0;
 function list(first,depth){const out=[];for(let x=first;x&&depth<=12&&count<1500;){const node=d.context.lookup(x);if(!node||seen.has(node))break;seen.add(node);count++;const title=d.context.lookup(get(node,'Title'));const dest=d.context.lookup(get(node,'Dest'));let page=null;if(dest instanceof l.PDFArray){const i=d.getPages().findIndex(p=>p.ref===dest.get(0));if(i>=0)page=i+1;}out.push({title:title?.decodeText?.()||'',page,children:list(get(node,'First'),depth+1)});x=get(node,'Next');}return out;}
 return j(list(get(d.context.lookup(get(d.catalog,'Outlines')),'First'),0));
},{hint:'Reports bookmark titles and direct page destinations; named and remote destinations are not resolved.'});
pdfOp('links','Inventory PDF link annotations','PDF investigation','','',(l,d)=>{
 const get=(obj,k)=>obj?.get?.(l.PDFName.of(k));const rows=[];
 for(const [i,p] of d.getPages().entries()){const a=p.node.Annots();if(!a)continue;for(let n=0;n<a.size();n++){if(rows.length>=1500)e('This PDF contains too many link annotations.');const b=d.context.lookup(a.get(n));if(get(b,'Subtype')?.toString()!=='/Link')continue;const action=d.context.lookup(get(b,'A')),u=d.context.lookup(get(action,'URI'));rows.push({page:i+1,kind:get(action,'S')?.toString().slice(1)||(get(b,'Dest')?'GoTo':'unspecified'),url:u?.decodeText?.()||null});}}
 return j(rows);
},{hint:'Lists annotations without opening links. Does not detect unlinked text URLs.'});
pdfOp('labels','Set section labels in a PDF','PDF production','1 ROMAN Front-\n4 DECIMAL Appendix-','Each line: start-page style prefix (ROMAN, DECIMAL, LETTERS or NONE)',(l,d,s)=>{
 const styles={ROMAN:'R',DECIMAL:'D',LETTERS:'A'};const entries=[];
 for(const row of tlines(s).filter(x=>x.trim())){const m=/^(\d+)\s+(ROMAN|DECIMAL|LETTERS|NONE)(?:\s+(.+))?$/i.exec(row.trim());if(!m)e('Use page, style and optional prefix.');const n=integer(m[1],1,d.getPageCount())-1,k=m[2].toUpperCase();const spec={St:1};if(k!=='NONE')spec.S=l.PDFName.of(styles[k]);if(m[3])spec.P=l.PDFHexString.fromText(m[3].slice(0,64));entries.push([n,d.context.obj(spec)]);}
 if(!entries.length)e('Enter one or more sections.');entries.sort((a,b)=>a[0]-b[0]);if(new Set(entries.map(x=>x[0])).size!==entries.length)e('Each start page must be unique.');if(entries[0][0]!==0)entries.unshift([0,d.context.obj({S:l.PDFName.of('D')})]);d.catalog.set(l.PDFName.of('PageLabels'),d.context.obj({Nums:entries.flat()}));return save(d,'pdf-section-labels');
});
pdfOp('add-bookmarks','Build PDF navigation bookmarks','PDF production','1 Introduction\n2 Findings\n  3 Evidence','Each line: page and title; indent child bookmarks with two spaces',(l,d,s)=>{
 const items=[],stack=[items],rows=tlines(s).filter(x=>x.trim());if(!rows.length||rows.length>300)e('Enter 1–300 bookmark lines.');
 for(const row of rows){const m=/^( *)(\d+)\s+(\S.*)$/.exec(row);if(!m||m[1].length%2)e('Use two spaces per nesting level, then page and title.');const depth=m[1].length/2;if(depth>=stack.length||depth>10)e('Do not skip nesting levels.');const node={page:integer(m[2],1,d.getPageCount()),title:m[3].slice(0,160),children:[]};stack[depth].push(node);stack.length=depth+1;stack.push(node.children);}
 const root=d.context.nextRef();
 function build(nodes,parent){const refs=nodes.map(()=>d.context.nextRef());let count=nodes.length;nodes.forEach((n,i)=>{const o={Title:l.PDFHexString.fromText(n.title),Parent:parent,Dest:[d.getPage(n.page-1).ref,l.PDFName.of('Fit')]};if(i)o.Prev=refs[i-1];if(i+1<nodes.length)o.Next=refs[i+1];if(n.children.length){const c=build(n.children,refs[i]);o.First=c.first;o.Last=c.last;o.Count=c.count;count+=c.count;}d.context.assign(refs[i],d.context.obj(o));});return {first:refs[0],last:refs[refs.length-1],count};}
 const a=build(items,root);d.context.assign(root,d.context.obj({Type:l.PDFName.of('Outlines'),First:a.first,Last:a.last,Count:a.count}));d.catalog.set(l.PDFName.of('Outlines'),root);return save(d,'pdf-with-bookmarks');
},{hint:'Replaces the current bookmark outline. Does not modify page contents.'});
pdfOp('attach-file','Embed source files inside a PDF','PDF assembly','','',async(_l,d,_s,fs)=>{
 if(fs.length<2||fs.length>12||fs.slice(1).reduce((n,f)=>n+f.size,0)>20e6)e('Choose a PDF first, then 1–11 attachments totaling up to 20 MB.');
 const used=new Set();for(const [i,f] of fs.slice(1).entries()){let name=clean(f.name);if(used.has(name))name=(i+1)+'-'+name;while(used.has(name))name='_'+name;used.add(name);await d.attach(await fileBytes(f),name,{mimeType:f.type||'application/octet-stream'});}return save(d,'pdf-with-attachments');
},{accept:'',multiple:true,minFiles:2,hint:'Select the PDF first, then the files to embed. Use attachments only from trusted sources.'});
function attachments(l,d){
 const get=(o,k)=>o?.get?.(l.PDFName.of(k)),lookup=x=>d.context.lookup(x),out=[],seen=new Set();
 function walk(n,depth){const o=lookup(n);if(!o||seen.has(o)||depth>12||out.length>100)return;seen.add(o);
 const names=lookup(get(o,'Names'));if(names instanceof l.PDFArray){for(let i=0;i+1<names.size()&&out.length<100;i+=2){const f=lookup(names.get(i+1)),name=lookup(get(f,'UF'))?.decodeText?.()||lookup(names.get(i))?.decodeText?.()||'attachment',ef=lookup(get(f,'EF')),stream=lookup(get(ef,'UF')||get(ef,'F'));if(stream instanceof l.PDFRawStream)out.push({name,stream});}}
 const k=lookup(get(o,'Kids'));if(k instanceof l.PDFArray){for(let i=0;i<k.size()&&i<200;i++)walk(k.get(i),depth+1);}}
 walk(get(lookup(get(d.catalog,'Names')),'EmbeddedFiles'),0);return out;
}
pdfOp('extract-attached','Recover embedded PDF attachments','PDF investigation','','',(l,d)=>{
 const out={},a=attachments(l,d);if(!a.length)e('No supported embedded files were found.');
 let total=0;for(const [i,{name,stream}] of a.entries()){const filter=stream.dict.get(l.PDFName.of('Filter'))?.toString();if(filter&&filter!=='/FlateDecode')e('Unsupported attachment compression filter.');const max=20e6-total,raw=stream.getContents(),data=filter?unzlibSync(raw,{out:new Uint8Array(max+1)}):raw;total+=data.length;if(total>20e6)e('Extracted attachments exceed 20 MB.');out[(i+1)+'-'+clean(name)]=data;}
 return zip(out,'pdf-attachments.zip');
},{hint:'Exports stored attachments without opening them. Inspect unfamiliar files before use.'});
pdfOp('remove-attached','Remove PDF document-level attachments','PDF production','','',(l,d)=>{
 const names=d.context.lookup(d.catalog.get(l.PDFName.of('Names')));
 if(!names?.has?.(l.PDFName.of('EmbeddedFiles')))e('No document-level embedded file tree was found.');
 names.delete(l.PDFName.of('EmbeddedFiles'));
 for(const p of d.getPages()){p.node.delete(l.PDFName.of('AF'));const arr=p.node.Annots();if(!arr)continue;for(let i=arr.size()-1;i>=0;i--){if(d.context.lookup(arr.get(i))?.get?.(l.PDFName.of('Subtype'))?.toString()==='/FileAttachment')arr.remove(i);}}
 // Copying the freshly detached pages avoids serializing loose attachment streams.
 return (async()=>{const o=await l.PDFDocument.create();for(const p of await o.copyPages(d,d.getPageIndices()))o.addPage(p);return save(o,'pdf-without-attachments');})();
},{hint:'Creates a page-only copy. PDF document-level metadata, forms and bookmarks may be lost; not a general sanitization tool.'});
pdfOp('details','Inspect PDF document metadata and permissions flags','PDF investigation','','',(l,d)=>{
 const p=d.catalog.get(l.PDFName.of('ViewerPreferences')),info={title:d.getTitle(),author:d.getAuthor(),subject:d.getSubject(),creator:d.getCreator(),producer:d.getProducer(),keywords:d.getKeywords(),created:d.getCreationDate(),modified:d.getModificationDate(),pages:d.getPageCount(),encrypted:d.isEncrypted,viewerPreferences:p?true:false,embeddedFiles:attachments(l,d).map(f=>f.name)};
 return j(info);
},{hint:'Reports readable metadata on supported PDF files. Passwords are not accepted and restrictions are not bypassed.'});
pdfOp('form-export','Export filled PDF forms as JSON','PDF forms','','',(l,d)=>{
 const vals=Object.create(null);for(const f of d.getForm().getFields()){const n=f.getName();let v=null;if(f instanceof l.PDFTextField)v=f.getText()??'';else if(f instanceof l.PDFCheckBox)v=f.isChecked();else if(f instanceof l.PDFDropdown||f instanceof l.PDFOptionList)v=f.getSelected();else if(f instanceof l.PDFRadioGroup)v=f.getSelected()??null;vals[n]=v;}return j(vals);
},{hint:'Reads existing text, checkbox, dropdown, list and radio values. Not a signature validator.'});
pdfOp('set-view','Set PDF opening view and duplex hints','PDF production','two-column-left,duplex-long','Page layout, print hint',(l,d,s)=>{
 const [layout,duplex]=s.toLowerCase().split(',').map(x=>x.trim());
 const layouts={'single':'SinglePage','continuous':'OneColumn','two-column-left':'TwoColumnLeft','two-column-right':'TwoColumnRight'},modes={'simplex':'Simplex','duplex-short':'DuplexFlipShortEdge','duplex-long':'DuplexFlipLongEdge'};
 if(!Object.hasOwn(layouts,layout)||!Object.hasOwn(modes,duplex))e('Use single, continuous, two-column-left or two-column-right; then simplex, duplex-short or duplex-long.');
 d.catalog.set(l.PDFName.of('PageLayout'),l.PDFName.of(layouts[layout]));
 d.catalog.getOrCreateViewerPreferences().setDuplex(l.Duplex[modes[duplex]]);return save(d,'pdf-view-settings');
},{hint:'PDF readers and printers may ignore these preferences.'});
pdfOp('page-ids','Stamp sequential exhibit identifiers on a PDF','PDF production','EX- 00100','Prefix and initial zero-padded number',async(l,d,s)=>{
 const m=/^([ -~]{1,35})\s+(\d{1,10})$/.exec(s.trim());if(!m)e('Enter a prefix and first number, e.g. EX- 00100.');const font=await d.embedFont(l.StandardFonts.Helvetica);let n=Number(m[2]);for(const p of d.getPages()){const box=p.getCropBox(),label=m[1].trim()+String(n++).padStart(m[2].length,'0'),width=font.widthOfTextAtSize(label,9);if(box.width<width+24||box.height<24)e('A page is too small for an exhibit identifier.');p.drawText(label,{x:box.x+box.width-width-12,y:box.y+9,size:9,font,color:l.rgb(.2,.2,.2)});}return save(d,'numbered-exhibits');
},{hint:'Also known as Bates numbering. Adds visible IDs; check placement on rotated pages.'});
pdfOp('watermark','Watermark selected PDF pages','PDF production','DRAFT\n1,3','Label on first line, optional page ranges on second line',async(l,d,s)=>{
 const [label,ranges='']=tlines(s),v=ascii(label),font=await d.embedFont(l.StandardFonts.HelveticaBold);
 for(const i of choose(ranges,d.getPageCount())){const p=d.getPage(i),b=p.getCropBox(),size=Math.min(46,b.width*.75/font.widthOfTextAtSize(v,1),b.height*.2);p.drawText(v,{x:b.x+(b.width-font.widthOfTextAtSize(v,size))/2,y:b.y+b.height/2,size,font,color:l.rgb(.2,.2,.2),opacity:.22});}return save(d,'watermarked');
},{hint:'Adds a visible label only. Does not restrict copying.'});
const XMLHDR='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const xmlEsc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const xmlUn=s=>s.replace(/&(?:amp|lt|gt|quot|apos|#[0-9]{1,8}|#x[0-9a-fA-F]{1,6});/g,m=>{const names={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};if(names[m])return names[m];const v=m.startsWith('&#x')?parseInt(m.slice(3,-1),16):Number(m.slice(2,-1));return v>0&&v<=0x10ffff&&!(v>=0xd800&&v<=0xdfff)?String.fromCodePoint(v):'�';});
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1],xmlUn(m[2]??m[3])]));
const xmText=s=>xmlUn(s.replace(/<!--[^]*?-->|<[^>]+>/g,'')).trim();
const maxOffice=17e6;
async function pkg(f,pattern){
 const raw=await fileBytes(f),allowed=typeof pattern==='function'?pattern:(name=>pattern.test(name));let sum=0,num=0;
 const contents=unzipSync(raw,{filter(x){if(!allowed(x.name))return false;sum+=x.originalSize;num++;if(sum>maxOffice||num>400)e('The selected package expands beyond the supported size.');return true;}});
 const size=Object.values(contents).reduce((n,x)=>n+x.length,0);if(size>maxOffice)e('Expanded content exceeds the supported size.');return contents;
}
const xread=(p,n)=>{if(!Object.hasOwn(p,n))e('Could not find '+n+'. Is this the correct file format?');const s=strFromU8(p[n]);if(/<!DOCTYPE|<!ENTITY/i.test(s))e('Document DTDs/entity declarations are not supported.');return s;};
const officeFile=(accept,more={})=>({file:true,accept,...more});
const docxFile=officeFile('.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document');
const pptxFile=officeFile('.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation');
const xlsxFile=officeFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const wordXML=async f=>xread(await pkg(f,/^word\/document\.xml$/),'word/document.xml');
const blocks=(s,tag)=>[...s.matchAll(new RegExp('<'+tag+'(?=[\\s>])[^>]*>([^]*?)<\\/'+tag+'>','g'))].map(m=>m[1]);
const wtext=s=>xmlUn([...s.matchAll(/<w:t(?=[\s>])[^>]*>([^]*?)<\/w:t>|<w:(tab|br)(?=[\s/>])[^>]*\/>/g)].map(m=>m[1]??(m[2]==='tab'?'\t':'\n')).join(''));
const CSV=s=>{const x=String(s??'');return /[",\r\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x;};
const csv=rows=>rows.map(row=>row.map(CSV).join(',')).join('\r\n');
const safeCell=x=>/^[=+\-@\t\r]/.test(String(x??''))?"'"+x:x;
const csvBlob=(rows,name)=>bin(csv(rows.map(r=>r.map(safeCell))),name,'text/csv;charset=utf-8');
add('docx-text','Extract readable DOCX text','Office recovery','',async fs=>{const x=await wordXML(fs[0]);return txt(blocks(x,'w:p').map(wtext).join('\n'),'docx-text.txt');},docxFile);
add('docx-tables','Extract DOCX tables as individual CSVs','Office recovery','',async fs=>{
 const all=blocks(await wordXML(fs[0]),'w:tbl');if(!all.length)e('No tables were found.');if(all.length>100)e('Choose a document with at most 100 tables.');
 const out={};all.forEach((t,i)=>{out['table-'+(i+1)+'.csv']=strToU8(csv(blocks(t,'w:tr').map(r=>blocks(r,'w:tc').map(c=>blocks(c,'w:p').map(wtext).join('\n')).map(safeCell))));});
 return zip(out,'docx-tables.zip');
},{...docxFile,hint:'Reads regular tables; complex nested tables and merged cell structure are not reconstructed.'});
add('docx-outline','Extract Word document heading outline','Office recovery','',async fs=>{
 const x=await wordXML(fs[0]);return j(blocks(x,'w:p').flatMap(p=>{const m=/<w:pStyle\b[^>]*?w:val\s*=\s*["']Heading([1-9])["']/i.exec(p);return m?[{level:Number(m[1]),heading:wtext(p)}]:[];}));
},{...docxFile,hint:'Reads standard Word Heading 1–9 styles. Custom styles are not inferred.'});
add('docx-comments','Extract reviewer comments from DOCX','Office review','',async fs=>{
 const p=await pkg(fs[0],/^word\/(comments|document)\.xml$/),x=xread(p,'word/document.xml');if(!Object.hasOwn(p,'word/comments.xml'))return j([]);
 const c=xread(p,'word/comments.xml'),map=new Map(),start=new Map();
 for(const m of x.matchAll(/<w:commentRange(Start|End)\b([^>]*?)\/>/g)){const id=attrs(m[2])['w:id'];if(!id)continue;if(m[1]==='Start'){if(start.size<3000)start.set(id,m.index+m[0].length);}else if(start.has(id)){const from=start.get(id);map.set(id,wtext(x.slice(from,Math.min(from+4000,m.index))).slice(0,500));start.delete(id);if(map.size>=3000)break;}}
 return j([...c.matchAll(/<w:comment(?=[\s>])([^>]*)>([^]*?)<\/w:comment>/g)].slice(0,3000).map(m=>{const a=attrs(m[1]),id=a['w:id'];return {id,author:a['w:author']||'',date:a['w:date']||'',selected:map.get(id)||'',comment:blocks(m[2],'w:p').map(wtext).join('\n')};}));
},docxFile);
add('docx-changes','Extract Word tracked changes','Office review','',async fs=>{
 const x=await wordXML(fs[0]);return j([...x.matchAll(/<w:(ins|del|moveFrom|moveTo)(?=[\s>])([^>]*)>([^]*?)<\/w:\1>/g)].slice(0,5000).map(m=>{const a=attrs(m[2]);return {kind:m[1],author:a['w:author']||'',date:a['w:date']||'',text:wtext(m[3].replace(/(\/?w:)delText/g,'$1t'))};}));
},{...docxFile,hint:'Extracts text revisions from the main document. Does not mutate the document or report formatting changes.'});
add('docx-media','Recover original media embedded in Word','Office recovery','',async fs=>{
 const p=await pkg(fs[0],/^word\/media\/[\w. -]+$/i);const out={};for(const [i,[n,b]] of Object.entries(p).entries())out[(i+1)+'-'+clean(n.split('/').at(-1))]=b;
 if(!Object.keys(out).length)e('No embedded images, audio or other media were found.');return zip(out,'word-media.zip');
},docxFile);
add('pptx-notes','Extract speaker notes from a presentation','Office recovery','',async fs=>{
 const p=await pkg(fs[0],/^ppt\/notesSlides\/notesSlide\d+\.xml$/);const rows=Object.keys(p).sort((a,b)=>+a.match(/(\d+)\.xml$/)[1]-+b.match(/(\d+)\.xml$/)[1]);if(!rows.length)e('No speaker notes parts were found.');
 const notes=rows.map(k=>{const x=xread(p,k),body=blocks(x,'p:sp').filter(s=>/<p:ph\b[^>]*type=["']body["']/.test(s));return k.split('/').at(-1).replace('.xml','')+'\n'+(body.length?body.flatMap(b=>blocks(b,'a:p')).map(b=>blocks(b,'a:t').map(xmlUn).join('')).join('\n'):'[No notes]');});
 return txt(notes.join('\n\n'),'presentation-notes.txt');
},{...pptxFile,hint:'Uses stored speaker-notes part numbers, which may differ from reordered slide numbers.'});
add('pptx-text','Extract text from PowerPoint slides','Office recovery','',async fs=>{
 const p=await pkg(fs[0],/^ppt\/(slides\/slide\d+\.xml|presentation\.xml|_rels\/presentation\.xml\.rels)$/);const pres=xread(p,'ppt/presentation.xml'),rels=xread(p,'ppt/_rels/presentation.xml.rels'),byId=new Map([...rels.matchAll(/<Relationship\b([^>]+)>/g)].map(m=>{const a=attrs(m[1]);return [a.Id,a.Target];}));
 const ids=[...pres.matchAll(/<p:sldId(?=[\s/])([^>]+)>/g)].map(m=>attrs(m[1])['r:id']);if(!ids.length)e('No slides found in presentation order.');
 return txt(ids.map((id,i)=>{const n=byId.get(id)||'';if(!/^slides\/slide\d+\.xml$/.test(n))return 'Slide '+(i+1)+'\n[Unsupported slide reference]';const s=xread(p,'ppt/'+n);return 'Slide '+(i+1)+'\n'+blocks(s,'a:p').map(b=>blocks(b,'a:t').map(xmlUn).join('')).filter(Boolean).join('\n');}).join('\n\n'),'presentation-text.txt');
},pptxFile);
add('office-privacy','Audit Office document publishing metadata','Office review','',async fs=>{
 const p=await pkg(fs[0],n=>n==='docProps/core.xml'||n==='docProps/custom.xml'||/(?:^|\/)comments\d*\.xml$/i.test(n));const core=Object.hasOwn(p,'docProps/core.xml')?xread(p,'docProps/core.xml'):'',obj={};
 for(const key of ['dc:title','dc:subject','dc:creator','dc:description','cp:lastModifiedBy','cp:keywords','cp:revision','dcterms:created','dcterms:modified']){const [value]=blocks(core,key);if(value)obj[key]=xmText(value);}
 const custom=Object.hasOwn(p,'docProps/custom.xml')?xread(p,'docProps/custom.xml'):'';return j({core:obj,customPropertyNames:[...custom.matchAll(/<property\b([^>]+)>/g)].map(m=>attrs(m[1]).name).filter(Boolean),commentParts:Object.keys(p).filter(n=>/comments\d*\.xml$/i.test(n))});
 },officeFile('.docx,.pptx,.xlsx',{hint:'Reports common package properties and comment files. This is not a full privacy or publishing scan.'}));
add('xlsx-sheets','Report Excel workbook sheet visibility and ranges','Office review','',async fs=>{
 const p=await pkg(fs[0],/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml)$/),x=xread(p,'xl/workbook.xml'),rels=xread(p,'xl/_rels/workbook.xml.rels');
 const targets=new Map([...rels.matchAll(/<Relationship\b([^>]+)>/g)].map(m=>{const a=attrs(m[1]);return [a.Id,a.Target];}));
 return j([...x.matchAll(/<(?:\w+:)?sheet(?=[\s/])([^>]+)>/g)].map(m=>{const a=attrs(m[1]),target=(targets.get(a['r:id'])||'').replace(/^\/?xl\//,''),key='xl/'+target;const dimension=Object.hasOwn(p,key)?/<dimension\b([^>]*)>/.exec(xread(p,key)):null;return {sheet:a.name,state:a.state||'visible',usedRange:dimension?attrs(dimension[1]).ref||null:null};}));
},xlsxFile);
add('xlsx-formula-inventory','Inventory formulas in an Excel workbook','Office review','',async fs=>{
 const p=await pkg(fs[0],/^xl\/worksheets\/sheet\d+\.xml$/),rows=[['Sheet part','Cell','Formula','Stored value']];
 for(const n of Object.keys(p)){const x=xread(p,n);for(const m of x.matchAll(/<c(?=[\s>])([^>]*?)>([^]*?)<\/c>/g)){const f=blocks(m[2],'f')[0];if(f===undefined)continue;rows.push([n,attrs(m[1]).r||'',xmlUn(f),xmlUn(blocks(m[2],'v')[0]||'')]);if(rows.length>25001)e('Choose a workbook with at most 25,000 directly stored formulas.');}}
 return csvBlob(rows,'excel-formulas.csv');
},{...xlsxFile,hint:'Does not calculate formulas, follow external links, run macros, or expand shared formula references.'});
const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main', opPkg='http://schemas.openxmlformats.org/package/2006', opDoc='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const wp=(s,style)=>'<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+'<w:r><w:t xml:space="preserve">'+xmlEsc(s)+'</w:t></w:r></w:p>';
function buildDocx(body,name){
 const files={'[Content_Types].xml':XMLHDR+'<Types xmlns="'+opPkg+'/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>','_rels/.rels':XMLHDR+'<Relationships xmlns="'+opPkg+'/relationships"><Relationship Id="rId1" Type="'+opDoc+'officeDocument" Target="word/document.xml"/></Relationships>','word/_rels/document.xml.rels':XMLHDR+'<Relationships xmlns="'+opPkg+'/relationships"><Relationship Id="rId1" Type="'+opDoc+'styles" Target="styles.xml"/></Relationships>','word/styles.xml':XMLHDR+'<w:styles xmlns:w="'+wordNS+'"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'+Array.from({length:6},(_,i)=>'<w:style w:type="paragraph" w:styleId="Heading'+(i+1)+'"><w:name w:val="heading '+(i+1)+'"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="'+i+'"/></w:pPr><w:rPr><w:b/><w:sz w:val="'+(32-i*2)+'"/></w:rPr></w:style>').join('')+'</w:styles>','word/document.xml':XMLHDR+'<w:document xmlns:w="'+wordNS+'"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>'};
 return bin(zipSync(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strToU8(v)]))),name,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
add('markdown-docx','Turn Markdown headings and text into a Word document','Document creation','# Project notes\n\nUse it offline.\n## Decisions\nThe team approved the change.',s=>buildDocx(tlines(s).map(x=>{const m=/^(#{1,6})\s+(.+)$/.exec(x);return m?wp(m[2],'Heading'+m[1].length):wp(x);}).join(''),'converted-document.docx'),{hint:'Supports plain paragraphs and Markdown headings. Inline formatting and tables are not converted.'});
add('tabular-word','Build a Word table from pasted spreadsheet cells','Document creation','Name\tRole\nAlex\tEditor\nMorgan\tDesigner',s=>{
 const r=tlines(s).filter(x=>x.trim()).map(x=>x.split('\t'));if(!r.length||r.length>500||r.some(x=>x.length!==r[0].length)||r[0].length>30)e('Use a rectangular tab-separated grid (maximum 500 rows and 30 columns).');
 return buildDocx('<w:tbl><w:tblPr><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="6" w:color="A1A1A1"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+r[0].map(()=>'<w:gridCol/>').join('')+'</w:tblGrid>'+r.map(x=>'<w:tr>'+x.map(v=>'<w:tc>'+wp(v)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>','editable-table.docx');
});
add('epub-metadata','Read EPUB book metadata and chapter order','Office recovery','',async fs=>{
 const p=await pkg(fs[0],n=>n==='META-INF/container.xml'||/^[\w./ -]+\.opf$/i.test(n));const root=/<rootfile\b([^>]+)>/.exec(xread(p,'META-INF/container.xml'));const path=root&&attrs(root[1])['full-path'];if(!path)e('No package path found in EPUB.');const x=xread(p,path),items=new Map();
 for(const m of x.matchAll(/<item(?=[\s/])([^>]+)>/g)){const a=attrs(m[1]);items.set(a.id,{href:a.href||'',mediaType:a['media-type']||''});}
 const fields={};for(const k of ['title','creator','language','identifier','publisher','subject','date','rights','description']){fields[k]=blocks(x,'dc:'+k).map(xmText);}
 return j({metadata:fields,readingOrder:[...x.matchAll(/<itemref\b([^>]+)>/g)].map(m=>{const a=attrs(m[1]);return {id:a.idref,...items.get(a.idref),linear:a.linear!=='no'};})});
},officeFile('.epub,application/epub+zip'));
add('odt-text','Extract text from OpenDocument Writer files','Office recovery','',async fs=>{
 const x=xread(await pkg(fs[0],/^content\.xml$/),'content.xml');return txt([...x.matchAll(/<text:(p|h)(?=[\s>])[^>]*>([^]*?)<\/text:\1>/g)].map(m=>xmText(m[2].replace(/<text:(?:line-break|tab|s)(?=[\s/>])([^>]*?)\/>/g,(all,z)=>all.includes('line-break')?'\n':all.includes(':tab')?'\t':' '.repeat(Math.min(200,Number(attrs(z)['text:c'])||1))))).join('\n'),'opendocument-text.txt');
},officeFile('.odt,application/vnd.oasis.opendocument.text'));
const recs=s=>{const x=json(s);if(!Array.isArray(x)||x.length>3000||x.some(v=>!v||Array.isArray(v)||typeof v!=='object'))e('Enter a JSON array of up to 3,000 objects.');return x;};
const cslSample='[{"id":"leung2025","type":"article-journal","title":"Field notes","author":[{"family":"Leung","given":"Sam"}],"issued":{"date-parts":[[2025]]},"DOI":"10.5555/notes"}]';
const doiNorm=s=>String(s||'').replace(/^\s*(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i,'').trim().toLowerCase();
const year=c=>String(c.issued?.['date-parts']?.[0]?.[0]||'');
const titleNorm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function bibKey(r){const doi=doiNorm(r.DOI);if(doi)return 'doi:'+doi;const t=titleNorm(r.title);if(!t)return 'unmatched';return 'title:'+t+'|'+year(r)+'|'+titleNorm(r.author?.[0]?.family||r.author?.[0]?.literal);}
add('dedupe-bib','Find and deduplicate CSL bibliography entries','Research data',cslSample,s=>{
 const seen=new Map(),records=[],merged=[];
 for(const [i,r] of recs(s).entries()){const k=bibKey(r);if(k==='unmatched'||!seen.has(k)){if(k!=='unmatched')seen.set(k,records.length);records.push(r);continue;}const n=seen.get(k),old=records[n],keys=[];for(const [f,v] of Object.entries(r)){if(!Object.hasOwn(old,f)||old[f]===null||old[f]===''){Object.defineProperty(old,f,{value:v,enumerable:true,writable:true,configurable:true});keys.push(f);}}merged.push({kept:old.id??n+1,removed:r.id??i+1,filledMissingFields:keys});}
 return j({records,duplicates:merged});
},{hint:'Matches normalized DOI; if missing, uses title, year and first author. Preserves first nonempty field values.'});
add('csl-ris','Convert CSL JSON bibliography to RIS','Research data',cslSample,s=>{
 const kinds={'article-journal':'JOUR','book':'BOOK','chapter':'CHAP','paper-conference':'CPAPER','thesis':'THES','report':'RPRT','webpage':'ELEC'};
 return txt(recs(s).map(r=>{const row=[['TY',kinds[r.type]||'GEN']];const authors=Array.isArray(r.author)?r.author:[];
 for(const a of authors)row.push(['AU',a?.literal||[a?.family,a?.given].filter(Boolean).join(', ')]);
 row.push(['TI',r.title],['JO',r['container-title']],['PY',year(r)],['VL',r.volume],['IS',r.issue],['DO',doiNorm(r.DOI)],['UR',r.URL],['PB',r.publisher],['AB',r.abstract]);
 return row.filter(([,x])=>x!==null&&x!==undefined&&String(x).trim()).map(([k,v])=>k+'  - '+String(v).replace(/\s+/g,' ').trim()).join('\r\n')+'\r\nER  -';}).join('\r\n\r\n'),'bibliography.ris');
});
add('year-matrix','Summarize bibliography by years and publication types','Research data',cslSample,s=>{
 const data=new Map();for(const r of recs(s)){const y=/^-?\d{1,6}$/.test(year(r))?year(r):'unknown',kind=String(r.type||'unspecified');if(!data.has(y))data.set(y,new Map());const m=data.get(y);m.set(kind,(m.get(kind)||0)+1);}
 const types=[...new Set([...data.values()].flatMap(m=>[...m.keys()]))].sort();return csvBlob([['Year',...types],...[...data.entries()].sort(([a],[b])=>a==='unknown'?1:b==='unknown'?-1:+a-+b).map(([y,m])=>[y,...types.map(t=>m.get(t)||0)])],'publication-years.csv');
});
add('citation-crossref','Audit Pandoc manuscript citations against CSL data','Research writing','Prior work [@leung2025; @unknown].',(s,b)=>{
 const text=tlines(s).filter(x=>!/^(?: {4}|\t)/.test(x)).join('\n').replace(/^```[^]*?^```.*$/gm,'').replace(/`[^`]*`/g,'');
 const keys=new Set([...text.matchAll(/(?:^|[\s\[;(-])@([\p{L}\p{N}_][\p{L}\p{N}_:.+\/-]*)/gu)].map(m=>m[1].replace(/[.:]+$/,''))),ids=new Map();
 for(const r of recs(b)){if(typeof r.id==='string')ids.set(r.id,(ids.get(r.id)||0)+1);}
 return j({missing:[...keys].filter(k=>!ids.has(k)),unused:[...ids.keys()].filter(k=>!keys.has(k)),duplicateIds:[...ids].filter(([,v])=>v>1).map(([k])=>k),totalUniqueCitations:keys.size});
},{...pair(cslSample,'CSL JSON bibliography'),hint:'Recognizes common Pandoc @citation-key syntax. Does not resolve citations remotely.'});
add('isbn-check','Validate and convert ISBNs from a book list','Research data','0-306-40615-2\n978-0-306-40615-7\n978-0-306-40615-8',s=>{
 const check10=b=>(11-[...b].reduce((n,k,i)=>n+(10-i)*Number(k),0)%11)%11;
 const check13=b=>(10-[...b].reduce((n,k,i)=>n+Number(k)*(i%2?3:1),0)%10)%10;
 return j(tlines(s).filter(x=>x.trim()).map(raw=>{const d=raw.trim().replace(/^ISBN(?:-1[03])?\s*:\s*/i,'').replace(/[ -]/g,'').toUpperCase();if(/^\d{9}[\dX]$/.test(d)){const n=check10(d.slice(0,9));return {input:raw,valid:d.at(-1)===(n===10?'X':String(n)),isbn13:'978'+d.slice(0,9)+check13('978'+d.slice(0,9))};}if(/^97[89]\d{10}$/.test(d)){const b=d.slice(3,12),n=check10(b);return {input:raw,valid:Number(d.at(-1))===check13(d.slice(0,12)),isbn10:d.startsWith('978')?b+(n===10?'X':n):null};}return {input:raw,valid:false,reason:'Expected an ISBN-10 or 978/979 ISBN-13.'};}));
},{hint:'Checks length and checksum, not book registry assignment. Alternatives display corrected checksums when input is invalid.'});
add('research-screen','Combine two reviewers’ study screening decisions','Research data','{"R01":"include","R02":"exclude","R03":"maybe"}',(a,b)=>{
 const parse=s=>{const d=json(s);if(!d||typeof d!=='object'||Array.isArray(d)||Object.entries(d).some(([,v])=>!['include','exclude','maybe'].includes(v)))e('Use a JSON object mapping study IDs to include, exclude or maybe.');return new Map(Object.entries(d));};
 const A=parse(a),B=parse(b),ids=[...new Set([...A.keys(),...B.keys()])].sort();
 const rows=ids.map(id=>{const x=A.get(id),y=B.get(id);return {id,reviewerA:x||null,reviewerB:y||null,status:!x||!y?'missing':x===y?'agreement':'conflict'};});
 return j({total:ids.length,agreements:rows.filter(r=>r.status==='agreement').length,conflicts:rows.filter(r=>r.status==='conflict').length,missing:rows.filter(r=>r.status==='missing').length,rows});
 },pair('{"R01":"include","R02":"include","R04":"exclude"}','Reviewer B decisions'));
add('screen-agreement','Calculate inter-reviewer Cohen’s kappa','Research data','include,include\ninclude,exclude\nexclude,exclude\nexclude,exclude',s=>{
 const rows=tlines(s).filter(x=>x.trim()).map(x=>x.trim().split(/\s*,\s*/));if(rows.length<2||rows.some(r=>r.length!==2||r.includes('')))e('Enter two labels per row, separated by a comma; at least two rows.');
 const a=new Map(),b=new Map();let matches=0;for(const [x,y] of rows){if(x===y)matches++;a.set(x,(a.get(x)||0)+1);b.set(y,(b.get(y)||0)+1);}
 const observed=matches/rows.length,expected=[...a].reduce((n,[x,k])=>n+k*(b.get(x)||0),0)/rows.length**2;
 return j({pairs:rows.length,matched:matches,observedAgreement:observed,expectedAgreement:expected,cohensKappa:expected===1?null:(observed-expected)/(1-expected)});
});
add('term-context','Compare document vocabulary overlap','Editorial checks','Local privacy matters. Local files stay local.',(a,b)=>{
 const dict=s=>{const m=new Map();for(const t of str(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])m.set(t,(m.get(t)||0)+1);return m;};const A=dict(a),B=dict(b),u=new Set([...A.keys(),...B.keys()]),shared=[...u].filter(x=>A.has(x)&&B.has(x));const top=(X,Y)=>[...X].filter(([x])=>!Y.has(x)).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,80).map(([term,count])=>({term,count}));
 return j({uniqueWordsA:A.size,uniqueWordsB:B.size,sharedWords:shared.length,jaccardSimilarity:u.size?shared.length/u.size:null,onlyA:top(A,B),onlyB:top(B,A)});
},pair('Privacy for private files and offline use.','Second document'));
add('heading-extractor','Extract a Markdown section with all nested content','Markdown editing','# Report\n## Methods\nUsed two sources.\n### Details\nLocal only.\n## Results\nDone.',(s,target)=>{
 const rows=tlines(s),head=[];let fence='';
 rows.forEach((x,i)=>{const f=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(x);if(f){if(!fence){fence=f[1];return;}if(fence[0]===f[1][0]&&f[1].length>=fence.length&&!f[2].trim()){fence='';return;}}if(fence)return;const m=/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(x);if(m)head.push({i,depth:m[1].length,title:m[2]});});
 const found=head.filter(h=>h.title.toLowerCase()===target.trim().toLowerCase());if(found.length!==1)e('Enter an exact heading title that occurs once.');const h=found[0],end=head.find(n=>n.i>h.i&&n.depth<=h.depth);return rows.slice(h.i,end?.i??rows.length).join('\n');
},pair('Methods','Exact heading to extract'));
add('outline-chapters','Split a Markdown manuscript into chapter files','Markdown editing','# Research\nIntroduction.\n# Methods\nEvidence.\n## Sources\nNotes.',s=>{
 const rows=tlines(s),out={},chapters=[];let title='front-matter',part=[],fence='';
 const save=()=>{if(part.some(x=>x.trim()))chapters.push({title,body:part.join('\n')});};
 for(const x of rows){const f=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(x);if(f){if(!fence)fence=f[1];else if(f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim())fence='';part.push(x);continue;}const m=!fence&&/^ {0,3}#\s+(.+)$/.exec(x);if(m){save();title=m[1];part=[];}part.push(x);}
 save();if(!chapters.length||chapters.length>300)e('Provide a manuscript with 1–300 chapters.');for(const [i,h] of chapters.entries())out[String(i+1).padStart(3,'0')+'-'+clean(h.title)+'.md']=strToU8(h.body);
 return zip(out,'markdown-chapters.zip');
},{hint:'Starts a new file at every top-level ATX heading (# Title) outside fenced code blocks.'});
const mime='text/plain;charset=utf-8';
add('lines-ranges','Slice line ranges from a large text file','File organization','1-15,100-110',async(fs,s)=>{
 const bytes=await fileBytes(fs[0],8e6),raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes),lines=raw.split(/\r?\n/),ranges=s.trim().split(/\s*,\s*/).map(t=>{const m=/^(\d+)(?:-(\d+))?$/.exec(t);if(!m)e('Enter ranges like 10-50,100-110.');const a=integer(m[1],1,lines.length),b=integer(m[2]||a,a,lines.length);return [a,b];});
 if(ranges.reduce((n,[a,b])=>n+b-a+1,0)>100000)e('Select no more than 100,000 lines.');return bin(ranges.map(([a,b])=>lines.slice(a-1,b).join('\n')).join('\n'),'selected-lines.txt',mime);
},officeFile('.txt,.md,.log,.csv,.tsv,.jsonl',{param:'Comma-separated line numbers or ranges'}));
add('utf-recode','Recover non-UTF-8 text files','File organization','windows-1252',async(fs,s)=>{
 const k=s.trim().toLowerCase(),ok=['windows-1252','windows-1250','windows-1251','shift_jis','gb18030','big5','euc-kr','utf-16le','utf-16be','iso-8859-2','iso-8859-8','utf-8'];if(!ok.includes(k))e('Use one of: '+ok.join(', ')+'.');
 const b=await fileBytes(fs[0],10e6);let output;try{output=new TextDecoder(k,{fatal:true}).decode(b);}catch{e('The data is not valid in this encoding. Try the encoding used by the source application.');}
 return txt(output,clean(fs[0].name.replace(/\.[^.]+$/,''))+'-utf8.txt');
},officeFile('',{param:'Source encoding (e.g. windows-1252 or shift_jis)'}));
add('extract-between','Extract bounded sections between text markers','Editorial checks','Intro\nBEGIN\nFirst selection\nEND\nBEGIN\nSecond selection\nEND',(s,b)=>{
 const p=tlines(b);if(p.length!==2||!p[0]||!p[1])e('Put the start marker and end marker on separate lines.');const [start,end]=p,raw=str(s),out=[];let i=0;
 for(;;){const a=raw.indexOf(start,i);if(a<0)break;const z=raw.indexOf(end,a+start.length);if(z<0)e('A start marker has no matching end marker.');out.push(raw.slice(a+start.length,z).trim());i=z+end.length;if(out.length>1000)e('Too many sections.');}
 return j(out);
 },pair('BEGIN\nEND','Start marker, then end marker'));
add('files-bundle-rename','Batch prefix and sequence filenames into a ZIP','File organization','project-2026',async(fs,s)=>{
 const prefix=clean(s,40);if(!fs.length||fs.length>100||fs.reduce((n,f)=>n+f.size,0)>30e6)e('Choose 1–100 files totaling up to 30 MB.');const out={},mapping=[];
 for(const [i,f] of fs.entries()){const name=prefix+'-'+String(i+1).padStart(3,'0')+'-'+clean(f.name);out[name]=new Uint8Array(await f.arrayBuffer());mapping.push([f.name,name]);}
 out['_rename-map.csv']=strToU8(csv([['Original filename','New filename'],...mapping.map(r=>r.map(safeCell))]));return zip(out,'renamed-files.zip');
},officeFile('',{param:'Filename prefix',multiple:true,minFiles:1}));
add('find-duplicate-files','Find identical copies across a batch of files','File integrity','',async fs=>{
 if(fs.length<2||fs.length>100||fs.reduce((n,f)=>n+f.size,0)>50e6)e('Choose 2–100 files totaling up to 50 MB.');const candidates=new Map(),groups=[];
 for(const f of fs){const l=candidates.get(f.size)||[];l.push(f);candidates.set(f.size,l);}
 for(const [size,l] of candidates){if(l.length<2)continue;const hashes=new Map();for(const f of l){const b=new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');const a=hashes.get(h)||[];a.push(f.name);hashes.set(h,a);}for(const [sha256,files] of hashes)if(files.length>1)groups.push({size,sha256,files});}
 return j({duplicateGroups:groups,potentialReclaimBytes:groups.reduce((n,g)=>n+g.size*(g.files.length-1),0)});
},officeFile('',{multiple:true,minFiles:2}));
add('parallel-text','Align two texts side by side for translation review','Editorial checks','First paragraph.\n\nSecond paragraph.',(s,b)=>{
 const seg=x=>str(x).trim().split(/\n\s*\n/).map(v=>v.trim()),a=seg(s),z=seg(b);if(a.length!==z.length)e('The two texts have different paragraph counts ('+a.length+' vs '+z.length+'). Add blank lines to align matching sections.');return csvBlob([['Paragraph','Original text','Translated or revised text'],...a.map((v,i)=>[i+1,v,z[i]])],'side-by-side-translation.csv');
},pair('Premier paragraphe.\n\nDeuxième paragraphe.','Translation or alternate draft'));
