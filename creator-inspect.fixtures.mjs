const header = [71,73,70,56,57,97,1,0,1,0,128,0,0, 0,0,0,255,255,255];
const loop = repeat => [33,255,11,...Buffer.from('NETSCAPE2.0'),3,1,repeat&255,repeat>>8,0];
const gce = (delay,flags,index=0)=>[33,249,4,flags,delay&255,delay>>8,index,0];
const img = [44,0,0,0,0,1,0,1,0,0,2,2,68,1,0];

export const gifFixture = (numFrames=2,{control=true,repeat=0,secondLoop=null,trailer=true}={})=>{
  const bytes=[...header,...(repeat===null?[]:loop(repeat))];
  if(secondLoop!==null)bytes.push(...loop(secondLoop));
  for (let i=0;i<numFrames;i++) {
    if(control)bytes.push(...gce(i%2===0?5:10,i%2===0?9:12,1));
    bytes.push(...img);
  }
  if(trailer)bytes.push(59);
  return Uint8Array.from(bytes);
};
export function gifBlockBomb() {
  const out=new Uint8Array(header.length+2+200001*2+1+img.length+1);
  out.set([...header,33,254]);
  for(let i=0;i<200001;i++){out[header.length+2+i*2]=1;out[header.length+3+i*2]=97;}
  out.set([0,...img,59],header.length+2+200001*2);
  return out;
}
