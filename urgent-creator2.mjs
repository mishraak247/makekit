const maxBytes=10_000_000;
const fail=(ok,message='Malformed or unsupported PNG/APNG structure.')=>{if(!ok)throw Error(message);};
const sig=[137,80,78,71,13,10,26,10];
const crcTable=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0;});
export function pngCrc(bytes){
  let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);
  return (c^0xffffffff)>>>0;
}

export function inspectApng(bytes){
  fail(bytes instanceof Uint8Array && bytes.length<=maxBytes,'Choose a PNG of at most 10 MB.');
  fail(sig.every((v,i)=>bytes[i]===v),'Choose a PNG or APNG file.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const frames=[];let p=8,width,height,ac=null,sequence=0,defaultBytes=0,sawIdat=false,idatEnded=false,active=null,count=0,ended=false;
  while(p<bytes.length){
    fail(++count<=50000,'The PNG has too many chunks.');
    fail(bytes.length-p>=12);
    const n=view.getUint32(p), a=p+8, end=a+n;
    fail(end+4<=bytes.length);
    const type=String.fromCharCode(...bytes.subarray(p+4,a));
    fail(/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type));
    fail(pngCrc(bytes.subarray(p+4,end))===view.getUint32(end),'PNG checksum failed in '+type+'.');
    p=end+4;
    if(count===1)fail(type==='IHDR');
    if(sawIdat&&type!=='IDAT')idatEnded=true;
    const u=i=>view.getUint32(a+i);
    const w=i=>view.getUint16(a+i);
    if(type==='IHDR'){
      fail(count===1&&n===13);
      width=u(0);height=u(4);fail(width>0&&height>0&&width<=2147483647&&height<=2147483647);
    }else if(type==='acTL'){
      fail(n===8&&!sawIdat&&!ac&&frames.length===0);
      ac={declaredFrames:u(0),playCount:u(4)};
      fail(ac.declaredFrames>=1&&ac.declaredFrames<=1000,'Choose an APNG with 1–1,000 frames.');
    }else if(type==='fcTL'){
      fail(n===26&&ac&&u(0)===sequence++&&(!active||active.dataBytes>0)&&frames.length<ac.declaredFrames);
      const fw=u(4),fh=u(8),x=u(12),y=u(16),num=w(20),den=w(22),dispose=bytes[a+24],blend=bytes[a+25];
      fail(fw>0&&fh>0&&fw+x<=width&&fh+y<=height&&dispose<=2&&blend<=1);
      if(!sawIdat)fail(!frames.length&&fw===width&&fh===height&&!x&&!y);
      active={frame:frames.length+1,width:fw,height:fh,x,y,delayNumerator:num,delayDenominator:den||100,
        encodedDenominator:den,delayMs:1000*num/(den||100),dispose:['none','background','previous'][dispose],
        blend:['source','over'][blend],usesDefaultImage:!sawIdat,dataBytes:0};
      frames.push(active);
    }else if(type==='IDAT'){
      fail(!idatEnded);sawIdat=true;defaultBytes+=n;if(active?.usesDefaultImage)active.dataBytes+=n;
    }else if(type==='fdAT'){
      fail(n>=4&&sawIdat&&ac&&active&&!active.usesDefaultImage&&u(0)===sequence++);
      active.dataBytes+=n-4;
    }else if(type==='IEND'){
      fail(n===0&&p===bytes.length);ended=true;break;
    }
  }
  fail(ended&&defaultBytes>0);
  if(ac)fail(frames.length===ac.declaredFrames&&active?.dataBytes>0);
  const encodedDelayMs=frames.reduce((sum,frame)=>sum+frame.delayMs,0);
  return {animated:!!ac,width,height,frameCount:frames.length,playCount:ac?.playCount??null,
    loop:!ac?'not-animated':ac.playCount===0?'infinite':'finite',defaultImageIsAnimationFrame:frames[0]?.usesDefaultImage??false,
    encodedDelayMs,frames,note:'Chunk framing, APNG metadata and CRC checked; pixel data not decoded. Players may substitute a delay for zero-delay frames.'};
}

const hex=(value,allowed)=>{
  fail(typeof value==='string'&&allowed.test(value),'Use #RRGGBB or #RRGGBBAA (background must be opaque #RRGGBB).');
  const n=value.slice(1);
  return [0,2,4,6].map(i=>i===6&&n.length===6?1:parseInt(n.slice(i,i+2),16)/255);
};
const over=(src,dst)=>src.slice(0,3).map((v,i)=>v*src[3]+dst[i]*(1-src[3]));
const encode=v=>'#'+v.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('').toUpperCase();
const lum=v=>v.map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[0.2126,0.7152,0.0722][i],0);
export function layerContrast(input){
  fail(typeof input==='string'&&input.length<=1000,'Enter a short JSON object.');
  let value;try{value=JSON.parse(input);}catch{throw Error('Enter a JSON object with text, panel and background colors.');}
  fail(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>['text','panel','background'].includes(k)),'Enter text, optional panel, and background colors only.');
  const rgba=/^#[\da-f]{6}(?:[\da-f]{2})?$/i;
  const background=hex(value.background,/^#[\da-f]{6}$/i);
  const panel=over(hex(value.panel??'#00000000',rgba),background);
  const text=over(hex(value.text,rgba),panel);
  const [low,high]=[lum(panel),lum(text)].sort((a,b)=>a-b), ratio=(high+0.05)/(low+0.05);
  return {renderedText:encode(text),renderedBackground:encode(panel),contrastRatio:ratio.toFixed(4)+':1',
    comparison:{normalTextAA:ratio>=4.5,largeTextAA:ratio>=3,normalTextAAA:ratio>=7,largeTextAAA:ratio>=4.5},
    note:'sRGB source-over compositing, uniform solid layers only. Guidelines are compared before rounding; not a page accessibility audit.'};
}

const example=JSON.stringify({text:'#00000080',panel:'#FFFFFF40',background:'#FFFFFF'});
export const urgentCreator2Tools=[
  {id:'apng-timing-inspector',name:'Inspect animated PNG timing',group:'Images',sub:'Animation',file:true,
   accept:'image/png,image/apng,.png,.apng',aliases:'APNG PNG timeline animation frame dispose blend delay loop sequence',
   hint:'Choose a local PNG or APNG up to 10 MB. Download a timing report; image pixels are not decoded.',
   async run(files){
     fail(files?.length===1&&files[0].size<=maxBytes,'Choose one PNG up to 10 MB.');
     const data=inspectApng(new Uint8Array(await files[0].arrayBuffer()));
     return {blob:new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),name:'apng-timing-report.json',
       message:data.animated?data.frameCount+' animation '+(data.frameCount===1?'frame':'frames')+' · '+Number(data.encodedDelayMs.toFixed(3))+' ms per play. Save the JSON for details.':'Static PNG: no animation. Save the JSON for details.'};
   }},
  {id:'contrast-alpha-composite',name:'Calculate transparent layer contrast',group:'Color & CSS',sub:'Accessibility',
   aliases:'alpha contrast compositing foreground background transparent CSS panel WCAG legibility',
   hint:'Paste JSON: text and optional panel may have an alpha channel; background must be opaque. Example: '+example,
   example,run:input=>JSON.stringify(layerContrast(input),null,2)}
];
