const pdf =()=>globalThis.PDFLib;
const mm = x => x * 72 / 25.4;
const papers = {A3:[mm(297),mm(420)], A4:[mm(210),mm(297)], A5:[mm(148),mm(210)], Letter:[612,792], Legal:[612,1008], Tabloid:[792,1224]};
const assert = (value,message)=>{if(!value)throw new Error(message);};
const cancellable = signal => { if(signal?.aborted) throw new DOMException('Cancelled.','AbortError'); };
function settings(input,keys){
  let s;try{s=input?.trim()?JSON.parse(input):{};}catch{throw new Error('Enter settings as a JSON object, or leave blank for defaults.');}
  assert(s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).every(k=>keys.includes(k)), 'Allowed settings: '+keys.join(', ')+'.');
  return s;
}
function num(v,min,max,label){
  assert(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max,label+' must be between '+min+' and '+max+'.');
  return v;
}
function paper(s){
  const name=s.paper??'A4', orientation=s.orientation??'portrait';
  assert(typeof name==='string'&&Object.hasOwn(papers,name),'Choose A3, A4, A5, Letter, Legal, or Tabloid.');
  assert(['portrait','landscape'].includes(orientation),'Orientation must be portrait or landscape.');
  const [pw,ph]=papers[name];
  return orientation==='portrait'?[pw,ph]:[ph,pw];
}
async function open(files,limit,signal){
  cancellable(signal);
  assert(files?.length===1&&files[0]?.size>0&&files[0].size<=18*1048576,'Choose one non-empty PDF, up to 18 MiB.');
  const upstream=await pdf().PDFDocument.load(await files[0].arrayBuffer());
  const pages=upstream.getPages();
  assert(pages.length>=1&&pages.length<=limit,'This tool accepts '+(limit===1?'exactly one source page.':'up to '+limit+' source pages.'));
  return pages;
}
function pageBox(p){
  const unit=p.node.lookupMaybe(pdf().PDFName.of('UserUnit'),pdf().PDFNumber);
  assert(!unit||unit.asNumber()===1,'Custom PDF page units are not supported.');
  const c=p.getCropBox(), m=p.getMediaBox(), l=Math.max(c.x,m.x), b=Math.max(c.y,m.y), r=Math.min(c.x+c.width,m.x+m.width), t=Math.min(c.y+c.height,m.y+m.height);
  assert([l,b,r,t].every(Number.isFinite)&&r-l>=2&&t-b>=2&&Math.max(r-l,t-b)<=14400,'Invalid or unsupported PDF page dimensions.');
  return {left:l,bottom:b,right:r,top:t};
}
function rotation(p){
  const n=((p.getRotation().angle%360)+360)%360;
  assert([0,90,180,270].includes(n),'Unsupported PDF page rotation.');
  return n;
}
async function embed(out,src,box){
  if(!src.node.Contents())return null;
  return out.embedPage(src,box);
}
function drawFit(page,form,rot,x,y,w,h,allowGrow=true){
  if(!form)return;
  const swap=rot===90||rot===270;
  const dw=swap?form.height:form.width,dh=swap?form.width:form.height;
  const k=Math.min(w/dw,h/dh,allowGrow?Infinity:1);
  const left=x+(w-dw*k)/2,bottom=y+(h-dh*k)/2;
  page.drawPage(form,{x:left+(rot===180||rot===270?dw*k:0),y:bottom+(rot===90||rot===180?dh*k:0),xScale:k,yScale:k,rotate:pdf().degrees((360-rot)%360)});
}
async function save(out,name,message,signal){
  cancellable(signal);
  const bytes=await out.save();
  cancellable(signal);
  assert(bytes.length<=36*1048576,'The resulting PDF is too large to save here.');
  return {blob:new Blob([bytes],{type:'application/pdf'}),name,message};
}
const PAPER_KEYS=['paper','orientation','marginMm'];
const PRINT_NOTE='Makes a print copy of the visible page content. Form fields, comments, links, tags, and other interactive features are not copied.';
const file=true,group='PDFs',sub='Print layouts';
const tool=(id,name,aliases,hint,example,run)=>({id,name,aliases,file,group,sub,hint,example:JSON.stringify(example),param:'Print settings (optional JSON)',run});
export const printLayoutTools=[
 tool('pdf-fit-standard-paper','Fit PDF pages to one paper size','resize PDF a4 letter shrink uniform page dimensions print',PRINT_NOTE,
  {paper:'A4',orientation:'portrait',marginMm:8,allowEnlarge:true},
  async(fs,input,{signal}={})=>{
    const s=settings(input,[...PAPER_KEYS,'allowEnlarge']), [w,h]=paper(s);
    const margin=mm(num(s.marginMm??8,0,55,'Margin in mm')), grow=s.allowEnlarge??true;
    assert(typeof grow==='boolean','allowEnlarge must be true or false.');
    const pages=await open(fs,100,signal), result=await pdf().PDFDocument.create();
    for(const src of pages){
      cancellable(signal);
      const p=result.addPage([w,h]);
      drawFit(p,await embed(result,src,pageBox(src)),rotation(src),margin,margin,w-2*margin,h-2*margin,grow);
    }
    return save(result,'pdf-fit-paper.pdf',pages.length+' pages ready on the selected paper size.',signal);
 }),
 tool('pdf-nup-handout','Create a multiple-pages-per-sheet PDF handout','n-up nup multiple pages 2 up 4 up printing n-up handouts',PRINT_NOTE+' Keeps ordinary reading order, unlike booklet printing.',
  {paper:'A4',orientation:'portrait',marginMm:8,columns:2,rows:2,gapMm:3},
  async(fs,input,{signal}={})=>{
    const s=settings(input,[...PAPER_KEYS,'columns','rows','gapMm']), [w,h]=paper(s);
    const cols=num(s.columns??2,1,4,'Columns'),rows=num(s.rows??2,1,4,'Rows');
    assert(Number.isInteger(cols)&&Number.isInteger(rows)&&cols*rows>=2,'Choose 2–16 cells using whole rows and columns.');
    const margin=mm(num(s.marginMm??8,0,55,'Margin in mm')),gap=mm(num(s.gapMm??3,0,20,'Gap in mm'));
    const cw=(w-2*margin-(cols-1)*gap)/cols,ch=(h-2*margin-(rows-1)*gap)/rows;
    assert(cw>=24&&ch>=24,'Margins and gaps leave too little room on the sheet.');
    const pages=await open(fs,100,signal),out=await pdf().PDFDocument.create();
    let sheet;
    for(const [i,src] of pages.entries()){
      cancellable(signal);
      const cell=i%(cols*rows),col=cell%cols,row=Math.floor(cell/cols);
      if(!cell)sheet=out.addPage([w,h]);
      drawFit(sheet,await embed(out,src,pageBox(src)),rotation(src),margin+col*(cw+gap),h-margin-ch-row*(ch+gap),cw,ch);
    }
    return save(out,'pdf-handout.pdf',out.getPageCount()+' sheets ready in reading order.',signal);
 }),
 tool('pdf-split-spreads','Split PDF spreads into left and right pages','split scanned book spread half split landscape PDF',PRINT_NOTE+' Processes upright landscape spreads only. This is not a redaction tool.',
  {order:'left-first',splitPercent:50},
  async(fs,input,{signal}={})=>{
    const s=settings(input,['order','splitPercent']),order=s.order??'left-first', fraction=num(s.splitPercent??50,10,90,'Split percentage')/100;
    assert(['left-first','right-first'].includes(order),'Order must be left-first or right-first.');
    const pages=await open(fs,50,signal),out=await pdf().PDFDocument.create();
    for(const src of pages){
      cancellable(signal);
      const b=pageBox(src), w=b.right-b.left,h=b.top-b.bottom;
      assert(rotation(src)===0&&w>h,'Each spread must be unrotated and wider than it is tall.');
      const middle=b.left+w*fraction;
      const boxes=[{...b,right:middle},{...b,left:middle}];
      for(const half of order==='left-first'?boxes:boxes.reverse()){
        const p=out.addPage([half.right-half.left,h]), form=await embed(out,src,half);
        if(form)p.drawPage(form,{x:0,y:0});
      }
    }
    return save(out,'pdf-split-spreads.pdf',out.getPageCount()+' individual pages ready.',signal);
 }),
 tool('pdf-poster-tiles','Tile a PDF page across poster sheets','poster tiling printable banner large scale PDF sheets',PRINT_NOTE+' One upright source page. Overlap helps align neighboring sheets. Print at Actual size.',
  {paper:'Letter',orientation:'portrait',marginMm:8,overlapMm:6,scalePercent:200},
  async(fs,input,{signal}={})=>{
    const s=settings(input,[...PAPER_KEYS,'overlapMm','scalePercent']), [w,h]=paper(s);
    const m=mm(num(s.marginMm??8,0,55,'Margin in mm')), overlap=mm(num(s.overlapMm??6,0,25,'Overlap in mm')),k=num(s.scalePercent??200,25,800,'Scale percentage')/100;
    const [src]=await open(fs,1,signal),out=await pdf().PDFDocument.create(), b=pageBox(src);
    const sw=(b.right-b.left)*k,sh=(b.top-b.bottom)*k;
    assert(rotation(src)===0,'Use an unrotated source page for poster tiling.');
    const cellW=w-2*m,cellH=h-2*m,sx=cellW-overlap,sy=cellH-overlap;
    const nx=Math.max(1,Math.ceil((sw-overlap)/sx)),ny=Math.max(1,Math.ceil((sh-overlap)/sy));
    assert(nx*ny<=36,'Poster would exceed 36 sheets. Reduce the scale, margins, or overlap, or choose larger paper.');
    const form=await embed(out,src,b);
    const {pushGraphicsState,popGraphicsState,rectangle,clip,endPath}=pdf();
    for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
      cancellable(signal);
      const p=out.addPage([w,h]);
      if(form){
        p.pushOperators(pushGraphicsState(),rectangle(m,m,cellW,cellH),clip(),endPath());
        p.drawPage(form,{x:m-col*sx,y:h-m-sh+row*sy,xScale:k,yScale:k});
        p.pushOperators(popGraphicsState());
      }
    }
    return save(out,'pdf-poster-tiles.pdf',nx+' columns × '+ny+' rows, left to right, top to bottom. Print at Actual size.',signal);
 })
];
