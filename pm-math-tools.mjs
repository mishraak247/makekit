const MAX_POINTS=10_000, MAX_TEXT=200_000, MAX_MAGNITUDE=1e100;
const insist=(ok,msg)=>{if(!ok)throw new Error(msg);};
const samples=(input,min)=>{
  insist(typeof input==='string'&&input.length<=MAX_TEXT,'Use at most 200,000 input characters.');
  let list;
  try{list=JSON.parse(input);}catch{throw new Error('Enter valid JSON (see the example).');}
  insist(Array.isArray(list)&&list.length>=min&&list.length<=MAX_POINTS,'Enter a JSON array of '+min+' to 10,000 entries.');
  return list;
};
const finite=(value,label)=>{
  insist(typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=MAX_MAGNITUDE,label+' must be a finite number with magnitude no larger than 1e100.');
  return value;
};
const csv=(header,rows)=>header+'\n'+rows.map(row=>row.join(',')).join('\n')+'\n';
function csvOutput(text,name,message){
 return {blob:new Blob([text],{type:'text/csv;charset=utf-8'}),name,message};
}
export function empiricalCdf(input){
  const values=samples(input,1).map((v,i)=>finite(v,'Entry '+(i+1))).sort((a,b)=>a-b);
  const total=values.length, rows=[];
  for(let i=0;i<total;){
    const value=values[i];let end=i+1;
    while(end<total&&values[end]===value)end++;
    rows.push([value,end-i,end,total,end/total]);
    i=end;
  }
  return rows;
}
export function cumulativeTrapezoid(input){
  const points=samples(input,2).map((row,i)=>{
    const label='Entry '+(i+1);
    insist(Array.isArray(row)&&row.length===2,label+' must be a pair [x,y].');
    return [finite(row[0],label+' x'),finite(row[1],label+' y')];
  });
  let sum=0, correction=0;
  return points.map(([x,y],i)=>{
    if(i){
      const [left,yLeft]=points[i-1];
      insist(x>left,'Entry '+(i+1)+' x must be strictly larger than the previous x.');
      const term=(x-left)*(yLeft/2+y/2), next=sum+term;
      // Neumaier compensated sum, so small contributions survive large cancellations where possible.
      correction+=Math.abs(sum)>=Math.abs(term)?(sum-next)+term:(term-next)+sum;
      sum=next;
    }
    return [x,y,sum+correction];
  });
}
export const pmMathTools=[
  {id:'empirical-cdf-table',name:'Build an empirical CDF table',group:'Research math',sub:'Classroom statistics',
   aliases:'ECDF empirical cumulative distribution percentile probability sample ties',
   hint:'Enter 1–10,000 numbers as a JSON list. Downloads an empirical cumulative distribution: each row gives the share of observed values at or below that value. Ties are grouped. No fitted distribution or predictions.',
   labelA:'JSON list of numeric observations',example:'[1,1,3]',
   run(input){const rows=empiricalCdf(input);return csvOutput(csv('value,count,cumulative_count,total,ecdf',rows),'empirical-cdf.csv',rows.length+' distinct values. Save the CSV for the cumulative probabilities.');}},
  {id:'cumulative-trapezoid-table',name:'Calculate cumulative trapezoids',group:'Research math',sub:'Time-series processing',
   aliases:'cumulative trapezoidal integration sampled irregular time area running integral trapezoid',
   hint:'Enter 2–10,000 [x,y] samples in strictly increasing x order. Downloads an approximate running signed area from the first sample, using your actual intervals. Use consistent units. No extrapolation.',
   labelA:'JSON list of [x,y] samples',example:'[[0,0],[2,2],[3,2]]',
   run(input){const rows=cumulativeTrapezoid(input);return csvOutput(csv('x,y,cumulative_area',rows),'cumulative-trapezoids.csv',rows.length+' samples. Save the CSV for the running signed areas.');}}
];
