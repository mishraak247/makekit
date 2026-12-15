import {createFinder,looksSecret} from './assistant-core.mjs';
const $=id=>document.getElementById('chat-'+id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const embedded=window.self!==window.top&&new URL(location.href).searchParams.get('embed')==='1';
if(embedded){document.body.classList.add('chat-embedded');document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();window.parent.postMessage('makekit-chat-close',location.origin);}});}
let finderPromise, gemini=false, revision=0, history=[], latest='', request=null;
function load(){
 if(!finderPromise)finderPromise=fetch('catalog.json',{credentials:'same-origin'}).then(async r=>{if(!r.ok)throw Error('Catalog unavailable');return createFinder(await r.json());}).catch(e=>{finderPromise=null;throw e});
 return finderPromise;
}
function say(role,text){
 const p=el('p',text);p.className='chat-msg';p.dataset.role=role;
 $('log').append(p);
 $('scroll').scrollTop=$('scroll').scrollHeight;
 return p;
}
function restart(){
 revision++;request?.abort();request=null;$('send').disabled=false;$('input').value='';history=[];latest='';
 $('log').replaceChildren();$('links').replaceChildren();$('prompts').hidden=false;$('status').textContent='';
 say('assistant','Hi, I’m the MakeKit assistant. Tell me what you want to do and I’ll help you find where to start.');
 if(!gemini)say('notice','Gemini isn’t connected yet. You can still find matching tools privately below.');
}
restart();
fetch('/api/assistant',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(x=>{
 gemini=x?.geminiEnabled===true;
 $('consent-wrap').hidden=!gemini;$('send').textContent=gemini?'Send':'Find';
 if(gemini&&$('log').children.length===2&&$('log').lastElementChild?.dataset.role==='notice')$('log').lastElementChild.remove();
}).catch(()=>{$('send').textContent='Find';});
$('reset').addEventListener('click',restart);
for(const b of document.querySelectorAll('[data-question]'))b.addEventListener('click',()=>{$('input').value=b.dataset.question;$('input').focus();});
$('input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('form').requestSubmit();}});
async function findPrivate(q,token){
 $('private').open=true;$('links').replaceChildren();
 try{
  const finder=await load();if(token!==revision)return;
  const r=finder(q);
  if(!r.length){$('links').append(el('p','No close matches. Try naming the file type or action.'));return;}
  for(const t of r.slice(0,3)){const a=el('a',t.name+' →');a.href=t.href;if(embedded)a.target='_top';$('links').append(a);}
  $('scroll').scrollTop=$('scroll').scrollHeight;
 }catch{if(token===revision)$('links').append(el('p','The tool catalog didn’t load. Try again.'))}
}
$('find').addEventListener('click',()=>{
 const q=$('input').value.trim()||latest;
 if(!q){$('status').textContent='Type a question to find tools.';$('input').focus();return;}
 if(looksSecret(q)){$('input').value='';$('status').textContent='The credential was cleared and not sent.';return;}
 findPrivate(q,revision);
});
$('form').addEventListener('submit',async e=>{
 e.preventDefault();if(request)return;
 const q=$('input').value.trim();
 if(!q)return;
 if(looksSecret(q)){$('input').value='';$('status').textContent='The credential was cleared and not sent.';return;}
 if(gemini&&!$('consent').checked){$('status').textContent='Allow sending to Google, or use Find a tool privately.';return;}
 const token=++revision;latest=q;$('input').value='';$('prompts').hidden=true;$('status').textContent='';
 say('user',q);
 if(!gemini){
  say('notice','Gemini isn’t connected. Here are private tool matches for your question.');
  await findPrivate(q,token);return;
 }
 const abort=new AbortController();request=abort;$('send').disabled=true;
 $('status').textContent='Gemini is replying…';
 const timer=setTimeout(()=>abort.abort('timeout'),14000);
 try{
  const r=await fetch('/api/assistant',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
   body:JSON.stringify({question:q,consent:true,history:history.slice(-4)}),signal:abort.signal});
  const b=await r.json();if(token!==revision)return;
  if(!r.ok||typeof b.answer!=='string')throw Error(b.error||'Gemini is unavailable.');
  say('assistant',b.answer);history.push({role:'user',text:q},{role:'assistant',text:b.answer});history=history.slice(-4);
  $('status').textContent='';
 }catch(e){
  if(token!==revision)return;
  say('notice',abort.signal.aborted?'Gemini didn’t reply in time. You can still find tools privately.':e.message);
  $('status').textContent='';
 }finally{
  clearTimeout(timer);
  if(token===revision){request=null;$('send').disabled=false;}
 }
});
