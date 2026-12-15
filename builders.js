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
hook('test-run','tool-state',()=>{if(!MakeKitUsage.allow())return 'Open GitHub to continue using MakeKit.';$('test-output').value='';$('test-output').value=MakeKitBuilder.runPipeline($('test-input').value,spec().steps);MakeKitUsage.record();return 'Tool ran locally.'});
hook('export-html','tool-state',async()=>{await window.MakeKitExport({kind:'standalone',spec:spec()});return 'Standalone HTML download started. Open it in a browser.'});
hook('export-edge','edge-state',async()=>{await window.MakeKitExport({kind:'custom-edge',spec:spec()});return 'Extension ZIP download started. See the installation steps.'});
for(const [id,asWorkflow] of [['gen-skill',false],['gen-workflow',true]])hook(id,'skill-state',()=>{$('skill-output').value='';$('skill-output').value=MakeKitBuilder.skill($('skill-name').value,$('skill-description').value,$('skill-steps').value,asWorkflow);return asWorkflow?'Workflow JSON is ready to copy.':'SKILL.md is ready to copy.';});
hook('copy-skill','skill-state',async()=>{const out=$('skill-output');if(!out.value)throw Error('Generate text first.');try{await navigator.clipboard.writeText(out.value);return 'Copied.';}catch{out.focus();out.select();return 'Copy the selected text using your device.’';}});
