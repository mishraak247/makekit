'use strict';
(function(){
  const key='makekit-theme', values=['system','light','dark'], root=document.documentElement;
  let mode='system';
  try{const saved=localStorage.getItem(key);if(values.includes(saved))mode=saved;}catch{}
  const media=matchMedia('(prefers-color-scheme: dark)');
  const phone=matchMedia('(max-width: 620px)');
  const apply=()=>{root.dataset.theme=phone.matches||mode==='system'?(media.matches?'dark':'light'):mode;root.style.colorScheme=root.dataset.theme;};
  function arrange(){
    // Keep keyboard order aligned with the visual order on narrow screens.
    for(const header of document.querySelectorAll('.top-shell .top')){
      const nav=header.querySelector(':scope > nav'),search=header.querySelector(':scope > .header-query');
      if(!nav||!search)continue;
      if(phone.matches&&nav.nextElementSibling===search)nav.before(search);
      if(!phone.matches&&search.nextElementSibling===nav)search.before(nav);
    }
    apply();
  }
  arrange();media.addEventListener('change',apply);phone.addEventListener('change',arrange);
  for(const control of document.querySelectorAll('[data-theme-picker]')){control.value=mode;control.addEventListener('change',()=>{if(!values.includes(control.value))return;mode=control.value;try{localStorage.setItem(key,mode);}catch{}apply();for(const x of document.querySelectorAll('[data-theme-picker]'))x.value=mode;});}
})();
