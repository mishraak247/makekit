import jsQR from 'jsqr';

const ACCEPT='image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
const MAX_SIDE=8192,MAX_PIXELS=12_000_000;
const fail=message=>{throw new Error(message);};
const safeSize=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=MAX_SIDE&&h<=MAX_SIDE&&w*h<=MAX_PIXELS;
function checkFiles(files,min=1,max=1){
  if(!Array.isArray(files)||files.length<min||files.length>max||files.some(f=>!(f instanceof Blob)||!f.size||f.size>15_000_000)||files.reduce((s,f)=>s+f.size,0)>36_000_000)
    fail(min===max?'Choose one PNG, JPEG or WebP image under 15 MB.':'Choose 2–6 PNG, JPEG or WebP images, up to 36 MB total.');
}
function raster(w,h,{alpha=true}={}){
  if(!safeSize(w,h))fail('Use images up to 8,192 pixels per side and 12 megapixels total.');
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{alpha,willReadFrequently:true});
  if(!ctx)fail('Image processing is unavailable in this browser.');
  return {canvas,ctx};
}
async function withImage(file,task){
  const sig=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const ascii=(start,end)=>String.fromCharCode(...sig.subarray(start,end));
  const isPng=sig[0]===137&&ascii(1,4)==='PNG'&&sig[4]===13&&sig[5]===10&&sig[6]===26&&sig[7]===10;
  const isJpeg=sig[0]===255&&sig[1]===216&&sig[2]===255;
  const isWebp=ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
  if(!(isPng||isJpeg||isWebp))fail('Choose a PNG, JPEG or WebP image. Renaming another format is not enough.');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;
    try{await img.decode()}catch{fail('This image could not be opened. Check that it is a complete, supported image.')}
    if(!safeSize(img.naturalWidth,img.naturalHeight))fail('Use images up to 8,192 pixels per side and 12 megapixels total.');
    return await task(img,img.naturalWidth,img.naturalHeight);
  }finally{URL.revokeObjectURL(url);}
}
const png=c=>new Promise((yes,no)=>c.toBlob(b=>b?yes(b):no(new Error('The browser could not export this PNG.')),'image/png'));
// Copy only PNG pixel/decode chunks. This specifically excludes textual, EXIF,
// XMP and any browser-dependent metadata, not just the original file's metadata.
async function cleanPng(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const view=new DataView(bytes.buffer),chunks=[bytes.subarray(0,8)];
  let foundEnd=false;
  for(let at=8;at<=bytes.length-12;){
    const len=view.getUint32(at);
    if(len>bytes.length-at-12)fail('PNG export could not be checked.');
    const end=at+12+len,type=String.fromCharCode(...bytes.subarray(at+4,at+8));
    if(['IHDR','PLTE','IDAT','IEND','tRNS'].includes(type))chunks.push(bytes.subarray(at,end));
    if(type==='IEND'){foundEnd=true;break;}
    at=end;
  }
  if(!foundEnd)fail('PNG export did not finish.');
  return new Blob(chunks,{type:'image/png'});
}
const output=async(canvas,name,message)=>({blob:await cleanPng(await png(canvas)),name,message,preview:true});
function json(s){
  if(typeof s!=='string'||s.length>16000)fail('Settings must be short JSON.');
  try{return JSON.parse(s)}catch{fail('Check JSON syntax and use the example as a guide.');}
}
function wholen(x,min,max){return Number.isSafeInteger(x)&&x>=min&&x<=max;}
const common={group:'Images',sub:'Screenshots and mobile',file:true,accept:ACCEPT};
export const mobileGapTools=[
  {
    ...common,id:'mobile-qr-reader',name:'Read a QR code from a screenshot',example:'',
    hint:'Select a clear PNG, JPG or WebP with one QR code. This runs locally and outputs plain text. Links never open automatically. Crop around the code if detection fails.',
    async run(files){
      checkFiles(files);
      return withImage(files[0],(image,w,h)=>{
        // Native image orientation is used. Try an economical preview first
        // and a higher resolution only if needed for small payload squares.
        const attempts=[...new Set([Math.min(Math.max(w,h),1200),Math.min(Math.max(w,h),2600)])];
        for(const side of attempts){
          const k=side/Math.max(w,h),sw=Math.max(1,Math.round(w*k)),sh=Math.max(1,Math.round(h*k));
          const {canvas,ctx}=raster(sw,sh,{alpha:false});
          ctx.fillStyle='#fff';ctx.fillRect(0,0,sw,sh);
          ctx.drawImage(image,0,0,sw,sh);
          const pixels=ctx.getImageData(0,0,sw,sh);
          canvas.width=1;canvas.height=1;
          const result=jsQR(pixels.data,sw,sh,{inversionAttempts:'attemptBoth'});
          if(result?.data)return result.data;
        }
        fail('No readable QR code found. Try cropping around one sharp code with its blank border.');
      });
    }
  },{
    ...common,id:'mobile-screenshot-blackout',name:'Black out private details in a screenshot',
    param:'JSON array of rectangles: [[left, top, width, height], …] measured in image pixels',
    hint:'Use whole pixels measured from the top-left corner. Use generous boxes and check the result preview before sharing. Boxes replace the covered pixels with solid black. The new PNG is opaque and contains no source metadata.',
    example:'[[25, 30, 210, 45], [90, 255, 300, 62]]',
    async run(files,settings){
      checkFiles(files);
      const boxes=json(settings);
      if(!Array.isArray(boxes)||boxes.length<1||boxes.length>80)fail('Enter one to 80 rectangles as [[left, top, width, height], …].');
      return withImage(files[0],async(image,w,h)=>{
        for(let k=0;k<boxes.length;k++){
          const box=boxes[k];
          if(!Array.isArray(box)||box.length!==4)fail('Rectangle '+(k+1)+' needs exactly four numbers.');
          const [x,y,bw,bh]=box;
          if(!wholen(x,0,w-1)||!wholen(y,0,h-1)||!wholen(bw,1,w-x)||!wholen(bh,1,h-y))fail('Rectangle '+(k+1)+' must use whole pixels and fit inside this '+w+' × '+h+' image.');
        }
        const {canvas,ctx}=raster(w,h,{alpha:false});
        ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0);
        ctx.fillStyle='#000';for(const box of boxes)ctx.fillRect(...box);
        const res=await output(canvas,'blackout.png','Flattened opaque PNG with '+boxes.length+' blackout rectangle(s). Review the preview before sharing.');
        canvas.width=1;canvas.height=1;
        return res;
      });
    }
  }
];

const MATCH_WIDTH=24;
function overlapStats(a,b,overlap,dh){
  let dd=0,variation=0;
  const stride=MATCH_WIDTH*4,rows=21,start=dh-overlap;
  for(let j=0;j<rows;j++){
    const y=Math.min(overlap-2,Math.floor((j+.54)*(overlap-1)/rows)), ra=(start+y)*stride, rb=y*stride;
    for(let x=0;x<stride;x+=4){
      for(let color=0;color<3;color++){
        const ca=ra+x+color,cb=rb+x+color;
        dd+=Math.abs(a[ca]-b[cb]);
        variation+=Math.abs(a[ca]-a[ca+stride]);
      }
    }
  }
  return {diff:dd/(rows*MATCH_WIDTH*3),variation:variation/(rows*MATCH_WIDTH*3)};
}
function detectOverlap(a,b,min){
  const max=Math.min(a.height,b.height)-12, candidates=[];
  for(let q=min;q<=max;q++){
    const stats=overlapStats(a.signature,b.signature,q,a.height);
    if(stats.variation>=2.2&&stats.diff<=4.2)candidates.push({q,diff:stats.diff});
  }
  candidates.sort((x,y)=>x.diff-y.diff||y.q-x.q);
  const best=candidates[0];
  if(!best||candidates.some(c=>Math.abs(c.q-best.q)>=5&&c.diff<best.diff+2.0))return null;
  return best.q;
}
mobileGapTools.push({
  ...common,id:'mobile-screenshot-stitch',name:'Stitch overlapping scrolling screenshots',
  multiple:true,minFiles:2,example:'{"top":0,"bottom":0,"minOverlap":40,"overlaps":[]}',
  param:'JSON settings: top/bottom bars to trim, minOverlap, overlaps (one number or null per join)',
  hint:'Choose 2–6 equal-width screenshots in top-to-bottom order. Include some repeated content in each overlap. Trim repeated app bars with top/bottom, and supply exact repeated rows in overlaps if automatic matching is unsure. Always check the stitched preview.',
  async run(files,settings){
    checkFiles(files,2,6);
    const cfg=settings?.trim()?json(settings):{};
    if(!cfg||typeof cfg!=='object'||Array.isArray(cfg))fail('Enter the JSON settings object shown in the example.');
    const top=cfg.top??0,bottom=cfg.bottom??0,min=cfg.minOverlap??40,manual=cfg.overlaps??[];
    if(!wholen(top,0,4096)||!wholen(bottom,0,4096)||!wholen(min,24,4000))fail('Trim values must be whole pixels; minOverlap must be between 24 and 4,000.');
    if(!Array.isArray(manual)||(manual.length!==0&&manual.length!==files.length-1)||manual.some(x=>x!==null&&!wholen(x,1,8192)))fail('Use overlaps: [] for automatic detection, or one positive number or null per join.');
    const sets=[];
    for(const f of files)sets.push(await withImage(f,(img,w,h)=>{
      const height=h-top-bottom;
      if(height<min+12)fail('Too little screenshot remains after trimming. Reduce the trim or minimum overlap.');
      if(sets.length&&w!==sets[0].width)fail('Choose screenshots with the same width.');
      const {canvas,ctx}=raster(MATCH_WIDTH,height,{alpha:false});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,MATCH_WIDTH,height);
      ctx.drawImage(img,0,top,w,height,0,0,MATCH_WIDTH,height);
      const signature=ctx.getImageData(0,0,MATCH_WIDTH,height).data;
      canvas.width=1;canvas.height=1;
      return {width:w,height,signature};
    }));
    const overlaps=[0];
    for(let j=1;j<sets.length;j++){
      const [a,b]=[sets[j-1],sets[j]],m=manual[j-1],chosen=m??detectOverlap(a,b,min);
      if(chosen===null)fail('No reliable overlap between screenshots '+j+' and '+(j+1)+'. Verify selection order, trim repeated controls, or set that join’s overlap manually.');
      if(chosen>=Math.min(a.height,b.height))fail('The overlap at join '+j+' must be shorter than both trimmed screenshots.');
      overlaps.push(chosen);
    }
    const width=sets[0].width,height=sets.reduce((s,x,j)=>s+x.height-overlaps[j],0);
    if(!safeSize(width,height))fail('The stitched image is too large. Use fewer screenshots or crop them first (maximum 8,192 pixels per side and 12 megapixels).');
    const {canvas,ctx}=raster(width,height,{alpha:false});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);let y=0;
    for(let j=0;j<files.length;j++){
      const n=sets[j].height-overlaps[j];
      await withImage(files[j],img=>ctx.drawImage(img,0,top+overlaps[j],width,n,0,y,width,n));y+=n;
    }
    const result=await output(canvas,'stitched-screenshots.png',width+' × '+height+' PNG. Overlap rows removed per join: '+overlaps.slice(1).join(', ')+'. Inspect the seams before sharing.');
    canvas.width=1;canvas.height=1;
    return result;
  }
});
