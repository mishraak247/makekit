const ALIGN = /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max))$/;
const factor = {Min:0,Mid:.5,Max:1};
function inputObject(text, keys) {
  if(typeof text !== 'string' || text.length>4096) throw Error('Paste up to 4,096 characters of JSON.');
  let obj;
  try { obj=JSON.parse(text); } catch { throw Error('Enter a JSON object, or use the example.'); }
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).some(k=>!keys.includes(k))) throw Error('Use these JSON fields only: '+keys.join(', ')+'.');
  return obj;
}
function numericList(a,n) {
  return Array.isArray(a)&&a.length===n&&a.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e9);
}
const dim=x=>x>=1e-6;
const z=x=>Object.is(x,-0)?0:x;
export function svgViewBoxFit(viewBox,viewport,align='xMidYMid',fit='meet') {
  if(!numericList(viewBox,4)||!numericList(viewport,2)||![...viewBox.slice(2),...viewport].every(dim))
    throw Error('Use viewBox [x,y,width,height] and viewport [width,height] with dimensions from 0.000001 through 1,000,000,000.');
  if(typeof align!=='string'||!ALIGN.test(align)||!['meet','slice'].includes(fit)) throw Error('Use none or xMin/xMid/xMax with YMin/YMid/YMax (for example xMidYMid), and meet or slice.');
  const [x,y,width,height]=viewBox,[vw,vh]=viewport;
  let sx=vw/width,sy=vh/height;
  let left=0,top=0;
  if(align!=='none'){
    sx=sy=fit==='meet'?Math.min(sx,sy):Math.max(sx,sy);
    left=(vw-width*sx)*factor[align.slice(1,4)];
    top=(vh-height*sy)*factor[align.slice(5,8)];
  }
  const translateX=z(left-x*sx),translateY=z(top-y*sy);
  return {
    scaleX:sx,scaleY:sy,translateX,translateY,
    cssMatrix:[sx,0,0,sy,translateX,translateY],
    fittedBounds:{left:z(left),top:z(top),right:z(left+width*sx),bottom:z(top+height*sy)},
    viewport:{width:vw,height:vh},
    align,fit:align==='none'?'nonuniform':fit,
    note:'Maps viewBox coordinates into a viewport whose top-left is 0,0. Geometry only; no SVG is parsed or rendered.'
  };
}
const gcd=(a,b)=>{a=a<0n?-a:a;while(b!==0n)[a,b]=[b,a%b];return a};
function rat(n,d){
  const g=gcd(n,d);
  return [n/g,d/g];
}
function rate(value){
  if(typeof value!=='string'||value.length>45) throw Error('Rates must be strings such as "24", "24000/1001", or "23.976".');
  const s=value.trim();
  let n,d;
  if(/^[0-9]{1,9}\/[0-9]{1,9}$/.test(s)) [n,d]=s.split('/').map(BigInt);
  else if(/^[0-9]{1,6}(?:\.[0-9]{1,6})?$/.test(s)){
    const [w,f='']=s.split('.');d=10n**BigInt(f.length);n=BigInt(w+f);
  }else throw Error('Use a positive integer, decimal with up to six places, or a fraction of two positive whole numbers.');
  if(d===0n||n===0n||n*1000n<d||n>1000n*d) throw Error('Rates must be between 0.001 and 1,000 frames per second.');
  return rat(n,d);
}
function present([n,d]){return {exact:n+'/'+d,approx:Number(n)/Number(d)}}
export function frameRateDrift(frames,source,playback) {
  if(typeof frames!=='number'||!Number.isSafeInteger(frames)||frames<0||frames>1e9) throw Error('Frame count must be a whole number from 0 through 1,000,000,000.');
  const [sn,sd]=rate(source),[pn,pd]=rate(playback),f=BigInt(frames);
  const base=rat(f*sd,sn),other=rat(f*pd,pn);
  const delta=rat(f*(pd*sn-sd*pn),pn*sn);
  const factor=rat(pn*sd,pd*sn);
  return {
    frames,sourceFps:present([sn,sd]),playbackFps:present([pn,pd]),sourceSeconds:present(base),
    playbackSeconds:present(other),driftSeconds:present(delta),playbackSpeedRatio:present(factor), 
    direction:delta[0]===0n?'same duration':delta[0]<0n?'shorter playback':'longer playback',
    note:'Drift = playback duration minus source duration for the same frames. Rates are literal: 23.976 is not exactly 24000/1001. Does not resample media or infer presentation timestamps.'
  };
}
const json=x=>JSON.stringify(x,null,2);
export const pmCreatorTools=[
 {id:'svg-viewbox-fit',name:'Calculate SVG viewBox fit and alignment',group:'Images',sub:'SVG geometry',
  labelA:'Geometry settings (JSON)',example:'{"viewBox":[0,0,100,100],"viewport":[300,200],"align":"xMidYMid","fit":"meet"}',
  aliases:'svg viewport translate viewbox origin transform matrix preserveaspectratio contain cover meet slice',
  hint:'Calculate transforms for an SVG viewBox without opening or rendering SVG source. Enter the source coordinates, target dimensions and optional alignment.',
  run(text){const o=inputObject(text,['viewBox','viewport','align','fit']);return json(svgViewBoxFit(o.viewBox,o.viewport,o.align,o.fit));}},
 {id:'video-rational-rate',name:'Calculate frame-rate playback drift',group:'Video studio',sub:'Editing',
  labelA:'Frame count and rates (JSON)',example:'{"frames":24000,"source":"24000/1001","playback":"24"}',
  aliases:'fps duration mismatch ntsc frame rate rational source playback drift timing',
  hint:'Compare two exact frame rates over the same number of frames. Reports source duration, playback duration and signed drift; no video file needed.',
  run(text){const o=inputObject(text,['frames','source','playback']);return json(frameRateDrift(o.frames,o.source,o.playback));}}
];
