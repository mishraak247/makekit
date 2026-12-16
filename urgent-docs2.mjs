import { inspectPackageZip } from './pm-doc-tools.mjs';
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const oneMax=10_000_000;
const decoder=new TextDecoder('utf-8',{fatal:true});
const need=(x,msg)=>{if(!x)throw new Error(msg);};
const clip=(s,n=240)=>String(s??'').slice(0,n);
const els=(root,ns,name)=>Array.from(root.getElementsByTagNameNS(ns,name));
function xml(zip,part,ns,tag){
 const bytes=zip.read(part);
 need(bytes,'Required XML part is missing: '+clip(part));let str;
 try{str=decoder.decode(bytes);}catch{throw new Error('Only UTF-8 XML is supported.');}
 need(!/<!\s*(?:DOCTYPE|ENTITY)/i.test(str),'DTD and entity declarations are not supported.');
 const doc=new DOMParser().parseFromString(str,'application/xml'),root=doc.documentElement;
 need(!doc.getElementsByTagName('parsererror').length&&root.namespaceURI===ns&&(!tag||root.localName===tag),'Malformed or unsupported package XML: '+clip(part));
 return root;
}
function slidePart(target){
 if(!target||(/[?#]/.test(target)))return null;
 const absolute=target.startsWith('/'),parts=absolute?[]:['ppt'];
 for(const raw of (absolute?target.slice(1):target).split('/')){
  let p;try{p=decodeURIComponent(raw);}catch{return null;}
  if(!p||/[\x00-\x1f\\/:?#]/.test(p))return null;
  if(p==='.')continue;
  if(p==='..'){if(!parts.length)return null;parts.pop();continue;}
  parts.push(p);
 }
 return parts.join('/');
}
function slideState(root){
 const v=root.getAttribute('show')?.trim();
 if(v==null||v==='1'||v==='true')return 'visible';
 if(v==='0'||v==='false')return 'hidden';
 return 'unresolved';
}
export function findHiddenSlides(bytes){
 const zip=inspectPackageZip(bytes);
 const presentation=xml(zip,'ppt/presentation.xml',P,'presentation');
 const slideLists=Array.from(presentation.children).filter(e=>e.namespaceURI===P&&e.localName==='sldIdLst');
 need(slideLists.length<=1,'More than one slide list was found.');
 const slides=slideLists.length?Array.from(slideLists[0].children).filter(e=>e.namespaceURI===P&&e.localName==='sldId'):[];
 need(slides.length<=300,'This presentation has more than 300 slides.');
 const links=new Map(), readings=new Map();
 if(slides.length){
  const rels=xml(zip,'ppt/_rels/presentation.xml.rels',PKG,'Relationships');
  for(const r of els(rels,PKG,'Relationship')){
   const id=r.getAttribute('Id');
   if(id)links.set(id,links.has(id)?null:r);
  }
 }
 const hidden=[], unresolved=[];
 for(const [i,s] of slides.entries()){
  const id=s.getAttributeNS(R,'id'), r=links.get(id), mode=r?.getAttribute('TargetMode');
  const path=(r?.getAttribute('Type')===R+'/slide'&&(!mode||mode==='Internal'))?slidePart(r.getAttribute('Target')):null;
  const entry={slideNumber:i+1,slideId:clip(s.getAttribute('id')),relationshipId:clip(id),part:path?clip(path):null};
  if(!path||!zip.paths.has(path)||path.endsWith('/')){unresolved.push({...entry,reason:'Slide relationship missing, ambiguous, nonlocal or invalid.'});continue;}
  if(!readings.has(path))readings.set(path,slideState(xml(zip,path,P,'sld')));
  const state=readings.get(path);
  if(state==='hidden')hidden.push(entry);
  if(state==='unresolved')unresolved.push({...entry,reason:'Invalid slide show attribute.'});
 }
 return {slideCount:slides.length,hiddenCount:hidden.length,hidden,unresolved,note:'Checks the Transitional PowerPoint main slide list in presentation order. Show defaults to visible when absent. Custom shows and animation state are not included.'};
}
const wordKinds=new Map([
 ['ins','insertion'],['del','deletion'],['moveFrom','move-from'],['moveTo','move-to'],
 ['pPrChange','paragraph-format'],['rPrChange','run-format'],['tblPrChange','table-format'],
 ['tblGridChange','table-grid'],['trPrChange','table-row-format'],['tcPrChange','table-cell-format'],
 ['sectPrChange','section-format'],['cellIns','table-cell-insertion'],['cellDel','table-cell-deletion'],['cellMerge','table-cell-merge']
]);
export function listWordRevisions(bytes){
 const zip=inspectPackageZip(bytes);
 need(zip.paths.has('word/document.xml'),'Main Word document part is missing.');
 const parts=[...zip.paths.keys()].filter(p=>/^word\/(?:document|header[0-9]+|footer[0-9]+|footnotes|endnotes|comments)\.xml$/.test(p)).sort();
 need(parts.length<=50,'This DOCX has more than 50 supported text parts.');
 const entries=[], counts={};
 for(const part of parts){
  const root=xml(zip,part,W,part==='word/document.xml'?'document':undefined);
  for(const e of els(root,W,'*')){
   const kind=wordKinds.get(e.localName);
   if(!kind)continue;
   need(entries.length<1500,'This file has more than 1,500 supported tracked revision markers.');
   counts[kind]=(counts[kind]||0)+1;
   entries.push({part,type:kind,author:clip(e.getAttributeNS(W,'author')),date:clip(e.getAttributeNS(W,'date')),id:clip(e.getAttributeNS(W,'id'))});
  }
 }
 return {partsScanned:parts.length,markerCount:entries.length,counts,entries,note:'Counts common stored Transitional Word revision markers, not logical edit groups. Includes author metadata but not edited content. Does not accept, reject or remove changes.'};
}
async function local(files,fn){
 const f=files?.[0];need(files?.length===1&&f?.size<=oneMax,'Choose one Office package no larger than 10 MB.');
 return JSON.stringify(fn(new Uint8Array(await f.arrayBuffer())),null,2);
}
export const urgentDocs2Tools=[
 {id:'pptx-hidden-slide-inventory',name:'List hidden PowerPoint slides',group:'Document & research lab',sub:'Review',
 aliases:'PPTX hidden skipped slides publishing review presentation show list',
 hint:'Find slides marked hidden and list their positions in the normal deck order. Runs locally. Transitional PPTX up to 10 MB and 300 slides; unusually large parts may be rejected.',
 file:true,accept:'.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',run:files=>local(files,findHiddenSlides)},
 {id:'docx-tracked-revision-inventory',name:'Audit tracked changes in a DOCX',group:'Document & research lab',sub:'Review',
 aliases:'Word tracked changes revision markup reviewer attribution insertions deletions compare',
 hint:'List common stored track-change markers and authors without showing edited text or changing the document. Runs locally. Transitional DOCX up to 10 MB.',
 file:true,accept:'.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',run:files=>local(files,listWordRevisions)}
];
