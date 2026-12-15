import MiniSearch from 'minisearch';

const paths={
 'creator-pack':'workbench.html?kit=creator','csv-rescue':'workbench.html?kit=csv',
 'jobs-workbench':'jobs.html','repo-finder':'repos.html','skill-generator':'skills.html','prompt-generator':'prompt.html','tool-generator':'builders.html'
};
const specials=[
 ['creator-pack','Creator Pack: resize and rename photos in a ZIP','Workbench','Choose photos, check the output settings, and prepare a ZIP.','batch bulk compress images'],
 ['csv-rescue','CSV Rescue: preview and clean a spreadsheet','Workbench','Choose a CSV. Select cleanup steps and preview the result before saving.','csv spreadsheet messy dedupe tidy'],
 ['jobs-workbench','Job Search and private application tracker','Job Search','Use the local tracker, résumé tools, and interview practice.','resume cv career job applicant'],
 ['repo-finder','Repo Finder: browse open-source GitHub projects','Open-source directory','Filter by category, language, or GitHub-reported license.','github repo repository open source fork'],
 ['skill-generator','Skill Generator for AI agents','Generators','Describe a task, choose the agent, and review the generated skill.','skill agent claude gemini codex'],
 ['prompt-generator','Prompt Generator from an image','Generators','Choose a reference image and review the generated art-direction prompt.','prompt image photo ai'],
 ['tool-generator','Tool Generator and Edge Extension Builder','Generators','Choose supported steps, test them, and save a tool or extension.','build custom tool edge extension']
].map(([id,name,group,details,terms])=>({id,name,group,details,terms}));
const guides={
 'new-qr':'Open the tool, enter a link or text, then run it and save the QR image.',
 'mobile-qr-reader':'Choose a screenshot with a QR code. The tool shows the contents without opening the link.',
 'merge-pdfs':'Choose PDF files in the order you want, run the merge, then save the new PDF.',
 'new-images-pdf':'Choose photos, set their order, and save a PDF copy.',
 'form-photo-prepare':'Enter the dimensions and byte limits from the form. Check the resulting photo before submitting.',
 'doc-next-pdf-image-compress':'Set a size limit. The new PDF is image-only, so links and selectable text won’t survive.',
 'ocr-local-image-text':'Choose an English PNG or JPEG to extract text. For scanned PDFs, this tool won’t read the document directly.',
 'discovery-pdf-text':'Choose a PDF with selectable text. Scanned pages may not contain a text layer.',
 'direct-video-download':'Use a public HTTPS link to an MP4, MOV or WebM file. Instagram post links aren’t supported.'
};
const topics=[
 [/\b(merge|join|combine|jod)\b.*\bpdfs?\b|\bpdfs?\b.*\b(merge|join|combine|jod)\b/i,['merge-pdfs']],
 [/\b(scan|read|decode)\b.*\bqr\b|\bqr\b.*\b(scan|read|decode|screenshot)\b/i,['mobile-qr-reader']],
 [/\bqr\b/i,['new-qr']],
 [/\b(ocr|extract text|copy text|image to text)\b.*\b(pdf|pdfs)\b|\bpdfs?\b.*\b(ocr|extract text|copy text)\b/i,['discovery-pdf-text']],
 [/\b(ocr|image to text|extract text.*(image|photo|screenshot)|copy text.*(image|photo|screenshot))\b/i,['ocr-local-image-text']],
 [/\b(pdf|pdfs)\b.*\b(compress|kb|mib|size)\b|\bcompress\b.*\bpdfs?\b/i,['doc-next-pdf-image-compress']],
 [/\b(passport|signature|application photo|exact photo|photo.*kb)\b/i,['form-photo-prepare']],
 [/\b(batch|bulk)\b.*\b(photo|photos|image|images|resize|rename)\b/i,['creator-pack']],
 [/\b(csv|spreadsheet)\b.*\b(clean|dedupe|duplicate|messy|trim)\b|\b(clean|dedupe|duplicate|messy|trim)\b.*\b(csv|spreadsheet)\b/i,['csv-rescue']],
 [/\b(repo|repositories|github|opensource|open source repos)\b/i,['repo-finder']],
 [/\b(job|resume|résumé|interview|cv)\b/i,['jobs-workbench']],
 [/\b(prompt)\b.*\b(photo|image|screenshot)\b/i,['prompt-generator']],
 [/\b(agent skill|skill generator|skill md|skill\.md)\b/i,['skill-generator']],
 [/\b(download|save)\b.*\b(video|mp4|webm)\b/i,['direct-video-download']]
];
const stop=new Set('i me my a the to for could how can do does what which want need make pls please you your ya kya ka ki hai this that is on with tool tools use using give'.split(' '));
const safeId=/^[a-z\d][a-z\d-]{1,124}$/;
const split=s=>String(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function looksSecret(s){
 return /(?:AIza[\w-]{18,}|\bAQ\.[\w.-]{20,}|\b(?:sk|ghp|gho|github_pat|xox[baprs])[-_][\w-]{18,}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bBearer\s+[\w.-]{18,}|[\w%+-]+:[^\s/@]+@)/i.test(String(s));
}
export function createFinder(items){
 const docs=[...specials], seen=new Set(docs.map(x=>x.id));
 for(const x of items){
  if(!x||typeof x.id!=='string'||!safeId.test(x.id)||typeof x.name!=='string'||typeof x.group!=='string'||seen.has(x.id))continue;
  docs.push({id:x.id,name:x.name.slice(0,130),group:x.group.slice(0,80),details:guides[x.id]||'',terms:''});seen.add(x.id);
 }
 const byId=new Map(docs.map(x=>[x.id,x]));
 const index=new MiniSearch({fields:['name','group','terms'],tokenize:split,processTerm:t=>stop.has(t)?null:t});index.addAll(docs);
 return (query,limit=4)=>{
  const q=String(query).slice(0,600).trim(), toks=split(q).filter(t=>!stop.has(t)&&t.length>1);
  if(!toks.length||looksSecret(q))return [];
  const forced=topics.find(([regex])=>regex.test(q))?.[1]||[];
  const results=index.search(toks.join(' '),{boost:{name:4,group:1,terms:3},prefix:(term)=>term.length>=4,fuzzy:(term)=>term.length>=5?.17:false});
  return [...new Set([...forced,...results.map(x=>x.id)])].slice(0,limit).map(id=>byId.get(id)).filter(Boolean)
   .map(x=>({id:x.id,name:x.name,group:x.group,details:x.details||'Open the tool to see its inputs and example.',href:paths[x.id]||'./?tool='+encodeURIComponent(x.id)}));
 };
}
