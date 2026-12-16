import {deflateSync} from 'node:zlib';
import {pngCrc} from './urgent-creator2.mjs';
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function u32(...v){const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32BE(x,i*4));return b;}
function chunk(type,payload=Buffer.alloc(0)){const part=Buffer.concat([Buffer.from(type),payload]);return Buffer.concat([u32(payload.length),part,u32(pngCrc(part))]);}
const header=chunk('IHDR',Buffer.concat([u32(2,1),Buffer.from([8,6,0,0,0])]));
const full=deflateSync(Buffer.from([0,255,0,0,255,255,0,0,255]));
const dot=deflateSync(Buffer.from([0,0,255,0,255]));
const footer=chunk('IEND');
function control(seq,w,x,num,den,dispose=0,blend=0){const tail=Buffer.alloc(6);tail.writeUInt16BE(num);tail.writeUInt16BE(den,2);tail[4]=dispose;tail[5]=blend;return chunk('fcTL',Buffer.concat([u32(seq,w,1,x,0),tail]));}
export function makeApng({fallback=false,badSeq=false,playCount=0}={}){
  return Buffer.concat([signature,header,chunk('acTL',u32(fallback?1:2,playCount)),
    ...(fallback?[]:[control(0,2,0,1,10)]),chunk('IDAT',full),
    control(fallback?0:1,1,1,25,0,1,1),chunk('fdAT',Buffer.concat([u32(badSeq?9:fallback?1:2),dot])),footer]);
}
export const makePng=()=>Buffer.concat([signature,header,chunk('IDAT',full),footer]);
export const browserCases=[
  {name:'Inspect animated PNG timing',id:'apng-timing-inspector',file:{name:'animation.png',mimeType:'image/png',buffer:makeApng()},
   outputIncludes:'2 animation frames · 350 ms per play',download:{name:'apng-timing-report.json',includes:['"encodedDelayMs": 350','"blend": "over"']}},
  {name:'Calculate transparent layer contrast',id:'contrast-alpha-composite',input:'{"text":"#00000080","background":"#FFFFFF"}',
   includes:['"renderedText": "#7F7F7F"','"normalTextAA": false','"largeTextAA": true']}
];
