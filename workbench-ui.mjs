import {createPack,validateCreator} from './workbench-creator.mjs';
import {inspectCsv,validateCsvRecipe,rescueCsv} from './workbench-csv.mjs';
const by=id=>document.getElementById(id);
const state={kit:'creator',files:[],csv:null,csvRead:0,active:null,normalize:new Map(),urls:new Map()};
const node=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t??''});
const output=(id,s)=>{by(id).textContent=s};
const size=b=>b>=1e6?(b/1e6).toFixed(2)+' MB':(b/1000).toFixed(1)+' kB';
const json=x=>new Blob([JSON.stringify(x,null,2)],{type:'application/json'});
const support=()=>window.MakeKitUsage?.record();
const known=new Set(['creator','csv']);
const visible=(id,yes)=>{by(id).hidden=!yes};
function activate(next){
 if(!known.has(next))return;
 state.kit=next;window.MakeKitUsage?.hide();
 for(const b of document.querySelectorAll('[data-kit]'))b.setAttribute('aria-pressed',String(b.dataset.kit===next));
 for(const k of known)visible(k+'-panel',next===k);
}
for(const b of document.querySelectorAll('[data-kit]'))b.addEventListener('click',()=>activate(b.dataset.kit));
const initial=new URL(location.href).searchParams.get('kit');
if(known.has(initial))activate(initial);
function drop(el,consume){
 let depth=0;
 el.addEventListener('dragenter',e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();depth++;el.dataset.dragging='true'});
 el.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()});
 el.addEventListener('dragleave',()=>{if(--depth<=0){depth=0;delete el.dataset.dragging}});
 el.addEventListener('drop',e=>{e.preventDefault();depth=0;delete el.dataset.dragging;if(e.dataTransfer?.files.length)consume([...e.dataTransfer.files])});
}
function free(id){
 if(state.urls.has(id)){URL.revokeObjectURL(state.urls.get(id));state.urls.delete(id);}
 by(id).removeAttribute('href');
}
function outputBlob(id,blob,name){
 free(id);const a=by(id),url=URL.createObjectURL(blob);state.urls.set(id,url);a.href=url;a.download=name;
}
window.addEventListener('pagehide',e=>{if(e.persisted)return;for(const url of state.urls.values())URL.revokeObjectURL(url);});
function download(blob,name){const a=node('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function wipe(kit){visible(kit+'-output',false);free(kit+'-download');free(kit+'-report');}
function creatorInputs(){
 const f=by('creator-form').elements;
 return validateCreator({maxWidth:+f.maxWidth.value,maxHeight:+f.maxHeight.value,format:f.format.value,quality:+f.quality.value/100,prefix:f.prefix.value});
}
function useCreator(files){
 if(state.active)return;
 wipe('creator');output('creator-status','');
 state.files=files.length<=30?files:[];
 output('creator-selection',state.files.length?files.length+' selected · '+size(files.reduce((s,f)=>s+f.size,0)):files.length?'Choose up to 30 photos at a time.':'');
}
by('creator-files').addEventListener('change',e=>useCreator([...e.target.files]));
drop(by('creator-drop'),f=>{by('creator-files').value='';useCreator(f)});
by('creator-form').elements.format.addEventListener('change',e=>{by('creator-form').elements.quality.disabled=e.target.value==='png'});
by('creator-form').addEventListener('change',e=>{if(e.target!==by('creator-files')&&!state.active)wipe('creator')});
by('creator-sample').addEventListener('click',async()=>{
 if(state.active)return;
 const sample=by('creator-sample');sample.disabled=true;
 try{
   const specs=[[1200,800,'#323d29','#d48d58'],[720,1000,'#8e5d4b','#f3be83'],[1000,770,'#383644','#b2b1a4']];
   const files=[];
   for(const [w,h,a,b] of specs){
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');if(!ctx)throw Error('This browser cannot draw the sample.');
     ctx.fillStyle=a;ctx.fillRect(0,0,w,h);ctx.fillStyle=b;ctx.beginPath();ctx.arc(w*.52,h*.52,Math.min(w,h)*.32,0,2*Math.PI);ctx.fill();
     ctx.fillStyle='#f8eee5';ctx.fillRect(w*.12,h*.76,w*.25,h*.025);
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('This browser cannot encode the sample.');
     files.push(new File([blob],'sample-'+(files.length+1)+'.png',{type:'image/png'}));
   }
   by('creator-files').value='';useCreator(files);
 }catch(e){output('creator-status',e.message)}finally{sample.disabled=false}
});
const toggleCreatorBusy=busy=>{
 for(const input of by('creator-form').querySelectorAll('input,select'))input.disabled=busy||input.name==='quality'&&by('creator-form').elements.format.value==='png';
 by('creator-sample').disabled=busy;by('creator-run').disabled=busy;visible('creator-cancel',busy);
};
by('creator-cancel').addEventListener('click',()=>state.active?.abort());
by('creator-form').addEventListener('submit',async e=>{
 e.preventDefault();if(state.active)return;
 wipe('creator');
 if(!state.files.length){output('creator-status','Choose photos or try the samples first.');return}
 let options;
 try{options=creatorInputs()}catch(e){output('creator-status',e.message);return}
 const controller=new AbortController();state.active=controller;toggleCreatorBusy(true);
 output('creator-status','Preparing images on this device…');
 try{
  const x=await createPack(state.files,options,{signal:controller.signal,onProgress:({done,total})=>output('creator-status','Processed '+done+' of '+total+' photos…')});
  output('creator-status',x.report.succeeded?'Batch ready to review.':'No photos could be converted. Review the report.');
  output('creator-summary',x.report.succeeded+' ready · '+x.report.failed+' failed · '+size(x.inputBytes)+' source files · '+size(x.outputBytes)+' output images · '+size(x.blob.size)+' ZIP');
  by('creator-rows').replaceChildren(...x.rows.map(r=>{
    const li=node('li'),b=node('strong',r.outputName||r.sourceName);
    li.append(b,node('small',r.status==='ok'?(r.inputWidth+' × '+r.inputHeight+' → '+r.width+' × '+r.height+' · '+size(r.inputBytes)+' → '+size(r.outputBytes)+(r.warning?' · '+r.warning:'')):(r.error||'Could not convert this photo.')));
    return li;
  }));
  outputBlob('creator-download',x.blob,'makekit-creator-pack.zip');
  outputBlob('creator-report',json(x.report),'makekit-creator-report.json');
  visible('creator-download',!!x.report.succeeded);visible('creator-output',true);
  if(x.report.succeeded&&state.kit==='creator')support();
 }catch(e){output('creator-status',controller.signal.aborted?'Cancelled. Original files are unchanged.':e.message)}finally{state.active=null;toggleCreatorBusy(false)}
});
const csvElements=by('csv-form').elements;
const selectedCsv=()=>validateCsvRecipe({trim:csvElements.trim.checked,dedup:csvElements.dedup.checked,escapeFormulas:csvElements.escapeFormulas.checked,normalize:Object.fromEntries(state.normalize)});
function table(target,headers,rows){
 const limit=12,t=node('table'),h=node('thead'),r=node('tr'),b=node('tbody');
 for(const name of headers.slice(0,limit)){const th=node('th',name);th.scope='col';r.append(th);}
 h.append(r);
 for(const row of rows.slice(0,8)){const tr=node('tr');for(const val of row.slice(0,limit))tr.append(node('td',String(val).slice(0,160)));b.append(tr);}
 const p=node('p','Preview shows up to 8 rows and 12 columns. Downloads keep the full table.');
 p.className='wb-hint';t.append(h,b);by(target).replaceChildren(p,t);
}
function csvSteps(){
 by('csv-steps').replaceChildren(...[...state.normalize].map(([column,type])=>{
  const li=node('li',column+' → '+type),btn=node('button','Remove');btn.type='button';btn.className='wb-soft';
  btn.setAttribute('aria-label','Remove normalization for '+column);
  btn.addEventListener('click',()=>{state.normalize.delete(column);csvSteps();wipe('csv')});
  li.append(btn);return li;
 }));
}
async function useCsv(source){
 const rev=++state.csvRead;state.csv=null;wipe('csv');visible('csv-original',false);
 by('csv-column').replaceChildren(new Option('Choose a column',''));
 output('csv-selection','Reading locally…');output('csv-status','');
 try{
  const x=await inspectCsv(source);if(rev!==state.csvRead)return;state.csv=x;
  output('csv-selection',x.sourceName+' · '+x.totalRows+' rows · '+x.totalColumns+' columns · '+x.delimiterName);
  by('csv-column').append(...x.headers.map(c=>new Option(c,c)));
  table('csv-before',x.headers,x.preview);visible('csv-original',true);by('csv-original').open=false;
  if(x.warnings?.length)output('csv-status',x.warnings.join(' '));
 }catch(e){if(rev!==state.csvRead)return;output('csv-selection','');output('csv-status',e.message)}
}
by('csv-files').addEventListener('change',e=>{if(e.target.files.length)useCsv(e.target.files[0])});
drop(by('csv-drop'),f=>{if(f.length!==1){output('csv-status','Choose one spreadsheet at a time.');return}by('csv-files').value='';useCsv(f[0])});
by('csv-sample').addEventListener('click',()=>{by('csv-files').value='';useCsv(new File(['id,name,city\n001,Asha, Mumbai \n001,Asha,Mumbai\n002,Ravi,DELHI\n003,"Lee, Jr.",New York\n'],'sample.csv',{type:'text/csv'}));});
by('csv-add').addEventListener('click',()=>{
 const key=by('csv-column').value;if(!key){output('csv-status','Choose a column first.');return}
 state.normalize.set(key,by('csv-transform').value);csvSteps();wipe('csv');output('csv-status','Added normalization for '+key+'.');
});
for(const key of ['trim','dedup','escapeFormulas'])csvElements[key].addEventListener('change',()=>wipe('csv'));
by('csv-form').addEventListener('submit',e=>{
 e.preventDefault();wipe('csv');
 if(!state.csv){output('csv-status','Choose a CSV or try the sample first.');return}
 try{
  const x=rescueCsv(state.csv,selectedCsv());const r=x.report;
  table('csv-after',x.headers,x.preview);
  output('csv-summary',r.inputRows+' → '+r.outputRows+' rows · '+r.duplicateRows+' duplicates removed · '+r.trimmedCells+' trimmed · '+r.normalizedCells+' normalized · '+r.escapedCells+' protected'+(r.skippedNormalizations?' · '+r.skippedNormalizations+' skipped (could not normalize)':''));
  outputBlob('csv-download',new Blob([x.csv],{type:'text/csv;charset=utf-8'}),x.fileName);
  outputBlob('csv-report',json(r),'makekit-csv-report.json');
  visible('csv-output',true);output('csv-status','Preview ready. Review changes before downloading.');support();
 }catch(e){output('csv-status',e.message)}
});
by('recipe-save').addEventListener('click',()=>{
 try{
  const options=state.kit==='creator'?creatorInputs():selectedCsv();
  download(json({schema:'makekit.workbench',version:1,kit:state.kit,options}),'makekit-'+state.kit+'-recipe.json');
  output('recipe-status','Recipe downloaded. No source files or result data included.');
 }catch(e){output('recipe-status',e.message)}
});
by('recipe-import').addEventListener('change',async e=>{
 const file=e.currentTarget.files?.[0],input=e.currentTarget;if(!file)return;
 try{
  if(state.active)throw Error('Wait for the photo batch to finish before loading a recipe.');
  if(file.size>20000)throw Error('Choose a recipe smaller than 20 kB.');
  const d=JSON.parse(await file.text());
  if(!d||d.schema!=='makekit.workbench'||d.version!==1||!known.has(d.kit)||!d.options||Array.isArray(d.options)||typeof d.options!=='object')throw Error('Choose a MakeKit Workbench recipe.');
  if(d.kit==='creator'){
   const o=validateCreator(d.options),els=by('creator-form').elements;
   for(const k of ['maxWidth','maxHeight','format','quality','prefix'])els[k].value=k==='quality'?Math.round(o[k]*100):o[k];
   els.quality.disabled=o.format==='png';
  }else{
   const o=validateCsvRecipe(d.options);
   for(const k of ['trim','dedup','escapeFormulas'])csvElements[k].checked=o[k];
   state.normalize=new Map(Object.entries(o.normalize));csvSteps();
  }
  activate(d.kit);wipe(d.kit);output('recipe-status','Recipe loaded. Check the settings before running it.');
 }catch(e){output('recipe-status',e instanceof SyntaxError?'This file is not valid recipe JSON.':e.message)}finally{input.value=''}
});
