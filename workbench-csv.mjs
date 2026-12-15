/** Browser-local CSV/TSV inspection, repair and spreadsheet-safe export. */
const BYTE_LIMIT=4*1024*1024, ROW_LIMIT=30000, COLUMN_LIMIT=250, CELL_LIMIT=300000, OUT_LIMIT=8*1024*1024;
const delimiters=[{char:',',name:'Comma (CSV)'},{char:'\t',name:'Tab (TSV)'},{char:';',name:'Semicolon'},{char:'|',name:'Pipe'}];
const allowed=new Set(['lowercase','uppercase','number','date','boolean']);
const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
const bad=m=>{throw new Error(m)};
const isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const trusted=new WeakMap();
const frozenRows=(rs)=>Object.freeze(rs.map(r=>Object.freeze(r)));
const BASE=Object.freeze({trim:false,dedup:false,escapeFormulas:true,normalize:Object.freeze({})});

export function validateCsvRecipe(options={}){
 if(!isObj(options))bad('CSV options must be an object.');
 const normalized={...BASE};
 for(const k of Object.keys(options))if(!own(BASE,k))bad('Unknown CSV option: '+k);
 for(const k of ['trim','dedup','escapeFormulas'])if(own(options,k)){
   if(typeof options[k]!=='boolean')bad(k+' must be true or false.');
   normalized[k]=options[k];
 }
 if(own(options,'normalize')){
   if(!isObj(options.normalize))bad('normalize must map exact header names to a normalization mode.');
   const entries=Object.entries(options.normalize);
   if(entries.length>COLUMN_LIMIT)bad('Too many normalization columns.');
   for(const [k,v] of entries)if(!allowed.has(v)||k.length>4096)bad('Invalid column normalization.');
   normalized.normalize=Object.freeze(Object.fromEntries(entries));
 }
 return Object.freeze(normalized);
}

async function readText(input){
 if(typeof input==='string'){
   if(input.length>BYTE_LIMIT||new TextEncoder().encode(input).length>BYTE_LIMIT)bad('Choose a text file up to 4 MB.');
   return {data:input.replace(/^\uFEFF/,''),sourceName:''};
 }
 if(!input||typeof input.arrayBuffer!=='function'||typeof input.size!=='number')bad('Choose a CSV or TSV file, or paste its text.');
 if(input.size>BYTE_LIMIT)bad('Choose a text file up to 4 MB.');
 const bytes=new Uint8Array(await input.arrayBuffer());
 if(bytes.length>BYTE_LIMIT)bad('Choose a text file up to 4 MB.');
 const enc=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
 let data;
 try{data=new TextDecoder(enc,{fatal:true}).decode(bytes)}catch{bad('This file is not valid UTF-8 or BOM-marked UTF-16. Export it as UTF-8 and try again.');}
 return {data,sourceName:typeof input.name==='string'?input.name.slice(0,240):''};
}

/* Peek just at the first record. Separators inside quoted fields do not vote.
   Each candidate is also parsed strictly when possible to resolve tied headers. */
function firstRecordVotes(s){
 const counts=new Map(delimiters.map(d=>[d.char,0]));
 let quoted=false;
 for(let i=0;i<s.length;i++){
   const c=s[i];
   if(c==='"'){
     if(quoted&&s[i+1]==='"'){i++;continue}
     quoted=!quoted;continue;
   }
   if(!quoted){
     if(c==='\r'||c==='\n')break;
     if(counts.has(c))counts.set(c,counts.get(c)+1);
   }
 }
 return counts;
}
function decodeCsv(s,delim,limit=Infinity){
 const rows=[];let row=[],part='',start=0,state=0,line=1,cells=0; // 0 new, 1 unquoted, 2 quoted, 3 closed
 const push=()=>{if(++cells>CELL_LIMIT)bad('CSV exceeds 300,000 cells.');row.push(part);part='';if(row.length>COLUMN_LIMIT)bad('CSV exceeds 250 columns.');};
 const record=()=>{push();if(rows.length&&row.length!==rows[0].length)bad('Record '+(rows.length+1)+' has '+row.length+' columns; expected '+rows[0].length+'.');rows.push(row);if(rows.length>ROW_LIMIT+1)bad('CSV exceeds 30,000 data rows.');row=[];state=0;};
 for(let i=0;i<s.length;i++){
   const c=s[i];
   if(state===2){
     if(c==='"'){
       part+=s.slice(start,i);
       if(s[i+1]==='"'){part+='"';i++;start=i+1;continue}
       state=3;
     }
     if(c==='\n'||c==='\r'&&s[i+1]!=='\n')line++;
     continue;
   }
   if(c===delim||c==='\r'||c==='\n'){
     if(state===1)part=s.slice(start,i);
     if(c===delim){push();state=0;start=i+1;continue}
     if(c==='\r'&&s[i+1]==='\n')i++;
     record();if(rows.length>=limit)return rows;
     start=i+1;line++;continue;
   }
   if(state===3)bad('Unexpected character after a closing quote on line '+line+'.');
   if(c==='"'){
     if(state===1)bad('Unexpected quote in an unquoted field on line '+line+'.');
     state=2;start=i+1;continue;
   }
   if(state===0){state=1;start=i}
 }
 if(state===2)bad('Unclosed quoted field at the end of the file.');
 if(state===1)part=s.slice(start);
 if(state||row.length)record();
 if(!rows.length)bad('The CSV is empty.');
 return rows;
}

function delimiterOf(data,sourceName){
 const votes=firstRecordVotes(data);
 let candidates=delimiters.filter(d=>votes.get(d.char)>0);
 if(!candidates.length)return /\.tsv$/i.test(sourceName)?delimiters[1]:delimiters[0];
 const priority=/\.tsv$/i.test(sourceName)?'\t':/\.csv$/i.test(sourceName)?',':'';
 candidates=candidates.sort((a,b)=>votes.get(b.char)-votes.get(a.char)||Number(b.char===priority)-Number(a.char===priority));
 for(const d of candidates){
   try{decodeCsv(data,d.char,24);return d}catch{/* Try another plausible delimiter. */}
 }
 return candidates[0];
}

export async function inspectCsv(fileOrText){
 const {data,sourceName}=await readText(fileOrText);
 if(!data)bad('The CSV is empty.');
 if(data.includes('\u0000'))bad('This file contains null characters and does not appear to be a valid text CSV.');
 const {char:delimiter,name:delimiterName}=delimiterOf(data,sourceName);
 const [raw,...table]=decodeCsv(data,delimiter);
 if(raw.every(h=>!h.trim()))bad('The first record must contain at least one column heading.');
 const headers=Object.freeze(raw),rows=frozenRows(table),warnings=[];
 if(headers.some(h=>!h.trim()))warnings.push('Some column headings are blank.');
 if(new Set(headers).size!==headers.length)warnings.push('Duplicate headings are preserved. Rename them in the source to normalize those columns.');
 const inspected=Object.freeze({delimiter,delimiterName,headers,rows,preview:Object.freeze(rows.slice(0,20)),totalRows:rows.length,totalColumns:headers.length,sourceName,warnings:Object.freeze(warnings)});
 trusted.set(inspected,sourceName);
 return inspected;
}

function decimal(s){
 const m=s.match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/);
 if(!m||m[0].length>150)return undefined;
 const exponent=Number(m[5]??0);
 if(!Number.isSafeInteger(exponent)||Math.abs(exponent)>80)return undefined;
 const int=m[2]??'',dec=m[3]??m[4]??'', digits=int+dec;
 let point=int.length+exponent,raw=digits;
 while(raw.length&&raw[0]==='0'){raw=raw.slice(1);point--;}
 if(!raw.length)return '0';
 raw=raw.replace(/0+$/,'');
 const out=point<=0?'0.'+'0'.repeat(-point)+raw:point>=raw.length?raw+'0'.repeat(point-raw.length):raw.slice(0,point)+'.'+raw.slice(point);
 return (m[1]==='-'?'-':'')+out;
}
function date(s){
 let y,m,d;
 const a=s.match(/^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/);
 if(!a)return undefined;
 [,y,,m,d]=a;
 const iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
 const t=Date.parse(iso);
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===iso?iso:undefined;
}
function normalize(value,how){
 if(how==='lowercase')return value.toLowerCase();
 if(how==='uppercase')return value.toUpperCase();
 const s=value.trim();
 if(!s)return value;
 if(how==='number')return decimal(s);
 if(how==='date')return date(s);
 if(how==='boolean'){
   if(/^(true|yes|1)$/i.test(s))return 'true';
   if(/^(false|no|0)$/i.test(s))return 'false';
 }
}
/* OWASP-relevant formula starters, including a leading control whitespace
   and fullwidth equivalents. A plain signed decimal is inert and preserved. */
const inertNumeric=/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;
function escapeFormula(value){
 return /^[\u0000-\u0020\u007f-\u009f\s\p{Cf}]*[=+\-@＝＋－＠]|^[\p{Zs}\p{Cf}]*[\t\r\n]/u.test(value)&&!inertNumeric.test(value)?"'"+value:value;
}
const quote=s=>/[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
function outputName(s){
 const safe=(s||'data').split(/[/\\]/).at(-1).replace(/\.[^.]*$/,'').replace(/[^a-zA-Z0-9 _-]/g,'-').replace(/^[- ]+|[- ]+$/g,'').slice(0,90);
 return (safe||'data')+'-clean.csv';
}
export function rescueCsv(inspected,options={}){
 if(!trusted.has(inspected))bad('Inspect the input file before cleaning it.');
 const opts=validateCsvRecipe(options), {headers:original,rows}=inspected;
 const rules=new Map(Object.entries(opts.normalize));
 for(const h of rules.keys()){
   const n=original.filter(x=>x===h).length;
   if(n!==1)bad('Normalization needs a unique existing column: '+h);
 }
 const report={inputRows:rows.length,outputRows:0,trimmedCells:0,duplicateRows:0,normalizedCells:0,skippedNormalizations:0,escapedCells:0};
 function clean(s,mode){
   if(opts.trim){
     const v=s.trim();
     if(v!==s)report.trimmedCells++;
     s=v;
   }
   if(mode){
     const v=normalize(s,mode);
     if(v===undefined)report.skippedNormalizations++;
     else if(v!==s){report.normalizedCells++;s=v}
   }
   return s;
 }
 function safe(s){
   if(!opts.escapeFormulas)return s;
   const next=escapeFormula(s);
   if(next!==s)report.escapedCells++;
   return next;
 }
 const headers=Object.freeze(original.map(s=>safe(clean(s))));
 const out=[],seen=new Set(),chunks=[];
 let length=0;
 const append=r=>{
   const line=r.map(quote).join(',')+'\r\n';
   length+=line.length;if(length>OUT_LIMIT)bad('The cleaned CSV exceeds the 8 MB output limit.');
   chunks.push(line);
 };
 append(headers);
 const modes=original.map(h=>rules.get(h));
 for(const row of rows){
   const r=row.map((s,i)=>clean(s,modes[i]));
   if(opts.dedup){
     const k=JSON.stringify(r);
     if(seen.has(k)){report.duplicateRows++;continue}
     seen.add(k);
   }
   const escaped=Object.freeze(r.map(safe));append(escaped);out.push(escaped);
 }
 report.outputRows=out.length;
 const csv=chunks.join('');
 if(new TextEncoder().encode(csv).length>OUT_LIMIT)bad('The cleaned CSV exceeds the 8 MB output limit.');
 return Object.freeze({csv,headers,rows:Object.freeze(out),preview:Object.freeze(out.slice(0,20)),report:Object.freeze(report),fileName:outputName(trusted.get(inspected))});
}
