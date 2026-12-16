import { Inflate } from 'fflate';
const FILE_CAP=10_000_000, ENTRY_CAP=2200, XML_CAP=1_000_000, TOTAL_CAP=4_000_000;
const fail=message=>{throw new Error(message)};
const need=(ok,msg='Malformed or unsupported ZIP archive.')=>{if(!ok)fail(msg);};
const utf=new TextDecoder('utf-8',{fatal:true});
const decode=bytes=>{try{return utf.decode(bytes);}catch{fail('Only UTF-8 package names and XML are supported.');}};
const D='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P='http://schemas.openxmlformats.org/package/2006/relationships';
const O='http://www.idpf.org/2007/opf';
const C='urn:oasis:names:tc:opendocument:xmlns:container';
const cap=(s,n=800)=>String(s??'').slice(0,n);
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
 return n;
});
function crc32(bytes){
 let c=0xffffffff;
 for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];
 return (c^0xffffffff)>>>0;
}

export function inspectPackageZip(bytes){
 need(bytes instanceof Uint8Array&&bytes.length>=22&&bytes.length<=FILE_CAP,'Choose a ZIP package no larger than 10 MB.');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u=(n)=>d.getUint16(n,true),g=(n)=>d.getUint32(n,true);
 let end=-1;
 for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--){
  if(g(p)===0x06054b50&&p+22+u(p+20)===bytes.length){end=p;break}
 }
 need(end>=0&&u(end+4)===0&&u(end+6)===0&&u(end+8)===u(end+10),'Multi-disk, ZIP64, and malformed packages are not supported.');
 const count=u(end+10),size=g(end+12),start=g(end+16);
 need(count<=ENTRY_CAP&&start+size===end,'Malformed archive, unsupported ZIP64, or too many package parts.');
 const paths=new Map();
 let pos=start,total=0;
 for(let i=0;i<count;i++){
  need(pos+46<=end&&g(pos)===0x02014b50);
  const flags=u(pos+8),method=u(pos+10),crc=g(pos+16),compressed=g(pos+20),expanded=g(pos+24),nameLen=u(pos+28),extra=u(pos+30),comment=u(pos+32),off=g(pos+42);
  const next=pos+46+nameLen+extra+comment;
  need(next<=end&&nameLen>0&&nameLen<=1024&&u(pos+34)===0&&compressed!==0xffffffff&&expanded!==0xffffffff&&off!==0xffffffff);
  const name=decode(bytes.subarray(pos+46,pos+46+nameLen));
  need(!/[\\:\x00-\x1f]/.test(name)&&!name.startsWith('/')&&!name.split('/').slice(0,-1).some(x=>!x||x==='.'||x==='..')&&!['.','..'].includes(name.split('/').at(-1))&&!paths.has(name),'Package contains duplicate or unsafe member names.');
  paths.set(name,{flags,method,crc,compressed,expanded,off});pos=next;
 }
 need(pos===end);
 return {paths,read(name){
  const rec=paths.get(name);if(!rec)return null;
  const {flags,method,crc,compressed,expanded,off}=rec;
  need(!(flags&0x2041)&&[0,8].includes(method),'This package uses an unsupported compression or encryption method.');
  need(compressed<=XML_CAP&&expanded<=XML_CAP&&total+expanded<=TOTAL_CAP,'Selected package parts exceed the inspection limit.');
  need(off+30<=start&&g(off)===0x04034b50&&u(off+6)===flags&&u(off+8)===method);
  const nameEnd=off+30+u(off+26),data=nameEnd+u(off+28);
  need(data+compressed<=start&&decode(bytes.subarray(off+30,nameEnd))===name);
  const raw=bytes.subarray(data,data+compressed);
  if(method===0){need(compressed===expanded&&crc32(raw)===crc);total+=expanded;return raw;}
  const out=new Uint8Array(expanded);
  let used=0;
  const stream=new Inflate((chunk)=>{
    need(used+chunk.length<=expanded,'A package part expanded beyond its declared size.');
    out.set(chunk,used);used+=chunk.length;
  });
  for(let i=0;i<raw.length;i+=256)stream.push(raw.subarray(i,i+256),i+256>=raw.length);
  need(used===expanded&&crc32(out)===crc,'A package part did not match its declared size or integrity.');
  total+=used;return out;
 }};
}
function xml(archive,name,required=true){
 const bytes=archive.read(name);
 if(!bytes){if(required)fail('Missing package XML: '+cap(name));return null;}
 const src=decode(bytes);
 need(!/<!\s*(?:DOCTYPE|ENTITY)/i.test(src),'DTD and entity declarations are not supported.');
 need(typeof DOMParser==='function','Open this tool in a browser with XML parsing support.');
 const doc=new DOMParser().parseFromString(src,'application/xml');
 need(!doc.getElementsByTagName('parsererror').length,'Malformed package XML: '+cap(name));return doc;
}
const all=(node,ns,local)=>Array.from(node.getElementsByTagNameNS(ns,local));
const content=(node,ns,local)=>all(node,ns,local).map(e=>e.textContent??'').join('');
const attr=(node,key)=>node.getAttribute(key)??'';

export function listDocxLinks(bytes){
 const zip=inspectPackageZip(bytes);
 need(zip.paths.has('word/document.xml'),'No main Word document part was found.');
 const parts=[...zip.paths.keys()].filter(x=>/^word\/(?:document|header[0-9]+|footer[0-9]+|footnotes|endnotes|comments)\.xml$/.test(x)).sort();
 need(parts.length<=50,'This DOCX has more than 50 supported text parts.');
 const links=[];
 for(const file of parts){
  const doc=xml(zip,file),table=new Map();
  need(doc.documentElement.namespaceURI===D,'Only Transitional WordprocessingML parts are supported.');
  const rel=xml(zip,'word/_rels/'+file.slice(5)+'.rels',false);
  if(rel)for(const item of all(rel,P,'Relationship')){
   const id=attr(item,'Id');
   if(id) table.set(id,table.has(id)?null:{type:attr(item,'Type'),target:cap(attr(item,'Target'),2000),mode:attr(item,'TargetMode')});
  }
  for(const h of all(doc,D,'hyperlink')){
   need(links.length<1500,'This file contains over 1,500 supported links.');
   const label=cap(content(h,D,'t'),500);
   const id=h.getAttributeNS(R,'id'), anchor=h.getAttributeNS(D,'anchor'), r=id?table.get(id):null;
   links.push({part:file,label,target:r?.type===R+'/hyperlink'?r.target:null,anchor:anchor?cap(anchor):null,relationshipId:id?cap(id):null,kind:id?(r?.type===R+'/hyperlink'?(r.mode==='External'?'external':'package'):'missing-or-not-hyperlink'):anchor?'bookmark':'unresolved'});
  }
 }
 return {partsScanned:parts.length,count:links.length,links,note:'Inspects explicit w:hyperlink elements in common Transitional DOCX text parts only; HYPERLINK fields, Strict DOCX namespaces, and other custom parts are not included. Targets are not opened.'};
}
function archiveLink(packagePart,href){
 if(!href||/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(href)||href.includes('?'))return null;
 const parent=packagePart.split('/').slice(0,-1),p=href.split('#',1)[0];
 if(!p)return null;
 for(const seg of p.split('/')){
  let x;try{x=decodeURIComponent(seg);}catch{return null;}
  if(!x||/[\\/:\x00-\x1f]/.test(x))return null;
  if(x==='.')continue;
  if(x==='..'){if(!parent.length)return null;parent.pop();}
  else parent.push(x);
 }
 return parent.join('/');
}
export function auditEpubSpine(bytes){
 const zip=inspectPackageZip(bytes);
 const mime=zip.read('mimetype');
 need(mime&&decode(mime)==='application/epub+zip','Missing or incorrect EPUB mimetype.');
 const container=xml(zip,'META-INF/container.xml');
 const rootfiles=all(container,C,'rootfile');
 need(rootfiles.length>0&&rootfiles.length<=8,'Expected one to eight package documents in the EPUB container.');
 const reports=[];
 for(const rf of rootfiles){
  const file=attr(rf,'full-path');
  need(file&&zip.paths.has(file),'The EPUB container points to a missing package document.');
  const doc=xml(zip,file);
  need(doc.documentElement.localName==='package'&&doc.documentElement.namespaceURI===O,'Expected an OPF package document.');
  const manifest=all(doc,O,'manifest'),spine=all(doc,O,'spine');
  need(manifest.length===1&&spine.length===1,'Expected one OPF manifest and one spine.');
  const items=all(manifest[0],O,'item'), refs=all(spine[0],O,'itemref');
  need(items.length<=2000&&refs.length<=2000,'Too many EPUB manifest or spine records.');
  const ids=new Map(), findings=[];
  let issueCount=0;
  const issue=(code,id,detail)=>{
   issueCount++;
   if(findings.length<200)findings.push({code,id:cap(id),detail:cap(detail)});
  };
  for(const item of items){
   const id=attr(item,'id'),href=attr(item,'href'),mediaType=attr(item,'media-type'),path=archiveLink(file,href);
   if(!id)issue('missing-manifest-id',id,href);
   else if(ids.has(id)){issue('duplicate-manifest-id',id,href);ids.set(id,null);}
   else ids.set(id,{path,mediaType});
   if(!mediaType)issue('missing-media-type',id,href);
   if(!path)issue('nonlocal-or-invalid-href',id,href);
   else if(!zip.paths.has(path)||path.endsWith('/'))issue('missing-manifest-file',id,path);
  }
  for(const item of refs){
   const id=attr(item,'idref');
   if(!id||!ids.has(id))issue('unresolved-spine-idref',id,'No corresponding manifest ID.');
   else if(!ids.get(id))issue('ambiguous-spine-idref',id,'Manifest ID is not unique.');
   else if(!ids.get(id).path||!zip.paths.has(ids.get(id).path)||ids.get(id).path.endsWith('/'))issue('unavailable-spine-part',id,'The chapter file is not present locally.');
  }
  if(!refs.length)issue('empty-spine','','No items in the reading order.');
  reports.push({packagePart:file,manifestItems:items.length,spineItems:refs.length,issueCount,findings,truncated:issueCount>findings.length});
 }
 return {packages:reports,note:'Local manifest/spine consistency checks only. Non-local references are reported and never opened. This is not an EPUBCheck or accessibility-conformance result.'};
}
async function local(files,fn){
 const f=files?.[0];need(files?.length===1&&f.size<=FILE_CAP,'Choose one ZIP-based document no larger than 10 MB.');
 return JSON.stringify(fn(new Uint8Array(await f.arrayBuffer())),null,2);
}
export const pmDocTools=[
 {id:'docx-hyperlink-inventory',name:'List hyperlinks in a DOCX',group:'Document & research lab',sub:'Review',
 aliases:'Word docx audit hyperlinks bookmarks anchor link destinations relationship targets',
 hint:'Report explicit Word hyperlink labels, targets, and internal bookmarks from common DOCX text parts. Files stay on your device. URLs are never opened. Up to 10 MB.',
 file:true,accept:'.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',run:files=>local(files,listDocxLinks)},
 {id:'epub-manifest-spine-audit',name:'Check EPUB manifest and spine links',group:'Document & research lab',sub:'Review',
 aliases:'ebook EPUB package OPF audit manifest spine broken missing chapter idrefs local QA',
 hint:'Check whether named ebook files and reading-order IDs resolve inside the EPUB. Files stay on your device. URLs are never opened. Not a full EPUBCheck validation. Up to 10 MB.',
 file:true,accept:'.epub,application/epub+zip',run:files=>local(files,auditEpubSpine)}
];
