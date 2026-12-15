import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const safeName=/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i;
const outputDir='repo-data';
const expectedCount=2000;
function validate(meta,repos){
 const validCategories=new Set(meta.categories.map(c=>c.id)), keys=new Set(),names=new Set();
 if(meta.schemaVersion!==1||meta.count!==expectedCount||repos.length!==expectedCount)throw Error('Expected exactly '+expectedCount+' indexed repositories.');
 for(const r of repos){
  if(!Number.isSafeInteger(r.id)||r.id<=0||keys.has(r.id)||!safeName.test(r.fullName)||names.has(r.fullName.toLowerCase())||r.url!=='https://github.com/'+r.fullName||!validCategories.has(r.category)||typeof r.subcategory!=='string'||!r.subcategory.trim()||!r.license||r.license==='NOASSERTION'||!Number.isSafeInteger(r.stars)||r.stars<0)throw Error('Invalid or duplicate repository metadata: '+r.fullName);
  keys.add(r.id);names.add(r.fullName.toLowerCase());
 }
 for(const c of meta.categories)if(!c.label||repos.filter(r=>r.category===c.id).length!==c.count||!c.count)throw Error('Category totals disagree: '+c.id);
 return {...meta,repos};
}
export async function readRepoIndex(dir=outputDir){
 const {parts,...meta}=JSON.parse(await fs.readFile(path.join(dir,'index.json'),'utf8'));
 if(!Array.isArray(parts)||!parts.length||new Set(parts).size!==parts.length||parts.some(x=>!/^part-\d{2}\.json$/.test(x)))throw Error('Invalid repository index parts.');
 const repos=(await Promise.all(parts.map(async f=>JSON.parse(await fs.readFile(path.join(dir,f),'utf8'))))).flat();
 return validate(meta,repos);
}
async function pack(input){
 const {repos,...meta}=JSON.parse(await fs.readFile(input,'utf8'));validate(meta,repos);
 await fs.mkdir(outputDir,{recursive:true});const parts=[];
 for(let i=0;i<repos.length;i+=100){
  const part='part-'+String(i/100+1).padStart(2,'0')+'.json';parts.push(part);
  await fs.writeFile(path.join(outputDir,part),JSON.stringify(repos.slice(i,i+100))+'\n');
 }
 await fs.writeFile(path.join(outputDir,'index.json'),JSON.stringify({...meta,parts},null,2)+'\n');
 await readRepoIndex();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await pack(process.argv[2]||'repo-index.json');
