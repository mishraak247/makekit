const check=(ok,m)=>{if(!ok)throw Error(m);};
function firstUnquotedColon(line){
 let quoted=false;
 for(let i=0;i<line.length;i++){
   if(line[i]==='"')quoted=!quoted;
   else if(line[i]===':'&&!quoted)return i;
 }
 return -1;
}
function keyForTel(value){
 const m=/^tel:(\+[0-9().-]+)(?:;ext=([0-9().-]+))?$/i.exec(value);
 if(!m)return null;
 const digits=m[1].replace(/[().-]/g,''), ext=m[2]?.replace(/[().-]/g,'');
 if(!/^\+[1-9]\d{1,14}$/.test(digits)||m[2]&&!/^\d{1,24}$/.test(ext))return null;
 return digits+(ext?';ext='+ext:'');
}
export function telCollisions(text){
 check(typeof text==='string'&&text.length<=500000,'Paste a vCard 4.0 export up to 500,000 characters.');
 const logical=[];
 for(const line of text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/)){
  check(line.length<=8192,'A vCard line exceeds 8,192 characters.');
  if(/^[ \t]/.test(line)){
   check(logical.length&&logical.at(-1).length+line.length<=8192,'Invalid or oversized folded vCard line.');
   logical[logical.length-1]+=line.slice(1);
  }else logical.push(line);
  check(logical.length<=20000,'Use no more than 20,000 vCard content lines.');
 }
 const groups=new Map();let cards=0,matched=0,skipped=0,skippedCards=0,inside=false,version='',local=[];
 for(const line of logical){
  if(/^begin:vcard$/i.test(line)){
    check(!inside&&cards<3000,'Invalid nesting or more than 3,000 cards.');
    inside=true;version='';local=[];cards++;continue;
  }
  if(/^end:vcard$/i.test(line)){
    check(inside,'Unmatched END:VCARD.');
    inside=false;
    if(version!=='4.0'){skipped+=local.length;skippedCards++;continue;}
    for(const k of local){
     if(!k){skipped++;continue;}
     matched++;
     if(!groups.has(k))groups.set(k,new Set());
     groups.get(k).add(cards);
    }
    continue;
  }
  if(!inside){check(!line.trim(),'Input contains text outside a vCard.');continue;}
  const i=firstUnquotedColon(line);
  if(i<0)continue;
  const left=line.slice(0,i), field=left.split(';',1)[0].split('.').at(-1).toUpperCase();
  if(field==='VERSION')version=line.slice(i+1);
  if(field==='TEL')local.push(/(?:^|;)value="?text"?(?:;|$)/i.test(left)?null:keyForTel(line.slice(i+1)));
 }
 check(cards&&!inside,'No complete vCards, or a missing END:VCARD.');
 const collisions=[...groups.values()].filter(x=>x.size>1).map((x,i)=>({group:i+1,cardPositions:[...x]}));
 return {cards,eligibleTelProperties:matched,skippedTelProperties:skipped,unsupportedVersionCards:skippedCards,collisionGroups:collisions,
 note:'Card positions are 1-based. Only vCard 4.0 global tel: URIs with optional ext are compared. Equal numbers can belong to different contacts. No names or numbers are included; nothing is merged.'};
}
function civil(s){
 check(typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),'Use an ISO date (YYYY-MM-DD) for each reading.');
 const ts=Date.parse(s+'T00:00:00.000Z');
 check(Number.isFinite(ts)&&new Date(ts).toISOString().slice(0,10)===s,'One reading has an invalid calendar date.');
 return ts/86400000;
}
function amount(s){
 check(typeof s==='string'&&/^\d{1,12}(?:\.\d{1,6})?$/.test(s),'Use decimal strings with up to 12 whole digits and 6 decimal places.');
 const [x,y='']=s.split('.');return BigInt(x)*1000000n+BigInt(y.padEnd(6,'0'));
}
function decimal(n){
 const integer=n/1000000n, fraction=String(n%1000000n).padStart(6,'0').replace(/0+$/,'');
 return String(integer)+(fraction?'.'+fraction:'');
}
export function meterIntervals(input){
 check(typeof input==='string'&&input.length<=100000,'Paste meter readings as a JSON object up to 100,000 characters.');
 let data;try{data=JSON.parse(input);}catch{throw Error('Use the example JSON structure.');}
 check(data&&Array.isArray(data.readings)&&data.readings.length>=2&&data.readings.length<=500,'Provide 2–500 readings.');
 const {readings}=data, modulus=data.modulus==null?null:amount(data.modulus);
 const unit=data.unit??'units';
 check(typeof unit==='string'&&/^[A-Za-z0-9\/ .-]{1,20}$/.test(unit),'Use a short unit label, for example kWh or gal.');
 const points=readings.map((r,i)=>{
   check(r&&typeof r==='object','Each reading must be an object.');
   const day=civil(r.date), value=amount(r.reading), wraps=r.wraps??0;
   check(wraps===0||i>0&&Number.isInteger(wraps)&&wraps>=1&&wraps<=10&&modulus!==null,'Wraps require a modulus and must be 1–10 on a later reading.');
   check(modulus===null||value<modulus,'Every reading must be below the modulus.');
   return {date:r.date,day,value,wraps};
 });
 let total=0n;
 const intervals=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],days=b.day-a.day;
  check(days>0,'Dates must be strictly increasing.');
  const use=b.value-a.value+BigInt(b.wraps)*(modulus??0n);
  check(use>=0n,'Counter decreased. If it rolled over, supply its modulus and explicit wraps; meter resets need separate series.');
  total+=use;
  intervals.push({from:a.date,to:b.date,days,wraps:b.wraps,usage:decimal(use),usagePerDay:decimal((use+BigInt(Math.floor(days/2)))/BigInt(days))});
 }
 return {unit,days:points.at(-1).day-points[0].day,totalUsage:decimal(total),intervals,note:'Usage only, not a tariff or bill. Daily averages are rounded to six decimals.'};
}
const vcExample='BEGIN:VCARD\nVERSION:4.0\nFN:Example A\nTEL:tel:+1-202-555-0100;ext=2\nEND:VCARD\nBEGIN:VCARD\nVERSION:4.0\nFN:Example B\nTEL;VALUE=uri:tel:+1(202)5550100;ext=2\nEND:VCARD';
const meterExample=JSON.stringify({unit:'kWh',modulus:'10000',readings:[{date:'2026-01-01',reading:'9998.5'},{date:'2026-01-03',reading:'2',wraps:1},{date:'2026-01-04',reading:'4.25'}]},null,2);
export const everyday4Tools=[
 {id:'vcard-global-tel-collision-report',name:'Find repeated vCard phone numbers',group:'Everyday',sub:'Contacts',aliases:'VCF vCard duplicate contact shared telephone number collision',
 hint:'Paste a vCard 4.0 export to find contacts that share a global tel: URI. Extensions are compared separately. The report shows card positions, not names or numbers; it never changes contacts.',labelA:'Paste vCard 4.0 text',example:vcExample,run:t=>JSON.stringify(telCollisions(t),null,2)},
 {id:'everyday-meter-reading-usage-ledger',name:'Calculate usage from meter readings',group:'Everyday',sub:'Home',aliases:'cumulative utility meter consumption rollover kWh gallons water electricity daily usage',
 hint:'Compare dated cumulative readings to find usage per interval and per day. For known counter rollovers, specify the rollover modulus and explicit wraps. No bill estimates.',labelA:'Meter readings JSON',example:meterExample,run:t=>JSON.stringify(meterIntervals(t),null,2)}
];
