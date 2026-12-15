'use strict';
(() => {
 const $=id=>document.getElementById('repo-'+id), make=(t,s)=>Object.assign(document.createElement(t),{textContent:s??''});
 const PAGE=30, nf=new Intl.NumberFormat();
 const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
 const slug=/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i;
 let repos=[],cats=new Map(),matches=[],rendered=0;
 const actualUrl=name=>'https://github.com/'+name.split('/').map(encodeURIComponent).join('/');
 function card(r){
  const a=make('article');a.className='repo-card';const h=make('h3'),link=make('a',r.fullName);
  link.href=actualUrl(r.fullName);link.target='_blank';link.rel='noopener noreferrer';h.append(link);
  const tags=make('div');tags.className='repo-tags';
  for(const t of [r.subcategory||cats.get(r.category),r.language,r.license,nf.format(r.stars)+' GitHub stars'].filter(Boolean))tags.append(make('span',t));
  a.append(h,make('p',r.description||'No description supplied on GitHub.'),tags);return a;
 }
 function append(){
  const next=matches.slice(rendered,rendered+PAGE),fragment=document.createDocumentFragment();
  for(const r of next)fragment.append(card(r));
  $('results').append(fragment);rendered+=next.length;
  $('more').hidden=rendered>=matches.length;
  $('count').textContent=matches.length?'Showing '+rendered+' of '+nf.format(matches.length)+' repositories.':'No repositories match. Try clearing a filter or broadening your search.';
 }
 function update(){
  const words=norm($('query').value).split(/\s+/).filter(Boolean),cat=$('category').value,sub=$('subcategory').value,lang=$('language').value,license=$('license').value,sort=$('sort').value;
  const score=r=>words.reduce((n,w)=>n+(r.keyName.startsWith(w)?4:r.keyName.includes(w)?2:0),0);
  matches=repos.filter(r=>(!cat||r.category===cat)&&(!sub||r.subcategory===sub)&&(!lang||r.language===lang)&&(!license||r.license===license)&&words.every(w=>r.key.includes(w)));
  if(sort==='name')matches.sort((a,b)=>a.fullName.localeCompare(b.fullName));
  else if(sort==='activity')matches.sort((a,b)=>String(b.pushedAt||'').localeCompare(String(a.pushedAt||''))||b.stars-a.stars);
  else if(sort==='stars')matches.sort((a,b)=>b.stars-a.stars||a.fullName.localeCompare(b.fullName));
  else if(words.length)matches.sort((a,b)=>score(b)-score(a)||b.stars-a.stars||a.fullName.localeCompare(b.fullName));
  // Keep the source's deterministic curated order with no query.
  $('results').replaceChildren();rendered=0;append();
 }
 function filters(id,values){
  const old=$(id).options[0];$(id).replaceChildren(old,...values.map(([key,label])=>new Option(label,key)));
 }
 async function load(){
  $('retry').hidden=true;
  try{
   const response=await fetch(new URL('repo-index.json',location.href),{credentials:'omit'});if(!response.ok)throw Error('Index unavailable');
   const data=await response.json();
   if(data.schemaVersion!==1||!Array.isArray(data.categories)||!Array.isArray(data.repos)||!data.repos.length)throw Error('Invalid index');
   cats=new Map(data.categories.map(c=>[String(c.id),String(c.label)]));
   const seen=new Set();repos=data.repos.filter(r=>{
    if(!r||!slug.test(r.fullName)||!cats.has(r.category)||!r.license||!Number.isFinite(r.stars)||seen.has(r.id))return false;seen.add(r.id);return true;
   }).map(r=>({...r,keyName:norm(r.fullName),key:norm([r.fullName,r.description,r.subcategory,r.language,r.license,cats.get(r.category),...(r.topics||[])].join(' '))}));
   if(!repos.length)throw Error('Invalid index');
   filters('category',[...cats].filter(([k])=>repos.some(r=>r.category===k)));fillSubcategories();
   for(const key of ['language','license'])filters(key,[...new Set(repos.map(r=>r[key]).filter(Boolean))].sort().map(x=>[x,x]));
   const date=new Date(data.checkedAt);
   $('snapshot').textContent=nf.format(repos.length)+' GitHub projects'+(Number.isFinite(+date)?' · metadata checked '+new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'UTC'}).format(date):'');
   $('snapshot').hidden=false;update();
  }catch{$('count').textContent='The repository index didn’t load. Try again.';$('retry').hidden=false;}
 }
 let task;
 $('query').addEventListener('input',()=>{clearTimeout(task);task=setTimeout(update,105)});
 function fillSubcategories(){
  const category=$('category').value;
  const choices=[...new Set(repos.filter(r=>!category||r.category===category).map(r=>r.subcategory).filter(Boolean))].sort();
  filters('subcategory',choices.map(x=>[x,x]));$('subcategory').value='';
 }
 $('category').addEventListener('change',()=>{fillSubcategories();update()});
 for(const id of ['sort','subcategory','language','license'])$(id).addEventListener('change',update);
 let queued=false;
 function nearBottom(){
  if(queued||$('more').hidden)return;
  queued=true;requestAnimationFrame(()=>{queued=false;if($('more').hidden)return;const r=$('more').getBoundingClientRect();if(r.bottom>=0&&r.top<=innerHeight+360)append()});
 }
 if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting))nearBottom()},{rootMargin:'0px 0px 360px 0px'}).observe($('more'));
 window.addEventListener('scroll',nearBottom,{passive:true});window.addEventListener('resize',nearBottom);
 $('retry').addEventListener('click',load);
 load();
})();
