export const VIDEO_LIMIT=64*1024*1024;
export const videoLinkTools=[{id:'direct-video-download',name:'Download a video from a direct file link',group:'Video studio',sub:'Save a public video file',aliases:'video downloader from link URL MP4 WebM MOV quicktime',hint:'Save a public HTTPS video file when the host permits browser access. Social posts, private files, and playlists are not supported.',page:'video-download.html',offlineExport:false}];
const fail=m=>{throw Error(m)};
export function inspectVideoLink(raw){
 if(typeof raw!=='string'||raw.length>4000)fail('Paste a valid HTTPS video-file link.');
 let url;
 try{url=new URL(raw.trim())}catch{fail('Paste a complete HTTPS video-file link.')}
 if(url.protocol!=='https:'||url.username||url.password||url.port)fail('Use an HTTPS link without credentials or a custom port.');
 const host=url.hostname.toLowerCase();
 if(!/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{2,59})$/.test(host)||/\.(?:localhost|local|internal|invalid|test|example|arpa)$/.test(host))fail('Use a public video host, not a local or private address.');
 if(/(?:^|\.)(?:instagram\.com|facebook\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|vimeo\.com|reddit\.com)$/.test(host))fail('That is a platform page, not a direct file link. Use the platform’s own download option if available.');
 if(/\.(?:m3u8|mpd)(?:\/)?$/i.test(url.pathname))fail('Streaming playlists are not video files.');
 url.hash='';return url;
}
const formats={
 'video/mp4':{mime:'video/mp4',ext:'mp4',family:'mp4'},
 'video/x-m4v':{mime:'video/mp4',ext:'m4v',family:'mp4'},
 'video/quicktime':{mime:'video/quicktime',ext:'mov',family:'mp4'},
 'video/webm':{mime:'video/webm',ext:'webm',family:'webm'}
};
function sampleFam(v){
 const ascii=(x)=>Array.from(x,c=>String.fromCharCode(c)).join('');
 if(v.length>=12&&ascii(v.slice(4,8))==='ftyp'&&new DataView(v.buffer,v.byteOffset,v.byteLength).getUint32(0)>=12)return 'mp4';
 if(v.length>=12&&v[0]===0x1a&&v[1]===0x45&&v[2]===0xdf&&v[3]===0xa3&&ascii(v.slice(4)).includes('webm'))return 'webm';
 return '';
}
function nameOf(u,ext){
 let name;
 try{name=decodeURIComponent(u.pathname.split('/').pop()||'video')}catch{name='video'}
 name=name.replace(/\.[a-z0-9]{1,6}$/i,'').replace(/[^a-z\d_.-]/gi,'-').replace(/^\.+/,'').slice(0,65);
 return (name||'video')+'.'+ext;
}
export async function downloadVideo(raw,{request=fetch,signal,onProgress}={}){
 const url=inspectVideoLink(raw);
 let response;
 try{
  response=await request(url.href,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
 }catch(err){
  if(signal?.aborted)throw err;
  fail('The host did not allow this browser to read the file, the link redirected, or the connection failed. Try the original host’s download option.');
 }
 if(response.status!==200||!response.body){await response.body?.cancel().catch(()=>{});fail('The host did not return a complete video file. Check that the link is public and still valid.');}
 const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase(), format=Object.hasOwn(formats,type)?formats[type]:null;
 const pathname=url.pathname.toLowerCase();
 const fallback=pathname.endsWith('.webm')?formats['video/webm']:pathname.endsWith('.mov')?formats['video/quicktime']:pathname.endsWith('.m4v')?formats['video/x-m4v']:pathname.endsWith('.mp4')?formats['video/mp4']:null;
 const chosen=format||((!type||type==='application/octet-stream'||type==='binary/octet-stream')?fallback:null);
 const length=Number(response.headers.get('content-length'))||0;
 if(!chosen||length>VIDEO_LIMIT){await response.body.cancel().catch(()=>{});fail(!chosen?'The link did not return a supported MP4, MOV or WebM video.':'This video exceeds the 64 MiB browser limit.');}
 const reader=response.body.getReader(), chunks=[], first=new Uint8Array(512);let size=0,firstLen=0,last=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>VIDEO_LIMIT)fail('This video exceeds the 64 MiB browser limit.');
   chunks.push(value);
   if(firstLen<first.length){const part=value.subarray(0,first.length-firstLen);first.set(part,firstLen);firstLen+=part.length;if(firstLen===first.length&&sampleFam(first)!==chosen.family)fail('The response did not look like the expected video format.');}
   if(Date.now()-last>250){last=Date.now();onProgress?.({size,total:length});}
  }
  if(sampleFam(first.subarray(0,firstLen))!==chosen.family)fail('The response did not look like the expected video format.');
  return {blob:new Blob(chunks,{type:chosen.mime}),name:nameOf(url,chosen.ext),size};
 }catch(e){await reader.cancel().catch(()=>{});throw e;}
 finally{reader.releaseLock();}
}
