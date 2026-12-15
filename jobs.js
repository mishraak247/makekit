'use strict';
(() => {
  const stages=['Saved','Applied','Interviewing','Offer','Closed'],key='makekit-jobs-1';
  const by=id=>document.getElementById(id),status=s=>{by('job-status').textContent=s};
  const el=(tag,label)=>Object.assign(document.createElement(tag),{textContent:label});
  const normal=o=>{
    if(!o||typeof o!=='object')throw Error('A role in this backup is invalid.');
    const company=String(o.company||'').trim().slice(0,100),role=String(o.role||'').trim().slice(0,120);
    if(!company||!role||!stages.includes(o.stage))throw Error('Enter a company, role, and valid stage.');
    let url='',followup='';
    if(o.url){const u=new URL(String(o.url));if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.href.length>500)throw Error('Enter a valid job link with http(s).');url=u.href;}
    if(o.followup){const y=String(o.followup),d=new Date(y+'T00:00:00Z');if(!/^\d{4}-\d\d-\d\d$/.test(y)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==y)throw Error('Enter a valid follow-up date.');followup=y;}
    return {company,role,url,followup,stage:o.stage};
  };
  let rows=[];
  try {const old=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(old)) rows=old.slice(0,300).map(normal);}catch{status('Saved roles could not be read. You can restore a backup.');}
  const localDay=()=>{const d=new Date();return String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  function save(next,msg){
    try {localStorage.setItem(key,JSON.stringify(next));}
    catch {status('Browser storage is unavailable. No changes were saved.');return false;}
    rows=next;render();status(msg);return true;
  }
  function render(){
    const current=localDay(),list=by('job-list');list.replaceChildren();by('job-export').disabled=!rows.length;
    if(!rows.length){list.append(el('li','No roles saved yet.'));return;}
    rows.forEach((r,index)=>{
      const li=document.createElement('li'),p=document.createElement('p');p.append(el('strong',r.role+' · '+r.company));
      if(r.url){const a=el('a','View posting');a.href=r.url;a.rel='noopener noreferrer';a.target='_blank';p.append(' · ',a);}
      if(r.followup&&r.stage!=='Closed')p.append(' · '+(r.followup<=current?'Follow-up due ':'Follow up ')+r.followup);
      const s=document.createElement('select');s.setAttribute('aria-label','Stage for '+r.role+' at '+r.company);
      for(const stage of stages)s.append(new Option(stage,stage,false,stage===r.stage));
      s.addEventListener('change',()=>{if(!save(rows.map((x,i)=>i===index?{...x,stage:s.value}:x),'Stage updated.'))s.value=r.stage;});
      const b=el('button','Remove');b.type='button';b.setAttribute('aria-label','Remove '+r.role+' at '+r.company);
      b.addEventListener('click',()=>{save(rows.filter((_,i)=>i!==index),'Role removed.');});
      li.append(p,s,b);list.append(li);
    });
  }
  by('job-form').addEventListener('submit',e=>{
    e.preventDefault();try{
      if(rows.length>=300)throw Error('The tracker is full (300 roles). Download a backup before making room.');
      if(save([...rows,normal(Object.fromEntries(new FormData(e.currentTarget)))],'Role saved on this device.')){
        e.currentTarget.reset();window.MakeKitUsage?.record();
      }
    }catch(e){status(e.message);}
  });
  by('job-export').addEventListener('click',()=>{
    const a=document.createElement('a'), url=URL.createObjectURL(new Blob([JSON.stringify({version:1,roles:rows},null,2)],{type:'application/json'}));a.href=url;a.download='makekit-job-tracker.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  by('job-import').addEventListener('change',async e=>{
    const f=e.currentTarget.files?.[0];const control=e.currentTarget;if(!f)return;
    try{
      if(f.size>250000)throw Error('Choose a backup under 250 KB.');
      const imported=JSON.parse(await f.text());
      if(imported.version!==1||!Array.isArray(imported.roles)||imported.roles.length>300)throw Error('Choose a MakeKit job tracker backup.');
      const next=[...rows];const sig=x=>JSON.stringify(x);const seen=new Set(next.map(sig));
      for(const x of imported.roles.map(normal)){const k=sig(x);if(!seen.has(k)){next.push(x);seen.add(k);}}
      if(next.length>300)throw Error('The merged backup exceeds 300 roles.');
      save(next,'Backup merged. Existing roles were kept.');
    }catch(x){status(x.message);}finally{control.value='';}
  });
  render();
})();
