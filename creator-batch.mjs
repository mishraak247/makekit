import {subtitleCreatorTools} from './subtitle-creator.mjs';
import {creatorInspectTools} from './creator-inspect.mjs';
import {zipSync,strToU8} from 'fflate';
export const creatorBatchTools=[];
const I='image/png,image/jpeg,image/webp,image/bmp,.png,.jpg,.jpeg,.webp,.bmp';
const check=(yes,msg)=>{if(!yes)throw Error(msg)};
const j=o=>JSON.stringify(o,null,2);
function settings(s){let o;try{o=JSON.parse(s)}catch{}check(o&&typeof o==='object'&&!Array.isArray(o),'Enter settings as shown in the JSON example.');return o;}
const num=(n,l,h,label)=>{check(typeof n==='number'&&Number.isFinite(n)&&n>=l&&n<=h,label+' must be from '+l+' to '+h+'.');return n};
const int=(n,l,h,label)=>{num(n,l,h,label);check(Number.isInteger(n),label+' must be a whole number.');return n};
const out=(blob,name,message,preview=false)=>({blob,name,message,preview});
const bytes=(list,limit)=>check(list.every(f=>f?.size>0)&&list.reduce((n,f)=>n+f.size,0)<=limit,'Choose nonempty files totaling up to '+limit/1e6+' MB.');
const formatTime=(ms)=>{
 const whole=Math.floor(ms/1000),h=Math.floor(whole/3600),m=Math.floor((whole%3600)/60),s=whole%60;
 return [h,m,s].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms%1000).padStart(3,'0');
};
const shortTime=ms=>formatTime(ms).replace(/^00:/,'').split('.')[0];
function chapterTime(t){
 if(Number.isSafeInteger(t)&&t>=0)return t*1000;
 check(typeof t==='string','Use whole seconds or hh:mm:ss / mm:ss timestamps.');
 const m=/^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/.exec(t.trim());
 check(m,'Use whole seconds or hh:mm:ss / mm:ss timestamps.');
 return (+m[1]||0)*3600000+ +m[2]*60000+ +m[3]*1000;
}
export function chapterFiles(o){
 const duration=chapterTime(o.duration),a=o.chapters;
 check(duration>=30_000&&duration<=86_400_000,'Use a video duration from 30 seconds to 24 hours.');
 check(Array.isArray(a)&&a.length>=3&&a.length<=200,'Enter from 3 to 200 chapters.');
 const rows=a.map((x,i)=>{
  check(x&&typeof x.title==='string','Enter a title for chapter '+(i+1)+'.');
  const title=x.title.trim();
  check(title.length>0&&title.length<=120&&!/[\x00-\x1f\x7f<>]/.test(title)&&!title.includes('-->'),'Use a single text title up to 120 characters for each chapter.');
  return {start:chapterTime(x.start),title};
 });
 check(rows[0].start===0,'The first chapter must start at 00:00.');
 for(const [i,x] of rows.entries())check((rows[i+1]?.start??duration)-x.start>=10_000,'Chapter '+(i+1)+' must be at least 10 seconds long. Enter chapters in order and include the full video duration.');
 const txt=rows.map(r=>shortTime(r.start)+' '+r.title).join('\n')+'\n';
 const vtt='WEBVTT\n\n'+rows.map((r,i)=>formatTime(r.start)+' --> '+formatTime(rows[i+1]?.start??duration)+'\n'+r.title.replaceAll('&','&amp;')).join('\n\n')+'\n';
 return {txt,vtt,count:rows.length};
}
creatorBatchTools.push({id:'creator-upload-chapters',name:'Build video chapters for YouTube and WebVTT',group:'Video studio',sub:'Publishing',labelA:'Video duration and chapters',example:j({duration:'03:30',chapters:[{start:'00:00',title:'Welcome'},{start:'00:35',title:'What you need'},{start:'01:20',title:'Walkthrough'}]}),aliases:'youtube video timeline chapter markers webvtt publishing',hint:'Validates a zero start and chapter lengths, then downloads plain description text and a WebVTT chapters track together.',
 run(s){const r=chapterFiles(settings(s));return out(new Blob([zipSync({'youtube-chapters.txt':strToU8(r.txt),'chapters.vtt':strToU8(r.vtt)},{level:0})],{type:'application/zip'}),'video-chapters.zip',r.count+' chapters validated and exported as YouTube text and WebVTT.');}});

function wait(target,event,ms=9000,activate){
 return new Promise((ok,no)=>{
  let timer;
  function clear(){clearTimeout(timer);target.removeEventListener(event,success);target.removeEventListener('error',bad);}
  function success(){clear();ok();}
  function bad(){clear();no(Error('This browser could not decode the file or reach that timestamp.'));}
  target.addEventListener(event,success);target.addEventListener('error',bad);
  timer=setTimeout(bad,ms);
  if(activate)try{activate();}catch(e){clear();no(e);}
 });
}
const cn=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});check(g,'Canvas is unavailable.');return {c,g,w,h}};
const png=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG export failed.')),'image/png'));
async function picture(file,fn){
 check(file.size<=18_000_000,'Choose raster images under 18 MB each.');
 check(/\.(jpe?g|png|bmp|webp)$/i.test(file.name)||/^image\/(jpeg|png|bmp|webp)$/.test(file.type),'Choose JPEG, PNG, WebP or BMP.');
 const image=new Image(),url=URL.createObjectURL(file);
 try{
  await wait(image,'load',8500,()=>{image.src=url});
  const w=image.naturalWidth,h=image.naturalHeight;
  check(w>0&&h>0&&w*h<=25_000_000,'Use an image no larger than 25 megapixels.');
  return await fn(image,w,h);
 }finally{image.src='';URL.revokeObjectURL(url);}
}
export function printSizing(w,h,{width,height,unit='in',targetPpi=300}){
 check(unit==='in'||unit==='cm','Use in or cm for the unit.');
 const u=unit==='cm'?2.54:1;
 num(width,.1,1000,'Print width');num(height,.1,1000,'Print height');int(targetPpi,50,1200,'Target PPI');
 const cover=Math.min(w*u/width,h*u/height),contain=Math.max(w*u/width,h*u/height);
 const ratio=(w/h)/(width/height),pct=+(100*(1-Math.min(ratio,1/ratio))).toFixed(1);
 return {source:{width:w,height:h},targetPpi,cropToFillPpi:+cover.toFixed(1),fitWithBordersPpi:+contain.toFixed(1),estimatedCropOrBorderPercent:pct,
 maximumUncroppedSizeAtTarget:{width:+(w*u/targetPpi).toFixed(2),height:+(h*u/targetPpi).toFixed(2),unit},
 cropToFillMeetsTarget:cover>=targetPpi,fitWithBordersMeetsTarget:contain>=targetPpi};
}
creatorBatchTools.push({id:'creator-check-photo-print',name:'Check print quality and maximum print size for a photo',group:'Images',sub:'Photo preparation',file:true,accept:I,
 param:'Print width, height, unit and target PPI (JSON)',example:j({width:8,height:10,unit:'in',targetPpi:300}),aliases:'photo resolution pixels per inch ppi dpi poster print crop border',
 hint:'Compares crop-to-fill and fit-with-borders and gives the largest uncropped print at the selected pixel density.',
 run(fs,s){check(fs?.length===1,'Choose one image.');bytes(fs,18_000_000);const o=settings(s);return picture(fs[0],(_,w,h)=>j(printSizing(w,h,o)));}});
export function imageFingerprint(d,w=9,h=8){
 const lum=(x,y)=>{const i=(w*y+x)*4;return .2126*d[i]+.7152*d[i+1]+.0722*d[i+2];};
 const bits=[];
 for(let y=0;y<h;y++)for(let x=0;x<w-1;x++)bits.push(lum(x,y)>lum(x+1,y));
 return bits;
}
creatorBatchTools.push({id:'creator-similar-photos',name:'Find visually similar photos in a batch',group:'Images',sub:'Organize photos',file:true,multiple:true,minFiles:2,accept:I,
 param:'Maximum difference from 0 to 12 (JSON)',example:j({difference:6}),aliases:'duplicate photo similarity image fingerprint redundant pictures',
 hint:'Flags possible duplicates after resizing or re-encoding. Does not delete files. Smooth, plain images can produce false matches; rotations and crops can be missed.',
 async run(fs,s){
  check(fs?.length>=2&&fs.length<=30,'Choose 2–30 images.');bytes(fs,90_000_000);
  const threshold=int(settings(s).difference??6,0,12,'Maximum difference'),{g}=cn(9,8),fingerprints=[],couldNotRead=[];
  for(const [i,f] of fs.entries()){
   try{await picture(f,(img,w,h)=>{
    g.fillStyle='#fff';g.fillRect(0,0,9,8);g.drawImage(img,0,0,9,8);
    const data=g.getImageData(0,0,9,8).data,avg=[0,1,2].map(c=>{let v=0;for(let n=c;n<data.length;n+=4)v+=data[n];return v/72;});
    fingerprints.push({file:f.name,number:i+1,shape:w/h,hash:imageFingerprint(data),avg});
   });}catch{couldNotRead.push({file:f.name,number:i+1});}
  }
  check(fingerprints.length>=2,'At least two pictures must decode in this browser.');
  const possibleMatches=[];
  for(let a=0;a<fingerprints.length;a++)for(let b=a+1;b<fingerprints.length;b++){
   const x=fingerprints[a],y=fingerprints[b];
   const distance=x.hash.reduce((n,k,i)=>n+Number(k!==y.hash[i]),0);
   const colorDistance=Math.hypot(...x.avg.map((v,i)=>v-y.avg[i]));
   if(distance<=threshold&&colorDistance<=44&&Math.abs(Math.log(x.shape/y.shape))<=.11)possibleMatches.push({first:x.file,firstNumber:x.number,second:y.file,secondNumber:y.number,fingerprintDistance:distance});
  }
  return j({compared:fingerprints.length,possibleMatches:possibleMatches.sort((x,y)=>x.fingerprintDistance-y.fingerprintDistance),couldNotRead,note:'Review matches visually; this is not proof they are the same image.'});
 }});

creatorBatchTools.push(...creatorInspectTools);

creatorBatchTools.push(...subtitleCreatorTools);
