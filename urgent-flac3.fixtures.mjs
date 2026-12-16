const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jH2QAAAAASUVORK5CYII=','base64');
export const artwork=png;
function u32(...n){const b=Buffer.alloc(n.length*4);n.forEach((v,i)=>b.writeUInt32BE(v,i*4));return b;}
function b8(n){return Buffer.from([n]);}
function u64(n){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(n));return b;}
function block(type,data,last=false){const b=u32(data.length);b[0]=type|(last?128:0);return Buffer.concat([b,data]);}
function pic(type,mime,data){const name=Buffer.from(mime);return Buffer.concat([u32(type,name.length),name,u32(0,1,1,32,0,data.length),data]);}
const track=(offset,n,pts)=>Buffer.concat([u64(offset),b8(n),Buffer.alloc(26),b8(pts.length),...pts.map(([delta,idx])=>Buffer.concat([u64(delta),b8(idx),Buffer.alloc(3)]))]);
export function flac({noArtwork=false,last255=true,mime='image/png',offset=44100n}={}){
 const stream=Buffer.concat([Buffer.from([0,16,0,16]),Buffer.alloc(6),u64(44100n<<44n|1n<<41n|15n<<36n|176400n),Buffer.alloc(16)]);
 const cue=Buffer.concat([Buffer.alloc(395),b8(2),track(offset,1,[[0,0],[882,1]]),track(offset+44100n,last255?255:170,[])]);
 return Buffer.concat([Buffer.from('fLaC'),block(0,stream),block(5,cue,noArtwork),...(noArtwork?[]:
   [block(6,pic(3,mime,png)),block(6,pic(4,'-->',Buffer.from('https://invalid.example/private-art')),true)])]);
}
export const browserCase={id:'flac-master-inspector',name:'Inspect FLAC tracks and extract cover art',
 file:{name:'synthetic.flac',mimeType:'audio/flac',buffer:flac()},downloadName:'flac-inspection.zip'};
