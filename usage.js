'use strict';
(function(){
 let panel=document.getElementById('support');
 const hide=()=>{if(panel)panel.hidden=true};
 function create(){
  if(panel)return panel;
  panel=document.createElement('aside');panel.id='support';panel.className='support-nudge';panel.hidden=true;panel.setAttribute('aria-label','Optional support links');
  const h=document.createElement('strong');h.textContent='Enjoying MakeKit?';
  const b=document.createElement('p');b.textContent='Visit MakeKit on GitHub or Instagram. This is optional.';
  const links=document.createElement('div');links.className='actions';
  for(const [id,name,url] of [['support-github','GitHub','https://github.com/mishraak247/makekit'],['support-instagram','Instagram','https://www.instagram.com/hxrshmishra09']]){
   const a=document.createElement('a');a.id=id;a.href=url;a.textContent=name;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',hide);links.append(a);
  }
  const no=document.createElement('button');no.id='support-dismiss';no.type='button';no.textContent='Not now';no.addEventListener('click',hide);links.append(no);
  panel.append(h,b,links);document.body.append(panel);return panel;
 }
 window.MakeKitUsage={
   record(){
    if(location.protocol==='chrome-extension:'||location.protocol==='file:')return;
    queueMicrotask(()=>{
      const p=create(),open=document.querySelector('dialog[open]'),host=open||document.body;
      host.append(p);p.classList.toggle('support-floating',!open);p.hidden=false;
    });
   },hide
 };
})();
