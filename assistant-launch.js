'use strict';
(() => {
 if(location.protocol==='chrome-extension:'||location.pathname.endsWith('/assistant')||location.pathname.endsWith('/assistant.html'))return;
 const a=document.createElement('a');a.href='./assistant.html';a.className='ai-orb-launch';a.setAttribute('aria-label','Open MakeKit assistant');a.title='Ask MakeKit';
 const icon=document.createElement('img');icon.src='./assistant-orb.png';icon.alt='';icon.width=52;icon.height=52;a.append(icon);
 document.body.append(a);
 if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 const dialog=document.createElement('dialog');dialog.className='ai-orb-popover';dialog.setAttribute('aria-label','MakeKit assistant');
 const toolbar=document.createElement('div');toolbar.className='ai-orb-bar';
 const full=document.createElement('a');full.href='./assistant.html';full.textContent='Open full page';
 const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Close MakeKit assistant');close.addEventListener('click',()=>dialog.close());
 toolbar.append(full,close);dialog.append(toolbar);document.body.append(dialog);
 let frame;
 window.addEventListener('message',e=>{if(e.origin===location.origin&&frame&&e.source===frame.contentWindow&&e.data==='makekit-chat-close'&&dialog.open)dialog.close();});
 a.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();
   if(!frame){frame=document.createElement('iframe');frame.title='MakeKit assistant chat';frame.src='./assistant.html?embed=1';dialog.append(frame);}
   if(!dialog.open)dialog.showModal();
 });
 dialog.addEventListener('close',()=>a.focus({preventScroll:true}));
})();
