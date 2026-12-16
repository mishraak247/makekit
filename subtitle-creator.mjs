// Local SRT/WebVTT editing. Cue bodies are never rendered, evaluated, or fetched.
const MAX_BYTES=2_000_000, MAX_CUES=6000, MAX_LINES=100_000, MAX_LABELS=20_000;
const fail=(ok,message)=>{if(!ok)throw Error(message)};
const HEADER=/^WEBVTT(?:[ \t].*)?$/;
const WTIME='(?:\\d{2,3}:)?[0-5]\\d:[0-5]\\d\\.\\d{3}';
const STIME='\\d{2,3}:[0-5]\\d:[0-5]\\d,\\d{3}';
const timing=(f)=>new RegExp('^([ \\t]*)('+ (f==='vtt'?WTIME:STIME)+')([ \\t]+-->[ \\t]+)('+ (f==='vtt'?WTIME:STIME)+')([ \\t].*)?$');
const empty=s=>/^[ \t]*$/.test(s);
function readStamp(s) {
  const t=s.replace(',','.').split(':'), val=t.pop().split('.'), m=Number(t.pop()), h=Number(t.pop()??0);
  return (h*3600+m*60+Number(val[0]))*1000+Number(val[1]);
}
function stampFromMS(ms,template) {
  const h=Math.floor(ms/3_600_000), m=Math.floor(ms/60_000)%60, s=Math.floor(ms/1000)%60, v=ms%1000;
  fail(h<1000,'A snapped timestamp cannot be represented with up to three hour digits.');
  const [prefix]=template.split(template.includes(',')?',':'.');
  const n=prefix.split(':');
  const pad=(x,k=2)=>String(x).padStart(k,'0');
  return ((h||n.length===3)?pad(h,n.length===3?n[0].length:2)+':':'')+pad(m)+':'+pad(s)+(template.includes(',')?',':'.')+pad(v,3);
}
export function parseSubtitle(text) {
  fail(typeof text==='string'&&text.length>0&&text.length<=MAX_BYTES,'Choose a nonempty subtitle file up to 2 MB.');
  fail(!text.includes('\0'),'Use UTF-8 SRT or WebVTT, without NUL bytes.');
  // Keep original newline and BOM bytes in output; split captures are interleaved with lines.
  const pieces=text.split(/(\r\n|\r|\n)/), n=Math.ceil(pieces.length/2);
  fail(n<=MAX_LINES,'This subtitle file has too many lines.');
  const line=i=>pieces[i*2]??'';
  const top=line(0).replace(/^\uFEFF/,'');
  const format=HEADER.test(top)?'vtt':'srt', re=timing(format);
  const cues=[];
  let p=0;
  if(format==='vtt') {
    p++;
    while(p<n&&!empty(line(p))) {
      fail(!line(p).includes('-->'),'Add a blank line after the WebVTT header.');
      p++;
    }
  }
  while(p<n) {
    if(empty(p===0?top:line(p))) {p++;continue;}
    const first=p;
    while(p<n&&!empty(p===0?top:line(p)))p++;
    const end=p;
    const value=first===0?top:line(first);
    if(format==='vtt'&&(/^NOTE(?:[ \t]|$)/.test(value)||/^(?:STYLE|REGION)[ \t]*$/.test(value)&&!(first+1<end&&re.test(line(first+1))))) continue;
    let at=first, match=re.exec(value);
    if(!match) {
      fail(first+1<end&&(format==='vtt'?!value.includes('-->'):/^[ \t]*\d+[ \t]*$/.test(value)),'Invalid subtitle block near line '+(first+1)+'. Expected cue timestamps.');
      at=first+1; match=re.exec(line(at));
    }
    fail(match,'Invalid subtitle timestamps on line '+(at+1)+'.');
    if(format==='srt')fail(!match[5]||/^\s*$/.test(match[5])||/^\s+X1:\d+\s+X2:\d+\s+Y1:\d+\s+Y2:\d+\s*$/.test(match[5]),'Unsupported SRT timing settings on line '+(at+1)+'.');
    const start=readStamp(match[2]), stop=readStamp(match[4]);
    fail(stop>start,'Cue '+(cues.length+1)+' (line '+(at+1)+') must end after it starts.');
    fail(cues.length<MAX_CUES,'Choose a subtitle file with at most 6,000 cues.');
    cues.push({start,stop,match,index:at,id:at===first?null:value.trim(),body:pieces.slice(at*2+2,end*2).filter((_,i)=>i%2===0).join('\n')});
  }
  fail(cues.length>0,'No SRT or WebVTT cues were found.');
  return {format,pieces,cues};
}

function decodeLabel(s) {
  const map={'amp':'&','lt':'<','gt':'>','nbsp':' ','lrm':'\u200e','rlm':'\u200f'};
  return s.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,k)=>map[k]).trim();
}
const srtSpeaker=/^(?:\[([\p{L}\p{N}][\p{L}\p{M}\p{N} .‘’'&_-]{0,49})\]|([\p{L}\p{N}][\p{L}\p{M}\p{N} .‘’'&_-]{0,39}))[ \t]*:[ \t]+\S/u;
function addRange(ranges,start,stop) {ranges.push([start,stop]);}
function union(ranges) {
  const ordered=ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  let sum=0, end=-1;
  for(const [start,stop] of ordered) {
    if(stop>end)sum+=stop-Math.max(end,start);
    end=Math.max(end,stop);
  }
  return sum;
}
export function speakerRoster(text) {
  const {format,cues}=parseSubtitle(text), map=new Map(), unknown=[];
  let multiple=0,assignments=0;
  for(const c of cues) {
    const labels=new Set();
    if(format==='vtt') {
      for(const m of c.body.matchAll(/<v(?:\.[^<>.\s]+)*[ \t]+([^<>\r\n]{1,100})>/g)) {
        const label=decodeLabel(m[1]);
        if(label)labels.add(label);
      }
    }else{
      for(const s of c.body.split('\n')) {
        const m=srtSpeaker.exec(s.trimStart().replace(/^[-–—][ \t]+/,'')), label=m&&decodeLabel(m[1]??m[2]);
        if(label)labels.add(label);
      }
    }
    assignments+=labels.size; fail(assignments<=MAX_LABELS,'The subtitles contain too many speaker label assignments.');
    if(!labels.size)addRange(unknown,c.start,c.stop);
    if(labels.size>1)multiple++;
    for(const label of labels) {
      if(!map.has(label))map.set(label,[]);
      addRange(map.get(label),c.start,c.stop);
    }
  }
  const speakers=[...map.entries()].map(([label,ranges])=>({label,cues:ranges.length,cueCoveredMs:union(ranges)}))
    .sort((a,b)=>b.cues-a.cues||(a.label<b.label?-1:a.label>b.label?1:0));
  return {format,cueCount:cues.length,speakers,unlabeled:{cues:unknown.length,cueCoveredMs:union(unknown)},multiLabelCues:multiple,
    note:'Counts written voice tags (WebVTT) or potential Name: / [Name]: line prefixes (SRT); SRT matches are heuristic. Coverage is the union of whole cue spans per label, not measured speech. A multi-label cue contributes its interval to each label.'};
}
const RATES={
  '23.976':[24000,1001],'24000/1001':[24000,1001],
  '24':[24,1],'25':[25,1],
  '29.97':[30000,1001],'30000/1001':[30000,1001],
  '30':[30,1],'48':[48,1],'50':[50,1],
  '59.94':[60000,1001],'60000/1001':[60000,1001],
  '60':[60,1],'120':[120,1]
};
function overlapCount(ranges) {
  let maxEnd=-1,count=0;
  const sorted=[...ranges].sort((a,b)=>a.start-b.start||a.stop-b.stop);
  for(const c of sorted) { if(c.start<maxEnd)count++;maxEnd=Math.max(maxEnd,c.stop); }
  return count;
}
export function snapSubtitle(text,rate) {
  const key=String(rate??'').trim();
  fail(Object.hasOwn(RATES,key),'Enter a supported rate: 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, or 120. Also accepts 24000/1001, 30000/1001 and 60000/1001.');
  const [numerator,denominator]=RATES[key];
  const basis=1000*denominator;
  // Bounded timestamps make products and integer half-up operations exact in JS safe integers.
  const nearest=(x,d)=>Math.floor((2*x+d)/(2*d));
  const snap=ms=>nearest(nearest(ms*numerator,basis)*basis,numerator);
  const {format,pieces,cues}=parseSubtitle(text), snapped=[];
  let moved=0,maxShiftMs=0;
  for(const [i,c] of cues.entries()) {
    const start=snap(c.start),stop=snap(c.stop), m=c.match;
    fail(stop>start,'Cue '+(i+1)+' (line '+(c.index+1)+') would collapse to one frame. Use a higher frame rate or extend it first.');
    // Boundaries may not cross timed karaoke spans; their text/timing is left intact.
    if(format==='vtt'&&c.body.includes('<')) for(const inline of c.body.matchAll(new RegExp('<('+WTIME+')>','g'))) {
      const mark=readStamp(inline[1]);
      fail(mark>start&&mark<stop,'Cue '+(i+1)+' (line '+(c.index+1)+') would place an inline WebVTT timestamp outside its snapped boundaries. No file was exported.');
    }
    const shift=Math.max(Math.abs(start-c.start),Math.abs(stop-c.stop));
    if(shift){moved++;maxShiftMs=Math.max(shift,maxShiftMs);}
    const bom=c.index===0&&pieces[0].startsWith('\uFEFF')?'\uFEFF':'';
    pieces[c.index*2]=bom+m[1]+stampFromMS(start,m[2])+m[3]+stampFromMS(stop,m[4])+(m[5]??'');
    snapped.push({start,stop});
  }
  const previous=overlapCount(cues), overlaps=overlapCount(snapped);
  fail(overlaps<=previous,'Snapping would add overlaps; no file was exported.');
  return {format,text:pieces.join(''),cueCount:cues.length,moved,maxShiftMs,overlaps,previous,rate:numerator+'/'+denominator};
}
async function getLocalSubtitle(files) {
  const f=files?.[0];
  fail(files?.length===1&&f.size>0&&f.size<=MAX_BYTES,'Choose one UTF-8 SRT or WebVTT file up to 2 MB.');
  try {return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());}
  catch {throw Error('Use a well-formed UTF-8 SRT or WebVTT file.');}
}
export const subtitleCreatorTools=[
 {id:'caption-speaker-roster',name:'Build a subtitle speaker roster',group:'Subtitles & captions',sub:'Review',
  file:true,accept:'.srt,.vtt,text/vtt,application/x-subrip',
  aliases:'subtitle captions WebVTT SRT voice tags speaker attribution counts airtime roster',
  hint:'Local UTF-8 SRT/WebVTT, up to 2 MB. Counts literal WebVTT voice tags and potential SRT “Name:” labels. Reports cue coverage, not spoken time.',
  async run(files) {
    const r=speakerRoster(await getLocalSubtitle(files));
    return {blob:new Blob([JSON.stringify(r,null,2)+'\n'],{type:'application/json'}),
      name:'subtitle-speakers.json',message:r.speakers.length+' distinct '+(r.speakers.length===1?'label':'labels')+' · '+r.unlabeled.cues+' unlabeled '+(r.unlabeled.cues===1?'cue':'cues')+'. Save the JSON for details.'};
  }},
 {id:'caption-frame-grid-snap',name:'Snap subtitles to video frames',group:'Subtitles & captions',sub:'Timing',
  file:true,accept:'.srt,.vtt,text/vtt,application/x-subrip',param:'Frame rate (such as 25, 29.97, or 30000/1001)',example:'25',
  aliases:'caption timecode align frame grid quantize boundary nearest subtitle SRT WebVTT fps',
  hint:'Local UTF-8 SRT/WebVTT, up to 2 MB. Uses the nearest frame (ties go later), writes timestamps to milliseconds, and preserves cue text, labels and settings. Collapsed cues are rejected.',
  async run(files,rate) {
    const r=snapSubtitle(await getLocalSubtitle(files),rate);
    const suffix=r.overlaps?' '+r.overlaps+' '+(r.overlaps===1?'cue still overlaps':'cues still overlap')+' earlier cues; review the timeline.':' No overlaps.';
    return {blob:new Blob([r.text],{type:r.format==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8'}),
      name:'subtitles-frame-grid.'+r.format,message:r.moved+' of '+r.cueCount+' cues moved (max '+r.maxShiftMs+' ms).'+suffix};
  }}
];
