'use strict';
(function(){
  const localKey='makekit-daily-usage-v1', limit=10;
  let mem={};
  const key=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');};
  const read=()=>{let data=mem;try{data=JSON.parse(localStorage.getItem(localKey)||'{}');}catch{}return data&&data.date===key()?data:{date:key(),count:0,seen:false};};
  const write=data=>{mem=data;try{localStorage.setItem(localKey,JSON.stringify(data));}catch{}};
  const dialog=document.getElementById('support');
  document.getElementById('support-close')?.addEventListener('click',()=>dialog.close());
  document.getElementById('support-github')?.addEventListener('click',()=>{write({...read(),seen:true});dialog.close();});
  window.MakeKitUsage={
    allow(){if(location.protocol==='chrome-extension:'||location.protocol==='file:'||!dialog)return true;const d=read();if(d.count<limit||d.seen)return true;if(!dialog.open)dialog.showModal();return false;},
    record(){if(location.protocol==='chrome-extension:'||location.protocol==='file:')return;const d=read();write({...d,count:Math.min((Number(d.count)||0)+1,limit)});}
  };
})();
