import {zipSync,strToU8} from 'fflate';
const limit=32*1024*1024, fail=(v,msg='Malformed or incomplete FLAC metadata.')=>{if(!v)throw Error(msg);};
const ascii=b=>String.fromCharCode(...b);
const classes=['other','file icon','other file icon','front cover','back cover','liner notes'];
function reader(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let cursor=0;
  const take=n=>{fail(n<=bytes.length-cursor);let b=bytes.subarray(cursor,cursor+n);cursor+=n;return b;};
  const at=(n,read)=>{const p=cursor;take(n);return read(p);};
  return {take,u8:()=>take(1)[0],u24:()=>take(3).reduce((x,b)=>256*x+b,0),u32:()=>at(4,p=>view.getUint32(p)),u64:()=>at(8,p=>view.getBigUint64(p)),rest:()=>bytes.length-cursor};
}
function cueSheet(bytes){
  const r=reader(bytes);
  const catalog=ascii(r.take(128)).replace(/\x00+$/,'');
  const leadInSamples=r.u64().toString(), cd=!!(r.u8()&128);
  r.take(258);
  const count=r.u8(),tracks=[],seen=new Set();
  fail(count>=1&&(!cd||count<=100));
  for(let i=0;i<count;i++){
    const offset=r.u64(),number=r.u8(),isrc=ascii(r.take(12)).replace(/\x00+$/,'');
    const flags=r.u8(),leadOut=i===count-1;
    r.take(13);
    const indexes=r.u8(), indexPoints=[];
    fail(!seen.has(number)&&(leadOut?number===(cd?170:255):number>0&&number<255&&(!cd||number<=99)));
    seen.add(number);
    fail(leadOut?indexes===0:indexes>0&&(!cd||indexes<=100));
    for(let j=0;j<indexes;j++){
      const delta=r.u64(), point=r.u8();
      r.take(3);
      fail(j?point===indexPoints[j-1].index+1:point===0||point===1);
      indexPoints.push({index:point,relativeSamples:delta.toString(),absoluteSamples:(offset+delta).toString()});
    }
    tracks.push({number,leadOut,offsetSamples:offset.toString(),isrc:isrc||null,audio:!(flags&128),preEmphasis:!!(flags&64),indexPoints});
  }
  fail(!r.rest());
  return {catalogNumber:catalog||null,cdAudio:cd,leadInSamples,tracks};
}
const head=(data,v)=>v.every((x,i)=>data[i]===x);
function picture(bytes){
  const r=reader(bytes),type=r.u32(),mimeLen=r.u32();fail(mimeLen<=256,'Embedded picture media type is too long.');
  const mime=ascii(r.take(mimeLen)),descLen=r.u32();fail(descLen<=32768,'Embedded picture description is too long.');
  const description=new TextDecoder().decode(r.take(descLen));
  const width=r.u32(),height=r.u32(),depth=r.u32(),colors=r.u32(),size=r.u32();
  const image=r.take(size);fail(!r.rest());
  let extension=null;
  if(mime==='image/png'&&head(image,[137,80,78,71,13,10,26,10]))extension='png';
  if(mime==='image/jpeg'&&head(image,[255,216,255]))extension='jpg';
  if((mime==='image/gif')&&image.length>=6&&/^GIF8[79]a$/.test(ascii(image.subarray(0,6))))extension='gif';
  if(mime==='image/webp'&&image.length>=12&&ascii(image.subarray(0,4))==='RIFF'&&ascii(image.subarray(8,12))==='WEBP')extension='webp';
  return {info:{type,role:classes[type]??'other picture type',declaredMediaType:mime,width,height,depth,paletteColors:colors,description,
    bytes:size,disposition:extension?'exported unchanged':mime==='-->'?'linked picture ignored':'unrecognized or mismatched image not exported'}, image,extension};
}
export function inspectFlac(bytes){
  fail(bytes instanceof Uint8Array&&bytes.length<=limit,'FLAC metadata limit is 32 MiB.');
  const r=reader(bytes);
  fail(r.rest()>=4&&ascii(r.take(4))==='fLaC','Choose a native FLAC file; Ogg FLAC and ID3-prefixed FLAC are not supported.');
  const pictures=[],files=Object.create(null);
  let stream=null,cuesheet=null,last=false,blocks=0;
  while(!last){
    fail(++blocks<=4096,'Too many FLAC metadata blocks.');
    fail(r.rest()>=4,'The metadata is incomplete or exceeds the 32 MiB read limit.');
    const h=r.u8(),kind=h&127,len=r.u24();last=!!(h&128);
    fail(len<=r.rest(),'The metadata is truncated or exceeds the 32 MiB read limit.');
    const body=r.take(len);
    fail(blocks!==1||kind===0);fail(kind!==127);
    if(kind===0){
      fail(!stream&&len===34);
      const rd=reader(body);rd.take(10);
      const packed=rd.u64(), sampleRate=Number(packed>>44n);
      fail(sampleRate>0&&sampleRate<=1048575);
      const samples=Number(packed&0xfffffffffn);
      stream={sampleRate,channels:Number(packed>>41n&7n)+1,bitsPerSample:Number(packed>>36n&31n)+1,totalSamples:samples||null,durationSeconds:samples?samples/sampleRate:null};
    }else if(kind===5){
      fail(!cuesheet);cuesheet=cueSheet(body);
    }else if(kind===6){
      fail(pictures.length<128,'Choose a file with at most 128 embedded picture blocks.');
      const {info,image,extension}=picture(body);
      if(extension){
        info.fileName='picture-'+String(pictures.length+1).padStart(3,'0')+'.'+extension;
        files[info.fileName]=image;
      }
      pictures.push(info);
    }
  }
  return {report:{stream,cuesheet,pictures,
    note:'Metadata inspection only. Audio frames, MD5 and picture contents are not decoded or validated. Picture file types are checked by signature. Linked pictures are never opened.'}, files};
}
export const urgentFlac3Tools=[
  {id:'flac-master-inspector',name:'Inspect FLAC tracks and extract cover art',group:'Audio studio',sub:'Metadata',
   file:true,accept:'.flac,audio/flac',aliases:'FLAC master metadata artwork album cover embedded image cue sheet cuesheet sample offsets tracks',
   hint:'Inspect native FLAC metadata locally. Download JSON and original embedded PNG, JPEG, GIF or WebP artwork in one ZIP. Linked images are never opened; no audio is decoded.',
   async run(input){
     fail(input?.length===1&&input[0].size>=8,'Choose one native FLAC file.');
     const {report,files}=inspectFlac(new Uint8Array(await input[0].slice(0,limit).arrayBuffer()));
     const count=Object.keys(files).length;
     files['flac-metadata.json']=strToU8(JSON.stringify(report,null,2)+'\n');
     return {blob:new Blob([zipSync(files,{level:0})],{type:'application/zip'}),name:'flac-inspection.zip',
       message:(report.cuesheet?report.cuesheet.tracks.filter(t=>!t.leadOut).length+' cue tracks':'No cuesheet')+' · '+count+' embedded art '+(count===1?'file':'files')+'. Save ZIP for details.'};
   }}
];
