/* Local CSV workflows. Does not evaluate formulas, contact services, or execute input. */
export const dataTools=[];
const err=m=>{throw Error(m)};
const render=x=>JSON.stringify(x,null,2);
const CAP=180000, LIMIT=2500, COLS=60, OUT=4000;
const cap=(s,limit=CAP)=>{if(typeof s!=='string'||s.length>limit)err('Use text under '+limit.toLocaleString()+' characters.');return s};
const csv=(source,delimiter=',')=>{
 const s=cap(source).replace(/^\uFEFF/,'');const rows=[];let row=[],field='',state=0;
 const add=()=>{row.push(field);if(row.length>COLS)err('Up to '+COLS+' columns are supported.');field='';state=0;};
 const end=()=>{add();rows.push(row);if(rows.length>LIMIT+1)err('Up to '+LIMIT+' data rows are supported.');row=[];};
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(state===1){if(c!=='"'){field+=c;continue}if(s[i+1]==='"'){field+='"';i++;continue}state=2;continue;}
  if(c===delimiter){add();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;end();continue;}
  if(state===2)err('Unexpected content after a closing quote.');
  if(c==='"'){if(field)err('Quote inside an unquoted CSV cell.');state=1;}else field+=c;
 }
 if(state===1)err('Unclosed CSV quote.');
 if(field||row.length||state===2)end();
 return rows;
};
const table=(s,delimiter=',')=>{
 const [h,...rows]=csv(s,delimiter);
 if(!h||h.some(c=>!c.trim())||new Set(h).size!==h.length)err('Include a header with unique, nonempty column names.');
 if(rows.some(r=>r.length!==h.length))err('Every row must have the same number of cells as the header.');
 return {h,rows};
};
const cell=s=>{const x=String(s??'');return /[,"\r\n]/.test(x)?'"'+x.replaceAll('"','""')+'"':x};
const out=(h,rs)=>{
 if(rs.length>OUT||h.length>COLS)err('Output would exceed the row or column limit. Filter or split the inputs.');
 const lines=[];let size=0;for(const r of [h,...rs]){const line=r.map(cell).join(',');size+=line.length+1;if(size>400000)err('Output exceeds 400,000 characters. Filter or split the inputs.');lines.push(line);}
 return lines.join('\n');
};
const object=s=>{try{const x=JSON.parse(cap(s,8000));if(!x||Array.isArray(x)||typeof x!=='object')err('Use a JSON object.');return x;}catch{err('Enter a valid JSON object as shown in the example.');}};
const idx=(h,n)=>{const i=h.indexOf(n);if(i<0)err('Unknown column: '+String(n).slice(0,80));return i;};
const ncols=(h,n)=>{const a=Array.isArray(n)?n:[n];if(!a.length||new Set(a).size!==a.length)err('Choose one or more distinct columns.');return a.map(x=>idx(h,x));};
const blank=x=>x.trim()==='';
const number=(x)=>{if(typeof x!=='string'||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(x.trim()))return null;const v=Number(x);return Number.isFinite(v)&&Math.abs(v)<=1e100?v:null;};
const needNum=x=>{const y=number(x);if(y===null)err('Expected finite numeric values.');return y;};
const format=x=>Number.isFinite(x)?Number(x.toPrecision(11)):null;
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sampleVariance=a=>{const m=avg(a);return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1);};
const median=a=>quantile(a,.5);
const quantile=(a,q)=>{const r=[...a].sort((x,y)=>x-y),i=(r.length-1)*q,b=Math.floor(i);return r[b]+(r[Math.ceil(i)]-r[b])*(i-b);};
const vec=s=>{const a=cap(s,18000).trim().split(/[\s,]+/).map(needNum);if(!a.length||a.length>LIMIT)err('Use at most '+LIMIT+' numbers.');return a;};
const key=(r,at)=>JSON.stringify(at.map(i=>r[i]));
const rnd=seed=>{if(!Number.isInteger(seed)||seed<0||seed>4294967295)err('Seed must be an integer from 0 to 4294967295.');let x=seed>>>0;return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};};
const shuffled=(a,random)=>{const r=[...a];for(let i=r.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[r[i],r[j]]=[r[j],r[i]];}return r;};
const sample='id,team,score,price,qty,tag\n1,red,82,2.50,4,a\n2,blue,91,4.25,1,b\n3,red,78,3.50,2,c\n4,blue,,6.00,2,b\n5,green,65,1.75,3,d';
const small='id,label\n1,Alpha\n2,Beta\n6,Zeta';
const coords='x,y\n1,3\n2,5\n3,7\n4,8\n5,11';
const dirty='id,name,qty\n1, Ada ,2\n1,Ada,2\n2,,\n3,Bea,5';
const nums='12, 13, 13, 15, 17, 20, 21, 24, 35';
const cfg=x=>JSON.stringify(x,null,2);
const make=(id,name,group,sub,example,run,hint,second)=>{const t={id:'lab-data-'+id,name,group,sub,example,run,hint,provider:'MakeKit'};if(second!==undefined){t.paired=true;t.example2=second;t.labelA='Input';t.labelB='Options or comparison input';}dataTools.push(t);};
const tab=(id,name,sub,fn,hint,options,ex=sample)=>make(id,name,'Data workbench',sub,ex,(s,p)=>fn(table(s),options===undefined?undefined:object(p)),hint,options===undefined?undefined:cfg(options));
const pair=(id,name,sub,fn,hint,a=sample,b=small)=>make(id,name,'Data workbench',sub,a,(s,t)=>fn(table(s),table(t)),hint,b);
const stats=(id,name,sub,fn,hint,a=nums,b)=>make(id,name,'Research math',sub,a,fn,hint,b);

tab('columns','Select and order CSV columns','Table preparation',({h,rows},{columns})=>{const ix=ncols(h,columns);return out(ix.map(i=>h[i]),rows.map(r=>ix.map(i=>r[i])));},'Keep only the listed columns, in your specified order.',{columns:['team','id','score']});
tab('rename','Rename CSV headers','Table preparation',({h,rows},{names})=>{if(!names||typeof names!=='object'||Array.isArray(names))err('Set names to an object mapping old headers to new ones.');for(const x of Object.keys(names))idx(h,x);const y=h.map(x=>Object.hasOwn(names,x)?names[x]:x);if(y.some(x=>typeof x!=='string'||!x.trim())||new Set(y).size!==y.length)err('New column names must be unique and nonempty.');return out(y,rows);},'Rename headers while keeping every value unchanged.',{names:{score:'exam_score',qty:'quantity'}});
tab('trim','Trim whitespace in CSV cells','Table preparation',({h,rows})=>out(h,rows.map(r=>r.map(x=>x.trim()))),'Remove accidental leading and trailing whitespace from cells.');
const comparison=(a,op,b)=>{
 switch(op){case'eq':return a===b;case'ne':return a!==b;case'contains':return a.toLowerCase().includes(b.toLowerCase());case'blank':return blank(a);case'notBlank':return !blank(a);case'gt':case'lt':case'ge':case'le':{const x=number(a),y=number(b);if(y===null)err('Numeric comparisons require a numeric value.');return x!==null&&(op==='gt'?x>y:op==='lt'?x<y:op==='ge'?x>=y:x<=y);}default:err('Unsupported comparison operator.');}
};
tab('filter','Filter CSV rows by conditions','Table preparation',({h,rows},{rules,mode='all'})=>{if(!Array.isArray(rules)||!rules.length||rules.length>12||!['all','any'].includes(mode))err('Choose 1–12 rules and mode all or any.');const a=rules.map(r=>{if(!r||!['eq','ne','contains','blank','notBlank','gt','lt','ge','le'].includes(r.op))err('Unsupported comparison rule.');return [idx(h,r.column),r.op,String(r.value??'')];});return out(h,rows.filter(r=>mode==='all'?a.every(([i,o,v])=>comparison(r[i],o,v)):a.some(([i,o,v])=>comparison(r[i],o,v))));},'Combine exact text, numeric, blank-cell, or contains filters. No spreadsheet formulas run.',{mode:'all',rules:[{column:'team',op:'eq',value:'red'},{column:'score',op:'ge',value:75}]});
tab('sort','Sort CSV by multiple columns','Table preparation',({h,rows},{by})=>{if(!Array.isArray(by)||!by.length||by.length>8)err('Choose 1–8 sort rules.');const a=by.map(r=>[idx(h,r.column),r.desc?-1:1,Boolean(r.numeric)]);const c=new Intl.Collator('en',{numeric:true});return out(h,[...rows].sort((x,y)=>{for(const [i,d,n]of a){if(blank(x[i])!==blank(y[i]))return blank(x[i])?1:-1;const u=number(x[i]),v=number(y[i]);const z=n&&u!==null&&v!==null?u-v:c.compare(x[i],y[i]);if(z)return z*d;}return 0;}));},'Sort ascending or descending with numeric and text keys. Blank values sort last.',{by:[{column:'team'},{column:'score',numeric:true,desc:true}]});
tab('replace','Replace exact CSV cell values','Table preparation',({h,rows},{column,from,to})=>{const i=idx(h,column);if(typeof from!=='string'||typeof to!=='string')err('Use text for from and to.');return out(h,rows.map(r=>r.map((v,j)=>j===i&&v===from?to:v)));},'Replace only exact values in one column, with no regex or formula execution.',{column:'team',from:'red',to:'Team Red'});
tab('fill','Fill blank CSV cells','Table preparation',({h,rows},{column,value})=>{const i=idx(h,column);if(typeof value!=='string'&&typeof value!=='number')err('Use text or a number as the fill value.');return out(h,rows.map(r=>r.map((v,j)=>j===i&&blank(v)?String(value):v)));},'Insert a fallback value only where a chosen column is blank.',{column:'score',value:'not recorded'});
tab('forward-fill','Forward-fill a CSV column','Table preparation',({h,rows},{column})=>{const i=idx(h,column);let last='';return out(h,rows.map(r=>r.map((v,j)=>j!==i?v:blank(v)?last:(last=v))));},'Fill each blank cell using the last nonblank value above it.',{column:'team'},'row,team\n1,Red\n2,\n3,Blue\n4,');
tab('drop-incomplete','Remove incomplete CSV rows','Table preparation',({h,rows},{required})=>{const a=ncols(h,required);return out(h,rows.filter(r=>a.every(x=>!blank(r[x]))));},'Remove rows missing any of the required fields.',{required:['id','score']});
tab('dedup','Deduplicate CSV rows by key','Table preparation',({h,rows},{key:keys,keep='first'})=>{if(!['first','last'].includes(keep))err('Keep first or last.');const a=ncols(h,keys),seen=new Set();let data=keep==='last'?[...rows].reverse():rows;data=data.filter(r=>{const k=key(r,a);if(seen.has(k))return false;seen.add(k);return true;});return out(h,keep==='last'?data.reverse():data);},'Deduplicate by one or more columns. Keep the first or last record.',{key:['id'],keep:'first'},dirty);
tab('row-numbers','Add a stable CSV row identifier','Table preparation',({h,rows},{name='row_id',first=1})=>{if(typeof name!=='string'||!name.trim()||h.includes(name)||!Number.isSafeInteger(first)||Math.abs(first)>1e12)err('Choose a new column name and a safe starting integer.');return out([name,...h],rows.map((r,i)=>[first+i,...r]));},'Add sequential IDs without changing existing columns.',{name:'row_id',first:1001});
tab('concat-cells','Combine CSV fields into one column','Table preparation',({h,rows},{columns,name,separator=' '})=>{if(typeof name!=='string'||!name.trim()||h.includes(name)||typeof separator!=='string'||separator.length>50)err('Choose an unused name and a short separator.');const a=ncols(h,columns);return out([...h,name],rows.map(r=>[...r,a.map(i=>r[i]).join(separator)]));},'Combine selected columns into a new derived field.',{columns:['team','tag'],name:'label',separator:'-'});
tab('split-cell','Split a CSV field into new columns','Table preparation',({h,rows},{column,separator,names})=>{const i=idx(h,column);if(typeof separator!=='string'||!separator||separator.length>50||!Array.isArray(names)||!names.length||names.some(v=>typeof v!=='string'||!v.trim()||h.includes(v))||new Set(names).size!==names.length)err('Choose a nonempty separator and distinct new column names.');return out([...h,...names],rows.map(r=>{const a=r[i].split(separator);return [...r,...names.map((_,j)=>j===names.length-1?a.slice(j).join(separator):a[j]??'')];}));},'Split a delimited field, keeping any remainder in the last new column.',{column:'name',separator:' ',names:['first','last']},'id,name\n1,Ada Lovelace\n2,Mary von Neumann');
tab('transpose','Transpose a CSV grid','Reshape & combine',({h,rows})=>{if(rows.length>=COLS)err('Transpose is limited to 59 input rows.');return out(['field',...rows.map((_,i)=>'row_'+(i+1))],h.map((x,i)=>[x,...rows.map(r=>r[i])]));},'Turn each input column into a row, preserving the original field names.');
tab('unpivot','Unpivot CSV from wide to long','Reshape & combine',({h,rows},{keep,metrics,name='metric',value='value'})=>{const a=ncols(h,keep),b=ncols(h,metrics);if(b.some(x=>a.includes(x))||![name,value].every(x=>typeof x==='string'&&x.trim())||name===value||a.some(i=>h[i]===name||h[i]===value))err('Choose disjoint key and metric columns, and distinct output names.');if(rows.length*b.length>OUT)err('The reshaped result would exceed '+OUT+' rows.');return out([...a.map(i=>h[i]),name,value],rows.flatMap(r=>b.map(i=>[...a.map(x=>r[x]),h[i],r[i]])));},'Turn columns such as monthly measurements into metric and value rows.',{keep:['id','team'],metrics:['price','qty']});
tab('excel-safe','Neutralize spreadsheet formulas in CSV','Data hygiene',({h,rows})=>{const safe=s=>/^[\t\r\n]|^\s*[=+\-@]/.test(s)&&number(s)===null?"'"+s:s;return out(h.map(safe),rows.map(row=>row.map(safe)));},'Prefix formula-like strings with an apostrophe for safer spreadsheet opening. Does not execute formulas. Negative numbers are retained as numbers.',undefined,'name,value\nDirect,-2\nExpression,=1+1\nHandle,@somebody');
tab('mask','Mask selected CSV columns','Data hygiene',({h,rows},{columns,replacement='[masked]'})=>{const a=ncols(h,columns);if(typeof replacement!=='string'||replacement.length>100)err('Use a replacement string at most 100 characters long.');return out(h,rows.map(r=>r.map((x,i)=>a.includes(i)&&!blank(x)?replacement:x)));},'Replace populated values in chosen columns. This does not inspect the rest of the file for personal data.',{columns:['tag']});
tab('rows-to-markdown','CSV to Markdown review table','Reshape & combine',({h,rows})=>{if(rows.length>300)err('Use 300 rows or fewer for a readable Markdown table.');const escape=s=>s.replaceAll('\\','\\\\').replaceAll('|','\\|').replace(/[\r\n]+/g,' ⏎ ').replace(/</g,'&lt;').replace(/>/g,'&gt;');const line=r=>'| '+r.map(escape).join(' | ')+' |';return [line(h),line(h.map(()=>'---')),...rows.map(line)].join('\n');},'Turn CSV data into a Markdown table with column headers, escaping pipe characters.');
make('delimited','Convert semicolon or pipe-separated tables','Data workbench','Reshape & combine','name;quantity\n"Apples; green";4\nPears;2',(s,p)=>{const {delimiter}=object(p);if(![';', '|', '\t'].includes(delimiter))err('Use a semicolon, pipe, or escaped tab delimiter.');const t=table(s,delimiter);return out(t.h,t.rows);},'Read semicolon-, pipe- or tab-delimited text with quoted fields and export standard CSV.',cfg({delimiter:';'}));
function join(a,b,mode){
 const name=a.h[0],bi=idx(b.h,name),second=new Map();
 const tail=b.h.filter((_,i)=>i!==bi);const tailIndices=b.h.map((_,i)=>i).filter(i=>i!==bi);
 const used=new Set(a.h),newHeads=tail.map(c=>{let x=c,j=2;while(used.has(x))x=c+'__'+j++;used.add(x);return x;});
 const match=new Set();for(const r of b.rows){if(blank(r[bi]))continue;const k=r[bi];if(!second.has(k))second.set(k,[]);second.get(k).push(r);}
 const result=[];const put=r=>{result.push(r);if(result.length>OUT)err('The join creates more than '+OUT+' rows. Deduplicate the key or filter your inputs.');};
 for(const r of a.rows){const k=r[0],found=blank(k)?null:second.get(k);if(found){match.add(k);if(mode==='only-left')continue;for(const row of found)put([...r,...tailIndices.map(i=>row[i])]);}
  else if(mode==='only-left')put(r);else if(mode!=='inner')put([...r,...tail.map(()=> '')]);}
 if(mode==='full')for(const r of b.rows)if(blank(r[bi])||!match.has(r[bi]))put([r[bi],...a.h.slice(1).map(()=>''),...tailIndices.map(i=>r[i])]);
 return out(mode==='only-left'?a.h:[...a.h,...newHeads],result);
}
pair('inner-join','Join CSVs: matching records','Reshape & combine',(a,b)=>join(a,b,'inner'),'Join on the first column of the left file, which must also exist on the right. Includes matching rows only.');
pair('left-join','Join CSVs: enrich with lookup','Reshape & combine',(a,b)=>join(a,b,'left'),'Join on the first header of the left file. Preserve all left rows and append values from matching right records.');
pair('full-join','Reconcile CSVs: full outer join','Reshape & combine',(a,b)=>join(a,b,'full'),'Combine matching rows and retain unmatched rows from both sources. The left table’s first header is the key.');
pair('anti-join','Find CSV records missing from another file','Data hygiene',(a,b)=>join(a,b,'only-left'),'Find left-side records with no match in the right file. Join key is the first header of the left file.');
pair('append','Stack CSVs by matching headers','Reshape & combine',(a,b)=>{const h=[...new Set([...a.h,...b.h])];const reshape=t=>{const order=h.map(c=>t.h.indexOf(c));return t.rows.map(r=>order.map(i=>i<0?'':r[i]));};return out(h,[...reshape(a),...reshape(b)]);},'Append rows, aligning fields by name even when column order or schema differs.');
function uniqueIndex(t,i){const m=new Map();for(const r of t.rows){const k=r[i];if(blank(k)||m.has(k))err('Snapshot comparison needs nonblank, unique keys on both sides.');m.set(k,r);}return m;}
pair('snapshots','Find what changed between CSV snapshots','Data hygiene',(a,b)=>{
 const bi=idx(b.h,a.h[0]), ma=uniqueIndex(a,0),mb=uniqueIndex(b,bi), shared=a.h.filter(x=>x!==a.h[0]&&b.h.includes(x)), diffs=[];
 for(const [k,r] of ma){const s=mb.get(k);if(!s){diffs.push([k,'removed','','','']);continue;}for(const f of shared){const x=r[idx(a.h,f)],y=s[idx(b.h,f)];if(x!==y)diffs.push([k,'changed',f,x,y]);}if(diffs.length>OUT)err('There are too many differences for one output.');}
 for(const k of mb.keys())if(!ma.has(k))diffs.push([k,'added','','','']);
 return out(['key','change','column','before','after'],diffs);
},'List added keys, removed keys, and changed shared cells. The first header in the left snapshot is the key.', 'id,label,score\n1,Alpha,82\n2,Beta,91\n5,Delta,6','id,label,score\n2,Beta,94\n3,Gamma,7\n5,Delta,6');
pair('schema-compare','Compare CSV headers across releases','Data hygiene',(a,b)=>render({onlyBefore:a.h.filter(x=>!b.h.includes(x)),onlyAfter:b.h.filter(x=>!a.h.includes(x)),sharedOrderChanged:a.h.filter(x=>b.h.includes(x)).join('\0')!==b.h.filter(x=>a.h.includes(x)).join('\0'),beforeRows:a.rows.length,afterRows:b.rows.length}),'Report removed or added columns and differences in the order of shared columns.');
tab('profile','Profile every CSV column','Data hygiene',({h,rows})=>render({rows:rows.length,columns:h.map((name,i)=>{const populated=rows.map(r=>r[i]).filter(x=>!blank(x)),numbers=populated.map(number).filter(x=>x!==null);return {name,blank:rows.length-populated.length,unique:new Set(populated).size,numeric:numbers.length,median:numbers.length?format(median(numbers)):null,min:numbers.length?Math.min(...numbers):null,max:numbers.length?Math.max(...numbers):null};})}),'Get blank, uniqueness and numeric stats for every column in a single report.');
tab('duplicates','Audit repeated CSV keys','Data hygiene',({h,rows},{key:keys})=>{const a=ncols(h,keys),m=new Map();rows.forEach((r,i)=>{const k=key(r,a);let v=m.get(k);if(!v){v=[];m.set(k,v);}v.push(i+1);});return render([...m].filter(([,v])=>v.length>1).map(([k,v])=>({values:JSON.parse(k),dataRowNumbers:v})));},'List duplicate key groups and their one-based data row numbers.',{key:['id']},dirty);
tab('missing','Map missing values by row and column','Data hygiene',({h,rows})=>{const columns=h.map(name=>({column:name,missing:0})),byRow=[];for(const [i,r] of rows.entries()){const gaps=[];for(const [j,x] of r.entries())if(blank(x)){gaps.push(h[j]);columns[j].missing++;}if(gaps.length)byRow.push({dataRow:i+1,columns:gaps});}return render({columns,affectedRows:byRow.length,byRow});},'Find missing fields, where they occur, and counts by column.');
tab('row-contract','Validate CSV against column rules','Data hygiene',({h,rows},{rules})=>{
 if(!rules||typeof rules!=='object'||Array.isArray(rules))err('Provide rules keyed by column name.');
 const checks=Object.entries(rules).map(([k,r])=>{if(!r||!['text','number','integer','date','boolean'].includes(r.type))err('Type must be text, number, integer, date, or boolean.');return [idx(h,k),k,r];});
 let totalIssues=0;const issues=[];
 const date=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;};
 rows.forEach((r,i)=>checks.forEach(([j,k,q])=>{const x=r[j],v=number(x);const ok=q.type==='text'||q.type==='number'&&v!==null||q.type==='integer'&&Number.isSafeInteger(v)||q.type==='date'&&date(x)||q.type==='boolean'&&/^(true|false)$/i.test(x);const msg=blank(x)?q.required?'missing':null:!ok?'expected '+q.type:q.allowed&&Array.isArray(q.allowed)&&!q.allowed.map(String).includes(x)?'not in allowed values':null;if(msg){totalIssues++;if(issues.length<200)issues.push({dataRow:i+1,column:k,problem:msg});}}));
 return render({checkedRows:rows.length,totalIssues,shown:issues.length,issues});
},'Check required values, data types, and enumerated options without running code.',{rules:{id:{type:'integer',required:true},score:{type:'number',required:true},team:{type:'text',allowed:['blue','red','green']}}});
tab('categorical-frequency','Frequency table for a CSV column','Summaries',({h,rows},{column})=>{const i=idx(h,column),m=new Map();for(const r of rows)m.set(r[i],(m.get(r[i])||0)+1);return out([column,'count','share'],[...m].sort((a,b)=>b[1]-a[1]).map(([x,n])=>[x,n,format(n/(rows.length||1))]));},'Summarize each field value with count and fraction of records.',{column:'team'});
tab('group-summary','Group CSV and summarize numeric measures','Summaries',({h,rows},{group,measure})=>{const a=ncols(h,group),i=idx(h,measure),m=new Map();for(const r of rows){const k=key(r,a);if(!m.has(k))m.set(k,{n:0,values:[]});const v=m.get(k),x=number(r[i]);v.n++;if(x!==null)v.values.push(x);}const nudge=a.map(x=>h[x]);return out([...nudge,'rows','numeric','sum','mean','median','min','max'],[...m].map(([k,{n,values:v}])=>[...JSON.parse(k),n,v.length,v.length?format(v.reduce((x,y)=>x+y,0)):'',v.length?format(avg(v)):'',v.length?format(median(v)):'',v.length?Math.min(...v):'',v.length?Math.max(...v):'']));},'Group by one or more fields and report counts, mean, median, total, and bounds.',{group:['team'],measure:'score'});
tab('pivot','Build a CSV pivot table','Reshape & combine',({h,rows},{rows:rk,columns:ck,value,aggregate='sum'})=>{
 if(!['sum','count','mean'].includes(aggregate))err('Aggregate must be sum, count, or mean.');
 const ri=idx(h,rk),ci=idx(h,ck),vi=aggregate==='count'?-1:idx(h,value);const columns=[...new Set(rows.map(r=>r[ci]))];if(columns.length>COLS-1)err('Use at most 59 pivot columns.');
 const m=new Map();for(const r of rows){if(!m.has(r[ri]))m.set(r[ri],new Map());const a=m.get(r[ri]);if(!a.has(r[ci]))a.set(r[ci],[0,0]);const b=a.get(r[ci]);const n=vi<0?1:number(r[vi]);if(n!==null){b[0]+=n;b[1]++;}}
 return out([rk,...columns.map(c=>'group: '+c)],[...m].map(([k,v])=>[k,...columns.map(c=>{const t=v.get(c);return t&&t[1]?format(aggregate==='mean'?t[0]/t[1]:t[0]):aggregate==='count'?0:'';})]));
},'Turn two categorical columns into a matrix of counts, totals, or means.',{rows:'team',columns:'tag',value:'score',aggregate:'sum'});
tab('pair-cross','Cross-tab with row percentages','Summaries',({h,rows},{row,column})=>{const ri=idx(h,row),ci=idx(h,column),cs=[...new Set(rows.map(r=>r[ci]))];if(cs.length>COLS-1)err('Use at most 59 columns.');const m=new Map();for(const r of rows){if(!m.has(r[ri]))m.set(r[ri],new Map());const s=m.get(r[ri]);s.set(r[ci],1+(s.get(r[ci])||0));}return out([row,...cs.map(c=>'share: '+c)],[...m].map(([v,s])=>{const total=[...s.values()].reduce((a,b)=>a+b,0);return [v,...cs.map(x=>format(100*(s.get(x)||0)/total))];}));},'Compare category mix by computing a percentage for every cross-tab cell.',{row:'team',column:'tag'});
tab('compute','Calculate a derived numeric CSV column','Transform & sample',({h,rows},{left,right,operator,name})=>{
 const a=idx(h,left),b=idx(h,right),ops={add:(x,y)=>x+y,subtract:(x,y)=>x-y,multiply:(x,y)=>x*y,divide:(x,y)=>y===0?NaN:x/y};
 if(!Object.hasOwn(ops,operator)||typeof name!=='string'||!name.trim()||h.includes(name))err('Choose one of add, subtract, multiply, divide and an unused output name.');
 return out([...h,name],rows.map(r=>{const x=number(r[a]),y=number(r[b]);return [...r,x===null||y===null?'':format(ops[operator](x,y))??''];}));
},'Apply one arithmetic operation to two fields. Missing or undefined results remain blank.',{left:'price',right:'qty',operator:'multiply',name:'line_total'});
tab('running-total','Add running totals within CSV groups','Transform & sample',({h,rows},{value,group,name='running_total'})=>{
 const i=idx(h,value),g=group?idx(h,group):-1;if(typeof name!=='string'||!name.trim()||h.includes(name))err('Choose a new output column.');const s=new Map();
 return out([...h,name],rows.map(r=>{const k=g<0?'':r[g],x=number(r[i]);if(x===null)return [...r,''];const n=(s.get(k)||0)+x;s.set(k,n);return [...r,format(n)];}));
},'Add a cumulative total in input order, optionally resetting it for each group.',{value:'qty',group:'team'});
tab('lag-change','Add change from the previous CSV record','Transform & sample',({h,rows},{value,group,name='previous_change'})=>{
 const i=idx(h,value),g=group?idx(h,group):-1;if(typeof name!=='string'||!name.trim()||h.includes(name))err('Choose a new output column.');const s=new Map();
 return out([...h,name],rows.map(r=>{const k=g<0?'':r[g],x=number(r[i]),last=s.get(k);s.set(k,x);return [...r,x===null||last===undefined||last===null?'':format(x-last)];}));
},'Calculate the difference from the preceding record within each group. Sort your input first if needed.',{value:'qty',group:'team'});
tab('sample','Draw a reproducible CSV sample','Transform & sample',({h,rows},{size,seed=42})=>{
 if(!Number.isInteger(size)||size<0||size>rows.length)err('Sample size cannot exceed the number of rows.');
 return out(h,shuffled(rows,rnd(seed)).slice(0,size));
},'Draw records without replacement. Repeat the same input and seed to reproduce the sample.',{size:3,seed:42});
tab('stratify','Sample CSV records within each group','Transform & sample',({h,rows},{column,perGroup,seed=42})=>{
 const i=idx(h,column);if(!Number.isInteger(perGroup)||perGroup<1||perGroup>LIMIT)err('Use a positive per-group sample size.');const random=rnd(seed),m=new Map();
 for(const r of rows){if(!m.has(r[i]))m.set(r[i],[]);m.get(r[i]).push(r);}return out(h,[...m.values()].flatMap(v=>shuffled(v,random).slice(0,perGroup)));
},'Draw up to a fixed number of records from every group, without replacement.',{column:'team',perGroup:1,seed:42});
tab('split','Create reproducible train, validation and test sets','Transform & sample',({h,rows},{train=70,validation=15,seed=42})=>{
 if(![train,validation].every(Number.isFinite)||train<0||validation<0||train+validation>100||h.includes('split'))err('Use valid percentages and remove any existing split column.');
 const n=Math.round(rows.length*train/100),v=Math.round(rows.length*(train+validation)/100);
 return out([...h,'split'],shuffled(rows,rnd(seed)).map((r,i)=>[...r,i<n?'train':i<v?'validation':'test']));
},'Label every row with a train, validation, or test assignment. This random split does not protect grouped or time-ordered data from leakage.',{train:60,validation:20,seed:42});
tab('rolling','Calculate rolling averages over CSV records','Transform & sample',({h,rows},{value,window,name='rolling_mean'})=>{
 const i=idx(h,value);if(!Number.isInteger(window)||window<1||window>100||typeof name!=='string'||!name.trim()||h.includes(name))err('Use a window from 1 to 100 and a new output column.');const a=rows.map(r=>number(r[i]));let s=0,n=0;
 return out([...h,name],rows.map((r,j)=>{if(a[j]!==null){s+=a[j];n++;}if(j>=window&&a[j-window]!==null){s-=a[j-window];n--;}return [...r,n?format(s/n):''];}));
},'Compute a trailing average in the current row order. Non-numeric or blank values are ignored inside each window.',{value:'score',window:3});
tab('numeric-histogram','Build a histogram from a CSV column','Summaries',({h,rows},{column,bins=8})=>{
 const j=idx(h,column),a=rows.map(r=>number(r[j])).filter(x=>x!==null);
 if(!a.length||!Number.isInteger(bins)||bins<1||bins>60)err('Use a numeric column and 1–60 bins.');
 const lo=Math.min(...a),hi=Math.max(...a);if(lo===hi)return out(['lower_inclusive','upper','count'],[[lo,hi,a.length]]);
 const width=(hi-lo)/bins,counts=Array(bins).fill(0);a.forEach(x=>counts[Math.min(bins-1,Math.max(0,Math.floor((x-lo)/width)))]++);
 return out(['lower_inclusive','upper','count'],counts.map((n,i)=>[format(lo+i*width),format(i===bins-1?hi:lo+(i+1)*width),n]));
},'Summarize a numeric column in equal-width bins. The final bin includes the maximum.',{column:'score',bins:5});
function numericPairs(s){
 const {h,rows}=table(s);if(h.length!==2||rows.length<2)err('Provide exactly two headers and at least two rows.');
 return {h,a:rows.map(r=>needNum(r[0])),b:rows.map(r=>needNum(r[1]))};
}
function regression(s){
 const {h,a,b}=numericPairs(s);const ma=avg(a),mb=avg(b);let xx=0,xy=0,yy=0;
 for(let i=0;i<a.length;i++){const dx=a[i]-ma,dy=b[i]-mb;xx+=dx*dx;xy+=dx*dy;yy+=dy*dy;}
 if(!xx)err('The predictor must contain at least two different values.');
 const slope=xy/xx,intercept=mb-slope*ma;const residuals=a.map((x,i)=>b[i]-(intercept+slope*x));const rss=residuals.reduce((n,x)=>n+x*x,0);
 return {h,a,b,slope,intercept,r2:yy?1-rss/yy:null,residuals,rss};
}
stats('regression','Fit a simple linear regression','Regression',s=>{const m=regression(s);return render({predictor:m.h[0],response:m.h[1],observations:m.a.length,intercept:format(m.intercept),slope:format(m.slope),rSquared:m.r2===null?null:format(m.r2),rootMeanSquareResidual:format(Math.sqrt(m.rss/m.a.length))});},'Fit least squares for a two-column CSV. Reports slope, intercept and descriptive fit, not causal inference.',coords);
stats('residuals','Export regression predictions and residuals','Regression',s=>{const m=regression(s);return out(['predictor','observed','predicted','residual'],m.a.map((x,i)=>[x,m.b[i],format(m.slope*x+m.intercept),format(m.residuals[i])]));},'Fit a least-squares line and export the fitted and observed values for follow-up plotting.',coords);
stats('weighted-mean','Calculate a weighted mean','Summaries',s=>{const {a,b}=numericPairs(s);if(b.some(x=>x<0))err('Weights must be nonnegative.');const total=b.reduce((x,y)=>x+y,0);if(!total)err('Total weight must be positive.');return render({weightedMean:format(a.reduce((s,x,i)=>s+x*(b[i]/total),0)),totalWeight:format(total),rows:a.length});},'Use two CSV columns: value and nonnegative weight. A record’s weight controls its contribution.','value,weight\n10,1\n20,2\n30,5');
stats('wilson','Wilson interval for a proportion','Uncertainty',s=>{
 const a=vec(s);if(a.length!==2||!a.every(Number.isSafeInteger)||a[0]<0||a[1]<1||a[0]>a[1])err('Enter successes and total as whole numbers with 0 ≤ successes ≤ total.');
 const [k,n]=a,z=1.959963984540054,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,w=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
 return render({successes:k,total:n,proportion:format(p),confidence:.95,lower:format(Math.max(0,c-w)),upper:format(Math.min(1,c+w))});
},'Compute a two-sided 95% Wilson score interval. Assumes independent Bernoulli observations.','23, 40');
stats('bootstrap-mean','Bootstrap a confidence interval for a mean','Uncertainty',(s,p)=>{
 const a=vec(s),{iterations=1000,seed=42}=object(p);if(a.length<2||a.length>600||!Number.isInteger(iterations)||iterations<200||iterations>4000)err('Use 2–600 data points and 200–4000 bootstrap iterations.');
 const random=rnd(seed),means=[];for(let i=0;i<iterations;i++){let x=0;for(let k=0;k<a.length;k++)x+=a[Math.floor(random()*a.length)];means.push(x/a.length);}
 return render({observations:a.length,mean:format(avg(a)),iterations,seed,percentile95:[format(quantile(means,.025)),format(quantile(means,.975))]});
},'Estimate a 95% percentile interval via resampling with replacement. Appropriate only when observations can be treated as independent.',nums,cfg({iterations:1000,seed:42}));
const rank=(v)=>{
 const s=v.map((x,i)=>[x,i]).sort((a,b)=>a[0]-b[0]),r=Array(v.length);
 for(let i=0;i<s.length;){let j=i+1;while(j<s.length&&s[j][0]===s[i][0])j++;const m=(i+j+1)/2;for(let k=i;k<j;k++)r[s[k][1]]=m;i=j;}return r;
};
stats('spearman','Calculate Spearman rank correlation','Relationship & agreement',s=>{
 const {a,b}=numericPairs(s),x=rank(a),y=rank(b),mx=avg(x),my=avg(y);let aa=0,bb=0,ab=0;for(let i=0;i<x.length;i++){const dx=x[i]-mx,dy=y[i]-my;aa+=dx*dx;bb+=dy*dy;ab+=dx*dy;}
 if(!aa||!bb)err('Correlation requires variation in both columns.');
 return render({observations:a.length,spearmanRho:format(ab/Math.sqrt(aa*bb))});
},'Measure association by rank, giving tied values their average rank.',coords);
stats('kendall','Calculate Kendall tau-b rank agreement','Relationship & agreement',s=>{
 const {a,b}=numericPairs(s);let c=0,d=0,tieX=0,tieY=0,twice=0;
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const x=Math.sign(a[i]-a[j]),y=Math.sign(b[i]-b[j]);if(!x&&!y)twice++;else if(!x)tieX++;else if(!y)tieY++;else if(x===y)c++;else d++;}
 const total=Math.sqrt((c+d+tieX)*(c+d+tieY));if(!total)err('Rank agreement is undefined when one column has no variation.');
 return render({observations:a.length,tauB:format((c-d)/total),concordant:c,discordant:d,tiedFirstOnly:tieX,tiedSecondOnly:tieY,tiedBoth:twice});
},'Compare paired ranks using tie-adjusted Kendall tau-b, with concordance and tie counts.',coords);
stats('bland-altman','Compare paired measurements for agreement','Relationship & agreement',s=>{
 const {a,b}=numericPairs(s),d=a.map((x,i)=>x-b[i]),m=avg(d),sd=Math.sqrt(sampleVariance(d));return render({pairs:a.length,meanDifferenceFirstMinusSecond:format(m),differenceSD:format(sd),descriptiveLimitsOfAgreement:[format(m-1.96*sd),format(m+1.96*sd)],points:a.map((x,i)=>[format((x+b[i])/2),format(d[i])])});
},'Return Bland–Altman differences, mean bias and approximate descriptive limits; interpretation depends on your measurement design.', 'instrument_a,instrument_b\n101,103\n102,106\n108,107\n105,104');
stats('cohen-d','Estimate standardized difference between two groups','Effects', (s,p)=>{
 const a=vec(s),b=vec(p);if(a.length<2||b.length<2)err('Each group needs at least two observations.');const df=a.length+b.length-2,pooled=Math.sqrt(((a.length-1)*sampleVariance(a)+(b.length-1)*sampleVariance(b))/df);if(!pooled)err('A standardized difference requires variation within a group.');const d=(avg(a)-avg(b))/pooled;
 return render({firstN:a.length,secondN:b.length,firstMean:format(avg(a)),secondMean:format(avg(b)),pooledSD:format(pooled),cohensD:format(d),hedgesGApproximation:format(d*(1-3/(4*df-1)))});
},'Compute pooled-SD Cohen’s d and approximate Hedges’ g for independent groups. Positive means group A has the higher mean.','8,10,11,12,12','7,7,8,10,11');
stats('paired-effect','Estimate a paired standardized difference','Effects',s=>{
 const {a,b}=numericPairs(s),d=a.map((x,i)=>x-b[i]),sd=Math.sqrt(sampleVariance(d));if(!sd)err('Standardization requires variation in paired differences.');return render({pairs:a.length,meanDifference:format(avg(d)),differenceSD:format(sd),cohensDz:format(avg(d)/sd)});
},'Standardize paired differences by their sample standard deviation. Input must contain matched pairs.', 'before,after\n10,12\n8,11\n11,11\n9,10');
stats('outliers-iqr','Flag outliers with Tukey fences','Diagnostics',s=>{
 const a=vec(s);if(a.length<4)err('Use four or more values.');const q1=quantile(a,.25),q3=quantile(a,.75),iqr=q3-q1,l=q1-1.5*iqr,u=q3+1.5*iqr;
 return render({q1:format(q1),q3:format(q3),interquartileRange:format(iqr),lowerFence:format(l),upperFence:format(u),flagged:a.flatMap((x,i)=>x<l||x>u?[{position:i+1,value:x}]:[])});
},'Flag values beyond 1.5 IQR from the quartiles using linear-interpolated quartiles. Flags warrant review, not automatic removal.');
stats('robust-scores','Calculate robust z-scores','Diagnostics',s=>{
 const a=vec(s),m=median(a),mad=median(a.map(x=>Math.abs(x-m)));if(a.length<3||!mad)err('Use at least three values with nonzero median absolute deviation.');return out(['position','value','modified_z'],a.map((x,i)=>[i+1,x,format(.6744897501960817*(x-m)/mad)]));
},'Standardize deviations using the median and median absolute deviation instead of mean and standard deviation.');
stats('moving-average','Smooth a series with an exponential moving average','Time series',(s,p)=>{
 const a=vec(s),{alpha=.3}=object(p);if(typeof alpha!=='number'||alpha<=0||alpha>1)err('Alpha must be greater than 0 and no more than 1.');
 let m=a[0];return out(['position','value','ema'],a.map((x,i)=>[i+1,x,format(m=i===0?x:alpha*x+(1-alpha)*m)]));
},'Smooth numeric values in their input order. Alpha controls how strongly the latest observation changes the average.',nums,cfg({alpha:.3}));
stats('autocorrelation','Estimate autocorrelation at a selected lag','Time series',(s,p)=>{
 const a=vec(s),{lag=1}=object(p);if(!Number.isInteger(lag)||lag<1||lag>=a.length)err('Use a positive lag smaller than the number of values.');
 const m=avg(a),d=a.reduce((t,x)=>t+(x-m)**2,0);if(!d)err('Autocorrelation needs variation.');let sum=0;for(let i=lag;i<a.length;i++)sum+=(a[i]-m)*(a[i-lag]-m);return render({lag,observations:a.length,autocorrelation:format(sum/d)});
},'Estimate a lagged autocorrelation using the common mean and full-series sum of squares.',nums,cfg({lag:2}));
stats('auc','Measure ROC AUC from scores and labels','Model evaluation',s=>{
 const {a:labels,b:scores}=numericPairs(s);if(labels.some(x=>x!==0&&x!==1))err('Use 0 or 1 in the first column and a numeric prediction score in the second.');
 const n=labels.reduce((s,x)=>s+x,0),m=labels.length-n;if(!n||!m)err('Use both positive and negative labels.');
 const ranks=rank(scores),sum=labels.reduce((s,x,i)=>s+x*ranks[i],0);return render({positive:n,negative:m,auc:format((sum-n*(n+1)/2)/(n*m))});
},'Compute rank-based ROC area for binary labels and scores. Tied scores receive average ranks.','label,score\n1,0.9\n0,0.2\n1,0.7\n0,0.7\n0,0.1');
stats('calibration','Check binary probability calibration','Model evaluation',s=>{
 const {a:labels,b:scores}=numericPairs(s);if(labels.some(x=>x!==0&&x!==1)||scores.some(x=>x<0||x>1))err('Use binary labels and predicted probabilities from 0 to 1.');
 const bins=Array.from({length:10},()=>[0,0,0]);let brier=0;
 for(let i=0;i<labels.length;i++){const y=labels[i],p=scores[i],b=bins[Math.min(9,Math.floor(p*10))];b[0]++;b[1]+=y;b[2]+=p;brier+=(y-p)**2;}
 return render({rows:labels.length,brierScore:format(brier/labels.length),bins:bins.map(([n,y,s],i)=>({range:[i/10,(i+1)/10],count:n,observedPositiveRate:n?format(y/n):null,meanPrediction:n?format(s/n):null})).filter(x=>x.count)});
},'Compare average probability with the observed outcome and report the Brier score. Empty probability buckets are omitted.','label,probability\n1,0.9\n0,0.2\n1,0.75\n0,0.75\n0,0.1');
stats('paired-errors','Summarize prediction errors','Model evaluation',s=>{
 const {a,b}=numericPairs(s),e=a.map((x,i)=>b[i]-x);return render({rows:a.length,meanSignedError:format(avg(e)),meanAbsoluteError:format(avg(e.map(Math.abs))),medianAbsoluteError:format(median(e.map(Math.abs))),rootMeanSquaredError:format(Math.sqrt(avg(e.map(x=>x*x)))),maxAbsoluteError:Math.max(...e.map(Math.abs))});
},'Summarize prediction error using actual values in the first column and forecasts in the second.','actual,prediction\n12,11\n5,8\n10,10\n7,9');
stats('ks','Compare numeric distributions with a KS distance','Diagnostics',(s,p)=>{
 const x=vec(s).sort((a,b)=>a-b),y=vec(p).sort((a,b)=>a-b);let i=0,j=0,max=-1,greatest=null;while(i<x.length||j<y.length){const v=Math.min(x[i]??Infinity,y[j]??Infinity);while(x[i]===v)i++;while(y[j]===v)j++;const d=Math.abs(i/x.length-j/y.length);if(d>max){max=d;greatest=v;}}return render({firstN:x.length,secondN:y.length,ksDistance:format(max),valueAtMaximumGap:greatest});
},'Report the maximum difference between two empirical cumulative distributions. Does not calculate a significance test.',nums,'22,24,25,26,28,29,31');
