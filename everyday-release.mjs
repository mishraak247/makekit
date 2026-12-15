const bad=m=>{throw Error(m)};
const list=(v,n,limit=1000)=>Array.isArray(v)&&v.length<=limit?v:bad('Use a '+n+' array with at most '+limit+' entries.');
const label=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=200&&!/[\u0000-\u001f\u007f]/.test(v)?v.trim():bad('Enter a single-line '+n+'.');
const qty=v=>Number.isInteger(v)&&v>=0&&v<=1e9?v:bad('Quantity must be a nonnegative whole number up to 1,000,000,000.');
const json=s=>{if(typeof s!=='string'||s.length>200000)bad('Input too large.');let o;try{o=JSON.parse(s)}catch{bad('Enter a JSON object like the example.')}if(!o||typeof o!=='object'||Array.isArray(o))bad('Enter a JSON object.');return o};
const blob=(text,name,type,message)=>({blob:new Blob([text],{type}),name,message});
function csv(name,rows,message){
 const cell=x=>{const t=String(x??'');return '"'+(typeof x==='string'&&/^[\s\u200b\ufeff]*[=+@\-]|^[\t\r\n]/.test(t)?"'"+t:t).replaceAll('"','""')+'"'};
 return blob('\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n',name,'text/csv;charset=utf-8',message);
}
function counts(rows){
 const map=new Map();
 for(const r of list(rows,'stock')){
  const sku=label(r.sku,'SKU'),bin=label(r.bin,'bin'),key=JSON.stringify([sku,bin]);
  if(map.has(key))bad('A SKU and bin cannot repeat in the same list.');
  map.set(key,{sku,bin,count:qty(r.qty)});
 }
 return map;
}
function stock(a){
 const expected=counts(a.expected),observed=counts(a.counted);
 const out=[...new Set([...expected.keys(),...observed.keys()])].map(key=>{
  const ex=expected.get(key),ob=observed.get(key);
  return [(ex??ob).sku,(ex??ob).bin,ex?.count??0,ob?.count??'',ob?ob.count-(ex?.count??0):'',!ob?'not counted':!ex?'unexpected bin':ob.count===ex.count?'match':'variance'];
 });
 if(!out.length)bad('Enter at least one stock record.');
 return csv('stock-reconciliation.csv',[['SKU','Bin','Expected','Counted','Variance','Status'],...out],out.length+' rows. Blank counted values were not counted; zero was explicitly supplied.');
}
function gtin(a){
 const rows=list(a.codes,'codes',300);
 if(!rows.length)bad('Enter at least one retail barcode.');
 return rows.map(code=>{
  if(typeof code!=='string'||!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code))return {code,valid:false,error:'Provide 8, 12, 13, or 14 digits in quotes; preserve leading zeros.'};
  let sum=0;
  for(let k=code.length-2,weight=3;k>=0;k--,weight=4-weight)sum+=Number(code[k])*weight;
  const expectedCheckDigit=(10-sum%10)%10;
  return {code,valid:expectedCheckDigit===Number(code.at(-1)),expectedCheckDigit};
 });
}
const DAY=86400000;
const date=t=>{if(typeof t!=='string'||!/^(19|20|21)\d\d-\d\d-\d\d$/.test(t))bad('Use a valid date in YYYY-MM-DD format (1900–2199).');const ms=Date.parse(t+'T00:00:00Z');if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==t)bad('Invalid date: '+t);return ms};
const datestamp=x=>new Date(x).toISOString().slice(0,10).replaceAll('-','');
const utcstamp=x=>new Date(x).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
const esc=s=>s.replaceAll('\\','\\\\').replaceAll(',','\\,').replaceAll(';','\\;');
const encoder=new TextEncoder();
function fold(s){
 let line='',length=0;
 for(const c of s){const n=encoder.encode(c).length;if(length+n>75){line+='\r\n ';length=1}line+=c;length+=n}
 return line;
}
function returns(a){
 const lead=a.leadDays??2;if(!Number.isInteger(lead)||lead<0||lead>90)bad('Lead days must be a whole number from 0 to 90.');
 const items=list(a.items,'return dates',200);
 if(!items.length)bad('Enter at least one return date.');
 const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MakeKit//Return reminders//EN','CALSCALE:GREGORIAN'];
 if(!globalThis.crypto?.randomUUID)bad('A secure browser context is required.');
 for(const t of items){
  const deadline=date(t.deadline),reminder=deadline-lead*DAY,item=label(t.item,'item name');
  const ref=t.reference?' | Reference: '+label(t.reference,'reference'):'';
  rows.push('BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@makekit.local','DTSTAMP:'+utcstamp(Date.now()),'DTSTART;VALUE=DATE:'+datestamp(reminder),'DTEND;VALUE=DATE:'+datestamp(reminder+DAY),'SUMMARY:'+esc((lead?'Prepare return: ':'Return deadline: ')+item),'DESCRIPTION:'+esc('Return deadline provided: '+t.deadline+ref),'END:VEVENT');
 }
 rows.push('END:VCALENDAR');
 return blob(rows.map(fold).join('\r\n')+'\r\n','return-reminders.ics','text/calendar;charset=utf-8','Calendar file is ready. Import it yourself; no event was added or sent.');
}
const app=(id,name,sub,example,hint,run)=>({id:'everyday-release-'+id,group:'Everyday',sub,name,example:JSON.stringify(example,null,2),hint,run:s=>{const r=run(json(s));return r?.blob?r:JSON.stringify(r,null,2)}});
export const everydayReleaseTools=[
 app('stock-reconcile','Reconcile stock counts by SKU and bin','Stock and sales',{expected:[{sku:'PEN',bin:'A1',qty:20},{sku:'BOX',bin:'A2',qty:12}],counted:[{sku:'PEN',bin:'A1',qty:18},{sku:'BOX',bin:'B9',qty:4}]},'Edit the JSON example. Compare expected stock against a physical count; unmatched bins and zero counts remain distinct. Downloads CSV locally.',stock),
 app('gtin','Verify UPC, EAN and GTIN check digits','Stock and sales',{codes:['036000291452','4006381333931','96385074','036000291453']},'Paste codes into the JSON list, as quoted text. Validates digits but does not identify a product or confirm registration.',gtin),
 app('return-calendar','Make calendar reminders for return deadlines','Parcels and returns',{leadDays:2,items:[{item:'Desk lamp',deadline:'2026-12-28',reference:'RET-248'},{item:'Cable',deadline:'2027-01-04'}]},'Enter your own return deadlines. Downloads all-day reminders; never signs in, checks a store policy, or sends an invitation.',returns)
];
const unescapeText=s=>s.replace(/\\([nN,;\\])/g,(_,c)=>c.toLowerCase()==='n'?'\n':c);
async function lines(files,maxBytes){
 if(!Array.isArray(files)||files.length!==1||!files[0]?.size||files[0].size>maxBytes)bad('Choose one nonempty file below '+Math.floor(maxBytes/1000000)+' MB.');
 let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(await files[0].arrayBuffer())}catch{bad('Use a UTF-8 calendar/contact export.')}
 if(/[\u0000]/.test(s))bad('The file is not a supported text export.');
 return s.replace(/\r\n?/g,'\n').replace(/\n[ \t]/g,'').split('\n').filter(Boolean);
}
function splitLine(s){
 let at=-1,quoted=false;for(let k=0;k<s.length;k++){if(s[k]==='"')quoted=!quoted;else if(s[k]===':'&&!quoted){at=k;break}}
 if(at<=0)bad('Malformed property line.');
 const meta=s.slice(0,at),semi=meta.indexOf(';');
 return {name:(semi<0?meta:meta.slice(0,semi)).split('.').at(-1).toUpperCase(),params:semi<0?'':meta.slice(semi+1),value:s.slice(at+1)};
}
function timeLabel(node){
 if(!node)return ['', ''];
 const text=node.value;
 const m=/^(\d{4})(\d\d)(\d\d)(?:T([01]\d|2[0-3])([0-5]\d)([0-5]\d)(Z)?)?$/.exec(text);
 if(!m)bad('Unsupported or invalid calendar date: '+text.slice(0,60));
 const y=m[1]+'-'+m[2]+'-'+m[3];date(y);
 if(!m[4])return [y,'all-day'];
 const zone=/(?:^|;)TZID=(?:"([^"]+)"|([^;]+))/i.exec(node.params);
 if(m[7]&&zone)bad('A calendar value cannot specify both UTC and TZID.');
 return [y+'T'+m[4]+':'+m[5]+':'+m[6]+(m[7]??''),m[7]?'UTC':zone?label(zone[1]??zone[2],'timezone'):'floating local time'];
}
async function agenda(files){
 const rows=await lines(files,4000000),stack=[],output=[];let found=false,entry=null,recurring=0;
 for(const line of rows){
  const p=splitLine(line);
  if(p.name==='BEGIN'){
   const name=p.value.toUpperCase();
   if(stack.length>12||(!stack.length&&name!=='VCALENDAR'))bad('Expected an iCalendar file.');
   if(name==='VCALENDAR')found=true;
   if(name==='VEVENT'&&stack.at(-1)==='VCALENDAR')entry=new Map();
   stack.push(name);continue;
  }
  if(p.name==='END'){
   const name=p.value.toUpperCase();if(stack.pop()!==name)bad('A calendar section is incomplete.');
   if(name==='VEVENT'&&stack.at(-1)==='VCALENDAR'&&entry){
    if(!entry.has('DTSTART'))bad('An event has no DTSTART.');
    const [start,startZone]=timeLabel(entry.get('DTSTART')),[end,endZone]=timeLabel(entry.get('DTEND'));
    const recurrence=['RRULE','RDATE','EXDATE','RECURRENCE-ID'].some(k=>entry.has(k));
    if(recurrence)recurring++;
    output.push([start,startZone,end,endZone,unescapeText(entry.get('SUMMARY')?.value??'(No title)'),recurrence?'Recurrence or override not expanded':'',entry.has('DURATION')&&!end?entry.get('DURATION').value:'']);
    if(output.length>10000)bad('This calendar exceeds 10,000 event records.');
    entry=null;
   }
   continue;
  }
  if(stack.at(-1)==='VEVENT'&&entry&&stack.length===2){
   if(['DTSTART','DTEND','SUMMARY','DURATION','RRULE','RDATE','EXDATE','RECURRENCE-ID'].includes(p.name)){
    if(['DTSTART','DTEND','SUMMARY','DURATION'].includes(p.name)&&entry.has(p.name))bad('Duplicate single-value event property: '+p.name);
    entry.set(p.name,p);
   }
  }
 }
 if(!found||stack.length)bad('Expected a complete iCalendar file.');
 if(!output.length)bad('No calendar events found.');
 output.sort((a,b)=>a[0].localeCompare(b[0]));
 return csv('calendar-agenda.csv',[['Start','Start zone','End (exclusive for all-day)','End zone','Title','Recurrence note','Duration as written'],...output],output.length+' event record(s) saved. '+(recurring?recurring+' recurrence/override record(s) were not expanded. ':'')+'No links, guests, or descriptions exported.');
}
async function contacts(files,setting){
 const opt=setting?.trim()?json(setting):{name:true};
 for(const k of Object.keys(opt))if(!['name','email','phone','organization'].includes(k)||typeof opt[k]!=='boolean')bad('Use true or false for name, email, phone, organization.');
 const cols=[['name','FN','Name'],['email','EMAIL','Email'],['phone','TEL','Phone'],['organization','ORG','Organization']].filter(([k])=>opt[k]);
 if(!cols.length)bad('Choose at least one field to keep.');
 const strings=await lines(files,4000000),out=[];
 let card=null;
 for(const line of strings){
  const p=splitLine(line),{name,value}=p;
  if(name==='BEGIN'&&value.toUpperCase()==='VCARD'){if(card)bad('A contact card is incomplete.');card=new Map();continue}
  if(name==='END'&&value.toUpperCase()==='VCARD'){
   if(!card)bad('Unexpected end of contact card.');
   if(!['3.0','4.0'].includes(card.get('VERSION')?.[0]))bad('Export your contacts as UTF-8 vCard 3.0 or 4.0.');
   out.push(cols.map(([,k])=>(card.get(k)??[]).join('\n')));card=null;if(out.length>10000)bad('This contact export exceeds 10,000 cards.');continue;
  }
  if(!card)bad('Expected a complete vCard file.');
  if(name==='VERSION'||cols.some(([,k])=>k===name)){
   if(/(?:^|;)ENCODING=(?:QUOTED-PRINTABLE|B)(?:;|$)/i.test(p.params))bad('A selected field uses unsupported legacy encoding. Export as UTF-8 vCard 3.0 or 4.0.');
   const v=(card.get(name)??[]);if(v.length>=64)bad('A contact has too many repeated fields.');v.push(unescapeText(value));card.set(name,v);
  }
 }
 if(card||!out.length)bad('Expected one or more complete contact cards.');
 return csv('contacts-selected-fields.csv',[cols.map(([, ,name])=>name),...out],out.length+' contact(s); only the selected fields are included. Nothing uploaded.');
}
everydayReleaseTools.push(
 {id:'everyday-release-ics-agenda',name:'Read a calendar file as an agenda CSV',group:'Everyday',sub:'Calendar and privacy',file:true,accept:'.ics,text/calendar',example:'',hint:'Choose a UTF-8 .ics file. Exports dates, original time zones and titles. Recurrences are flagged, not expanded; no locations, guests, descriptions or links are exported.',run:agenda},
 {id:'everyday-release-vcf-privacy',name:'Export selected fields from a contact card file',group:'Everyday',sub:'Calendar and privacy',file:true,accept:'.vcf,.vcard,text/vcard,text/x-vcard',param:'Fields to keep (JSON); blank keeps names only',example:'{"name":true,"email":true,"phone":false,"organization":false}',hint:'Choose a UTF-8 vCard 3.0 or 4.0 file. Defaults to names only. Does not export photos, addresses, notes, or links. Input stays in the browser.',run:contacts}
);
