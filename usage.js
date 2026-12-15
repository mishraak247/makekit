'use strict';
(function(){
 let panel,announce,returnFocus,revision=0;
 const recentKey='makekit:recent-tools:v1';let temporary=[];
 const recentTools=()=>{
  try{
   const ids=JSON.parse(window.localStorage.getItem(recentKey)||'[]');
   return [...new Set([...temporary,...(Array.isArray(ids)?ids:[])].filter(x=>typeof x==='string'&&x.length))];
  }catch{return temporary.slice();}
 };
 function markRecent(id){
  if(typeof id!=='string'||!id)return;
  const list=recentTools();if(list[0]===id)return;
  const next=[id,...list.filter(x=>x!==id)];
  try{window.localStorage.setItem(recentKey,JSON.stringify(next));temporary=[];}
  catch{temporary=next;}
  window.dispatchEvent(new Event('makekit:recent-tools'));
 }
 const hide=()=>{
  revision++;
  if(!panel||panel.hidden)return;
  const restore=panel.contains(document.activeElement)&&returnFocus?.isConnected;
  if(typeof panel.hidePopover==='function'&&panel.matches(':popover-open'))panel.hidePopover();
  panel.hidden=true;
  announce.textContent='';
  if(restore&&!returnFocus.disabled)returnFocus.focus({preventScroll:true});
 };
 function create(){
  if(panel)return panel;
  panel=document.createElement('aside');panel.id='support';panel.className='support-nudge support-popover';panel.hidden=true;
  panel.setAttribute('aria-labelledby','support-title');
  if(typeof panel.showPopover==='function')panel.setAttribute('popover','manual');
  const h=document.createElement('strong');h.id='support-title';h.textContent='Enjoying MakeKit?';
  const b=document.createElement('p');b.textContent='Support the project on GitHub or Instagram.';
  const links=document.createElement('div');links.className='actions';
  for(const [id,name,url] of [['support-github','GitHub','https://github.com/mishraak247/makekit'],['support-instagram','Instagram','https://www.instagram.com/hxrshmishra09']]){
   const a=document.createElement('a');a.id=id;a.href=url;a.textContent=name;a.target='_blank';a.rel='noopener noreferrer';a.addEventListener('click',hide);links.append(a);
  }
  const no=document.createElement('button');no.id='support-dismiss';no.type='button';no.textContent='Not now';no.addEventListener('click',hide);
  panel.append(h,no,b,links);
  announce=document.createElement('span');announce.className='sr';announce.setAttribute('role','status');
  return panel;
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&panel&&!panel.hidden){e.preventDefault();e.stopPropagation();hide();}
 },true);
 window.MakeKitUsage={
   recentKey,recentTools,
   record(toolId){
    markRecent(toolId);
    if(location.protocol==='chrome-extension:'||location.protocol==='file:')return;
    const token=++revision,trigger=document.activeElement;
    queueMicrotask(()=>{
      if(token!==revision)return;
      const p=create(),host=document.querySelector('dialog[open]')||document.body;
      if(!p.hidden&&p.parentNode===host)return;
      returnFocus=trigger;
      const head=host.querySelector('.dialog-head');
      const inTool=Boolean(head);
      p.classList.toggle('support-in-tool',inTool);
      if(inTool){
       p.removeAttribute('popover');
       head.after(p,announce);
      }else{
       if(typeof p.showPopover==='function')p.setAttribute('popover','manual');
       host.append(announce,p);
      }
      p.hidden=false;
      if(!inTool&&typeof p.showPopover==='function'&&!p.matches(':popover-open'))p.showPopover();
      requestAnimationFrame(()=>{if(!p.hidden)announce.textContent='Optional MakeKit support links available. Dismiss with Not now or Escape.';});
    });
   },hide
 };
})();
