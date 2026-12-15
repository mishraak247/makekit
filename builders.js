'use strict';
const $=id=>document.getElementById(id);
const choices=MakeKitBuilder.operationLabels;
function add(key='trim'){
  const n=$('ops').children.length;if(n>=6)return;
  const row=document.createElement('div');row.className='operation';
  const select=document.createElement('select');select.setAttribute('aria-label','Operation');
  for(const [v,l] of Object.entries(choices))select.add(new Option(l,v));
  select.value=key;
  const del=document.createElement('button');del.type='button';del.textContent='Remove';del.className='secondary';
  del.addEventListener('click',()=>{if($('ops').children.length>1){row.remove();refresh();}});
  row.append(select,del);$('ops').append(row);refresh();
}
function refresh(){$('add-op').disabled=$('ops').children.length>=6;[...$('ops').querySelectorAll('button')].forEach(b=>b.disabled=$('ops').children.length<=1)}
function spec(){return MakeKitBuilder.valid({name:$('tool-name').value,steps:[...$('ops').querySelectorAll('select')].map(s=>s.value)})}
$('add-op').addEventListener('click',()=>add());
['unique','sort'].forEach(add);
function hook(id,state,fn){$(id).addEventListener('click',async()=>{$(id).disabled=true;$(state).textContent='Working…';try{$(state).textContent=(await fn())||'Done.';}catch(e){$(state).textContent=e.message||'Could not finish.';}finally{$(id).disabled=false;}})}
hook('test-run','tool-state',()=>{$('test-output').value='';$('test-output').value=MakeKitBuilder.runPipeline($('test-input').value,spec().steps);MakeKitUsage.record();return 'Tool ran locally.'});
hook('export-html','tool-state',async()=>{await loadMakeKitScript('exports.js');const x=await MakeKitExports.download({kind:'standalone',spec:spec()});MakeKitFiles.mount($('html-download'),x.blob,x.name);return 'The standalone tool is ready. Tap Save HTML, then open it in a browser.';});
hook('export-edge','edge-state',async()=>{await loadMakeKitScript('exports.js');const x=await MakeKitExports.download({kind:'custom-edge',spec:spec()});MakeKitFiles.mount($('edge-download'),x.blob,x.name);return 'The extension is ready. Tap Save ZIP, then follow the installation steps.';});
for(const [id,asWorkflow] of [['gen-skill',false],['gen-workflow',true]])hook(id,'skill-state',()=>{$('skill-output').value='';$('skill-output').value=MakeKitBuilder.skill($('skill-name').value,$('skill-description').value,$('skill-steps').value,asWorkflow);return asWorkflow?'Workflow JSON is ready to copy.':'SKILL.md is ready to copy.';});
hook('copy-skill','skill-state',async()=>{const out=$('skill-output');if(!out.value)throw Error('Generate text first.');try{await navigator.clipboard.writeText(out.value);return 'Copied.';}catch{out.focus();out.select();return 'Copy the selected text using your device.’';}});

for(const pick of document.querySelectorAll('[data-builder-example]'))pick.addEventListener('click',()=>{
 const choose=pick.dataset.builderExample;const presets={clean:['Clean copied list',['trim','blank','unique','sort'],'beta\nalpha\n\nbeta'],json:['Format compact JSON',['pretty'],'{"app":"MakeKit","free":true}'],slug:['Article slug',['trim','slug'],'My new article title!']};
 const [name,ops,input]=presets[choose];$('tool-name').value=name;$('test-input').value=input;$('ops').replaceChildren();ops.forEach(add);$('tool-name').focus();
});
$('maker-share').addEventListener('click',()=>{try{const href=MakeKitCommunity.sharedURL(spec(),location.href),a=$('shared-link');a.href=href;a.textContent='Open or copy this shareable link';a.hidden=false;$('maker-state').textContent='The link contains the tool name and selected operations, not your test input.';}catch(e){$('maker-state').textContent=e.message;}});
hook('maker-save','maker-state',async()=>{
 const v=spec();
 if($('visibility').value==='private'){MakeKitCommunity.savePrivate(v);return 'Saved to My tools on this browser. It isn’t public or synced.';}
 await MakeKitCommunity.submitPublic(v,location.href);return 'Submitted for review. It will appear in Community only if approved.';
});
