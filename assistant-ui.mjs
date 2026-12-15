import {createFinder,looksSecret} from './assistant-core.mjs';
const $=id=>document.getElementById('ask-'+id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
let nextQuestion='',finderPromise, gemini=false, rev=0;
function load(){
 if(!finderPromise)finderPromise=fetch('catalog.json',{credentials:'same-origin'}).then(async r=>{if(!r.ok)throw Error('Catalog unavailable');return createFinder(await r.json());}).catch(e=>{finderPromise=null;throw e});
 return finderPromise;
}
fetch('/api/assistant',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(x=>{
 gemini=x?.geminiEnabled===true;if(gemini&&nextQuestion)$('ai').hidden=false;
}).catch(()=>{});
for(const b of document.querySelectorAll('[data-question]')){
 b.addEventListener('click',()=>{$('question').value=b.dataset.question;$('form').requestSubmit()});
}
$('form').addEventListener('submit',async e=>{
 e.preventDefault();const token=++rev,q=$('question').value.trim();
 nextQuestion='';$('matches').replaceChildren();$('ai').hidden=true;$('answer').hidden=true;$('ai-status').textContent='';
 if(!q){$('status').textContent='Describe a task first.';return;}
 if(looksSecret(q)){$('status').textContent='Remove the credential before asking. Your question was not sent.';return;}
 $('status').textContent='Finding tools…';$('submit').disabled=true;
 try{
  const find=await load();if(token!==rev)return;
  const items=find(q);
  $('status').textContent=items.length?'Recommended starting points':'No close matches. Try a few words, such as “merge PDF” or “resize photo”.';
  $('matches').replaceChildren(...items.map(t=>{
   const a=el('a','');a.className='ask-result';a.href=t.href;
   a.append(el('small',t.group),el('strong',t.name),el('span',t.details));return a;
  }));
  if(items.length){nextQuestion=q;if(gemini)$('ai').hidden=false;}
 }catch{if(token===rev)$('status').textContent='The catalog didn’t load. Try again.';}
 finally{if(token===rev)$('submit').disabled=false;}
});
$('gemini').addEventListener('click',async()=>{
 if(!gemini||!nextQuestion||looksSecret(nextQuestion))return;
 const token=rev;
 $('gemini').disabled=true;$('answer').hidden=true;$('ai-status').textContent='Waiting for Gemini…';
 try{
  const r=await fetch('/api/assistant',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({question:nextQuestion}),signal:AbortSignal.timeout(13000)});
  const b=await r.json();if(token!==rev)return;
  if(!r.ok||typeof b.answer!=='string')throw Error(b.error||'Gemini is unavailable.');
  $('answer').textContent=b.answer;$('answer').hidden=false;$('ai-status').textContent='Gemini guidance';
 }catch(e){if(token===rev)$('ai-status').textContent=e.message||'Gemini is unavailable.';}
 finally{$('gemini').disabled=false;}
});
