'use strict';
(function(){
  const localKey='makekit-support-v2', limit=10;
  let mem={};
  const key=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
  const read=()=>{let data=mem;try{data=JSON.parse(localStorage.getItem(localKey)||'{}');}catch{}return data&&data.date===key()?data:{date:key(),count:0,seen:false};};
  const write=data=>{mem=data;try{localStorage.setItem(localKey,JSON.stringify(data));}catch{}};
  const reminder=document.getElementById('support');
  const close=()=>{if(reminder?.open)reminder.close()};
  document.getElementById('support-close')?.addEventListener('click',close);
  document.getElementById('support-dismiss')?.addEventListener('click',close);
  for(const id of ['support-github','support-instagram'])document.getElementById(id)?.addEventListener('click',close);
  window.MakeKitUsage={
    record(){
      if(location.protocol==='chrome-extension:'||location.protocol==='file:'||!reminder)return;
      const d=read(),count=Math.min((Number(d.count)||0)+1,limit);
      const show=count>=limit&&!d.seen;
      write({...d,count,seen:d.seen||show});
      if(show&&!reminder.open)reminder.showModal();
    }
  };
})();
