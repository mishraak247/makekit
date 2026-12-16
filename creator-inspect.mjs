// GIF metadata-only parsing; no pixel decoder or input-side resource loads.
const MAX_GIF_BYTES = 10_000_000;
const MAX_FRAMES = 1000;
const MAX_SUB_BLOCKS = 200_000;
const MAX_RECORDS = 100_000;
const GIF_LIMIT = 'Choose a nonempty GIF no larger than 10 MB.';
const MALFORMED = 'The GIF is malformed or incomplete.';

const ensure = (condition,message=MALFORMED) => { if (!condition) throw Error(message); };
const ascii = bytes => String.fromCharCode(...bytes);

export function inspectGif(bytes) {
  ensure(bytes instanceof Uint8Array && bytes.byteLength>0 && bytes.byteLength<=MAX_GIF_BYTES,GIF_LIMIT);
  let cursor=0,blocks=0,records=0,pending=null,loop=null,ignoredText=0,complete=false;
  const take = count => {
    ensure(count<=bytes.length-cursor);
    const part=bytes.subarray(cursor,cursor+count);cursor+=count;return part;
  };
  const byte=()=>take(1)[0];
  const little = (data,offset=0)=> data[offset]+(data[offset+1]<<8);
  const subblocks = (visit) => {
    let n=0;
    for (;;) {
      const size=byte();
      if (!size) return n;
      ensure(++blocks <= MAX_SUB_BLOCKS,'This GIF has too many data blocks.');
      const data=take(size);
      if (visit) visit(data,n);
      n++;
    }
  };
  const version=ascii(take(6));
  ensure(version==='GIF87a' || version==='GIF89a','Choose a GIF87a or GIF89a image.');
  const screen=take(7), width=little(screen), height=little(screen,2);
  ensure(width>0&&height>0);
  const colors=packed=>1<<((packed&7)+1);
  const globalColors=(screen[4]&128)?colors(screen[4]):0;
  if (globalColors) take(3*globalColors);
  const warnings=new Set();
  const frames=[];
  let encodedImageDelayMs=0;
  while (cursor<bytes.length) {
    ensure(++records<=MAX_RECORDS,'This GIF has too many records.');
    const kind=byte();
    if (kind===0x3b) { complete=true; break; }
    if (kind===0x21) {
      const label=byte();
      if (label===0xf9) {
        ensure(byte()===4);
        const gce=take(4);
        ensure(byte()===0);
        if (pending) warnings.add('Consecutive graphic-control records: used the last before the rendering block.');
        const method=(gce[0]>>2)&7;
        if(method>3) warnings.add('At least one disposal value is reserved by the GIF specification.');
        pending={delayMs:little(gce,1)*10,disposal:method,userInput:!!(gce[0]&2),transparentIndex:(gce[0]&1)?gce[3]:null};
      } else if (label===0xff) {
        ensure(byte()===11);
        const app=ascii(take(11));
        subblocks((data,i)=>{
          if ((app==='NETSCAPE2.0'||app==='ANIMEXTS1.0')&&i===0&&data.length===3&&data[0]===1) {
            const v=little(data,1);
            if (!loop) loop={application:app,rawRepeatCount:v,mode:v===0?'infinite':'finite'};
            else if (v!==loop.rawRepeatCount) {
              loop={application:null,rawRepeatCount:null,mode:'conflicting'};
              warnings.add('Conflicting loop extensions; no loop count chosen.');
            }
          }
        });
      } else if (label===0x01) {
        ensure(byte()===12);take(12);subblocks();ignoredText++;pending=null;
      } else subblocks();
      continue;
    }
    ensure(kind===0x2c);
    ensure(frames.length<MAX_FRAMES,'Choose a GIF with no more than 1,000 image frames.');
    const d=take(9), left=little(d), top=little(d,2), w=little(d,4), h=little(d,6);
    ensure(w>0&&h>0&&left+w<=width&&top+h<=height);
    const localColors=(d[8]&128)?colors(d[8]):0;
    if(localColors)take(3*localColors);
    const lzw=byte();
    ensure(lzw>=2&&lzw<=8);
    ensure(subblocks()>0);
    if (pending?.transparentIndex!=null&&(localColors||globalColors)&&pending.transparentIndex>=(localColors||globalColors))
      warnings.add('A transparency index is outside the available color table.');
    const timing=pending??{delayMs:null,disposal:null,userInput:false,transparentIndex:null};
    encodedImageDelayMs+=timing.delayMs??0;
    frames.push({frame:frames.length+1,left,top,width:w,height:h,interlaced:!!(d[8]&64),...timing});
    pending=null;
  }
  ensure(complete&&frames.length>0);
  if (cursor<bytes.length) warnings.add('Ignored data after the GIF trailer.');
  if (ignoredText) warnings.add('Plain Text graphics are not counted as image frames or included in the delay sum.');
  if (pending) warnings.add('A final graphic-control record has no following graphic.');
  return {
    version,width,height,frameCount:frames.length,encodedImageDelayMs,
    loop:loop??{application:null,rawRepeatCount:null,mode:'not-declared'},frames,
    warnings:[...warnings],
    note:'Metadata preflight only: image pixels are not decoded or validated. The delay sum excludes missing delays and loops. Players may clamp short delays and interpret user-input waits differently.'
  };
}

const RATE = {
  '29.97':[30,2], '30000/1001':[30,2],
  '59.94':[60,4], '60000/1001':[60,4]
};
const tcError='Enter a zero-based frame index, or HH:MM:SS;FF with a semicolon for drop-frame timecode.';
const dayError='Use a label or frame index inside one 24-hour timecode day (no wrap).';
const pad = n => String(n).padStart(2,'0');

export function convertDropFrame(input,rate) {
  const r=String(rate??'').trim(), v=String(input??'').trim();
  ensure(Object.hasOwn(RATE,r),'Enter 29.97 (30000/1001) or 59.94 (60000/1001).');
  const [fps,drop]=RATE[r];
  const tenMinutes=fps*600-drop*9;
  const shortMinute=fps*60-drop;
  const maxExclusive=144*tenMinutes;
  const match=/^(\d{2}):([0-5]\d):([0-5]\d);(\d{2})$/.exec(v);
  let frame,timecode;
  if (match) {
    const [,hs,ms,ss,fs]=match;
    const h=+hs,m=+ms,s=+ss,f=+fs;
    ensure(h<24,dayError);
    ensure(f<fps,'The frame label must be between 00 and '+pad(fps-1)+'.');
    ensure(m%10===0||s!==0||f>=drop,'That frame label is skipped at the start of this drop-frame minute.');
    const minutes=h*60+m;
    frame=((minutes*60+s)*fps+f)-drop*(minutes-Math.floor(minutes/10));
    timecode=v;
  } else {
    ensure(/^\d{1,7}$/.test(v),tcError);
    frame=Number(v);
    ensure(frame<maxExclusive,dayError);
    const tens=Math.floor(frame/tenMinutes), remainder=frame%tenMinutes;
    const skip=drop*(tens*9+Math.max(0,Math.floor((remainder-drop)/shortMinute)));
    const label=frame+skip;
    const second=Math.floor(label/fps);
    timecode=[pad(Math.floor(second/3600)),pad(Math.floor(second/60)%60),pad(second%60)].join(':')+';'+pad(label%fps);
  }
  return {rate:fps===30?'30000/1001':'60000/1001',frame,timecode,elapsedSeconds:frame*1001/(fps*1000)};
}

export const creatorInspectTools=[
  {id:'gif-timing-inspector',name:'Inspect animated GIF timing',group:'Images',sub:'Animation',file:true,
    accept:'image/gif,.gif',aliases:'GIF animation frame delay disposal loop duration NETSCAPE metadata',
    hint:'Choose one local GIF (up to 10 MB, 1,000 image frames). Downloads a JSON report of encoded delays, disposal and repeat metadata; actual playback can differ.',
    async run(files) {
      ensure(files?.length===1&&files[0].size>0&&files[0].size<=MAX_GIF_BYTES,GIF_LIMIT);
      const report=inspectGif(new Uint8Array(await files[0].arrayBuffer()));
      return {blob:new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}),name:'gif-timing-report.json',
        message:report.frameCount+' image '+(report.frameCount===1?'frame':'frames')+' · '+report.encodedImageDelayMs+' ms encoded delay before repeats. Save the JSON for details.'};
    }
  },
  {id:'video-dropframe-timecode',name:'Convert drop-frame video timecode',group:'Video studio',sub:'Editing',
    paired:true,labelA:'Timecode HH:MM:SS;FF or zero-based frame index',labelB:'Frame rate: 29.97 or 59.94',
    example:'00:10:00;00',example2:'29.97',aliases:'SMPTE drop frame NTSC DF video timing 29.97 59.94 frame index',
    hint:'Converts SMPTE-style drop-frame labels or zero-based frame indices at 29.97 or 59.94 fps. Invalid skipped labels are rejected; footage is not changed.',
    run(input,rate) {
      const r=convertDropFrame(input,rate);
      return 'Timecode: '+r.timecode+'\nFrame index: '+r.frame+'\nFrame rate: '+r.rate+' fps\nElapsed time: '+r.elapsedSeconds.toFixed(6)+' seconds';
    }
  }
];
