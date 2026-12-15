import {zipSync,strToU8} from 'fflate';
import {valid,miniStyle,miniHTML,miniScript} from '../../mini-builder.mjs';

const EDGE_README='MakeKit for desktop Microsoft Edge\n\n1. Extract this ZIP to a folder you can keep.\n2. In desktop Microsoft Edge, open edge://extensions/ .\n3. Enable Developer mode and select Load unpacked.\n4. Select the extracted folder containing manifest.json.\n5. Open the extension from Edge’s Extensions menu and run the tool.\n\nThis package does not request browser permissions. It is not listed in the Microsoft Edge Add-ons store. This installation route is for desktop Edge, not Android.\n';
const FAIL=(text,status)=>new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
const files=['index.html','research.html','style.css','auth-config.js','core.js','files.js','expansion.js','engines.js','account.js','usage.js','theme.js','app.js','vendor/pdf-lib.min.js','vendor/supabase.js','THIRD-PARTY-NOTICES.txt','LICENSE'];
const cleanName=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,56)||'makekit-tool';
function reply(body,name,type){return new Response(body,{headers:{'Content-Type':type,'Content-Disposition':'attachment; filename="'+name+'"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function manifest(name,popup){return {manifest_version:3,name:name+' · MakeKit',version:'1.0.0',description:'A local MakeKit utility. No tracking and no browser permissions.',action:{default_title:name,default_popup:popup}};}
const safe=s=>s.replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[x]);
async function requestObject(req){
  const reader=req.body?.getReader();if(!reader)throw Error('Missing request body.');let data='',n=0;const decoder=new TextDecoder();
  for(;;){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>10000){await reader.cancel();throw Error('Request is too large.');}data+=decoder.decode(value,{stream:true});}
  return JSON.parse(data+decoder.decode());
}
export async function onRequestPost({request,env}){
  const base=env.SUPABASE_URL||'',key=env.SUPABASE_PUBLISHABLE_KEY||'';
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(base)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return FAIL('Sign-in and downloads are not configured.',503);
  const token=request.headers.get('authorization')||'';
  if(token.length>8000||!/^Bearer [A-Za-z0-9_.-]+$/.test(token))return FAIL('Sign in to download tools.',401);
  let session;
  try{session=await fetch(base.replace(/\/$/,'')+'/auth/v1/user',{headers:{authorization:token,apikey:key},redirect:'error'});}catch{return FAIL('Could not verify sign-in. Try again later.',503);}
  if(!session.ok)return FAIL('Your sign-in has expired. Sign in again.',401);
  try{
    const payload=await requestObject(request);
    if(payload.kind==='standalone'||payload.kind==='custom-edge'){
      const spec=valid(payload.spec),name=cleanName(spec.name);
      if(payload.kind==='standalone')return reply(miniHTML(spec),name+'.html','text/html; charset=utf-8');
      const data={'manifest.json':strToU8(JSON.stringify(manifest(spec.name,'mini.html'),null,2)),
        'mini.html':strToU8(miniHTML(spec,true)),'mini.css':strToU8(miniStyle),'mini.js':strToU8(miniScript(spec)),'README.txt':strToU8(EDGE_README)};
      return reply(zipSync(data,{level:3}),name+'-edge.zip','application/zip');
    }
    if(payload.kind!=='tool-edge'||typeof payload.id!=='string'||!/^[a-z0-9-]{1,125}$/.test(payload.id))return FAIL('Choose a valid tool.',400);
    const asset=async x=>{const url=new URL(request.url);url.pathname='/'+x;url.search='';return env.ASSETS.fetch(new Request(url,{method:'GET'}));};
    const catalog=await asset('catalog.json');if(!catalog.ok)return FAIL('Catalog export data is unavailable.',503);
    const entry=(await catalog.json()).find(x=>x.id===payload.id);
    if(!entry)return FAIL('This tool is not in the catalog.',404);
    const data={'manifest.json':strToU8(JSON.stringify(manifest(entry.name.slice(0,55),'launch.html'),null,2)),
      'README.txt':strToU8(EDGE_README),
      'launch.html':strToU8('<!doctype html><html lang="en"><meta charset="utf-8"><title>MakeKit extension</title><link rel="stylesheet" href="style.css"><body><p>MakeKit · Offline tool</p><h1>'+safe(entry.name)+'</h1><p><a target="_blank" rel="noopener" href="index.html?tool='+entry.id+'">Open tool</a></p></body></html>')};
    await Promise.all(files.map(async name=>{const r=await asset(name);if(!r.ok)throw Error('Package asset unavailable.');data[name]=new Uint8Array(await r.arrayBuffer());}));
    return reply(zipSync(data,{level:1}),cleanName(entry.id)+'-edge.zip','application/zip');
  }catch(err){return FAIL(err.message==='Package asset unavailable.'?'A package asset is unavailable.':'The export request is invalid.',err.message==='Package asset unavailable.'?503:400);}
}
