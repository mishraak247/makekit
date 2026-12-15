import QR from 'qrcode';
import {diffLines} from 'diff';
import YAML from 'yaml';
import {zipSync} from 'fflate';
export const extraTools=[];
const n=(s,count)=>{const parts=s.trim().split(/[\s,]+/);if(parts.length!==count||parts.some(x=>!/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(x)||!Number.isFinite(+x)))throw Error('Enter '+count+' numbers in the order shown in the example.');return parts.map(Number);};
const display=x=>{if(!Number.isFinite(x))throw Error('Result is out of range.');return String(+x.toPrecision(12));};
const cap=(s,max=120000)=>{if(typeof s!=='string'||s.length>max)throw Error('Use text under '+max.toLocaleString()+' characters.');return s;};
function t(id,group,sub,name,example,run,opts={}){extraTools.push({id:'new-'+id,group,sub,name,example,run,...opts});}
const sampleYAML='name: MakeKit\nfeatures:\n  - search\n  - local processing';
const A='Hello MakeKit\nBuild something útil.\nKeep it simple.', B='Hello MakeKit\nBuild something useful.\nKeep it private.';
t('qr','Creator utilities','QR & links','QR code generator','https://makekit-dr5.pages.dev/',async s=>{
  const bytes=new TextEncoder().encode(cap(s,1500)).byteLength;if(!s.trim()||bytes>900)throw Error('Enter 1–900 bytes of text or a link.');
  const matrix=QR.create(s,{errorCorrectionLevel:'M'}).modules, size=matrix.size,q=4,scale=Math.max(4,Math.floor(512/(size+2*q)));
  const side=(size+2*q)*scale,c=document.createElement('canvas');c.width=c.height=side;
  const g=c.getContext('2d');if(!g)throw Error('QR preview is not supported in this browser.');
  g.fillStyle='#fff';g.fillRect(0,0,side,side);g.fillStyle='#000';
  for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(matrix.get(row,col))g.fillRect((col+q)*scale,(row+q)*scale,scale,scale);
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not save the QR code.')),'image/png'));
  return {blob,name:'makekit-qr.png',message:'QR code ready. Save or share the PNG.',preview:true};
},{aliases:'qrcode create barcode link share',provider:'node-qrcode',hint:'Enter a URL or plain text. The code is generated locally, and the site never opens the link.'});
function edits(a,b){
  if(!a&&!b)throw Error('Enter text on at least one side.');
  cap(a,22000);cap(b,22000);
  const diff=diffLines(a,b,{timeout:700,maxEditLength:8000});
  if(!diff)throw Error('This comparison is too large. Try shorter inputs.');
  return diff;
}
const patch=changes=>changes.flatMap(x=>x.value.replace(/\n$/,'').split('\n').map(row=>(x.added?'+ ':x.removed?'− ':'  ')+row)).join('\n');
t('text-diff','Data & code','Comparison','Text diff',A,(s,b)=>patch(edits(s,b)),{example2:B,paired:true,aliases:'compare changes documents side-by-side original revised',provider:'jsdiff',hint:'Compare two blocks of text. A plus marks added lines; a minus marks removed lines.'});
t('yaml-json','Data & code','Structured data','YAML to JSON',sampleYAML,s=>{
  const d=YAML.parseDocument(cap(s),{schema:'core',strict:true,uniqueKeys:true,merge:false});if(d.errors.length)throw Error(d.errors[0].message);
  return JSON.stringify(d.toJS({maxAliasCount:0}),null,2);
},{aliases:'convert yaml yml config data formatter',provider:'yaml'});
t('json-yaml','Data & code','Structured data','JSON to YAML','{"name":"MakeKit","features":["search","local processing"]}',s=>YAML.stringify(JSON.parse(cap(s)),{lineWidth:0}),{aliases:'convert yaml yml config format',provider:'yaml'});
const pngSig=[137,80,78,71,13,10,26,10];
function checkImage(file,max=25_000_000){
  if(file.size>max)throw Error('This image is too large. Try a smaller file.');
  if(!/\.(png|jpe?g|webp|avif|gif|bmp|heic|heif)$/i.test(file.name)&&!/^image\/(?:png|jpeg|webp|avif|gif|bmp|heic|heif)$/.test(file.type))throw Error('Choose a supported photo (PNG, JPEG, WebP, AVIF, GIF, BMP, or HEIC when supported by your browser).');
}
async function photo(file){
  checkImage(file);const href=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error(/heic|heif/i.test(file.name+' '+file.type)?'This browser cannot open HEIC. Convert the photo to JPEG or PNG first.':'This browser could not open the image.'));img.src=href;});
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth>12000||img.naturalHeight>12000||img.naturalWidth*img.naturalHeight>40_000_000)throw Error('Use images under 40 megapixels and 12,000 pixels per side.');
    return img;
  }finally{URL.revokeObjectURL(href);}
}
function paint(img,w,h,type,quality){
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');if(!ctx)throw Error('Image processing is not supported by this browser.');
  if(type==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}ctx.drawImage(img,0,0,w,h);
  return new Promise((ok,no)=>c.toBlob(b=>b&&b.type===type?ok(b):no(Error('Your browser could not save that image format.')),type,quality));
}
t('images-pdf','PDFs','Create PDF','Images to PDF','',async fs=>{
  if(!fs.length||fs.length>12||fs.reduce((a,b)=>a+b.size,0)>45_000_000)throw Error('Choose up to 12 images, 45 MB in total.');
  const {PDFDocument}=globalThis.PDFLib;
  const pdf=await PDFDocument.create();
  for(const file of fs){const p=await photo(file);const scale=Math.min(1,1600/Math.max(p.naturalWidth,p.naturalHeight));const jpeg=await paint(p,Math.max(1,Math.round(p.naturalWidth*scale)),Math.max(1,Math.round(p.naturalHeight*scale)),'image/jpeg',.9);
    const img=await pdf.embedJpg(await jpeg.arrayBuffer()), page=pdf.addPage([595.28,841.89]), fit=Math.min(547.28/img.width,793.89/img.height), width=img.width*fit,height=img.height*fit;
    page.drawImage(img,{x:(595.28-width)/2,y:(841.89-height)/2,width,height});}
  return {blob:new Blob([await pdf.save()],{type:'application/pdf'}),name:'makekit-photos.pdf',message:fs.length+' A4 page(s), in the order selected.'};
},{file:true,multiple:true,minFiles:1,accept:'.jpeg,.jpg,.png,.webp,.avif,.gif,.bmp,.heic,.heif',hint:'Choose one or more images. Each photo gets one A4 page; output is optimized for sharing.'});
const terms=s=>new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]));
t('ai-output-compare','AI utilities','Output review','Compare AI answers',A,(a,b)=>{
  const changes=edits(a,b),x=terms(a),y=terms(b);
  const union=new Set([...x,...y]),shared=[...x].filter(w=>y.has(w)).length;
  return 'Shared vocabulary: '+(union.size?Math.round(100*shared/union.size):0)+'%\nA: '+a.trim().split(/\s+/u).filter(Boolean).length+' words\nB: '+b.trim().split(/\s+/u).filter(Boolean).length+' words\nLines added: '+changes.filter(c=>c.added).reduce((s,c)=>s+c.count,0)+'\nLines removed: '+changes.filter(c=>c.removed).reduce((s,c)=>s+c.count,0)+'\n\n'+patch(changes);
},{paired:true,example2:B,hint:'Compare structure and wording locally. Similar wording does not establish factual agreement.',aliases:'a/b compare model responses diff'});
t('tip-split','Everyday','Money & shopping','Tip and split calculator','1250 10 4',s=>{
 const [amount,p,people]=n(s,3);if(amount<0||p<0||p>100||!Number.isSafeInteger(people)||people<1)throw Error('Use a nonnegative bill, a tip of 0–100%, and a positive number of people.');
 const cents=Math.round(amount*100);if(!Number.isSafeInteger(cents)||cents>1e12)throw Error('Use a smaller bill.');
 const tip=Math.round(cents*p/100), total=cents+tip, each=Math.floor(total/people),extra=total%people,fmt=x=>(x/100).toFixed(2);
 return 'Tip: '+fmt(tip)+'\nTotal: '+fmt(total)+'\n'+(extra?extra+' people pay '+fmt(each+1)+'; '+(people-extra)+' pay '+fmt(each):'Each pays: '+fmt(each));
},{hint:'Enter bill amount, tip percentage and people, separated by spaces. Currency is whatever you enter.'});
function inputUnit(x){const m=/^\s*([-+]?(?:\d+(?:\.\d+)?|\.\d+))\s*°?([\w ]+)\s*$/u.exec(x);if(!m||!Number.isFinite(+m[1]))throw Error('Enter a number followed by its unit, as in the example.');return [+m[1],m[2].trim().toLowerCase()];}
t('miles-km','Everyday','Travel & units','Miles and kilometers','5 mi',s=>{const [x,u]=inputUnit(s);if(x<0)throw Error('Enter a nonnegative distance.');if(['mi','mile','miles'].includes(u))return display(x*1.609344)+' km';if(['km','kilometer','kilometers','kilometres'].includes(u))return display(x/1.609344)+' mi';throw Error('Use mi or km.');},{aliases:'distance convert kilometer kilometre'});
t('temperature','Everyday','Travel & units','Celsius, Fahrenheit and Kelvin','98.6 F',s=>{const [v,u]=inputUnit(s);const c=u==='c'?v:u==='f'?(v-32)*5/9:u==='k'?v-273.15:NaN;if(!Number.isFinite(c)||c< -273.15000001)throw Error('Use C, F or K, at or above absolute zero.');return display(c)+' °C\n'+display(c*9/5+32)+' °F\n'+display(Math.max(0,c+273.15))+' K';},{aliases:'weather oven degrees converter'});
t('cooking-volume','Everyday','Kitchen','Cooking volume converter','2 tbsp',s=>{const [v,u]=inputUnit(s);const map={ml:1,l:1000,tsp:4.92892159375,tbsp:14.78676478125,cup:236.5882365,cups:236.5882365};if(!Object.hasOwn(map,u)||v<0)throw Error('Use ml, l, tsp, tbsp, or cup.');const ml=v*map[u];return display(ml)+' mL\n'+display(ml/4.92892159375)+' US tsp\n'+display(ml/14.78676478125)+' US tbsp\n'+display(ml/236.5882365)+' US cups';},{hint:'US customary spoons and cups. This converts volume, not weight.'});
t('time-until','Everyday','Dates & planning','Time until a date','2030-01-01T09:00',s=>{const val=s.trim();const m=/^(\d{4}-\d\d-\d\d)(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:Z|[+-]\d\d:\d\d)?)?$/.exec(val);
 if(!m)throw Error('Use YYYY-MM-DD or an ISO date and time.');const day=new Date(m[1]+'T00:00:00Z');if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==m[1])throw Error('Enter a valid calendar date.');const then=new Date(val.length===10?val+'T00:00':val);if(!Number.isFinite(+then))throw Error('Enter a valid date and time.');
 const diff=Math.floor((then.getTime()-Date.now())/1000),d=Math.abs(diff);return (diff<0?'Elapsed: ':'Remaining: ')+Math.floor(d/86400)+' days, '+Math.floor(d/3600)%24+' hours, '+Math.floor(d/60)%60+' minutes.';},{aliases:'countdown birthday event deadline',hint:'Date-only and time without an offset are interpreted in your device’s time zone. This is a one-time calculation, not an alarm.'});
const basename=raw=>raw.replace(/[^\w. -]+/gu,'_').replace(/^\.+|\.+$/g,'').trim().slice(0,88)||'file';
const unique=(map,n)=>{let k=basename(n),i=2;while(Object.hasOwn(map,k))k=i+++'-'+basename(n);return k};
t('zip','Files','Archives','Create ZIP from files','',async fs=>{
 if(!fs.length||fs.length>30||fs.reduce((a,b)=>a+b.size,0)>45_000_000)throw Error('Choose up to 30 files, 45 MB total.');
 const entries=Object.create(null);
 for(const f of fs)entries[unique(entries,f.name)]=new Uint8Array(await f.arrayBuffer());
 const data=zipSync(entries,{level:1});return {blob:new Blob([data],{type:'application/zip'}),name:'makekit-files.zip',message:fs.length+' file(s) ready in one ZIP.'};
},{file:true,multiple:true,minFiles:1,accept:'',aliases:'compress bundle archive',provider:'fflate'});
t('json-diff','Data & code','Comparison','Compare JSON values','{"one":1,"two":2}',(a,b)=>{
 const spaces=(s)=>JSON.stringify(JSON.parse(cap(s,22000)),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v,2);
 const x=spaces(a),y=spaces(b);
 return x===y?'Same JSON values; object key order ignored.':patch(edits(x,y));
},{paired:true,example2:'{"two":3,"one":1}',aliases:'semantic json diff compare',hint:'Object key order is ignored. Array order and changes to values are preserved.'});
t('unit-price','Everyday','Money & shopping','Compare price per unit','99 500 163 1000',s=>{
 const [a,aq,b,bq]=n(s,4);if(a<0||b<0||aq<=0||bq<=0)throw Error('Prices must be nonnegative, and quantities must be positive.');
 const x=a/aq,y=b/bq;if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Result is out of range.');
 const diff=Math.abs(x-y),ties=diff<=Number.EPSILON*Math.max(x,y,1)*4;
 return 'A: '+display(x)+' per unit\nB: '+display(y)+' per unit\n'+(ties?'Same unit price.':(x<y?'A':'B')+' costs '+display(100*diff/Math.max(x,y))+'% less per unit.');
},{hint:'Price A, quantity A, price B, quantity B. Use the same unit and currency for both.'});
t('batch-image-resize','Images','Edit image','Batch resize photos','1200',async(fs,s)=>{
 const [max]=n(s,1);if(!Number.isInteger(max)||max<64||max>2400)throw Error('Enter a maximum side from 64 to 2,400 pixels.');
 if(!fs.length||fs.length>10||fs.reduce((a,b)=>a+b.size,0)>45_000_000)throw Error('Choose up to 10 photos, 45 MB in total.');
 const entries=Object.create(null);for(const f of fs){const img=await photo(f),scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
 const b=await paint(img,Math.max(1,Math.round(img.naturalWidth*scale)),Math.max(1,Math.round(img.naturalHeight*scale)),'image/jpeg',.88);
 entries[unique(entries,f.name.replace(/\.[^.]+$/,'')+'.jpg')]=new Uint8Array(await b.arrayBuffer());}
 return {blob:new Blob([zipSync(entries,{level:0})],{type:'application/zip'}),name:'makekit-resized-photos.zip',message:fs.length+' resized JPEG(s) ready. Transparent areas become white.'};
},{file:true,multiple:true,minFiles:1,param:'Maximum side in pixels',accept:'.jpeg,.jpg,.png,.webp,.avif,.gif,.bmp,.heic,.heif',hint:'Keeps the aspect ratio and never upscales.'});
t('strip-photo-metadata','Images','Privacy','Remove photo metadata','',async fs=>{
 const i=await photo(fs[0]), blob=await paint(i,i.naturalWidth,i.naturalHeight,'image/png');
 return {blob,name:'makekit-clean-photo.png',message:'New PNG created without copying the source’s EXIF or GPS metadata.'};
},{file:true,accept:'.jpeg,.jpg,.png,.webp,.avif,.gif,.bmp,.heic,.heif',aliases:'privacy remove exif gps metadata',hint:'Creates a new PNG from pixels. It does not preserve animation or remove information visible in the photo.'});
if(extraTools.length!==16)throw Error('Unexpected number of launch tools.');
