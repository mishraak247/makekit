const fail = (test,message) => {if(!test)throw new Error(message);};
const size = (a,min,max,label) => {fail(Array.isArray(a)&&a.length>=min&&a.length<=max,label+' must contain '+min+' to '+max+' entries.');return a;};
const parse = raw => {fail(typeof raw==='string'&&raw.length<=200000,'Use at most 200,000 input characters.');try{return JSON.parse(raw);}catch{throw new Error('Enter valid JSON (see the example).');}};
const num = (a,label='Value') => {fail(Number.isFinite(a)&&Math.abs(a)<=1e100,label+' must be a finite number with magnitude at most 1e100.');return a;};
const csv = (header,rows,name,message) => ({blob:new Blob([header+'\n'+rows.map(r=>r.join(',')).join('\n')+'\n'],{type:'text/csv;charset=utf-8'}),name,message});

export function circular(raw) {
 const v=parse(raw);
 fail(v&&(v.unit==='degrees'||v.unit==='radians'),'Set unit to degrees or radians.');
 const period=v.unit==='degrees'?360:2*Math.PI;
 const data=size(v.angles,1,10000,'Angles');
 let s=0,c=0;
 data.forEach((x,i)=>{const angle=(num(x,'Angle '+(i+1))%period)/period*(2*Math.PI);s+=Math.sin(angle);c+=Math.cos(angle);});
 const r=Math.min(1,Math.hypot(s/data.length,c/data.length));
 let mean=null;
 if(r>1e-12){
   const turn=Math.atan2(s,c)/(2*Math.PI);
   mean=turn*period;
   if(Math.abs(mean)<=period*1e-14)mean=0;
   else if(mean<0){mean+=period;if(mean===period)mean=0;}
 }
 return {unit:v.unit,n:data.length,mean,r};
}

export function cramers(raw) {
 const rows=size(parse(raw),2,50,'Count rows');
 const ncol=size(rows[0],2,50,'First row').length;
 const col=Array(ncol).fill(0);
 const rowSums=rows.map((r,i)=>{
   fail(Array.isArray(r)&&r.length===ncol,'Row '+(i+1)+' has the wrong number of cells.');
   return r.reduce((total,x,j)=>{
     fail(Number.isSafeInteger(x)&&x>=0&&x<=1e9,'Cell '+(i+1)+','+(j+1)+' must be an integer from 0 to 1,000,000,000.');
     col[j]+=x;return total+x;
   },0);
 });
 fail(rowSums.every(x=>x>0)&&col.every(x=>x>0),'Remove all-zero rows or columns before calculating.');
 const total=rowSums.reduce((a,b)=>a+b,0);
 let chi=0;
 const e=rows.flatMap((r,i)=>r.map((x,j)=>{
   const expected=(rowSums[i]/total)*col[j], d=x-expected;
   chi+=d*d/expected;return [i+1,j+1,x,expected];
 }));
 const dimension=Math.min(rows.length-1,ncol-1);
 return {e,chi,v:Math.min(1,Math.sqrt(chi/total/dimension)),total,df:(rows.length-1)*(ncol-1)};
}

export function windows(raw) {
 const v=parse(raw);
 fail(v&&(v.kind==='hann'||v.kind==='blackman'),'Set kind to hann or blackman.');
 fail(v.mode==='symmetric'||v.mode==='periodic','Set mode to symmetric or periodic.');
 fail(Number.isSafeInteger(v.length)&&v.length>=1&&v.length<=10000,'Length must be an integer from 1 to 10,000.');
 if(v.length===1)return [[0,1]];
 const den=v.length-(v.mode==='symmetric'?1:0);
 return Array.from({length:v.length},(_,i)=>{
   if(i===0||i===den)return [i,0];
   const angle=2*Math.PI*i/den;
   const coefficient=v.kind==='hann'?Math.sin(angle/2)**2:0.42-0.5*Math.cos(angle)+0.08*Math.cos(2*angle);
   return [i,Math.max(0,coefficient)];
 });
}

export function hold(raw) {
 const v=parse(raw);
 fail(v&&typeof v==='object','Enter a JSON object with samples and times.');
 const grid=size(v.times,1,10000,'Query times').map((x,i)=>num(x,'Query '+(i+1)));
 const points=size(v.samples,1,10000,'Samples').map((e,i)=>{
   fail(Array.isArray(e)&&e.length===2,'Sample '+(i+1)+' must be a [time,value] pair.');
   return [num(e[0],'Sample time '+(i+1)),num(e[1],'Sample value '+(i+1))];
 });
 points.forEach((a,i)=>{if(i)fail(a[0]>points[i-1][0],'Sample times must be strictly increasing.');});
 return grid.map(t=>{
   if(t<points[0][0])return [t,'',''];
   let l=0,h=points.length;
   while(l+1<h){const m=(l+h)>>>1;if(points[m][0]<=t)l=m;else h=m;}
   return [t,points[l][0],points[l][1]];
 });
}
const spec=(id,name,sub,aliases,hint,example,run)=>({id,name,group:'Research math',sub,aliases,hint,labelA:'JSON input',example,run});

export const urgentMath2Tools=[
 spec('circular-mean-worksheet','Calculate a circular mean','Classroom statistics','circular mean angles heading resultant concentration degrees radians',
 'Returns the mean direction and mean resultant length. Specify degrees or radians. The mean is left blank when directions cancel to numerical precision.', '{"unit":"degrees","angles":[350,10]}',
 input=>{const {unit,n,mean,r}=circular(input);return csv('unit,count,mean_direction,mean_resultant_length',[[unit,n,mean??'',r]],'circular-mean.csv',mean===null?'No defined mean direction. Download the resultant length.':'Mean direction and resultant length are ready.');}),
 spec('cramers-v-worksheet','Calculate Cramér’s V from counts','Classroom statistics','cramers v contingency table categorical association chi square expected counts',
 'Enter rectangular rows of category counts. Downloads Pearson chi-square, degrees of freedom, uncorrected Cramér’s V, and each expected cell count. Association is not causation.', '[[10,0],[0,10]]',
 input=>{const {e,chi,v,total,df}=cramers(input);return csv('row,column,observed,expected,total,chi_square,degrees_of_freedom,cramers_v',e.map(r=>[...r,total,chi,df,v]),'cramers-v.csv','Association and expected counts are ready.');}),
 spec('hann-blackman-window','Generate Hann or Blackman window coefficients','Time-series processing','Hann Blackman taper coefficients signal window symmetric periodic coherent gain',
 'Choose kind "hann" or "blackman", mode "symmetric" or "periodic", and length 1–10,000. Downloads indexed coefficients and their mean (coherent gain).', '{"kind":"hann","mode":"periodic","length":2}',
 input=>{const w=windows(input),gain=w.reduce((a,b)=>a+b[1],0)/w.length;return csv('index,coefficient,coherent_gain',w.map(r=>[...r,gain]),'window-coefficients.csv','Window coefficients are ready.');}),
 spec('sample-and-hold-timeline','Resample using previous-value hold','Time-series processing','zero order hold previous step sample timeline align numeric',
 'Enter strictly increasing [time,value] samples and a list of query times. Uses the last sample at or before each query, even after the final sample. Earlier queries remain blank.', '{"samples":[[0,0],[3,1]],"times":[-1,2,3,4]}',
 input=>csv('query_time,source_time,held_value',hold(input),'sample-and-hold.csv','Resampled timeline is ready.'))
];
