const requireValue=(condition,message)=>{if(!condition)throw Error(message);};
function parse(input){
 requireValue(typeof input==='string'&&input.length<=1000000,'Enter at most one million JSON characters.');
 try{return JSON.parse(input);}catch{throw Error('Enter valid JSON like the example.');}
}
function asArray(value,min,max,title){
 requireValue(Array.isArray(value)&&value.length>=min&&value.length<=max,title+' must contain '+min+'–'+max+' entries.');
 return value;
}
function numeric(n,i,what){
 requireValue(Number.isFinite(n)&&Math.abs(n)<=1e150,what+' '+(i+1)+' must be a finite number within ±1e150.');
 return n;
}
const display=n=>typeof n==='number'?String(Number(n.toPrecision(15))):n;
const csv=(head,rows,name)=>({blob:new Blob([head+'\n'+rows.map(r=>r.map(display).join(',')).join('\n')+'\n'],{type:'text/csv;charset=utf-8'}),name,message:'Ready. Download the CSV to use the result.'});

export function bhAdjustment(input){
 const values=asArray(parse(input),1,10000,'P-value list').map((p,i)=>{
  requireValue(Number.isFinite(p)&&p>=0&&p<=1,'P-value '+(i+1)+' must be a number from 0 to 1.');
  return p;
 });
 const ranked=values.map((p,i)=>({p,i})).sort((a,b)=>a.p-b.p||a.i-b.i);
 const adjusted=new Array(values.length);
 let running=1;
 for(let i=ranked.length-1;i>=0;i--){
  const {p,i:original}=ranked[i];
  running=Math.min(running,p*(ranked.length/(i+1)));
  adjusted[original]=running;
 }
 return values.map((p,i)=>[i+1,p,adjusted[i]]);
}

export function rollingMedian(input){
 const o=parse(input);
 requireValue(o&&typeof o==='object'&&!Array.isArray(o),'Enter a JSON object with values and window.');
 const values=asArray(o.values,1,10000,'Values').map((n,i)=>numeric(n,i,'Value'));
 const w=o.window;
 requireValue(Number.isInteger(w)&&w>=1&&w<=101&&w%2===1&&w<=values.length,'Use an odd window from 1 to 101, no larger than your series.');
 const h=(w-1)/2;
 return values.map((n,i)=>[i+1,n,i<h||i+h>=values.length?'':values.slice(i-h,i+h+1).sort((a,b)=>a-b)[h]]);
}

export function markovProjection(input){
 const o=parse(input);
 requireValue(o&&typeof o==='object'&&!Array.isArray(o),'Enter a JSON object with initial, transition and steps.');
 const k=asArray(o.initial,2,64,'Initial probabilities').length;
 const vector=(arr,title)=>{
  requireValue(Array.isArray(arr)&&arr.length===k,title+' must contain '+k+' probabilities.');
  requireValue(arr.every(p=>Number.isFinite(p)&&p>=0&&p<=1),title+' contains a number outside [0,1] or a nonnumeric item.');
  const sum=arr.reduce((a,n)=>a+n,0);
  requireValue(Math.abs(sum-1)<=1e-10,title+' must sum to 1, within 1e-10.');
  return arr.map(p=>p/sum);
 };
 let probabilities=vector(o.initial,'Initial probabilities');
 requireValue(Array.isArray(o.transition)&&o.transition.length===k,'Transition matrix must be square and match the initial vector.');
 const matrix=o.transition.map((row,i)=>vector(row,'Transition row '+(i+1)));
 const steps=o.steps;
 requireValue(Number.isInteger(steps)&&steps>=0&&steps<=400,'Steps must be an integer from 0 to 400.');
 const rows=[[0,...probabilities]];
 for(let step=1;step<=steps;step++){
  const next=new Array(k).fill(0);
  for(let i=0;i<k;i++)for(let j=0;j<k;j++)next[j]+=probabilities[i]*matrix[i][j];
  probabilities=next;
  rows.push([step,...probabilities]);
 }
 return rows;
}
const spec=(id,name,sub,aliases,hint,example,run)=>({id,name,group:'Research math',sub,aliases,hint,labelA:'JSON input',example,run});
export const math4Tools=[
 spec('bh-adjust-p-values','Adjust p-values with Benjamini–Hochberg','Classroom statistics','BH FDR false discovery rate adjustment multiple testing p value adjusted',
 'Enter a JSON list of 1–10,000 p-values. Downloads adjusted values in your original order. This procedure is intended for independent or suitably positively dependent tests.', '[0.03,0.001,0.04,0.2]',
 input=>csv('input_index,p_value,bh_adjusted_p_value',bhAdjustment(input),'bh-adjusted-p-values.csv')),
 spec('centered-rolling-median-series','Filter spikes with a rolling median','Time-series processing','centered rolling moving median signal filter outlier spike denoise sequence',
 'Enter numeric values and an odd window up to 101 points. Output stays aligned with input; rows without a complete window are blank.', '{"values":[1,2,99,3,4],"window":3}',
 input=>csv('input_index,value,centered_rolling_median',rollingMedian(input),'rolling-median.csv')),
 spec('markov-state-projection','Project probabilities through a Markov chain','Classroom statistics','Markov chain conditional state transition matrix probability projection discrete distribution forecast classroom',
 'Enter a starting distribution and a square row-stochastic transition matrix. Rows describe probabilities from each current state to every next state. Downloads step 0 through the requested step.', '{"initial":[1,0],"transition":[[0.5,0.5],[0,1]],"steps":3}',
 input=>{const rows=markovProjection(input);return csv('step,'+rows[0].slice(1).map((_,i)=>'state_'+(i+1)).join(','),rows,'markov-projection.csv');})
];
