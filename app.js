'use strict';
const privateTools=MakeKitCommunity.listPrivate().map(x=>MakeKitCommunity.toTool(x));
const shared=MakeKitCommunity.sharedSpec(new URL(location.href).searchParams.get('custom'));
const sharedTool=shared?MakeKitCommunity.toTool(shared,'shared'):null;
const all=[...tools,...fileTools,...variants,...(window.MakeKitCatalog||[]).filter(t=>location.protocol!=='chrome-extension:'||t.offlineExport!==false),...privateTools,...(sharedTool?[sharedTool]:[])];
const byId=new Map(all.map(t=>[t.id,t]));
const categories=['My tools','Community','Shared tool','Job Search','Video studio','Document & research lab','Audio studio','Subtitles & captions','Everyday','Data & code','Text','Creator utilities','Files','Images','PDFs','Color & CSS','Creator math','Dates & time','Quick conversions','Data workbench','Date laboratory','Research math','Color laboratory','GeoJSON & maps','AI utilities'];
const $=id=>document.getElementById(id);
const make=(type,label)=>{const e=document.createElement(type);e.textContent=label;return e};
const sub=t=>t.sub||({'Data & code':/JSON|CSV|TSV/.test(t.name)?'Structured data':/URL|HTML|Base64/.test(t.name)?'Encoding':'Code helpers',Text:/count|time|frequency/.test(t.name)?'Analysis':/Markdown/.test(t.name)?'Markdown':'Editing',Images:/Convert/.test(t.name)?'Convert & compress':'Edit image',PDFs:/Merge|Extract|Delete/.test(t.name)?'Page operations':'PDF utilities','Color & CSS':/CSS/.test(t.name)?'CSS generation':'Colors','Creator math':/Video|Frames|Print|Pixels|Aspect|Scale|Rem/.test(t.name)?'Production':'Everyday math','Dates & time':/timestamp|zone/.test(t.name)?'Timestamps & zones':'Dates & durations'}[t.group]||'Utilities');
const PAGE_SIZE=48;
const state={category:'All',sub:'All',tool:null,revision:0};
let matches=[],displayed=0,runController=null;
const lookup=t=>[t.name,t.group,sub(t),t.provider||'',t.hint||'',t.aliases||'',/jpeg/i.test(t.name)?'jpg':''].join(' ').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const categoryCount=name=>name==='All'?all.length:all.filter(t=>t.group===name).length;
function button(label,fn,active){const b=make('button',label);b.type='button';if(active!==undefined)b.setAttribute('aria-pressed',String(active));b.addEventListener('click',fn);return b}
const PIN_KEY='makekit:pinned-tools:v1',PIN_PREVIEW=15;
let pinExpanded=false,pinSaved=true,pinNeedsRender=false;
function readPins(){
  try{
    const data=JSON.parse(window.localStorage.getItem(PIN_KEY)||'[]');
    return new Set(Array.isArray(data)?data.filter(x=>typeof x==='string'&&x.length>0):[]);
  }catch{return null;}
}
let pinned=readPins()||new Set();
function persistPins(){
  try{window.localStorage.setItem(PIN_KEY,JSON.stringify([...pinned]));pinSaved=true;}
  catch{pinSaved=false;}
}
function setPinButton(b,t){
  const pressed=pinned.has(t.id);
  b.setAttribute('aria-pressed',String(pressed));
  b.title=pressed?'Unpin '+t.name:'Pin '+t.name;
  b.firstChild.textContent=pressed?'★':'☆';
}
function pinButton(t){
  const b=button('',()=>togglePin(t));
  b.className='pin-toggle';b.dataset.pinTool=t.id;
  b.setAttribute('aria-label','Pin '+t.name);
  const icon=make('span','☆');icon.setAttribute('aria-hidden','true');b.append(icon);
  setPinButton(b,t);return b;
}
function renderPins(){
  if($('detail').open){pinNeedsRender=true;return;}
  pinNeedsRender=false;
  const tray=$('pinned-tools'),list=$('pin-items'),more=$('pin-more');
  const ordered=new Set([...MakeKitUsage.recentTools().filter(id=>pinned.has(id)),...pinned]);
  const available=[...ordered].map(id=>byId.get(id)).filter(Boolean);
  const active=list.contains(document.activeElement)?document.activeElement:null;
  const position=active?[...list.children].indexOf(active.closest('.pin-tile')):-1;
  const activeId=active?.closest('.pin-tile')?.dataset.pinnedId,wasPin=active?.classList.contains('pin-toggle');
  const focusedMore=document.activeElement===more;
  tray.hidden=!available.length;$('pin-count').textContent=String(available.length);
  if(available.length<=PIN_PREVIEW)pinExpanded=false;
  more.hidden=available.length<=PIN_PREVIEW;
  more.textContent=pinExpanded?'Show fewer':'Show all '+available.length;
  more.setAttribute('aria-expanded',String(pinExpanded));
  const tiles=(pinExpanded?available:available.slice(0,PIN_PREVIEW)).map(t=>{
    const row=make('div','');row.className='pin-tile';row.dataset.pinnedId=t.id;
    const open=button(t.name,()=>show(t));open.className='pin-open';row.append(open,pinButton(t));return row;
  });
  list.replaceChildren(...tiles);
  if(active){
    const row=tiles.find(x=>x.dataset.pinnedId===activeId)||tiles[Math.min(position,tiles.length-1)];
    if(row)row.querySelector(wasPin?'.pin-toggle':'.pin-open').focus({preventScroll:true});
    else $('search').focus({preventScroll:true});
  }else if(focusedMore&&more.hidden){
    (available.length?$('pin-heading'):$('search')).focus({preventScroll:true});
  }
}
function refreshCardPins(){
  for(const b of $('cards').querySelectorAll('[data-pin-tool]')){
    const t=byId.get(b.dataset.pinTool);if(t)setPinButton(b,t);
  }
}
function togglePin(t){
  if(!byId.has(t.id))return;
  // Resolve against the latest stored list instead of dropping pins set in another tab.
  if(pinSaved){const latest=readPins();if(latest)pinned=latest;}
  const removing=pinned.has(t.id);
  if(removing)pinned.delete(t.id);else pinned.add(t.id);
  persistPins();refreshCardPins();renderPins();
  $('pin-status').textContent=(removing?'Unpinned ':'Pinned ')+t.name+'.'+(pinSaved?'':' Changes are only saved for this session because browser storage is unavailable.');
}
$('pin-more').addEventListener('click',()=>{
  pinExpanded=!pinExpanded;renderPins();
  // Keep the switch in view if reducing a very large tray.
  $('pin-more').focus({preventScroll:false});
});
window.addEventListener('makekit:recent-tools',renderPins);
window.addEventListener('storage',e=>{
  if(e.key===MakeKitUsage.recentKey){renderPins();return;}
  if(e.key!==PIN_KEY&&e.key!==null)return;
  const latest=readPins();if(!latest)return;
  pinned=latest;pinSaved=true;refreshCardPins();renderPins();
});
function render(){
  const term=$('search').value.trim().normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().split(/\s+/).filter(Boolean), kind=$('kind').value;
  const listed=all.filter(t=>(kind==='all'||kind==='files'&&t.file||kind==='conversions'&&t.group==='Quick conversions')&&term.every(w=>lookup(t).includes(w)));
  $('cats').replaceChildren(...['All',...new Set([...categories.filter(c=>categoryCount(c)>0),...all.map(t=>t.group)])].map(c=>{const b=button(c,()=>{state.category=c;state.sub='All';render()},c===state.category);b.append(make('span',String(categoryCount(c))));return b}));
  const grouped=state.category==='All'?listed:listed.filter(t=>t.group===state.category);
  const groups=[...new Set(grouped.map(sub))];
  $('subs').replaceChildren(...(state.category!=='All'?['All',...groups].map(c=>button(c==='All'?'All subcategories':c,()=>{state.sub=c;render()},c===state.sub)):[]));
  matches=MakeKitRank.rank(state.sub==='All'?grouped:grouped.filter(t=>sub(t)===state.sub),term,$('sort').value);
  $('rank-note').textContent=$('sort').value==='alphabetical'?'Sorted by tool name.':term.length?'Closest name matches first.':'Everyday tasks first, specialist tools next. Curated, not tracked.';
  displayed=0;
  $('cards').replaceChildren();
  appendBatch();
  renderPins();
}
function appendBatch(){
  const next=matches.slice(displayed,displayed+PAGE_SIZE);
  if(next.length){
    const fragment=document.createDocumentFragment();
    for(const t of next){
      const b=button('',()=>show(t));b.className='card';b.dataset.kind='tool';b.append(make('strong',t.name),make('small',t.group+' / '+sub(t)));
      const tag=make('span',t.provider||(t.file?'File tool':'Local tool'));tag.className='badge';b.append(tag);const tile=make('div','');tile.className='catalog-tile';tile.append(b,pinButton(t));fragment.append(tile);
    }
    $('cards').append(fragment);
    displayed+=next.length;
  }
  $('count').textContent=matches.length?('Showing '+displayed+' of '+matches.length+' results'):'No matches. Try a simpler search or select another category.';
  $('catalog-sentinel').hidden=displayed>=matches.length;
}
const sentinel=$('catalog-sentinel');
let queued=false;
function loadWhenNear(){
  if(queued||sentinel.hidden)return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    if(sentinel.hidden||$('detail').open)return;
    const rect=sentinel.getBoundingClientRect();
    if(rect.top<=innerHeight+420&&rect.bottom>=0)appendBatch();
  });
}
if(typeof IntersectionObserver==='function'){
  new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))loadWhenNear();
  },{rootMargin:'0px 0px 420px 0px'}).observe(sentinel);
}
window.addEventListener('scroll',loadWhenNear,{passive:true});
window.addEventListener('resize',loadWhenNear);
function clear(){
  MakeKitFiles.clear('result');$('download').removeAttribute('href');$('download').hidden=true;$('saved-actions').hidden=true;$('shared-output').hidden=true;$('qr-preview').hidden=true;$('qr-preview').removeAttribute('src');
  $('text-result').hidden=true;$('output').value='';$('result-state').textContent='';$('result-state').className='';
}
function show(t){
  if(t.page==='video-download.html'){location.assign(t.page);return;}
  runController?.abort();
  state.tool=t;state.revision++;clear();MakeKitUsage.hide();$('remove-private').hidden=!t.private;MakeKitFiles.clear($('extension-ready'));$('extension-ready').replaceChildren();$('extension-ready').hidden=true;$('run').disabled=false;$('files').value='';$('files-list').textContent='';
  $('edge-actions').hidden=packaged||t.offlineExport===false;
  $('d-title').textContent=t.name;$('d-group').textContent=t.group+' / '+sub(t);
  $('d-hint').textContent=t.hint||(t.file?'Files stay in your browser.':'Enter your input or fill in the example.');
  $('file-wrap').hidden=!t.file;$('files').multiple=!!t.multiple;
  $('files').accept=t.accept!==undefined?t.accept:t.group==='PDFs'?'application/pdf,.pdf':'.jpeg,.jpg,.png,.webp,.avif,.gif,.bmp';
  $('file-label').textContent=t.multiple?(t.id==='merge-pdfs'?'Choose PDFs to merge':'Choose files'):'Choose a file';
  $('input-wrap').hidden=t.file&&!t.param;
  $('in-label').textContent=t.labelA||t.param||(t.paired?'Original text / answer A':'Input');$('input2-wrap').querySelector('label').textContent=t.labelB||'Revised text / answer B';$('input2-wrap').hidden=!t.paired;$('parameter2').value='';$('parameter2').placeholder=t.example2||'';
  $('input').value='';$('input').placeholder=t.example||'';
  $('sample').hidden=!t.example;$('run').textContent='Run tool';
  if(!$('detail').open)$('detail').showModal();
}
$('search').addEventListener('input',()=>{state.category='All';state.sub='All';render()});
$('search-form').addEventListener('submit',e=>{e.preventDefault();render();$('search').blur();$('catalog').scrollIntoView({block:'start'});});
$('sort').addEventListener('change',()=>{render();});
$('kind').addEventListener('change',()=>{state.category='All';state.sub='All';render()});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!$('detail').open&&$('support')?.hidden!==false){e.preventDefault();$('search').focus()}});
$('d-close').addEventListener('click',()=>$('detail').close());
$('detail').addEventListener('close',()=>{if(pinNeedsRender)renderPins();runController?.abort();state.revision++;clear();MakeKitUsage.hide();$('files').value='';$('input').value='';MakeKitFiles.clear($('extension-ready'));$('extension-ready').replaceChildren();$('extension-ready').hidden=true;});
$('sample').addEventListener('click',()=>{$('input').value=state.tool.example||'';if(state.tool.paired)$('parameter2').value=state.tool.example2||'';$('input').focus()});
$('files').addEventListener('change',()=>{$('files-list').textContent=[...$('files').files].map(x=>x.name).join(' · ')});
$('form').addEventListener('submit',async e=>{
  e.preventDefault();runController?.abort();const controller=new AbortController();runController=controller;clear();const token=++state.revision,t=state.tool,v=$('input').value;
  $('run').disabled=true;$('result-state').textContent='Working…';
  try{
    const files=[...$('files').files];
    if(t.file&&!files.length)throw Error('Choose a file first.');
    if(t.multiple&&files.length<(t.minFiles||2))throw Error(t.id==='merge-pdfs'?'Select at least two PDFs.':'Select files first.');
    let op=t;
    if(t.bundle){await loadMakeKitScript(t.bundle);const available=({'print-layout.js':()=>window.MakeKitPrintLayout?.printLayoutTools,'data-next-tools.js':()=>window.MakeKitDataNext?.dataNextTools,'makekit-four-pack.js':()=>window.MakeKitFourPack?.fourTools,'makekit-fast-pack.js':()=>window.MakeKitFastPack?.fastTools,'afternoon-tools.js':()=>window.MakeKitAfternoonTools?.afternoonTools,'data-batch.js':()=>window.MakeKitDataBatch?.dataBatchTools,'creator-batch.js':()=>window.MakeKitCreatorBatch?.creatorBatchTools,'documents-batch.js':()=>window.MakeKitDocumentsBatch?.documentsBatchTools,'everyday-release.js':()=>window.MakeKitEverydayRelease?.everydayReleaseTools,'printable-labels.js':()=>window.MakeKitPrintableLabels?.printableLabelTools,'spreadsheet-xlsx.js':()=>window.MakeKitSpreadsheetXlsx?.spreadsheetXlsxTools,'mixed-pdf.js':()=>window.MakeKitMixedPdf?.mixedPdfTools,'pdf-original-jpeg.js':()=>window.MakeKitOriginalJpeg?.originalJpegTools,'fillable-pdf.js':()=>window.MakeKitFillablePdf?.fillablePdfTools,'spreadsheet-dates.js':()=>window.MakeKitSpreadsheetDates?.spreadsheetDateTools,'token-tools.js':()=>window.MakeKitTokens?.tokenTools,'extras.js':()=>window.MakeKitExtras?.extraTools,'common.js':()=>window.MakeKitCommon?.commonTools,'doc-lab.js':()=>window.MakeKitDocumentLab?.docTools,'data-lab.js':()=>window.MakeKitDataLab?.dataTools,'media-lab.js':()=>window.MakeKitMediaLab?.mediaTools,'everyday-lab.js':()=>window.MakeKitEverydayLab?.everydayTools,'career.js':()=>window.MakeKitCareer?.careerTools,'doc-pro.js':()=>window.MakeKitDocPro?.docProTools,'data-pro.js':()=>window.MakeKitDataPro?.dataProTools,'media-pro.js':()=>window.MakeKitMediaPro?.mediaProTools,'everyday-pro.js':()=>window.MakeKitEverydayPro?.everydayProTools,'ai-pro.js':()=>window.MakeKitAIPro?.aiProTools,'engines.js':()=>window.MakeKitEngines?.moreTools,'form-photo.js':()=>window.MakeKitFormPhoto?.formPhotoTools,'daily-next.js':()=>window.MakeKitDailyNext?.dailyNextTools,'doc-next.js':()=>window.MakeKitDocNext?.docNextTools,'mobile-gaps.js':()=>window.MakeKitMobileGaps?.mobileGapTools,'doc-discovery.js':()=>window.MakeKitDocDiscovery?.docDiscoveryTools,'ocr-local.js':()=>window.MakeKitLocalOCR?.ocrLocalTools})[t.bundle]?.();op=available?.find(x=>x.id===t.id);if(!op)throw Error('The tool could not be loaded.');}
    if(t.pdf||t.group==='PDFs')await loadMakeKitScript('vendor/pdf-lib.min.js');
    if(controller.signal.aborted||state.revision!==token)return;
    const x=await (t.file?op.run(files,v,{signal:controller.signal}):op.run(v,$('parameter2').value));
    if(state.revision!==token)return;
    MakeKitUsage.record(t.id);
    if(x&&typeof x==='object'&&x.blob instanceof Blob){
      MakeKitFiles.set('result',$('download'),$('shared-output'),x.blob,x.name);$('saved-actions').hidden=false;if(x.preview){$('qr-preview').src=$('download').href;$('qr-preview').hidden=false;}
      $('result-state').textContent=x.message||'Result ready to save.';
    }else{$('output').value=String(x);$('text-result').hidden=false;$('result-state').textContent='Done.';}
  }catch(err){if(state.revision===token){$('result-state').textContent=err.message||'Could not complete the task.';$('result-state').className='error';}}
  finally{if(runController===controller)runController=null;if(state.revision===token)$('run').disabled=false;}
});
$('shared-output').addEventListener('click',async()=>{try{await MakeKitFiles.share('result');}catch(e){if(e.name!=='AbortError')$('result-state').textContent=e.message;}});
$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('output').value);$('result-state').textContent='Copied.'}catch{$('output').focus();$('output').select();$('result-state').textContent='Copy the selected text using your device’s copy command.'}});

const packaged=location.protocol==='chrome-extension:';
$('edge-actions').hidden=packaged;
$('remove-private').addEventListener('click',()=>{if(!state.tool?.private)return;const t=state.tool;try{MakeKitCommunity.deletePrivate(t.spec);byId.delete(t.id);if(pinSaved){const latest=readPins();if(latest)pinned=latest;}if(pinned.delete(t.id))persistPins();const i=all.indexOf(t);if(i>=0)all.splice(i,1);$('detail').close();if(!categoryCount(state.category))state.category='All';render();}catch{$('result-state').textContent='Could not remove this tool from your browser.';}});
$('builder-nav').hidden=packaged;
$('builder-banner').hidden=packaged;
$('tool-edge').addEventListener('click',async()=>{const current=state.tool;$('tool-edge').disabled=true;try{await loadMakeKitScript('exports.js');const file=await MakeKitExports.download(current.maker?{kind:'custom-edge',spec:current.spec}:{kind:'tool-edge',id:current.id});if(state.tool!==current||!$('detail').open)return;MakeKitFiles.mount($('extension-ready'),file.blob,file.name);$('result-state').textContent='ZIP ready. Tap Save ZIP, then follow the desktop Edge instructions.';}catch(e){$('result-state').textContent=e.message;$('result-state').className='error';}finally{$('tool-edge').disabled=false;}});
const controls=new URL(location.href).searchParams;const query=controls.get('q'),category=controls.get('category');if(category&&categoryCount(category))state.category=category;if(query)$('search').value=query.slice(0,240);render();if(query||state.category!=='All')requestAnimationFrame(()=>$('catalog').scrollIntoView({block:'start'}));
const picks=[['Table joins',t=>/join csv/i.test(t.name)],['PDF workbench',t=>/split pdf/i.test(t.name)],['Audio cleanup',t=>/normalize wav|normalize audio/i.test(t.name)],['Subtitles',t=>/subtitles to|srt to/i.test(t.name)],['Image prompts',null]];
for(const [label,choose] of picks){if(!choose){const a=make('a',label);a.href='prompt.html';a.className='download';$('power-picks').append(a);continue;}const p=all.find(choose);if(p)$('power-picks').append(button(label,()=>show(p)));}
if(!packaged&&/^https?:$/.test(location.protocol))fetch(new URL('./api/community-tools',location.href)).then(async r=>r.ok&&r.headers.get('content-type')?.includes('application/json')?r.json():null).then(v=>{for(const x of v?.tools||[]){try{const t=MakeKitCommunity.toTool(x,'community');if(!byId.has(t.id)){all.push(t);byId.set(t.id,t);}}catch{}}if(v?.tools?.length)render()}).catch(()=>{});
if(sharedTool&&!packaged)show(sharedTool);
const exportedTool=new URL(location.href).searchParams.get('tool');
if(!sharedTool&&byId.has(exportedTool))show(byId.get(exportedTool));
