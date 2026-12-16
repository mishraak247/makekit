'use strict';
(function(){
  const loaded=new Map();
  const allow=new Set(['print-layout.js','data-next-tools.js','makekit-four-pack.js','makekit-fast-pack.js','afternoon-tools.js','data-batch.js','creator-batch.js','documents-batch.js','everyday-release.js','printable-labels.js','spreadsheet-xlsx.js','mixed-pdf.js','pdf-original-jpeg.js','spreadsheet-dates.js','fillable-pdf.js','daily-next.js','doc-next.js','form-photo.js','mobile-gaps.js','doc-discovery.js','ocr-local.js','career.js','doc-pro.js','data-pro.js','media-pro.js','everyday-pro.js','ai-pro.js','engines.js','token-tools.js','extras.js','common.js','doc-lab.js','data-lab.js','media-lab.js','everyday-lab.js','exports.js','vendor/pdf-lib.min.js']);
  window.loadMakeKitScript=name=>{
    if(!allow.has(name))return Promise.reject(Error('Unknown tool module.'));
    if(!loaded.has(name)){
      const task=new Promise((resolve,reject)=>{
        const s=document.createElement('script');s.src=new URL(name,location.href).href;s.async=true;
        s.addEventListener('load',()=>resolve(),{once:true});
        s.addEventListener('error',()=>{s.remove();reject(Error('Could not load that tool. Check your connection and retry.'));},{once:true});
        document.head.append(s);
      });
      loaded.set(name,task);task.catch(()=>loaded.delete(name));
    }
    return loaded.get(name);
  };
})();
