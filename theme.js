'use strict';
(function(){
  const key='makekit-theme', values=['system','light','dark'], root=document.documentElement;
  let mode='system';
  try{const saved=localStorage.getItem(key);if(values.includes(saved))mode=saved;}catch{}
  const media=matchMedia('(prefers-color-scheme: dark)');
  const apply=()=>{root.dataset.theme=mode==='system'?(media.matches?'dark':'light'):mode;root.style.colorScheme=root.dataset.theme;};
  apply();media.addEventListener('change',apply);
  for(const control of document.querySelectorAll('[data-theme-picker]')){control.value=mode;control.addEventListener('change',()=>{if(!values.includes(control.value))return;mode=control.value;try{localStorage.setItem(key,mode);}catch{}apply();for(const x of document.querySelectorAll('[data-theme-picker]'))x.value=mode;});}
})();
