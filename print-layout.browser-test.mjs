import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,extname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {PDFDocument,rgb,degrees} from 'pdf-lib';
const {chromium}=await import(process.env.MAKEKIT_TEST_PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.MAKEKIT_TEST_PLAYWRIGHT_MODULE)).href:'playwright');
const dir=await mkdtemp(join(tmpdir(),'makekit-layout-'));
const make=async(name,n,{rot=false,spread=false}={})=>{
  const doc=await PDFDocument.create();
  for(let i=0;i<n;i++){
    const page=doc.addPage([spread?640:380,spread?320:280]);
    if(rot){page.setCropBox(20,22,340,240);page.setRotation(degrees(90));}
    page.drawRectangle({x:44,y:145,width:118,height:92,color:rgb(1,0,0)});
    if(spread)page.drawRectangle({x:430,y:148,width:138,height:96,color:rgb(0,0,1)});
    if(rot)page.drawRectangle({x:0,y:80,width:15,height:60,color:rgb(0,1,0)});
    page.drawText('Marker '+(i+1),{x:48,y:104,size:20});
  }
  const path=join(dir,name+'.pdf');await writeFile(path,await doc.save());return path;
};
const normal=await make('regular',5), rotated=await make('cropped-rotated',1,{rot:true}), spread=await make('spread',1,{spread:true});
const cases=[
  {name:'Fit PDF pages to one paper size',input:rotated,settings:{paper:'Letter',marginMm:0},out:'pdf-fit-paper.pdf',pageCount:1,check(p){
    assert.deepEqual(p[0].size,[612,792]);assert.match(p[0].text,/Marker 1/);assert.ok(p[0].redCount>2000);assert.equal(p[0].greenCount,0);
    assert.ok(p[0].redCenter[0]>.5&&p[0].redCenter[1]<.5,'rotates copied content clockwise and keeps the visible crop');
  }},
  {name:'Create a multiple-pages-per-sheet PDF handout',input:normal,settings:{paper:'Letter',rows:2,columns:2},out:'pdf-handout.pdf',pageCount:2,check(p){
    assert.deepEqual(p[0].size,[612,792]);assert.match(p[0].text,/Marker 1.*Marker 2.*Marker 3.*Marker 4/);assert.match(p[1].text,/Marker 5/);
    assert.ok(p[0].countsByQuadrant.every(count=>count>1000),'colored marks in all four page quadrants');
  }},
  {name:'Split PDF spreads into left and right pages',input:spread,settings:{order:'right-first'},out:'pdf-split-spreads.pdf',pageCount:2,check(p){
    assert.deepEqual(p.map(x=>x.size),[[320,320],[320,320]]);
    assert.equal(p[0].redCount,0);assert.ok(p[0].blueCount>10000);
    assert.equal(p[1].blueCount,0);assert.ok(p[1].redCount>8000);
  }},
  {name:'Tile a PDF page across poster sheets',input:spread,settings:{paper:'Letter',marginMm:8,overlapMm:2,scalePercent:100},out:'pdf-poster-tiles.pdf',pageCount:2,check(p){
    assert.deepEqual(p.map(x=>x.size),[[612,792],[612,792]]);
    assert.ok(p[0].redCount>8000);assert.equal(p[1].redCount,0);
    assert.equal(p[0].colorOutsideMargin,0);assert.equal(p[1].colorOutsideMargin,0);
  }}
];
const types={'.html':'text/html','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const dist=resolve('dist');
const server=createServer(async(req,res)=>{
 try{
   const pathname=new URL(req.url,'http://localhost').pathname;
   const path=resolve(dist,pathname==='/'?'index.html':pathname.slice(1));
   if(!path.startsWith(dist+'/'))throw Error('Path outside test site');
   const bytes=await readFile(path);res.setHeader('Content-Type',(types[extname(path)]??'application/octet-stream')+'; charset=utf-8');res.end(bytes);
 }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.MAKEKIT_TEST_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
 for(const size of [{width:1440,height:940},{width:390,height:844}]){
  const context=await browser.newContext({viewport:size,acceptDownloads:true,hasTouch:size.width<500,isMobile:size.width<500});
  const page=await context.newPage(),unexpected=[];
  page.on('pageerror',e=>unexpected.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:'))unexpected.push(r.url());});
  for(const c of cases){
   await page.goto(origin+'/');
   await page.locator('#search').fill(c.name);
   await page.locator('#cards button.card').filter({hasText:c.name}).click();
   assert.equal(await page.locator('#d-title').textContent(),c.name);
   assert.match(await page.locator('#d-hint').textContent(),/Form fields, comments, links, tags/);
   await page.locator('#files').setInputFiles(c.input);
   await page.locator('#input').fill(JSON.stringify(c.settings));
   await page.locator('#run').click();
   await page.locator('#download').waitFor({state:'visible'});
   const dl=page.waitForEvent('download');await page.locator('#download').click();const download=await dl;
   assert.equal(download.suggestedFilename(),c.out);const out=join(dir,String(size.width)+c.out);await download.saveAs(out);const bytes=await readFile(out);
   assert.match(bytes.toString('ascii',0,10),/^%PDF-/);
   const result=await page.evaluate(async bytes=>{
    const lib=await import('/vendor/pdf.mjs');
    lib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.mjs';
    const task=lib.getDocument({data:new Uint8Array(bytes),standardFontDataUrl:location.origin+'/vendor/standard_fonts/',stopAtErrors:true});const d=await task.promise;
    const pages=[];
    for(let i=1;i<=d.numPages;i++){
      const p=await d.getPage(i), v=p.getViewport({scale:1});
      const canvas=document.createElement('canvas');canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);
      const g=canvas.getContext('2d');await p.render({canvas,canvasContext:g,viewport:v}).promise;
      const dat=g.getImageData(0,0,canvas.width,canvas.height).data,text=(await p.getTextContent()).items.map(t=>t.str).join(' ');
      let redCount=0,greenCount=0,blueCount=0,rx=0,ry=0,colorOutsideMargin=0;const countsByQuadrant=[0,0,0,0];
      for(let i=0;i<dat.length;i+=4){
        const x=(i/4)%canvas.width,y=Math.floor(i/4/canvas.width);
        const r=dat[i]>210&&dat[i+1]<45&&dat[i+2]<45,gr=dat[i]<45&&dat[i+1]>210&&dat[i+2]<45,b=dat[i]<45&&dat[i+1]<45&&dat[i+2]>210;
        if(r){redCount++;rx+=x;ry+=y;countsByQuadrant[(x<canvas.width/2?0:1)+(y<canvas.height/2?0:2)]++;}
        if(gr)greenCount++;
        if(b)blueCount++;
        if((r||gr||b)&&(x<21||y<21||x>=canvas.width-21||y>=canvas.height-21))colorOutsideMargin++;
      }
      pages.push({size:[v.width,v.height],text,redCount,greenCount,blueCount,redCenter:[rx/(redCount*canvas.width),ry/(redCount*canvas.height)],countsByQuadrant,colorOutsideMargin});
    }
    await task.destroy();return pages;
   },Array.from(bytes));
   assert.equal(result.length,c.pageCount,c.name);
   c.check(result);
   assert.equal(await page.locator('#detail').evaluate(x=>x.getBoundingClientRect().width<=innerWidth),true,'tool dialog fits viewport');
   console.log('PASS',size.width,c.name,JSON.stringify(result));
  }
  assert.deepEqual(unexpected,[]);await context.close();
 }
}finally{await browser?.close();server.close();await rm(dir,{recursive:true,force:true});}
