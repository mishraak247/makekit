import {downloadVideo} from './video-link.mjs';
const $=id=>document.getElementById('vd-'+id);
let active;
const amount=n=>(n/(1024*1024)).toFixed(2)+' MiB';
function clear(){window.MakeKitFiles.clear('video-link');$('save').hidden=true;$('share').hidden=true;$('result').hidden=true;}
$('sample').addEventListener('click',()=>{$('link').value='https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';$('link').focus()});
$('link').addEventListener('input',()=>{if(!active){clear();$('status').textContent=''}});
$('cancel').addEventListener('click',()=>active?.abort());
$('form').addEventListener('submit',async e=>{
 e.preventDefault();if(active)return;clear();
 const c=new AbortController();active=c;
 $('cancel').hidden=false;$('run').disabled=true;$('sample').disabled=true;$('link').disabled=true;
 $('status').textContent='Contacting the video host…';
 const clock=setTimeout(()=>c.abort('timeout'),90000);
 try{
  const x=await downloadVideo($('link').value,{signal:c.signal,onProgress:({size,total})=>{$('status').textContent='Received '+amount(size)+(total?' of '+amount(total):'')+'…'}});
  if(c.signal.aborted)return;
  window.MakeKitFiles.set('video-link',$('save'),$('share'),x.blob,x.name);
  $('result').hidden=false;$('status').textContent='Ready to save · '+x.name+' · '+amount(x.size);
  window.MakeKitUsage?.record('direct-video-download');
 }catch(e){$('status').textContent=c.signal.aborted?c.signal.reason==='timeout'?'The host took too long. Try again or use its own download option.':'Download cancelled.':e.message;}
 finally{clearTimeout(clock);active=null;$('cancel').hidden=true;$('run').disabled=false;$('sample').disabled=false;$('link').disabled=false;}
});
$('share').addEventListener('click',async()=>{try{await window.MakeKitFiles.share('video-link')}catch(e){if(e.name!=='AbortError')$('status').textContent=e.message}});
