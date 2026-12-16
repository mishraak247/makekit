const limits={elements:12000,readBytes:8*1024*1024,window:16384,text:16384,depth:12};
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
function reader(file){
 let start=-1,buf,bytes=0,elements=0;
 async function take(at,n){
  need(at>=0&&n>=0&&at+n<=file.size,'Matroska element is truncated.');
  if(start<0||at<start||at+n>start+buf.length){
   const last=Math.min(file.size,at+Math.max(n,limits.window));
   bytes+=last-at;need(bytes<=limits.readBytes,'Metadata read limit reached (8 MiB).');
   start=at;buf=new Uint8Array(await file.slice(at,last).arrayBuffer());
  }
  return buf.subarray(at-start,at-start+n);
 }
 const width=(v,max)=>{
  for(let i=1;i<=max;i++)if(v&(128>>(i-1)))return i;
  throw Error('Invalid EBML variable-length integer.');
 };
 async function element(at,end){
  need(++elements<=limits.elements,'Metadata element limit reached.');
  const head=await take(at,Math.min(end-at,12));
  need(head.length>=2,'Matroska element header is truncated.');
  const iw=width(head[0],4);need(iw<head.length,'Matroska element ID is truncated.');
  const sw=width(head[iw],8);need(iw+sw<=head.length,'Matroska element size is truncated.');
  let id=0;for(let i=0;i<iw;i++)id=id*256+head[i];
  let n=BigInt(head[iw]&(255>>sw));for(let i=iw+1;i<iw+sw;i++)n=n*256n+BigInt(head[i]);
  const from=at+iw+sw;
  const unknown=n===(1n<<BigInt(sw*7))-1n;
  need(unknown||n<=BigInt(end-from),'Matroska element extends past its parent or file.');
  return {id,from,to:unknown?end:from+Number(n),unknown};
 }
 async function* children(from,to){
  while(from<to){const e=await element(from,to);yield e;from=e.to;}
 }
 async function uint(e){
  need(!e.unknown&&e.to-e.from<=8,'Invalid size for a Matroska unsigned integer.');
  let n=0n;for(const b of await take(e.from,e.to-e.from))n=n*256n+BigInt(b);return n;
 }
 async function str(e){
  need(!e.unknown&&e.to-e.from<=limits.text,'Matroska metadata text exceeds the field limit.');
  return new TextDecoder('utf-8').decode(await take(e.from,e.to-e.from)).replace(/\0+$/,'');
 }
 return {children,uint,str,element};
}
const typeNames={1:'video',2:'audio',3:'complex',16:'logo',17:'subtitles',18:'buttons',32:'control',33:'metadata'};
export async function inspectMatroska(file){
 need(file?.size>=12&&Number.isSafeInteger(file.size)&&typeof file.slice==='function','Choose one Matroska .mkv or .mka file.');
 const {children,uint,str,element}=reader(file);
 const ebml=await element(0,file.size);
 need(ebml.id===0x1a45dfa3&&!ebml.unknown,'This file does not start with a supported EBML header.');
 let docType='';for await(const e of children(ebml.from,ebml.to)){
  need(!e.unknown,'Unknown-sized EBML header field.');
  if(e.id===0x4282)docType=await str(e);
 }
 need(docType==='matroska','Only native Matroska files are supported; WebM and other EBML types are not.');
 async function flag(e){
  if(e.from===e.to){const fallback=e.id===0x88;return fallback;}
  const v=await uint(e);need(v===0n||v===1n,'A Matroska flag is not 0 or 1.');return v===1n;
 }
 async function track(e){
  const t={number:null,type:'unspecified',codec:null,name:null,language:'eng',languageTag:null,default:true,forced:false,defaultStored:false,forcedStored:false};
  for await(const p of children(e.from,e.to)){
   need(!p.unknown,'Unknown-sized TrackEntry child.');
   switch(p.id){
    case 0xd7:t.number=String(await uint(p));break;
    case 0x83:{const n=String(await uint(p));t.type=typeNames[n]??'type '+n;break;}
    case 0x86:t.codec=await str(p);break;
    case 0x536e:t.name=await str(p);break;
    case 0x22b59c:t.language=(await str(p))||'eng';break;
    case 0x22b59d:t.languageTag=await str(p);break;
    case 0x88:t.default=await flag(p);t.defaultStored=p.from!==p.to;break;
    case 0x55aa:t.forced=await flag(p);t.forcedStored=p.from!==p.to;break;
   }
  }
  return t;
 }
 async function display(e){
  const d={title:null,languages:[],languageTags:[]};
  for await(const p of children(e.from,e.to)){
   need(!p.unknown,'Unknown-sized ChapterDisplay child.');
   if(p.id===0x85)d.title=await str(p);
   if(p.id===0x437c)d.languages.push(await str(p));
   if(p.id===0x437d)d.languageTags.push(await str(p));
  }
  if(!d.languages.length)d.languages.push('eng');
  return d;
 }
 async function chapter(e,depth){
  need(depth<limits.depth,'Chapter nesting exceeds the supported limit.');
  const c={uid:null,startNs:null,endNs:null,hidden:false,enabled:true,titles:[],children:[]};
  for await(const p of children(e.from,e.to)){
   need(!p.unknown,'Unknown-sized ChapterAtom child.');
   if(p.id===0x73c4)c.uid=String(await uint(p));
   if(p.id===0x91)c.startNs=String(await uint(p));
   if(p.id===0x92)c.endNs=String(await uint(p));
   if(p.id===0x98)c.hidden=await flag(p);
   if(p.id===0x4598)c.enabled=p.from===p.to||await flag(p);
   if(p.id===0x80)c.titles.push(await display(p));
   if(p.id===0xb6)c.children.push(await chapter(p,depth+1));
  }
  return c;
 }
 const result={docType,tracks:[],editions:[],complete:true,warnings:[],note:'Reads the first segment only. No video, audio or subtitles are decoded. Flags show stored values or spec defaults; actual playback depends on the player. Chapter times are exact nanoseconds.'};
 let found=false;
 for await(const e of children(ebml.to,file.size)){
  if(e.id!==0x18538067){need(!e.unknown,'Unknown-sized element before the Segment.');continue;}
  found=true;
  for await(const p of children(e.from,e.to)){
   if(p.unknown){
    need(p.id===0x1f43b675,'Unsupported unknown-sized Segment child.');
    result.complete=false;
    result.warnings.push('Stopped at an unknown-sized media Cluster. Tracks or chapters after it may not be listed.');
    break;
   }
   if(p.id===0x1654ae6b){
    for await(const t of children(p.from,p.to)){
     need(!t.unknown,'Invalid unknown-sized Tracks child.');
     if(t.id===0xae)result.tracks.push(await track(t));
    }
   }
   if(p.id===0x1043a770){
    for await(const ed of children(p.from,p.to)){
     need(!ed.unknown,'Invalid unknown-sized Chapters child.');if(ed.id!==0x45b9)continue;
     const edition={uid:null,ordered:false,default:false,chapters:[]};
     for await(const c of children(ed.from,ed.to)){
      need(!c.unknown,'Invalid unknown-sized EditionEntry child.');
      if(c.id===0x45bc)edition.uid=String(await uint(c));
      if(c.id===0x45dd)edition.ordered=await flag(c);
      if(c.id===0x45db)edition.default=await flag(c);
      if(c.id===0xb6)edition.chapters.push(await chapter(c,0));
     }
     result.editions.push(edition);
    }
   }
  }
  break;
 }
 need(found,'No Matroska Segment was found.');
 return result;
}
export const media4Tools=[{
 id:'matroska-track-chapter-inspector',name:'Inspect Matroska tracks and chapters',group:'Video studio',sub:'Container metadata',
 aliases:'mkv mka matroska ebml track chapters metadata subtitles forced default edition default audio',
 file:true,accept:'.mkv,.mka,video/x-matroska,audio/x-matroska',
 hint:'Read the first segment of a local .mkv or .mka. Lists track language, codec and default/forced flags and chapter editions. Skips known-sized media; warns when an unknown-sized cluster limits the result. Does not decode playback.',
 async run(files){need(files?.length===1,'Choose exactly one Matroska file.');return JSON.stringify(await inspectMatroska(files[0]),null,2);}
}];
