import {geoNextTools} from './geo-next-tools.mjs';
import MarkdownIt from 'markdown-it';
const insist=(b,m)=>{if(!b)throw Error(m)}, own=(o,k)=>Object.hasOwn(o,k), obj=o=>o!==null&&typeof o==='object', esc=k=>k.replaceAll('~','~0').replaceAll('/','~1');
const json=v=>JSON.stringify(v,null,2);
const read=s=>JSON.parse(s,(k,v)=>{insist(typeof v!=='number'||Number.isFinite(v),'Unsupported number.');return v;});
export function duplicateKeys(s){
 read(s);let p=0,n=0;const out=[],lines=[0];for(const m of s.matchAll(/\r\n|\r|\n/g))lines.push(m.index+m[0].length);
 const loc=p=>{let a=0,b=lines.length;while(a+1<b){const m=(a+b)>>1;if(lines[m]<=p)a=m;else b=m;}return {line:a+1,column:p-lines[a]+1}};
 const ws=()=>{while(/[\r\n\t ]/.test(s[p]||'X'))p++};
 function str(){const start=p++;while(p<s.length){if(s[p]==='\\')p+=2;else if(s[p++]==='"')break;}return JSON.parse(s.slice(start,p));}
 function item(d,path){insist(d<=35&&++n<=20000,'JSON exceeds nesting or value limits.');ws();const c=s[p];
 if(c==='{'){p++;ws();const seen=new Map();if(s[p]==='}'){p++;return;}for(;;){ws();const at=p,k=str(),next=path+'/'+esc(k);
 if(seen.has(k))out.push({pointer:next,first:loc(seen.get(k)),duplicate:loc(at)});else seen.set(k,at);
 ws();p++;item(d+1,next);ws();if(s[p++]==='}')return;}}
 if(c==='['){p++;ws();if(s[p]===']'){p++;return;}for(let i=0;;i++){item(d+1,path+'/'+i);ws();if(s[p++]===']')return;}}
 if(c==='"'){str();return;}while(p<s.length&&!/[\r\n\t ,}\]]/.test(s[p]))p++;
 }item(0,'');return out;
}
function env(s){
 const audit={keys:new Map(),issues:[]};let quote='';
 for(const [i,line] of s.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).entries()){
  const n=i+1;const text=line.trim();if(!text||text.startsWith('#'))continue;
  const m=text.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)[ \t]*=(.*)$/);
  if(!m){audit.issues.push({line:n,issue:'Not a supported single-line assignment'});continue;}
  const rhs=m[2].trim();const lead=rhs[0];if(lead==='"'||lead==="'"){
   quote=lead;let j=1;for(;j<rhs.length;j++){if(rhs[j]==='\\'){j++;continue;}if(rhs[j]===quote)break;}
   if(j>=rhs.length||!/^\s*(?:#.*)?$/.test(rhs.slice(j+1))){audit.issues.push({line:n,issue:'Invalid quoted value or multiline value'});if(j>=rhs.length)return {...audit,unsupported:true};continue;}
  }
  const blank=!rhs||rhs.startsWith('#')||/^(?:""|'')(?:\s*#.*)?$/.test(rhs);
  const a=audit.keys.get(m[1])??{lines:[],blankLines:[]};a.lines.push(n);if(blank)a.blankLines.push(n);audit.keys.set(m[1],a);
 }
 return audit;
}
export function compareEnv(template,configured){
 const a=env(template),b=env(configured),keys=x=>[...x.keys.keys()];
 const findings=x=>({duplicates:[...x.keys].filter(([,v])=>v.lines.length>1).map(([key,v])=>({key,lines:v.lines})),issues:x.issues});
 const partial=!!(a.unsupported||b.unsupported);
 return {partial,missing:partial?null:keys(a).filter(x=>!b.keys.has(x)),undocumented:partial?null:keys(b).filter(x=>!a.keys.has(x)),blank:[...b.keys].filter(([,v])=>v.blankLines.length).map(([key,v])=>({key,lines:v.blankLines})),template:findings(a),configured:findings(b)};
}
const md=new MarkdownIt({html:false,linkify:false});
export function fragmentAudit(s){
 const tokens=md.parse(s,{});const headings=[],used=new Set(),next=new Map();
 for(const [i,t] of tokens.entries())if(t.type==='heading_open'){
  const inline=tokens[i+1];const title=(inline.children??[]).filter(c=>['text','code_inline','image'].includes(c.type)).map(c=>c.content).join('');
  const stem=title.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu,'').replace(/ /g,'-');
  let slug=stem,n=next.get(stem)??1;while(used.has(slug))slug=stem+'-'+n++;next.set(stem,n);used.add(slug);
  headings.push({line:t.map[0]+1,title,slug});
 }
 const broken=[];
 for(const t of tokens)for(const c of t.children??[])if(c.type==='link_open'){
  const href=c.attrGet('href');if(!href||href==='#'||!href.startsWith('#'))continue;
  let fragment;try{fragment=decodeURIComponent(href.slice(1));}catch{fragment=href.slice(1);}
  if(!used.has(fragment))broken.push({lineHint:(t.map?.[0]??0)+1,href});
 }
 return {headings,broken};
}
function tokens(p){insist(typeof p==='string'&&(p===''||p.startsWith('/'))&&!/~(?![01])/.test(p),'Invalid JSON Pointer.');return p===''?[]:p.slice(1).split('/').map(x=>x.replaceAll('~1','/').replaceAll('~0','~'));}
function idx(arr,k,adding=false){if(k==='-'&&adding)return arr.length;insist(/^(?:0|[1-9]\d*)$/.test(k),'Invalid array index.');const i=Number(k);insist(i<arr.length||adding&&i===arr.length,'Array index outside bounds.');return i;}
function get(o,path){for(const k of path){insist(obj(o),'Path has no parent container.');const key=Array.isArray(o)?idx(o,k):k;insist(own(o,key),'Path does not exist.');o=o[key];}return o;}
function equal(a,b,d=0){insist(d<=35,'Value exceeds nesting limit.');if(a===b)return true;if(!(obj(a)&&obj(b))||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&equal(a[k],b[k],d+1));}
function size(v){let n=0;function go(x,d){insist(d<=35&&++n<=25000,'Document exceeds nesting or value limits.');if(obj(x))for(const y of Object.values(x))go(y,d+1);}go(v,0);}
export function applyJsonPatch(doc,ops){
 size(doc);size(ops);insist(Array.isArray(ops)&&ops.length<=100,'Use at most 100 patch operations.');
 let root=structuredClone(doc),present=true;
 function replace(path,mode,value){
  if(!path.length){insist(present||mode==='add','Root does not exist.');present=mode!=='remove';root=value;return;}
  insist(present,'Root does not exist.');
  const parent=get(root,path.slice(0,-1));insist(obj(parent),'Path has no parent container.');const k=path.at(-1);
  if(Array.isArray(parent)){const i=idx(parent,k,mode==='add');if(mode==='add')parent.splice(i,0,value);else if(mode==='remove')parent.splice(i,1);else parent[i]=value;}
  else {if(mode!=='add')insist(own(parent,k),'Path does not exist.');if(mode==='remove')delete parent[k];else Object.defineProperty(parent,k,{value,writable:true,enumerable:true,configurable:true});}
 }
 for(const [i,o] of ops.entries())try{
  insist(obj(o)&&!Array.isArray(o),'Expected operation object.');const path=tokens(o.path),op=o.op;
  if(['add','test','replace'].includes(op))insist(own(o,'value'),'Operation needs value.');
  if(op==='test'){insist(present&&equal(get(root,path),o.value),'Test did not match.');continue;}
  if(op==='copy'||op==='move'){
   insist(present,'Root does not exist.');const from=tokens(o.from);
   if(op==='move'&&from.length<path.length&&from.every((v,j)=>v===path[j]))throw Error('Cannot move a value inside itself.');
   const value=structuredClone(get(root,from));
   if(op==='move')replace(from,'remove');
   replace(path,'add',value);
  }else if(['add','remove','replace'].includes(op))replace(path,op,structuredClone(o.value));
  else throw Error('Unknown patch operation.');
  if(present){size(root);insist(JSON.stringify(root).length<=400000,'Patched document exceeds the output limit.');}
 }catch(e){throw Error('Operation '+(i+1)+': '+e.message);}
 insist(present,'Patch removed the entire document and left no JSON value.');return root;
}
const defs=[
 ['json-duplicate-keys','Find duplicate JSON keys','JSON quality','Report source locations before a parser silently overwrites values.','{"root":{"name":1,"name":2}}',a=>duplicateKeys(a)],
 ['dotenv-contract','Compare dotenv template and config keys','Configuration','Report missing, extra, duplicate and blank keys. Values never appear in the report.','APP_MODE=\nCACHE_URL=',compareEnv,'APP_MODE=demo\nFEATURE_FLAG=""'],
 ['markdown-fragments','Find broken Markdown heading links','Markdown quality','Check same-document anchors using GitHub-style generated headings; HTML anchors are not included.','# Project\n\n[Open details](#details)\n\n## Detail',fragmentAudit],
 ['json-patch-apply','Apply an RFC 6902 JSON Patch','JSON quality','Apply add, remove, replace, move, copy, and test locally; a failed operation returns no partial result.','{"items":[1]}',(a,b)=>applyJsonPatch(read(a),read(b)),'[{"op":"add","path":"/items/-","value":2}]']
];
export const dataBatchTools=defs.map(([id,name,sub,hint,example,fn,example2])=>({id:'batch-data-'+id,name,group:'Developer',sub,hint,example,...(example2===undefined?{}:{paired:true,example2,labelA:id==='dotenv-contract'?'Template (.env.example)':'Original JSON',labelB:id==='dotenv-contract'?'Configured .env':'Patch operations JSON'}),run(a,b){insist(typeof a==='string'&&a.length<=180000&&(example2===undefined||typeof b==='string'&&b.length<=180000),'Input exceeds the 180,000-character limit.');return json(fn(a,b));}}));

dataBatchTools.push(...geoNextTools);
