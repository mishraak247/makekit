'use strict';
(function(){
const $=id=>document.getElementById(id);const api=MakeKitSkillEngine;let generated;
for(const [value,item] of Object.entries(api.skillTargets))$('agent').add(new Option(item.label,value));
for(const [value,label] of Object.entries(api.skillRecipes))$('recipe').add(new Option(label,value));
const picks=[['Research brief','research','Research a topic, compare primary sources, and report findings with citations and open questions.'],['Code review','code','Review changes in a repository, list high-impact correctness problems, and summarize what tests passed.'],['Creator production','creator','Turn a product demo into a short video script with a hook, visual beats, captions, and a useful ending.'],['Data quality','data','Profile a CSV for missing values and duplicates, document the cleanup, and return a short data quality report.']];
for(const [label,recipe,task] of picks){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>{$('goal').value=task;$('recipe').value=recipe;$('goal').focus();});$('skill-recipes').append(b);}
const reset=()=>{MakeKitFiles.clear($('skill-download'));$('skill-download').replaceChildren();$('skill-download').hidden=true;};
$('skill-form').addEventListener('submit',e=>{e.preventDefault();reset();
 try{generated=api.generateSkill({task:$('goal').value,agent:$('agent').value,recipe:$('recipe').value,name:$('skill-name').value,constraints:$('constraints').value});
 $('skill-code').value=generated.body;$('skill-path').hidden=false;$('skill-path').textContent='Install location: '+generated.destination;$('skill-result').textContent='Generated for '+generated.target+' using the '+generated.recipe+' workflow.';$('prepare-skill').disabled=false;$('copy-skill').disabled=false;MakeKitUsage.record();}
 catch(e){generated=null;$('skill-code').value='';$('skill-path').hidden=true;$('prepare-skill').disabled=true;$('copy-skill').disabled=true;$('skill-result').textContent=e.message;}
});
$('skill-code').addEventListener('input',reset);
$('copy-skill').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('skill-code').value);$('skill-result').textContent='Copied.';}catch{$('skill-code').focus();$('skill-code').select();$('skill-result').textContent='Use your device’s Copy command.';}});
$('prepare-skill').addEventListener('click',()=>{if(!generated)return;reset();try{const body=$('skill-code').value;const lines=body.split('\n');if(lines[0]!=='---'||lines[1]!=='name: '+generated.name||!lines[2]?.startsWith('description: ')||lines[3]!=='---')throw Error('Keep the first four lines as generated, or regenerate with a new skill name.');const out=api.skillArchive({...generated,body});MakeKitFiles.mount($('skill-download'),new Blob([out],{type:'application/zip'}),generated.name+'-'+$('agent').value+'.zip');$('skill-result').textContent='Package ready. Save the ZIP and read the included setup guide.';}catch(e){$('skill-result').textContent=e.message;}});
})();
