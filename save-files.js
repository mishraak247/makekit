'use strict';
(function(){
  const urls=new Map(),files=new Map();
  const reset=key=>{const href=urls.get(key);if(href)URL.revokeObjectURL(href);urls.delete(key);files.delete(key);};
  const shareAllowed=file=>{try{return !!navigator.canShare?.({files:[file]})}catch{return false}};
  window.MakeKitFiles={
    clear:reset,
    set(key,anchor,share,blob,name){
      reset(key);const file=new File([blob],name,{type:blob.type});const href=URL.createObjectURL(file);
      urls.set(key,href);files.set(key,file);
      anchor.href=href;anchor.download=name;anchor.hidden=false;
      if(share)share.hidden=!shareAllowed(file);
    },
    async share(key){const file=files.get(key);if(!file||!shareAllowed(file))throw new Error('Use Save file to keep this result.');await navigator.share({files:[file],title:file.name});},
    mount(slot,blob,name){
      const a=document.createElement('a'),s=document.createElement('button');a.className='download';a.textContent='Save '+(/\.zip$/.test(name)?'ZIP':'HTML');s.type='button';s.textContent='Share or save';
      slot.replaceChildren(a,s);this.set(slot,a,s,blob,name);slot.hidden=false;
      s.addEventListener('click',async()=>{try{await this.share(slot)}catch(e){if(e.name!=='AbortError')a.focus();}});
    }
  };
  addEventListener('pagehide',event=>{if(!event.persisted)for(const key of urls.keys())reset(key);});
})();
