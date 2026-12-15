import {RE2JS} from 're2js';
import {CronExpressionParser} from 'cron-parser';
import {format as sqlFormat} from 'sql-formatter';
import MarkdownIt from 'markdown-it';
import {parse as tomlParse} from 'smol-toml';
import {intervalToDuration} from 'date-fns';
const H=s=>typeof s==='string'?s:'';
const limit=(s,max)=>{if(typeof s!=='string'||s.length>max)throw Error('Input is too long. Maximum: '+max.toLocaleString()+' characters.');return s;};
const fail=m=>{throw Error(m);};
const json=o=>JSON.stringify(o,null,2);
const f=x=>{if(!Number.isFinite(x))fail('This result is outside the supported range. Check for division by zero.');return String(+x.toPrecision(13));};
export const commonTools=[];
function tool(id,group,sub,name,example,fn,opts={}){commonTools.push({id:'common-'+id,group,sub,name,example,run:fn,...opts})}
function calculate(source){
  const s=limit(source,140).replace(/[×÷−]/g,x=>({'×':'*','÷':'/','−':'-'})[x]);let i=0,depth=0;
  const skip=()=>{while(/\s/.test(s[i]||''))i++;};
  const take=x=>{skip();if(s[i]!==x)return false;i++;return true;};
  function primary(){skip();if(take('(')){if(++depth>24)fail('Use fewer nested parentheses.');const ans=sum();if(!take(')'))fail('A closing parenthesis is missing.');depth--;return ans;}const m=/^(?:\d+(?:\.\d*)?|\.\d+)/.exec(s.slice(i));if(!m)fail('Expected a number.');i+=m[0].length;return +m[0];}
  function term(){let sign=1,count=0;while(true){if(take('+')){}else if(take('-'))sign=-sign;else break;if(++count>12)fail('Use fewer signs.');}return sign*primary();}
  function product(){let x=term();for(;;){if(take('*'))x*=term();else if(take('/'))x/=term();else return x;}}
  function sum(){let x=product();for(;;){if(take('+'))x+=product();else if(take('-'))x-=product();else return x;}}
  const ans=sum();skip();if(i!==s.length)fail('Use numbers, parentheses and +, −, × or ÷ only.');return f(ans);
}
tool('calculator','Everyday','Money & shopping','Basic calculator','(125 + 75) / 4',calculate,{aliases:'simple quick math arithmetic',hint:'Supports +, −, ×, ÷ and parentheses. No JavaScript is executed.'});
const parseDay=s=>{const d=s.trim();if(!/^\d{4}-\d\d-\d\d$/.test(d))fail('Enter each date as YYYY-MM-DD.');const x=new Date(d+'T00:00:00Z');if(!Number.isFinite(+x)||x.toISOString().slice(0,10)!==d)fail('Invalid calendar date.');return {x,d};};
tool('age','Everyday','Dates & planning','Age calculator','2000-03-17\n2026-12-15',s=>{
 const [start,asOf,...extra]=H(s).trim().split(/\s+/);if(!start||extra.length)fail('Enter a birth date and an optional end date.');
 const now=new Date();const local=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
 const a=parseDay(start),b=parseDay(asOf||local);if(+a.x>+b.x)fail('The birth date must not follow the end date.');
 const {years=0,months=0,days=0}=intervalToDuration({start:new Date(a.d+'T12:00:00'),end:new Date(b.d+'T12:00:00')});
 return years+' years, '+months+' months, '+days+' days.\nTotal days: '+Math.round((b.x-a.x)/86400000);
},{aliases:'birthday years months days age difference',hint:'Enter birth date and optional end date as YYYY-MM-DD; if omitted, uses today on your device.'});
tool('fraction','Everyday','Math basics','Simplify a fraction','42/56',s=>{
 const m=/^\s*([+-]?\d{1,35})\s*\/\s*([+-]?\d{1,35})\s*$/.exec(s);if(!m)fail('Enter a numerator and denominator, for example 42/56.');
 let a=BigInt(m[1]),b=BigInt(m[2]);if(b===0n)fail('The denominator cannot be zero.');if(b<0n){a=-a;b=-b;}
 let x=a<0n?-a:a,y=b;while(y)[x,y]=[y,x%y];
 return (a/x).toString()+'/'+(b/x).toString()+'\nDecimal: '+f(Number(a)/Number(b));
},{aliases:'reduce fractions fraction to decimal ratio'});
const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!%+,-._@';
tool('password','Everyday','Privacy','Random password generator','20',s=>{
 const len=Number(s.trim());if(!/^\d+$/.test(s.trim())||len<14||len>128)fail('Choose a length from 14 to 128.');
 if(!globalThis.crypto?.getRandomValues)fail('Use this on the secure MakeKit website.');
 const ceiling=Math.floor(256/chars.length)*chars.length,buf=new Uint8Array(128);let out='';
 while(out.length<len){crypto.getRandomValues(buf);for(const b of buf){if(b<ceiling)out+=chars[b%chars.length];if(out.length===len)break;}}return out;
},{aliases:'strong secure random passwords',hint:'Generated on this device using browser cryptographic randomness. Nothing is transmitted; store it in a password manager.'});
tool('regex','Data & code','Code helpers','Regex tester','\\b[A-Z][a-z]+\\b',(pattern,input)=>{
  if(!limit(pattern,700).trim())fail('Enter a pattern.');
  const source=limit(input,26000), m=RE2JS.compile(pattern).matcher(source), r=[];
  while(m.find()&&r.length<200)r.push({start:m.start(),end:m.end(),match:m.group()});
  return json({shownMatches:r.length,limit:200,matches:r});
},{paired:true,example2:'MakeKit has QR codes and reusable tools.',aliases:'regular expression match pattern test',provider:'RE2JS',labelA:'Regular expression (RE2 syntax)',labelB:'Text to match',hint:'Returns up to 200 matches. Uses RE2 syntax, so JavaScript-only backreferences and lookaround aren’t supported.'});
tool('cron','Data & code','Code helpers','Cron next runs','0 9 * * 1-5\nUTC',s=>{
 const [expr,zone='UTC',...more]=limit(s,240).trim().split(/\r?\n/).map(x=>x.trim());if(!expr||more.length||expr.split(/\s+/).length!==5)fail('Enter a five-field cron expression and optional time zone on line two.');
 const it=CronExpressionParser.parse(expr,{currentDate:new Date(),tz:zone});
 const fmt=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:zone});return Array.from({length:5},()=>{const d=it.next().toDate();return fmt.format(d)+' ('+zone+') · '+d.toISOString();}).join('\n');
},{aliases:'crontab schedule cron parser time zone',provider:'cron-parser',hint:'Shows the next five runs. Use a five-field cron expression; line 2 can be an IANA zone like Asia/Kolkata.'});
tool('sql','Data & code','Structured data','SQL formatter','SELECT id,name FROM projects WHERE active=1 ORDER BY name;',s=>sqlFormat(limit(s,12000),{language:'sql',keywordCase:'upper',tabWidth:2}),{aliases:'prettify SQL database query',provider:'sql-formatter',hint:'Formats standard SQL for readability. It never runs or sends a query.'});
const md=new MarkdownIt({html:false,linkify:false,typographer:false});
tool('markdown-html','Text','Markdown','Markdown to HTML','# MakeKit\n\n**Local** tools for everyday work.',s=>md.render(limit(s,80000)),{aliases:'render markup convert rich text markup',provider:'markdown-it',hint:'Returns HTML source to copy. Raw HTML from the Markdown input is escaped, not rendered.'});
tool('xml-json','Data & code','Structured data','XML to JSON','<items><item id="1">MakeKit</item><item id="2"/></items>',s=>{
 const xml=limit(s,75000);if(/<!DOCTYPE|<!ENTITY/i.test(xml))fail('DTD and entity declarations are not supported.');
 if(typeof DOMParser==='undefined')fail('Use this tool in the browser.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(!root||doc.getElementsByTagName('parsererror').length)fail('Invalid XML. Check for unclosed tags and invalid characters.');
 let nodes=0;
 const get=(el,depth)=>{if(++nodes>2500||depth>50)fail('XML is too deeply nested or contains too many elements.');const out={name:el.nodeName};
  if(el.attributes.length)out.attributes=Object.fromEntries([...el.attributes].map(a=>[a.name,a.value]));
  const children=[];for(const node of el.childNodes){if(node.nodeType===1)children.push(get(node,depth+1));else if(node.nodeType===3||node.nodeType===4)children.push(node.nodeValue);}
  if(children.length)out.children=children;return out;};
 return json(get(root,0));
},{aliases:'convert XML document markup JSON',hint:'Keeps attributes, text, and element order. Does not load external XML resources.'});
tool('toml-json','Data & code','Structured data','TOML to JSON','name = "MakeKit"\n\n[owner]\npublic = true',s=>json(tomlParse(limit(s,75000))),{aliases:'convert toml app configuration cargo pyproject',provider:'smol-toml'});
async function editPdf(fs){const file=fs[0];if(!file||file.size>35_000_000)fail('Choose a PDF smaller than 35 MB.');const api=globalThis.PDFLib;if(!api)fail('The PDF tools did not load. Try again.');const doc=await api.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});if(doc.getPageCount()>1000)fail('Choose a PDF with at most 1,000 pages.');return {api,doc,file};}
async function resultPdf(doc,name){return {blob:new Blob([await doc.save()],{type:'application/pdf'}),name,message:doc.getPageCount()+' page(s). Your original file is unchanged.'};}
tool('watermark','PDFs','Edit PDF','Watermark a PDF','DRAFT',async(fs,label)=>{
 const s=limit(label,55).trim();if(!s||!/^[\x20-\x7e]+$/.test(s))fail('Use up to 55 plain Latin letters, numbers or common punctuation.');
 const {api,doc}=await editPdf(fs),font=await doc.embedFont(api.StandardFonts.HelveticaBold);
 for(const p of doc.getPages()){const {width,height}=p.getSize(),angle=.47,unitWidth=font.widthOfTextAtSize(s,1),size=Math.min(48,width*.7/(Math.cos(angle)*unitWidth+Math.sin(angle)),height*.7/(Math.sin(angle)*unitWidth+1));const w=font.widthOfTextAtSize(s,size);p.drawText(s,{x:width/2-Math.cos(angle)*w/2,y:height/2-Math.sin(angle)*w/2,size,font,rotate:api.degrees(angle*180/Math.PI),opacity:.22,color:api.rgb(.35,.39,.35)});}
 return resultPdf(doc,'makekit-watermarked.pdf');
},{file:true,param:'Watermark text',aliases:'stamp mark pdf draft document',hint:'Adds a visible mark to every page. A watermark does not prevent editing or copying.'});
tool('page-numbers','PDFs','Edit PDF','Add PDF page numbers','1',async(fs,input)=>{
 const raw=input.trim();if(!/^\d{1,7}$/.test(raw))fail('Enter the first page number, such as 1.');const start=+raw;
 const {api,doc}=await editPdf(fs),font=await doc.embedFont(api.StandardFonts.Helvetica);
 doc.getPages().forEach((p,i)=>{const {width,height}=p.getSize(),size=Math.min(10,width/8,height/6),label=String(start+i);p.drawText(label,{x:(width-font.widthOfTextAtSize(label,size))/2,y:Math.min(16,height*.15),size,font,color:api.rgb(.12,.13,.12)});});
 return resultPdf(doc,'makekit-numbered.pdf');
},{file:true,param:'First page number',aliases:'paginate pdf footer page count numbering',hint:'Adds a centered footer number to every page.'});
tool('pdf-info','PDFs','Inspect PDF','Inspect PDF metadata','',async fs=>{
 const {doc,file}=await editPdf(fs),get=fn=>{try{const x=fn();return x instanceof Date?x.toISOString():x??null;}catch{return null;}};
 return json({pages:doc.getPageCount(),bytes:file.size,title:get(()=>doc.getTitle()),author:get(()=>doc.getAuthor()),subject:get(()=>doc.getSubject()),creator:get(()=>doc.getCreator()),created:get(()=>doc.getCreationDate()),modified:get(()=>doc.getModificationDate())});
},{file:true,aliases:'pdf details file information title author created date',hint:'Reports metadata fields without displaying PDF contents. The file stays on your device.'});
if(commonTools.length!==13)throw Error('Unexpected common tool count.');
