'use strict';
const all=[...tools, ...fileTools,...variants, ...MakeKitEngines.moreTools];
const byId=new Map(all.map(t=>[t.id,t]));
const categories=['Data & code','Text','Images','PDFs','Color & CSS','Creator math','Dates & time','Quick conversions','Data workbench','Date laboratory','Research math','Color laboratory','GeoJSON & maps','AI utilities'];
const featured=['json-formatter','merge-pdfs','convert-or-compress-webp','word-count','csv-to-json','color-contrast-ratio','extract-or-split-pdf-pages','resize-image','markdown-checklist','time-zone-converter','engine-ai-utilities-count-o200k-text-tokens','engine-geojson-maps-geojson-bounding-box'];
const $=id=>document.getElementById(id);
const make=(type,label)=>{const e=document.createElement(type);e.textContent=label;return e};
const sub=t=>t.sub||({'Data & code':/JSON|CSV|TSV/.test(t.name)?'Structured data':/URL|HTML|Base64/.test(t.name)?'Encoding':'Code helpers',Text:/count|time|frequency/.test(t.name)?'Analysis':/Markdown/.test(t.name)?'Markdown':'Editing',Images:/Convert/.test(t.name)?'Convert & compress':'Edit image',PDFs:/Merge|Extract|Delete/.test(t.name)?'Page operations':'PDF utilities','Color & CSS':/CSS/.test(t.name)?'CSS generation':'Colors','Creator math':/Video|Frames|Print|Pixels|Aspect|Scale|Rem/.test(t.name)?'Production':'Everyday math','Dates & time':/timestamp|zone/.test(t.name)?'Timestamps & zones':'Dates & durations'}[t.group]||'Utilities');
const state={category:'All',sub:'All',limit:48,tool:null,href:'',revision:0};
const lookup=t=>[t.name,t.group,sub(t),t.provider||'',t.hint||''].join(' ').toLowerCase();
const categoryCount=name=>name==='All'?all.length:all.filter(t=>t.group===name).length;
function button(label,fn,active){const b=make('button',label);b.type='button';if(active!==undefined)b.setAttribute('aria-pressed',String(active));b.addEventListener('click',fn);return b}
function render(){
  const term=$('search').value.trim().toLowerCase().split(/\s+/).filter(Boolean), kind=$('kind').value;
  const listed=all.filter(t=>(kind==='all'||kind==='files'&&t.file||kind==='conversions'&&t.group==='Quick conversions')&&term.every(w=>lookup(t).includes(w)));
  $('cats').replaceChildren(...['All',...categories].map(c=>{const b=button(c,()=>{state.category=c;state.sub='All';state.limit=48;render()},c===state.category);b.append(make('span',String(categoryCount(c))));return b}));
  const grouped=state.category==='All'?listed:listed.filter(t=>t.group===state.category);
  const groups=[...new Set(grouped.map(sub))];
  $('subs').replaceChildren(...(state.category!=='All'?['All',...groups].map(c=>button(c==='All'?'All subcategories':c,()=>{state.sub=c;state.limit=48;render()},c===state.sub)):[]));
  const selected=(state.sub==='All'?grouped:grouped.filter(t=>sub(t)===state.sub)).slice();
  if(state.category==='All'&&!term.length)selected.sort((a,b)=>(featured.includes(a.id)?featured.indexOf(a.id):1e3)-(featured.includes(b.id)?featured.indexOf(b.id):1e3));
  $('count').textContent=selected.length?('Showing '+Math.min(state.limit,selected.length)+' of '+selected.length+' results'):'No matches. Try a simpler search or select another category.';
  $('cards').replaceChildren(...selected.slice(0,state.limit).map(t=>{
    const b=button('',()=>show(t));b.className='card';b.dataset.kind='tool';b.append(make('strong',t.name),make('small',t.group+' / '+sub(t)));
    const tag=make('span',t.provider|| (t.file?'File tool':'Local tool'));tag.className='badge';b.append(tag);return b;
  }));
  $('more').hidden=selected.length<=state.limit;
}
function clear(){
  if(state.href)URL.revokeObjectURL(state.href);state.href='';$('download').removeAttribute('href');$('download').hidden=true;
  $('text-result').hidden=true;$('output').value='';$('result-state').textContent='';$('result-state').className='';
}
function show(t){
  state.tool=t;state.revision++;clear();$('run').disabled=false;$('files').value='';$('files-list').textContent='';
  $('d-title').textContent=t.name;$('d-group').textContent=t.group+' / '+sub(t);
  $('d-hint').textContent=t.hint||(t.file?'Files stay in your browser.':'Enter your input or fill in the example.');
  $('file-wrap').hidden=!t.file;$('files').multiple=!!t.multiple;
  $('files').accept=t.group==='PDFs'?'application/pdf,.pdf':'.jpeg,.jpg,.png,.webp,.avif,.gif,.bmp';
  $('file-label').textContent=t.multiple?'Choose PDFs to merge':'Choose a file';
  $('input-wrap').hidden=t.file&&!t.param;
  $('in-label').textContent=t.param||'Input';
  $('input').value='';$('input').placeholder=t.example||'';
  $('sample').hidden=!t.example;$('run').textContent='Run tool';
  if(!$('detail').open)$('detail').showModal();
}
$('search').addEventListener('input',()=>{state.category='All';state.sub='All';state.limit=48;render()});
$('kind').addEventListener('change',()=>{state.category='All';state.sub='All';state.limit=48;render()});
$('more').addEventListener('click',()=>{const before=state.limit;state.limit+=48;render();$('cards').children[before]?.focus()});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!$('detail').open&&!$('login').open){e.preventDefault();$('search').focus()}});
$('d-close').addEventListener('click',()=>$('detail').close());
$('detail').addEventListener('close',()=>{state.revision++;clear();$('files').value='';$('input').value='';});
$('sample').addEventListener('click',()=>{$('input').value=state.tool.example||'';$('input').focus()});
$('files').addEventListener('change',()=>{$('files-list').textContent=[...$('files').files].map(x=>x.name).join(' · ')});
$('form').addEventListener('submit',async e=>{
  e.preventDefault();if(!MakeKitUsage.allow())return;clear();const token=++state.revision,t=state.tool,v=$('input').value;
  $('run').disabled=true;$('result-state').textContent='Working…';
  try{
    const files=[...$('files').files];
    if(t.file&&!files.length)throw Error('Choose a file first.');
    if(t.multiple&&files.length<2)throw Error('Select at least two PDFs.');
    const x=await (t.file?t.run(files,v):t.run(v));
    if(state.revision!==token)return;
    MakeKitUsage.record();
    if(x&&typeof x==='object'&&x.blob instanceof Blob){
      state.href=URL.createObjectURL(x.blob);$('download').href=state.href;$('download').download=x.name;$('download').hidden=false;
      $('result-state').textContent=x.message;
    }else{$('output').value=String(x);$('text-result').hidden=false;$('result-state').textContent='Done.';}
  }catch(err){if(state.revision===token){$('result-state').textContent=err.message||'Could not complete the task.';$('result-state').className='error';}}
  finally{if(state.revision===token)$('run').disabled=false;}
});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('output').value);$('result-state').textContent='Copied.'}catch{$('output').focus();$('output').select();$('result-state').textContent='Copy the selected text using your device’s copy command.'}});

const packaged=location.protocol==='chrome-extension:';
$('edge-actions').hidden=packaged;
$('builder-nav').hidden=packaged;
$('builder-banner').hidden=packaged;
$('tool-edge').addEventListener('click',async()=>{const current=state.tool;$('tool-edge').disabled=true;try{await MakeKitExport({kind:'tool-edge',id:current.id});$('result-state').textContent='Extension ZIP download started. Extract it and follow the desktop Edge instructions.';}catch(e){$('result-state').textContent=e.message;$('result-state').className='error';}finally{$('tool-edge').disabled=false;}});
render();
const exportedTool=new URL(location.href).searchParams.get('tool');
if(packaged&&byId.has(exportedTool))show(byId.get(exportedTool));
