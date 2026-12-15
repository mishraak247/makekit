import {valid,runPipeline,operationLabels} from './mini-builder.mjs';
const key='makekit-my-tools-v1';
export const publicPath='./api/community-tools';
const digest=s=>{let n=2166136261;for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);return (n>>>0).toString(36);};
export function cleanPublic(spec){
  const data=valid(spec);if(!/^[\p{L}\p{M}\p{N} .,_!&()+–-]{3,50}$/u.test(data.name))throw Error('Use a plain public name from 3 to 50 letters or numbers.');
  if(/^makekit\b|kryphotechnologies|admin|official/i.test(data.name))throw Error('Choose a name that does not imply official MakeKit or administrator status.');
  return data;
}
export function savePrivate(spec,storage=globalThis.localStorage){
 const v=valid(spec);const data=listPrivate(storage).filter(x=>x.name.toLowerCase()!==v.name.toLowerCase());
 if(data.length>=30)throw Error('This browser can save 30 private tools. Remove one first.');
 data.push(v);storage.setItem(key,JSON.stringify(data));return v;
}
export function listPrivate(storage){
 try{const x=JSON.parse((storage||globalThis.localStorage).getItem(key)||'[]');return Array.isArray(x)?x.slice(0,30).flatMap(v=>{try{return [valid(v)]}catch{return []}}):[];}catch{return []}
}
export function deletePrivate(spec){const x=valid(spec),a=listPrivate().filter(v=>v.name.toLowerCase()!==x.name.toLowerCase());localStorage.setItem(key,JSON.stringify(a));}
export function sharedURL(spec,base){
 const x=valid(spec), u=new URL('./',base);
 const bytes=new TextEncoder().encode(JSON.stringify(x));
 u.searchParams.set('custom',btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''));return u.href;
}
export function sharedSpec(token){
 if(!token||token.length>1500||!/^[A-Za-z0-9_-]+$/.test(token))return null;
 try{const b=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));return valid(JSON.parse(new TextDecoder().decode(b)));}catch{return null;}
}
export function toTool(input,mode='private'){
 const spec=valid(input),tag=mode==='community'?'Community':mode==='shared'?'Shared tool':'My tools';
 return {id:'maker-'+mode+'-'+digest(JSON.stringify(spec)),name:spec.name,group:tag,sub:'Custom utilities',example:'',hint:spec.steps.map(k=>operationLabels[k]).join(' → '),maker:true,private:mode==='private',spec,run:s=>runPipeline(s,spec.steps)};
}
export async function submitPublic(spec,base){
 const v=cleanPublic(spec);const u=new URL(publicPath,base);
 const result=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)});
 if(result.status===503||result.status===404||!result.headers.get('content-type')?.includes('application/json'))throw Error('The review queue isn’t connected yet. You can still use the shareable link.');
 const data=await result.json();if(!result.ok)throw Error(data.error||'Submission could not be saved.');
 return data;
}
