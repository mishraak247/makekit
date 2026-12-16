const CAP=2_000_000, HEADER_CAP=32_768, PART_CAP=40, PREVIEW_CAP=30_000;
const need=(ok,message)=>{if(!ok)throw new Error(message);};
function binary(bytes){
 let text='';
 for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return text;
}
function entity(raw){
 const empty=raw.startsWith('\n');
 const pos=empty?0:raw.indexOf('\n\n');
 need(pos>=0&&pos<=HEADER_CAP,'A MIME entity is missing its header separator or exceeds 32 KB of headers.');
 const headers=new Map();
 const head=raw.slice(0,pos).replace(/\n[\t ]+/g,' ');
 for(const line of head?head.split('\n'):[]){
  const m=/^([!-9;-~]+):[\t ]*(.*)$/.exec(line);
  need(m,'Invalid MIME header line.');
  const name=m[1].toLowerCase();
  if(!['content-type','content-disposition','content-transfer-encoding'].includes(name))continue;
  need(!headers.has(name),'Duplicate MIME content header: '+name+'.');
  headers.set(name,m[2].trim());
 }
 return {body:raw.slice(pos+(empty?1:2)),headers};
}
function media(value){
 const main=value.split(';',1)[0].trim().toLowerCase();
 const params=new Map();
 const re=/\s*;\s*([\w!#$%&'*+.\-^\x60|~]+)\s*=\s*(?:"((?:\\[\x20-\x7e]|[^"\\])*)"|([^\s;]+))/gy;
 re.lastIndex=value.indexOf(';');
 while(re.lastIndex>0&&re.lastIndex<value.length){
  const start=re.lastIndex;
  const m=re.exec(value);
  if(!m||re.lastIndex<=start){throw new Error('Invalid or unsupported MIME parameter syntax.');}
  const key=m[1].toLowerCase();
  need(!params.has(key),'Duplicate MIME parameter: '+key+'.');
  params.set(key,(m[2]??m[3]).replace(/\\(.)/g,'$1'));
 }
 return {main,params};
}
function splitParts(raw,boundary){
 need(boundary&&boundary.length<=70&&/^[0-9A-Za-z'()+_,./:=? -]+$/.test(boundary)&&!boundary.endsWith(' '),'Missing or unsupported multipart boundary.');
 const parts=[];let start=-1,closed=false;
 const lines=/[^\n]*(?:\n|$)/g, mark='--'+boundary;
 for(const m of raw.matchAll(lines)){
  const original=m[0]; if(!original)break;
  if(!original.startsWith(mark))continue;
  const line=original.replace(/[\t \n]+$/g,'');
  if(line!==mark&&line!==mark+'--')continue;
  if(start>=0){
   need(parts.length<PART_CAP,'This message has more than 40 direct alternatives.');
   const end=m.index>start&&raw[m.index-1]==='\n'?m.index-1:m.index;
   parts.push(raw.slice(start,end));
  }
  if(line===mark+'--'){closed=true;break}
  start=m.index+original.length;
 }
 need(closed&&parts.length,'No complete multipart body was found.');
 return parts;
}
function quoted(raw){
 const match=/=(?:\n|[\da-fA-F]{2})/g;
 let i=0,out=[];
 for(const m of raw.matchAll(match)){
  const before=raw.slice(i,m.index);
  need(!before.includes('='),'Malformed quoted-printable body.');
  out.push(before);
  if(m[0]!=='=\n')out.push(String.fromCharCode(parseInt(m[0].slice(1),16)));
  i=m.index+m[0].length;
 }
 const tail=raw.slice(i);need(!tail.includes('='),'Malformed quoted-printable body.');out.push(tail);
 return out.join('');
}
function decodeText(body,encoding,charset){
 let text=body;
 if(encoding==='base64'){
  const clean=body.replace(/[\n \t]/g,'');
  need(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(clean),'Malformed base64 body.');
  text=atob(clean);
 }else if(encoding==='quoted-printable')text=quoted(body);
 else need(['7bit','8bit'].includes(encoding),'Unsupported transfer encoding: '+encoding.slice(0,90)+'.');
 const cs=charset.toLowerCase(), bytes=Uint8Array.from(text,c=>c.charCodeAt(0));
 if(['us-ascii','ascii'].includes(cs)){
  need(!bytes.some(b=>b>127),'Body has non-ASCII bytes with an ASCII or missing charset.');
  return text;
 }
 let decoder;
 try{decoder=new TextDecoder(cs,{fatal:true});}catch{throw new Error('Unsupported body charset: '+charset.slice(0,90)+'.');}
 return decoder.decode(bytes);
}
export function reviewEmlAlternatives(bytes){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=CAP,'Choose an EML file between 1 byte and 2 MB.');
 const raw=binary(bytes).replace(/\r\n/g,'\n');
 need(!raw.includes('\r')&&!raw.includes('\x00'),'This EML contains unsupported raw carriage returns or NUL bytes.');
 const main=entity(raw);
 const top=media(main.headers.get('content-type')||'text/plain');
 let entities;
 if(top.main==='multipart/alternative'){
  need(!main.headers.has('content-transfer-encoding')||['7bit','8bit'].includes(main.headers.get('content-transfer-encoding').toLowerCase()),'Encoded multipart containers are not supported.');
  entities=splitParts(main.body,top.params.get('boundary')).map(entity);
 }else{
  need(['text/plain','text/html'].includes(top.main),'Only top-level multipart/alternative or single text/plain or text/html messages are supported.');
  entities=[main];
 }
 const parts=entities.map(({body,headers},i)=>{
  const index=i+1;
  const {main:type,params}=media(headers.get('content-type')||'text/plain');
  const disp=media(headers.get('content-disposition')||'inline');
  const isFile=disp.main!=='inline'||[...disp.params.keys()].some(p=>p==='filename'||p.startsWith('filename*'))||[...params.keys()].some(p=>p==='name'||p.startsWith('name*'));
  if(isFile||!['text/plain','text/html'].includes(type))return {part:index,type:type.slice(0,100),status:'skipped',reason:isFile?'Attachment or filename metadata':'Unsupported media type or nested MIME'};
  const charset=params.get('charset')||'us-ascii', encoding=(headers.get('content-transfer-encoding')||'7bit').toLowerCase();
  try{
   const decoded=decodeText(body,encoding,charset);
   const cut=decoded.length>PREVIEW_CAP, preview=decoded.slice(0,PREVIEW_CAP);
   return {part:index,type,charset:charset.slice(0,100),encoding,status:'decoded',preview,truncated:cut};
  }catch(e){return {part:index,type,status:'undecodable',reason:String(e.message).slice(0,160)};}
 });
 return {type:top.main,partCount:parts.length,parts,note:'HTML alternatives are unrendered source text. Attachments, nested MIME, remote images and links are not opened. Shows up to 30,000 code units per body.'};
}
export const urgentEmlTools=[{
 id:'eml-alternative-reviewer',name:'Review plain-text and HTML email alternatives',group:'Document & research lab',sub:'Review',
 aliases:'EML MIME multipart alternative email body preview raw HTML plaintext multipart email import',
 hint:'Review direct text/HTML alternatives in an EML file as text. No attachments are loaded, and HTML isn’t rendered. Top-level multipart/alternative or single text body, up to 2 MB.',
 file:true,accept:'.eml,message/rfc822',
 run:async files=>{const f=files?.[0];need(files?.length===1&&f?.size<=CAP,'Choose one EML file up to 2 MB.');return JSON.stringify(reviewEmlAlternatives(new Uint8Array(await f.arrayBuffer())),null,2);}
}];
