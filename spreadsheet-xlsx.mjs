import {Unzip,UnzipInflate} from 'fflate';
const MB=1048576, cap=(v,m)=>{if(!v)throw Error(m)};
const NS=['http://schemas.openxmlformats.org/spreadsheetml/2006/main','http://purl.oclc.org/ooxml/spreadsheetml/main'];
const REL='http://schemas.openxmlformats.org/package/2006/relationships';
const DOC=['http://schemas.openxmlformats.org/officeDocument/2006/relationships','http://purl.oclc.org/ooxml/officeDocument/relationships'];
const kids=(e,n)=>Array.from(e?.children??[]).filter(c=>c.localName===n&&c.namespaceURI===e.namespaceURI), first=(e,n)=>kids(e,n)[0];
function xml(bytes,name,ns){
 cap(bytes,'Missing XLSX part: '+name);
 const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 cap(!/<!DOCTYPE|<!ENTITY/i.test(s),'XML document types are unsupported.');
 const el=new DOMParser().parseFromString(s,'application/xml').documentElement;
 cap(el?.localName===name&&ns.includes(el.namespaceURI),'Invalid XLSX XML: '+name);return el;
}
function extract(bytes,wants,signal){
 const items=new Map(),started=new Set();let entries=0,expanded=0;
 const u=new Unzip(e=>{
  cap(++entries<=4000,'Too many ZIP entries.');
  if(!wants.has(e.name))return;
  cap(!started.has(e.name),'Duplicate XLSX part.');started.add(e.name);
  let size=0;const chunks=[];
  e.ondata=(error,b,end)=>{if(error)throw error;size+=b.length;expanded+=b.length;
   cap(size<=8*MB&&expanded<=12*MB,'Expanded workbook XML exceeds the limit.');
   if(b.length)chunks.push(b);
   if(end){const value=new Uint8Array(size);let k=0;for(const x of chunks){value.set(x,k);k+=x.length;}items.set(e.name,value);}
  };
  e.start();
 });
 u.register(UnzipInflate);
 for(let i=0;i<bytes.length;i+=4096){signal?.throwIfAborted();u.push(bytes.subarray(i,i+4096),i+4096>=bytes.length);}
 cap(started.size===items.size,'Truncated XLSX ZIP part.');return items;
}
const isType=(e,t)=>DOC.some(n=>e?.getAttribute('Type')===n+'/'+t);
function path(e,t){
 cap(isType(e,t)&&[null,'Internal'].includes(e.getAttribute('TargetMode')),'Missing or external '+t+' relationship.');
 const target=e.getAttribute('Target')??'';
 cap(/^\/?[a-z0-9_.\/-]+$/i.test(target),'Unsupported workbook part path.');
 const p=target.startsWith('/')?[]:['xl'];
 for(const a of target.replace(/^\//,'').split('/')){
  if(a==='..'){cap(p.length,'Workbook path escapes the ZIP.');p.pop();}
  else {cap(a&&a!=='.','Invalid workbook part path.');p.push(a);}
 }
 return p.join('/');
}
const decode=s=>s.replace(/_x([a-f0-9]{4})_/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
const rich=e=>decode(Array.from(e?.children??[]).filter(x=>x.namespaceURI===e.namespaceURI).map(x=>x.localName==='t'?x.textContent:x.localName==='r'?(first(x,'t')?.textContent??''):'').join(''));
const formulaText=/^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠]|^[\p{Zs}\p{Cf}]*[\t\r\n]/u;
export function sheetCsv(bytes,selection='',signal){
 cap(bytes.length>0&&bytes.length<=8*MB,'Choose one XLSX workbook under 8 MB.');
 const w='xl/workbook.xml',r='xl/_rels/workbook.xml.rels',base=extract(bytes,new Set([w,r]),signal);
 const doc=xml(base.get(w),'workbook',NS),rels=new Map();
 for(const e of kids(xml(base.get(r),'Relationships',[REL]),'Relationship')){const id=e.getAttribute('Id');cap(id&&!rels.has(id),'Invalid relationship ID.');rels.set(id,e);}
 const sheets=kids(first(doc,'sheets'),'sheet');cap(sheets.length&&sheets.length<=500,'No supported worksheets.');
 const named=selection.trim(),sheet=named?(sheets.find(e=>e.getAttribute('name')===selection)??sheets.find(e=>e.getAttribute('name')===named)):sheets.find(e=>[null,'visible'].includes(e.getAttribute('state'))&&isType(rels.get(DOC.map(n=>e.getAttributeNS(n,'id')).find(Boolean)),'worksheet'));
 cap(sheet,'Worksheet not found. Names: '+sheets.slice(0,25).map(e=>e.getAttribute('name')).join(', '));
 const dest=path(rels.get(DOC.map(n=>sheet.getAttributeNS(n,'id')).find(Boolean)),'worksheet');
 const sharedRel=[...rels.values()].find(e=>isType(e,'sharedStrings')), shared=sharedRel?path(sharedRel,'sharedStrings'):null;
 const data=extract(bytes,new Set([dest,...(shared?[shared]:[])]),signal);
 const strings=shared?kids(xml(data.get(shared),'sst',NS),'si').map(rich):[];
 const sd=first(xml(data.get(dest),'worksheet',NS),'sheetData');cap(sd,'Worksheet has no cell table.');
 const cells=new Map();let rows=0,columns=0,missingCaches=0,escaped=0,safetySize=0;
 for(const row of kids(sd,'row'))for(const c of kids(row,'c')){
  const m=(c.getAttribute('r')??'').match(/^([A-Z]{1,3})([1-9]\d{0,5})$/);cap(m,'Invalid or unsupported cell address.');
  const i=Number(m[2]), j=[...m[1]].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0);
  rows=Math.max(rows,i);columns=Math.max(columns,j);
  cap(rows<=10000&&columns<=300&&rows*columns<=250000,'Worksheet range exceeds the export limit.');
  const k=i*301+j;cap(!cells.has(k),'Duplicate cell address.');
  const lex=first(c,'v'), f=first(c,'f'), type=c.getAttribute('t')||'n';let v=lex?.textContent??'',trusted=false;
  if(f&&(!lex||v===''&&type!=='str')){missingCaches++;v='';}
  else if(type==='inlineStr'&&!f)v=rich(first(c,'is'));
  else if(type==='s'&&lex){cap(/^\d{1,8}$/.test(v)&&Number(v)<strings.length,'Invalid shared-string index.');v=strings[Number(v)];}
  else if(type==='b'&&lex){cap(v==='0'||v==='1','Invalid Boolean cell.');v=v==='1'?'TRUE':'FALSE';}
  else if(type==='n'&&v){cap(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)&&Number.isFinite(Number(v)),'Invalid numeric cell.');trusted=true;}
  else if(type==='str')v=decode(v);
  else cap(['n','b','s','inlineStr','e','d'].includes(type),'Unsupported worksheet cell type.');
  if(!trusted&&formulaText.test(v)){v="'"+v;escaped++;}
  // Reject XML-encoded NULs rather than write ambiguous CSV data.
  cap(!v.includes('\0'),'Worksheet contains unsupported NUL text.');
  safetySize+=v.length;cap(safetySize<=8*MB,'CSV output exceeds 8 MB.');
  cells.set(k,v);
 }
 const chunks=[];let length=0;
 for(let i=1;i<=rows;i++){
  const ls=[];for(let j=1;j<=columns;j++)ls.push('"'+(cells.get(i*301+j)??'').replaceAll('"','""')+'"');
  const line=ls.join(',')+'\r\n';length+=line.length;cap(length<=8*MB,'CSV output exceeds 8 MB.');chunks.push(line);
 }
 const csv=chunks.join('');cap(new TextEncoder().encode(csv).length<=8*MB,'CSV output exceeds 8 MB.');
 return {csv,sheetName:sheet.getAttribute('name'),rows,columns,missingCaches,escaped};
}
export const spreadsheetXlsxTools=[{id:'xlsx-sheet-csv',name:'Excel worksheet to CSV',group:'Data workbench',sub:'Spreadsheets',file:true,accept:'.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',param:'Exact worksheet name (blank = first visible)',hint:'Local XLSX export. Number/date formatting is not copied. For leading zeros, import the exported column as Text in Excel. Formula results are taken only from stored caches.',offlineExport:false,async run(files,input,{signal}={}){
 cap(files.length===1&&files[0].size<=8*MB,'Choose one XLSX workbook under 8 MB.');
 const x=sheetCsv(new Uint8Array(await files[0].arrayBuffer()),input,signal);
 const name=x.sheetName.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,60)||'worksheet';
 return {blob:new Blob([x.csv],{type:'text/csv;charset=utf-8'}),name:name+'.csv',message:`${x.sheetName}: ${x.rows} rows × ${x.columns} columns. ${x.missingCaches} formulas with no saved result exported blank; ${x.escaped} formula-like text cells escaped.`};
}}];
