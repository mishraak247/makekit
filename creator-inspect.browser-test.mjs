import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gifFixture} from './creator-inspect.fixtures.mjs';

const {chromium}=await import(process.env.MAKEKIT_TEST_PLAYWRIGHT_MODULE?pathToFileURL(resolve(process.env.MAKEKIT_TEST_PLAYWRIGHT_MODULE)).href:'playwright');
const dist=resolve('dist'),types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    const file=resolve(dist,path==='/'?'index.html':path.slice(1));
    if(!file.startsWith(dist+'/'))throw Error('not a built asset');
    const bytes=await readFile(file);
    res.setHeader('Content-Type',types[extname(file)]??'application/octet-stream');
    res.end(bytes);
  }catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({headless:true,executablePath:process.env.MAKEKIT_TEST_CHROMIUM||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
  for(const size of [{width:1440,height:940},{width:390,height:844}]){
    const ctx=await browser.newContext({viewport:size,acceptDownloads:true,hasTouch:size.width<500,isMobile:size.width<500});
    const p=await ctx.newPage(), unexpected=[];
    p.on('pageerror',e=>unexpected.push(e.message));
    await p.route('**/*',route=>{
      const u=route.request().url();
      if(!u.startsWith(origin+'/')&&!u.startsWith('blob:')){unexpected.push(u);return route.abort();}
      return route.continue();
    });
    const fits=async()=>assert.equal(await p.locator('#detail').evaluate(x=>x.getBoundingClientRect().width<=innerWidth),true,'dialog fits viewport');
    const tool=async name=>{
      await p.goto(origin+'/');
      await p.locator('#search').fill(name);
      await p.locator('#cards button.card').filter({hasText:name}).click();
      assert.equal(await p.locator('#d-title').textContent(),name);
      await fits();
    };
    const status = matcher => p.locator('#result-state').filter({hasText:matcher}).waitFor();
    await tool('Inspect animated GIF timing');
    await p.locator('#files').setInputFiles({name:'bad.gif',mimeType:'image/gif',buffer:Buffer.from(gifFixture(2,{trailer:false}))});
    await p.locator('#run').click();await status(/malformed or incomplete/);
    assert.equal(await p.locator('#download').isVisible(),false);
    await p.locator('#files').setInputFiles({name:'timing-fixture.gif',mimeType:'image/gif',buffer:Buffer.from(gifFixture())});
    await p.locator('#run').click();await status(/2 image frames · 150 ms/);
    await p.locator('#download').waitFor({state:'visible'});
    const started=p.waitForEvent('download');
    await p.locator('#download').click();
    const file=await started;
    assert.equal(file.suggestedFilename(),'gif-timing-report.json');
    const a=JSON.parse(await readFile(await file.path(),'utf8'));
    assert.deepEqual(a.frames.map(f=>[f.delayMs,f.disposal,f.transparentIndex]),[[50,2,1],[100,3,null]]);
    assert.deepEqual([a.loop.mode,a.encodedImageDelayMs],['infinite',150]);
    await fits();
    console.log('PASS',size.width,'GIF picker + malformed rejection + downloaded JSON bytes');

    await tool('Convert drop-frame video timecode');
    await p.locator('#sample').click();await p.locator('#run').click();await status(/^Done\.$/);
    assert.match(await p.locator('#output').inputValue(),/Timecode: 00:10:00;00\nFrame index: 17982\nFrame rate: 30000\/1001 fps/);
    await p.locator('#input').fill('3600');await p.locator('#parameter2').fill('59.94');
    await p.locator('#run').click();await status(/^Done\.$/);
    assert.match(await p.locator('#output').inputValue(),/Timecode: 00:01:00;04\nFrame index: 3600\nFrame rate: 60000\/1001 fps/);
    await p.locator('#input').fill('00:01:00;00');await p.locator('#run').click();await status(/frame label is skipped/);
    assert.equal(await p.locator('#text-result').isVisible(),false);
    await p.locator('#input').fill('5178816');await p.locator('#run').click();await status(/inside one 24-hour timecode day/);
    await fits();
    console.log('PASS',size.width,'drop-frame paired fields + two exact outputs + skipped label and day bounds');
    assert.deepEqual(unexpected,[],'no page errors or off-origin requests');
    await ctx.close();
  }
} finally {
 await browser?.close();await new Promise(done=>server.close(done));
}
