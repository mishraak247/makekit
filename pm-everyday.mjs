const bad=m=>{throw new Error(m);};
const insist=(v,m)=>{if(!v)bad(m);};
const object=(v,m)=>{insist(v&&typeof v==='object'&&!Array.isArray(v),m);return v;};
const json=s=>{insist(typeof s==='string'&&s.length<=100000,'Use at most 100,000 input characters.');let v;try{v=JSON.parse(s);}catch{bad('Enter a JSON object like the example.');}return object(v,'Enter a JSON object.');};
const str=(v,n)=>{insist(typeof v==='string'&&v.trim()&&v.length<=100&&!/[\u0000-\u001f\u007f]/.test(v),'Use a single-line '+n+' up to 100 characters.');return v.trim();};
const int=(x,min,max,m)=>{insist(Number.isInteger(x)&&x>=min&&x<=max,m+' must be a whole number from '+min+' to '+max+'.');return x;};
const intervalTime=(t,allowMidnight)=>{insist(typeof t==='string'&&(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)||(allowMidnight&&t==='24:00')),'Use 24-hour HH:MM; 24:00 is allowed only as an end time.');return Number(t.slice(0,2))*60+Number(t.slice(3));};
const dateKey=s=>{
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000'))bad('Use a date in YYYY-MM-DD format.');
 const d=new Date(s+'T00:00:00Z');
 insist(Number.isFinite(+d)&&d.toISOString().slice(0,10)===s,'Use an existing calendar date.');
 return s;
};
const stable=(a,b)=>a===b?0:a<b?-1:1;
export function timetable(o){
 object(o,'Enter a timetable object.');
 const buffer=int(o.defaultTransfer??0,0,240,'Default transfer');
 insist(Array.isArray(o.events)&&o.events.length>=1&&o.events.length<=300,'Provide 1 to 300 events.');
 const routes=o.routes??[];
 insist(Array.isArray(routes)&&routes.length<=100,'Use at most 100 routes.');
 const routeMap=new Map();
 const routeKey=(from,to)=>JSON.stringify([from,to]);
 for(const r of routes){
  object(r,'Each route needs from, to and minutes.');
  const from=str(r.from,'starting location'),to=str(r.to,'destination'),
     g=routeKey(from,to),mins=int(r.minutes,0,240,'Route transfer');
  insist(from!==to,'A transfer route needs two different locations.');
  insist(!routeMap.has(g),'A directional route cannot repeat.');
  routeMap.set(g,mins);
 }
 const events=o.events.map((row,i)=>{
  object(row,'Each event needs day, start, end, title and location.');
  const {start,end}=row;
  const a=intervalTime(start,false),b=intervalTime(end,true);
  insist(a<b,'Event '+(i+1)+' must end later on the same date.');
  return {number:i+1,day:dateKey(row.day),title:str(row.title,'title'),location:str(row.location,'location'),a,b};
 }).sort((a,b)=>stable(a.day,b.day)||a.a-b.a||a.b-b.b||a.number-b.number);
 const days=new Map();for(const e of events){if(!days.has(e.day))days.set(e.day,[]);days.get(e.day).push(e);}
 const overlaps=[],transferDeficits=[];let overlapPairs=0;const cap=1000;
 for(const [day,seq] of days){
  const visuallyOverlapping=new Set();
  for(let i=0;i<seq.length;i++){
   const from=seq[i];
   for(let j=i+1;j<seq.length&&seq[j].a<from.b;j++){
    const to=seq[j];overlapPairs++;visuallyOverlapping.add(from.number);visuallyOverlapping.add(to.number);
    if(overlaps.length<cap)overlaps.push({day,first:from.number,second:to.number,firstTitle:from.title,secondTitle:to.title,overlapMinutes:Math.min(from.b,to.b)-to.a});
   }
  }
  for(let i=0;i<seq.length-1;i++){
   const from=seq[i],to=seq[i+1];
   if(from.location===to.location||visuallyOverlapping.has(from.number)||visuallyOverlapping.has(to.number))continue;
   const availableMinutes=to.a-from.b,requiredMinutes=routeMap.get(routeKey(from.location,to.location))??buffer;
   if(availableMinutes<requiredMinutes)transferDeficits.push({day,first:from.number,second:to.number,firstTitle:from.title,secondTitle:to.title,from:from.location,to:to.location,availableMinutes,requiredMinutes,deficitMinutes:requiredMinutes-availableMinutes});
  }
 }
 return {events:events.length,overlapPairs,overlaps,overlapsTruncated:overlapPairs>cap,transferDeficits,note:'Local wall-clock input only; no time zones or map estimates. Transfer checks only compare adjacent same-day appointments that are not part of any overlapping pair. Route names are exact and directions significant.'};
}
const csvValue=value=>{
 const s=String(value);
 return '"'+(/^[\s\u200b\ufeff]*[=+@\-]/u.test(s)?"'"+s:s).replaceAll('"','""')+'"';
};
export function stripeChart(o){
 object(o,'Enter a stripe chart object.');
 const total=int(o.totalRows,1,5000,'Total rows');
 insist(Array.isArray(o.repeat)&&o.repeat.length>=1&&o.repeat.length<=100,'Provide 1 to 100 stripes per repeat.');
 const seq=o.repeat.map(x=>{
  object(x,'Each stripe needs color and rows.');
  return {color:str(x.color,'color label'),rows:int(x.rows,1,5000,'Rows per stripe')};
 });
 const cycleRows=seq.reduce((acc,s)=>acc+s.rows,0),counts=new Map(),segments=[];
 let current=1;
 for(let cycle=1;current<=total;cycle++){
  for(const s of seq){
   if(current>total)break;
   const rows=Math.min(s.rows,total-current+1);
   segments.push({fromRow:current,toRow:current+rows-1,color:s.color,rows,repeat:cycle});
   counts.set(s.color,(counts.get(s.color)||0)+rows);
   current+=rows;
  }
 }
 return {totalRows:total,cycleRows,segments,totals:[...counts].map(([color,rows])=>({color,rows}))};
}
export function stripeCsv(report){
 const initial=['From row','To row','Color','Rows','Repeat'].map(csvValue).join(',');
 return '\uFEFF'+[initial,...report.segments.map(s=>[s.fromRow,s.toRow,s.color,s.rows,s.repeat].map(csvValue).join(','))].join('\r\n')+'\r\n';
}
export function wordFit(rack,list){
 insist(typeof rack==='string'&&rack.length<=100&&/^[a-zA-Z? \t]+$/.test(rack),'Use A–Z and ? for blank tiles (spaces are ignored).');
 rack=rack.replace(/[ \t]/g,'').toUpperCase();
 insist(rack.length>=1&&rack.length<=20,'Use 1 to 20 letter or blank tiles.');
 insist(typeof list==='string'&&list.length<=120000,'Use at most 120,000 dictionary characters.');
 const lines=list.split(/\r\n|\n|\r/),counts=Array(26).fill(0);
 insist(lines.length<=10000,'Use at most 10,000 dictionary lines.');
 let blanks=0;for(const c of rack){if(c==='?')blanks++;else counts[c.charCodeAt(0)-65]++;}
 const seen=new Set(),matches=[];let duplicates=0,invalidLines=0;
 for(const line of lines){
  const word=line.trim();
  if(!word)continue;
  if(!/^[a-zA-Z]{1,32}$/.test(word)){invalidLines++;continue;}
  const w=word.toUpperCase();
  if(seen.has(w)){duplicates++;continue;}
  seen.add(w);
  if(w.length>rack.length)continue;
  const left=counts.slice(),wild=[];
  for(const c of w){const i=c.charCodeAt(0)-65;if(left[i])left[i]--;else wild.push(c);}
  if(wild.length<=blanks)matches.push({word:w,blanksAs:wild});
 }
 matches.sort((a,b)=>b.word.length-a.word.length||stable(a.word,b.word));
 return {rack,checkedWords:seen.size,duplicateLines:duplicates,invalidLines,matchCount:matches.length,displayLimit:500,matches:matches.slice(0,500),note:'Only your pasted word list is used. A–Z, case-insensitive; ? supplies any one missing letter. No scores or game-board checks.'};
}
const timetableExample={defaultTransfer:12,events:[{day:'2026-12-16',start:'09:00',end:'10:00',title:'Math',location:'Room A'},{day:'2026-12-16',start:'10:08',end:'11:00',title:'Art',location:'Room B'}]};
const stripeExample={totalRows:10,repeat:[{color:'A',rows:2},{color:'B',rows:3},{color:'C',rows:1}]};
export const pmEverydayTools=[
 {id:'everyday-timetable-conflict-and-transfer-check',name:'Timetable conflict and transfer check',group:'Everyday',sub:'Schedule planning',
  aliases:'calendar timetable appointments walking buffer transfer overlap conflict',hint:'Use dated start/end times and locations. Optional directional routes override a default transfer buffer. Does not move events or calculate walking routes.',labelA:'Timetable JSON',example:JSON.stringify(timetableExample,null,2),
  run:s=>JSON.stringify(timetable(json(s)),null,2)},
 {id:'everyday-yarn-stripe-repeat-row-chart',name:'Yarn stripe repeat row chart',group:'Everyday',sub:'Crafts',
  aliases:'knitting crochet color stripes pattern rows repeat count project chart',hint:'Turn your own color-and-row repeat into numbered ranges. Stops at the chosen row; the download is a CSV chart.',labelA:'Stripe repeat JSON',example:JSON.stringify(stripeExample,null,2),
  run:s=>{const r=stripeChart(json(s));const top=r.totals.slice(0,8).map(x=>x.color+': '+x.rows).join(' · ');return {blob:new Blob([stripeCsv(r)],{type:'text/csv;charset=utf-8'}),name:'yarn-stripe-rows.csv',message:r.totalRows+' rows planned. '+top+(r.totals.length>8?' · more colors in CSV.':'')};}},
 {id:'everyday-word-tile-rack-fit-using-a-custom-dictionary',name:'Word-tile rack fit',group:'Everyday',sub:'Word games',
  aliases:'word rack tiles dictionary own word list blank wildcard letters multiset',
  hint:'Find words you can build from your rack and your own word list. A–Z only; ? is a blank tile.',
  paired:true,labelA:'Rack letters (A–Z and ?)',labelB:'Your word list (one word per line)',example:'AB?',example2:'CAB\nBBAA\nAB\nBA\nCab',
  run:(a,b)=>JSON.stringify(wordFit(a,b),null,2)}
];
