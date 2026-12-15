'use strict';
(function(){
  const top=[
  'new-qr','merge-pdfs','new-images-pdf','common-calculator','resize-image','extract-or-split-pdf-pages','json-formatter','word-count','convert-or-compress-jpeg','convert-or-compress-webp','new-zip','new-tip-split','new-text-diff','common-password','common-age','new-temperature','new-yaml-json','new-json-yaml','csv-to-json','json-to-csv','common-regex','new-miles-km','new-cooking-volume','color-contrast-ratio','common-sql','common-cron','new-unit-price','common-markdown-html','common-toml-json','common-xml-json','new-time-until','new-batch-image-resize','new-strip-photo-metadata','common-watermark','common-page-numbers','count-pdf-pages','rotate-pdf-pages','crop-image','convert-image-to-png','url-encode','url-decode','base64-encode-text','base64-decode-text','common-fraction','new-ai-output-compare','time-zone-converter','uppercase','lowercase','sha-256-checksum','new-json-diff','common-pdf-info','engine-ai-utilities-count-o200k-text-tokens','engine-ai-utilities-count-cl100k-text-tokens','markdown-checklist','percentage-change'
  ];
  const positions=new Map();top.forEach((id,i)=>{if(!positions.has(id))positions.set(id,i);});
  const tiers={
    'Everyday':1,'Images':2,'PDFs':2,'Files':2,'Creator utilities':2,'Text':3,'Data & code':3,
    'Dates & time':4,'Creator math':4,'Color & CSS':4,'AI utilities':5,'Quick conversions':6,'Data workbench':7,
    'Date laboratory':8,'Color laboratory':8,'Research math':9,'GeoJSON & maps':10
  };
  const natural=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  const compareName=(a,b)=>natural.compare(a.name,b.name)||natural.compare(a.id,b.id);
  const value=t=>positions.get(t.id)??500+10*(tiers[t.group]??12);
  const compareRecommended=(a,b)=>value(a)-value(b)||compareName(a,b);
  const normalize=x=>String(x).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  const queryValue=(t,words)=>{
    const name=normalize(t.name),phrase=words.join(' ');
    if(name===phrase)return 0;
    if(name.startsWith(phrase))return 1;
    if(name.includes(phrase))return 2;
    if(words.every(w=>name.includes(w)))return 3;
    return 4;
  };
  const rank=(items,words=[],mode='recommended')=>[...items].sort((a,b)=>mode==='alphabetical'?compareName(a,b):(words.length?queryValue(a,words)-queryValue(b,words):0)||compareRecommended(a,b));
  const methods={rank,normalize};
  if(typeof module!=='undefined')module.exports=methods;else window.MakeKitRank=methods;
})();
