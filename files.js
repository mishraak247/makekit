'use strict';
const F=requireLike();
function requireLike(){return typeof module!=='undefined'?require('./core.js'):{tools,nums}}
const fileTools=[];
const register=(group,name,run,opts={})=>fileTools.push({group,name,id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),run,file:true,...opts});
const image=(name,run,opts)=>register('Images',name,run,opts);
const pdf=(name,run,opts)=>register('PDFs',name,run,opts);
const cap=(a,b)=>{if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<1||a>8192||b>8192||a*b>16_000_000)throw Error('Use whole dimensions up to 8192 px and no more than 16 megapixels.')};
const pos=(s,n)=>F.nums(s,n,n);
async function transform(files,opt={}){
  const x=files[0]; if(!x||x.size>25_000_000)throw Error('Choose a raster image under 25 MB.');
  if(x.type&&!['image/png','image/jpeg','image/webp','image/avif','image/gif','image/bmp'].includes(x.type))throw Error('Choose PNG, JPEG, WebP, AVIF, GIF or BMP.');
  const url=URL.createObjectURL(x),img=new Image();
  try{
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('This image could not be decoded.'));img.src=url});
    const iw=img.naturalWidth,ih=img.naturalHeight;cap(iw,ih);
    const [w,h]=opt.size?opt.size(iw,ih):opt.rotate?[ih,iw]:[iw,ih];cap(w,h);
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');if(!g)throw Error('Canvas unavailable.');
    const mime=opt.mime||'image/png';
    if(mime==='image/jpeg'){g.fillStyle='#fff';g.fillRect(0,0,w,h);}
    if(opt.gray)g.filter='grayscale(1)';
    if(opt.rotate){g.translate(w/2,h/2);g.rotate(Math.PI/2);g.drawImage(img,-iw/2,-ih/2)}
    else if(opt.flip){g.translate(w,0);g.scale(-1,1);g.drawImage(img,0,0)}
    else if(opt.crop){const [left,top]=opt.crop;if(left<0||top<0||left+w>iw||top+h>ih)throw Error('Crop must fit inside the source image.');g.drawImage(img,left,top,w,h,0,0,w,h)}
    else g.drawImage(img,0,0,w,h);
    const blob=await new Promise((ok,no)=>c.toBlob(v=>v?ok(v):no(Error('Image export failed.')),mime,opt.quality));
    if(blob.type!==mime)throw Error('This browser does not support '+mime+' export.');
    return {blob,name:'makekit-'+(opt.tag||'image')+'.'+mime.slice(6).replace('jpeg','jpg'),message:w+' × '+h+' px · '+blob.size.toLocaleString()+' bytes'};
  }finally{URL.revokeObjectURL(url)}
}
const quality=s=>{const [q]=pos(s,1);if(q<1||q>100)throw Error('Quality must be 1–100.');return q/100};
image('Convert image to PNG',f=>transform(f,{tag:'converted'}));
image('Convert or compress JPEG',(f,s)=>transform(f,{mime:'image/jpeg',quality:quality(s),tag:'compressed'}),{param:'Quality (1–100)',example:'82'});
image('Convert or compress WebP',(f,s)=>transform(f,{mime:'image/webp',quality:quality(s),tag:'compressed'}),{param:'Quality (1–100)',example:'82'});
image('Resize image',(f,s)=>{const [w,h]=pos(s,2);return transform(f,{size:()=>[w,h],tag:'resized'})},{param:'Width and height in pixels',example:'1200 800'});
image('Crop image',(f,s)=>{const [x,y,w,h]=pos(s,4);if(![x,y].every(Number.isInteger))throw Error('Crop coordinates must be whole pixels.');return transform(f,{crop:[x,y],size:()=>[w,h],tag:'cropped'})},{param:'Left, top, width and height in pixels',example:'0 0 400 400'});
image('Rotate image 90°',f=>transform(f,{rotate:true,tag:'rotated'}));
image('Mirror image horizontally',f=>transform(f,{flip:true,tag:'mirrored'}));
image('Grayscale image',f=>transform(f,{gray:true,tag:'grayscale'}));

function pageNumbers(s,total){
  if(!s.trim()||!/^[\d,\s-]+$/.test(s))throw Error('Use page numbers or ranges, for example 1,3–5 (type a regular hyphen).');
  const result=[];
  for(const item of s.split(',')){const m=/^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(item);if(!m)throw Error('Invalid page range.');const a=+m[1],b=m[2]?+m[2]:a;if(a<1||a>b||b>total||result.length+b-a+1>1000)throw Error('Page selection is outside the document or too large.');for(let n=a;n<=b;n++)result.push(n-1);}
  return result;
}
async function pdfOperation(api,name,files,opt=''){
  if(!api?.PDFDocument)throw Error('PDF processing library did not load.');
  if(!files.length||files.length>15||files.reduce((n,f)=>n+f.size,0)>35_000_000)throw Error('Choose 1–15 PDFs, up to 35 MB in total.');
  const inputs=[];
  for(const f of files){inputs.push(await api.PDFDocument.load(await f.arrayBuffer(),{updateMetadata:false}));}
  const [first]=inputs,n=first.getPageCount();
  if(!n||inputs.some(x=>x.getPageCount()>1000))throw Error('Choose PDFs with 1–1,000 pages.');
  if(name==='stats')return 'Pages: '+n+'\nFile size: '+files[0].size.toLocaleString()+' bytes';
  let out;
  if(name==='rotate'){
    const [turn]=pos(opt,1);if(![90,180,270,-90].includes(turn))throw Error('Use 90, 180, 270, or -90.');
    out=first;out.getPages().forEach(p=>p.setRotation(api.degrees((p.getRotation().angle+turn+360)%360)));
  }else{
    out=await api.PDFDocument.create();
    if(name==='merge'){for(const input of inputs){(await out.copyPages(input,input.getPageIndices())).forEach(p=>out.addPage(p));}}
    else{
      const order=name==='reverse'?first.getPageIndices().reverse():pageNumbers(opt,n);
      const indices=name==='delete'?first.getPageIndices().filter(i=>!order.includes(i)):order;
      if(!indices.length)throw Error('Keep at least one page.');
      (await out.copyPages(first,indices)).forEach(p=>out.addPage(p));
    }
  }
  const bytes=await out.save();
  return {blob:new Blob([bytes],{type:'application/pdf'}),name:'makekit-'+name+'.pdf',message:out.getPageCount()+' page(s)'};
}
const p=(name,op,options)=>pdf(name,(f,s)=>pdfOperation(globalThis.PDFLib,op,f,s),options);
p('Merge PDFs','merge',{multiple:true,hint:'Files are merged in the order shown after selection.'});
p('Extract or split PDF pages','extract',{param:'Pages or page ranges',example:'1,3-5'});
p('Delete PDF pages','delete',{param:'Pages to remove',example:'2,4-5'});
p('Reverse PDF page order','reverse');
p('Rotate PDF pages','rotate',{param:'Degrees clockwise',example:'90'});
p('Count PDF pages','stats');
if(typeof module!=='undefined')module.exports={fileTools,pageNumbers,pdfOperation};
