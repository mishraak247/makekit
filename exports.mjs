import {zipSync,strToU8} from 'fflate';
import {valid,miniStyle,miniHTML,miniScript} from './mini-builder.mjs';

const EDGE_README='MakeKit for desktop Microsoft Edge\n\n1. Extract this ZIP to a folder you can keep.\n2. In desktop Microsoft Edge, open edge://extensions/ .\n3. Enable Developer mode and select Load unpacked.\n4. Select the extracted folder containing manifest.json.\n5. Open the extension from Edge’s Extensions menu and run the tool.\n\nNo browser permissions or account are required. This package is not listed in the Microsoft Edge Add-ons store. This installation route is for desktop Edge, not Android.\n';
const files=['spreadsheet-dates.js','daily-next.js','form-photo.js','mobile-gaps.js','workbench.html','workbench.css','workbench.js','career.js','doc-pro.js','data-pro.js','media-pro.js','everyday-pro.js','ai-pro.js','jobs.html','jobs.css','jobs.js','index.html','research.html','style.css','core.js','files.js','expansion.js','engines.js','token-tools.js','extras.js','common.js','doc-lab.js','data-lab.js','media-lab.js','everyday-lab.js','custom-tools.js','catalog-enhanced.js','ranking.js','logo.svg','lazy.js','save-files.js','exports.js','usage.js','theme.js','app.js','vendor/pdf-lib.min.js','THIRD-PARTY-NOTICES.txt','LICENSE'];
const cleanName=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,56)||'makekit-tool';
const safe=s=>s.replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[x]);
function manifest(name,popup){return {manifest_version:3,name:name+' · MakeKit',version:'1.0.0',description:'A local MakeKit utility. No tracking and no browser permissions.',action:{default_title:name,default_popup:popup}};}
function packageZip(data,name){return {data:zipSync(data,{level:1}),name,type:'application/zip'};}
export async function buildExport(payload, asset){
    if(payload.kind==='standalone'||payload.kind==='custom-edge'){
      const spec=valid(payload.spec),name=cleanName(spec.name);
      if(payload.kind==='standalone')return {data:miniHTML(spec),name:name+'.html',type:'text/html'};
      return packageZip({'manifest.json':strToU8(JSON.stringify(manifest(spec.name,'mini.html'),null,2)),
        'mini.html':strToU8(miniHTML(spec,true)),'mini.css':strToU8(miniStyle),'mini.js':strToU8(miniScript(spec)),'README.txt':strToU8(EDGE_README)},name+'-edge.zip');
    }
    if(payload.kind!=='tool-edge'||typeof payload.id!=='string'||!/^[a-z0-9-]{1,125}$/.test(payload.id))throw Error('Choose a valid tool.');
    if(!asset)throw Error('Open the hosted MakeKit website to package a catalog tool.');
    const entry=JSON.parse(new TextDecoder().decode(await asset('catalog.json'))).find(x=>x.id===payload.id);
    if(!entry)throw Error('This tool is not in the catalog.');
    if(entry.offlineExport===false)throw Error('This tool uses browser workers on the hosted site. Use MakeKit to run it and save the result.');
    const data={'manifest.json':strToU8(JSON.stringify(manifest(entry.name.slice(0,55),'launch.html'),null,2)),
      'README.txt':strToU8(EDGE_README),
      'launch.html':strToU8('<!doctype html><html lang="en"><meta charset="utf-8"><title>MakeKit extension</title><link rel="stylesheet" href="style.css"><body class="extension-launch"><p>MakeKit · Offline tool</p><h1>'+safe(entry.name)+'</h1><p><a class="download" target="_blank" rel="noopener" href="index.html?tool='+entry.id+'">Open tool</a></p></body></html>')};
    const entries=await Promise.all(files.map(async name=>[name,await asset(name)]));
    for(const [name,bytes] of entries)data[name]=bytes;
    return packageZip(data,cleanName(entry.id)+'-edge.zip');
}
export async function download(payload){
  const base=new URL('./',location.href), hosted=/^https?:$/.test(base.protocol);
  const asset=hosted?async key=>{
    const u=new URL(key,base);
    if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))throw Error('Invalid package asset.');
    const r=await fetch(u,{mode:'same-origin',credentials:'omit'});
    if(!r.ok)throw Error('Could not load an extension file. Try again.');
    if(new URL(r.url).origin!==base.origin)throw Error('Invalid package asset origin.');
    return new Uint8Array(await r.arrayBuffer());
  }:null;
  const out=await buildExport(payload,asset);
  return {blob:new Blob([out.data],{type:out.type}),name:out.name};
}
