const check=(x,m)=>{if(!x)throw new Error(m);};
const obj=(x,m)=>{check(x&&typeof x==='object'&&!Array.isArray(x),m);return x;};
const input=(s)=>{check(typeof s==='string'&&s.length<=50000,'Use up to 50,000 characters.');let x;try{x=JSON.parse(s);}catch{throw new Error('Enter a JSON object like the example.');}return obj(x,'Enter a JSON object.');};
const whole=(x,min,max,label)=>{check(Number.isInteger(x)&&x>=min&&x<=max,label+' must be a whole number from '+min+' to '+max+'.');return x;};
const label=(x)=>{check(typeof x==='string'&&x.trim()&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x),'Use names of 1–80 characters on one line.');return x.trim();};
function runs(line){
 const a=[];let n=0;
 for(const cell of line){if(cell==='1'||cell==='#')n++;else if(n){a.push(n);n=0;}}
 if(n)a.push(n);return a;
}
export function nonogram(s){
 check(typeof s==='string'&&s.length<=10000,'Use up to 10,000 characters.');
 const rows=s.trim().split(/\r\n|\n|\r/).map(r=>r.trim());
 check(rows.length<=80&&rows[0].length>0&&rows[0].length<=80,'Use a grid of 1–80 rows and 1–80 columns.');
 check(rows.every(r=>r.length===rows[0].length&&/^[01.#]+$/.test(r)),'Rows must be the same width and contain only #, ., 1, or 0.');
 return {width:rows[0].length,height:rows.length,rowClues:rows.map(runs),columnClues:[...rows[0]].map((_,i)=>runs(rows.map(row=>row[i]))),
  note:'Clues list filled run lengths in order; [] means empty. This tool does not check whether clues have a unique solution.'};
}
function minute(s,end=false){
 check(typeof s==='string'&&(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)||(end&&s==='24:00')),'Use HH:MM; only an end time may be 24:00.');
 return Number(s.slice(0,2))*60+Number(s.slice(3));
}
const display=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function range(x){obj(x,'Each interval needs a start and end.');const a=minute(x.start),b=minute(x.end,true);check(a<b,'Intervals must end after they start on the same day.');return [a,b];}
export function coverage(o){
 obj(o,'Enter a coverage object.');const [start,end]=range(o);
 const minimum=whole(o.minimum,1,100,'Minimum people');
 check(Array.isArray(o.shifts)&&o.shifts.length<=150,'Enter up to 150 shift records.');
 const intervals=[],cuts=new Set([start,end]);
 for(const shift of o.shifts){
  const [a,b]=range(shift),name=label(shift.person),breaks=shift.breaks??[];
  check(Array.isArray(breaks)&&breaks.length<=12,'Enter up to 12 breaks per shift.');
  const stops=breaks.map(range).sort((x,y)=>x[0]-y[0]);
  let cur=a;
  const add=(from,to)=>{from=Math.max(from,start);to=Math.min(to,end);if(from<to){intervals.push({name,from,to});cuts.add(from);cuts.add(to);}};
  for(const [before,after] of stops){
   check(before>=cur&&after<=b,'Breaks must be inside the shift and cannot overlap.');
   add(cur,before);cur=after;
  }
  add(cur,b);
 }
 const sorted=[...cuts].sort((a,b)=>a-b),gaps=[];
 let deficitMinutes=0,uncoveredMinutes=0,minObserved=Infinity;
 const changes=new Map();
 function step(t,name,delta){if(!changes.has(t))changes.set(t,new Map());const m=changes.get(t);m.set(name,(m.get(name)||0)+delta);}
 for(const {name,from,to} of intervals){step(from,name,1);step(to,name,-1);}
 const active=new Map();
 for(let i=0;i<sorted.length-1;i++){
  const from=sorted[i],to=sorted[i+1];
  for(const [name,delta] of changes.get(from)??[]){const n=(active.get(name)||0)+delta;if(n)active.set(name,n);else active.delete(name);}
  const covered=active.size;
  minObserved=Math.min(minObserved,covered);
  if(covered>=minimum)continue;
  uncoveredMinutes+=to-from;deficitMinutes+=(to-from)*(minimum-covered);
  const last=gaps.at(-1);
  if(last&&last.to===display(from)&&last.present===covered)last.to=display(to);
  else gaps.push({from:display(from),to:display(to),present:covered,missing:minimum-covered});
 }
 return {minimum,minObserved,uncoveredMinutes,shortfallPersonMinutes:deficitMinutes,gaps,note:'One local day only. Equal person labels count once even if their shift records overlap. Breaks are subtracted from the record they belong to.'};
}
export function binding(o){
 obj(o,'Enter a binding object.');const edge=whole(o.edgeMm,1,3000,'Edge length (mm)'),margin=whole(o.marginMm,0,1499,'End margin (mm)'),holes=whole(o.holes,2,200,'Hole count');
 check(margin*2<edge,'The two end margins must leave room between the first and last holes.');
 const distance=edge-2*margin;
 check(distance>=holes-1,'Leave at least 1 mm between exact marks by using a larger span or fewer holes.');
 const marks=Array.from({length:holes},(_,i)=>({hole:i+1,fromTopMm:Number((margin+i*distance/(holes-1)).toFixed(2))}));
 return {edgeMm:edge,endMarginMm:margin,holes,spacingMm:Number((distance/(holes-1)).toFixed(2)),marks,
  note:'All positions are measured independently from the same edge, rounded to 0.01 mm. This is a measuring chart, not a printable 1:1 template. Mark a scrap or test sheet first.'};
}
const output=r=>JSON.stringify(r,null,2);
const shiftExample={start:'09:00',end:'12:00',minimum:2,shifts:[{person:'A',start:'09:00',end:'12:00',breaks:[{start:'10:00',end:'10:30'}]},{person:'B',start:'09:00',end:'11:30'}]};
export const urgentEveryday2Tools=[
 {id:'everyday-nonogram-clue-exporter-from-pixel-grid',name:'Nonogram clues from a pixel grid',group:'Everyday',sub:'Puzzles',
 aliases:'nonogram picross griddler picture puzzle row column runs clues',
 hint:'Paste a rectangular grid up to 80 × 80. Use 1 or # for filled squares, 0 or . for empty squares. Generates clues; does not solve the puzzle.',
 labelA:'Pixel grid',example:'1100111\n0000000\n1010101',run:a=>output(nonogram(a))},
 {id:'everyday-staff-shift-coverage-gap-check',name:'Shift coverage gap check',group:'Everyday',sub:'Schedules',
 aliases:'staffing rota overlap workforce coverage gap volunteers shifts breaks shortfall',
 hint:'Check when a single-day rota falls below your minimum staffing, accounting for unpaid or off-floor breaks. Use pseudonyms if preferred.',
 labelA:'Coverage plan JSON',example:JSON.stringify(shiftExample,null,2),run:a=>output(coverage(input(a)))},
 {id:'everyday-hand-binding-hole-spacing-chart',name:'Binding hole spacing chart',group:'Everyday',sub:'Crafts',
 aliases:'bookbinding punch paper hole spacing equal margins stitch binding',
 hint:'Enter edge length and equal end margins in millimetres. Get evenly spaced measuring marks for hand-bound booklets or cards.',
 labelA:'Binding measurements JSON',example:JSON.stringify({edgeMm:210,marginMm:15,holes:5},null,2),run:a=>output(binding(input(a)))}
];
