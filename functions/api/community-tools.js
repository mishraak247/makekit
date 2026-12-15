import {cleanPublic} from '../../custom-tools.mjs';
const json=(data,status=200,ttl=0)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':ttl?'public, max-age='+ttl:'no-store','x-content-type-options':'nosniff'}});
async function boundedBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error('Provide a tool configuration.');
 const d=new TextDecoder();let bytes=0,s='';
 while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1800){await reader.cancel();throw Error('The tool configuration is too large.');}s+=d.decode(value,{stream:true});}return JSON.parse(s+d.decode());
}
export async function onRequestGet({env}){
 if(!env.COMMUNITY_DB)return json({tools:[],queueReady:false});
 const {results}=await env.COMMUNITY_DB.prepare("SELECT name, steps FROM tools WHERE status='approved' ORDER BY created_at DESC LIMIT 150").all();
 return json({queueReady:true,tools:results.flatMap(row=>{try{return [cleanPublic({name:row.name,steps:JSON.parse(row.steps)})]}catch{return []}})},200,60);
}
export async function onRequestPost({request,env}){
 if(!env.COMMUNITY_DB||!env.COMMUNITY_RATE_SALT)return json({error:'The review queue is not connected.'},503);
 if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Submit using the MakeKit Tool Generator.'},403);
 try{
  const spec=cleanPublic(await boundedBody(request));
  const id=crypto.randomUUID(), day=new Date().toISOString().slice(0,10);
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip)return json({error:'Could not verify the request origin.'},400);
  const bytes=new TextEncoder().encode(env.COMMUNITY_RATE_SALT+'|'+day+'|'+ip);
  const bucket=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const q="INSERT INTO tools (id,name,steps,status,bucket,day) SELECT ?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM tools WHERE bucket=? AND day=?)<4 AND (SELECT COUNT(*) FROM tools WHERE status='pending')<250";
  const result=await env.COMMUNITY_DB.prepare(q).bind(id,spec.name,JSON.stringify(spec.steps),bucket,day,bucket,day).run();
  if(!result.meta.changes)return json({error:'The submission limit or queue capacity has been reached. Share the tool by link instead.'},429);
  return json({pending:true,id},202);
 }catch(e){return json({error:e instanceof SyntaxError?'Invalid configuration.':e.message||'Could not submit.'},400);}
}
