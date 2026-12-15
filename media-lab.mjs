import {zipSync} from 'fflate';

export const mediaTools=[];
function add(id,name,group,sub,example,run,extra={}){mediaTools.push({id:'lab-media-'+id,name,group,sub,example,run,...extra});}
const fail=m=>{throw Error(m)};
const numbers=(s,n)=>{const a=String(s).trim().split(/[\s,]+/);if(a.length!==n||a.some(x=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(x)||!Number.isFinite(+x)))fail('Enter '+n+' number(s), as in the example.');return a.map(Number)};
const finite=(v,min,max)=>{if(!Number.isFinite(v)||v<min||v>max)fail('Use a value from '+min+' to '+max+'.');return v};
const integer=(v,min,max)=>{finite(v,min,max);if(!Number.isInteger(v))fail('Use a whole number.');return v};
const result=(blob,name,message,preview=false)=>({blob,name,message,preview});
const audioAccept='.wav,.mp3,.m4a,.aac,.ogg,.opus,.flac,.aiff,.webm,audio/*';
const rms=(v)=>{let s=0;for(const x of v)s+=x*x;return Math.sqrt(s/Math.max(1,v.length));};
const peak=(v)=>{let p=0;for(const x of v)p=Math.max(p,Math.abs(x));return p;};
const dbLoss=(x)=>x?20*Math.log10(x):-Infinity;
const db=(x)=>x?dbLoss(x).toFixed(2)+' dBFS':'−∞ dBFS';
const audioLabel='Browser decoding varies by input format. Exports are uncompressed 16-bit PCM WAV.';
function validateAudio(rate,total,channels){integer(rate,6000,192000);integer(channels,1,8);if(total<1||total/rate>300||total*channels>10_000_000)fail('Use audio up to five minutes and 10 million decoded samples per output.');}
function readWav(buf){
 const d=new DataView(buf),s=(i,n)=>String.fromCharCode(...new Uint8Array(buf,i,n));
 if(buf.byteLength<44||s(0,4)!=='RIFF'||s(8,4)!=='WAVE')return null;
 let fmt,data;
 for(let i=12;i+8<=buf.byteLength;){const id=s(i,4),len=d.getUint32(i+4,true),at=i+8;if(at+len>buf.byteLength)fail('This WAV chunk is incomplete.');
 if(id==='fmt '&&len>=16)fmt={type:d.getUint16(at,true),ch:d.getUint16(at+2,true),rate:d.getUint32(at+4,true),align:d.getUint16(at+12,true),bits:d.getUint16(at+14,true)};
 if(id==='data'&&!data)data={at,len};i=at+len+(len&1);}
 if(!fmt||!data)fail('This WAV has no readable audio data.');
 const {type,ch,rate,align,bits}=fmt;if(!((type===1&&[8,16,24,32].includes(bits))||(type===3&&bits===32)))return null;
 if(align<ch*bits/8)fail('This WAV has an invalid channel layout.');
 const len=Math.floor(data.len/align);validateAudio(rate,len,ch);
 const channels=Array.from({length:ch},()=>new Float32Array(len));
 for(let i=0;i<len;i++)for(let c=0;c<ch;c++){const o=data.at+i*align+c*bits/8;
 let v=type===3?d.getFloat32(o,true):bits===8?(d.getUint8(o)-128)/128:bits===16?d.getInt16(o,true)/32768:bits===24?((d.getUint8(o)|(d.getUint8(o+1)<<8)|(d.getInt8(o+2)<<16))/8388608):d.getInt32(o,true)/2147483648;
 channels[c][i]=Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;}
 return {rate,channels};
}
async function decode(file){
 if(!file||file.size>35_000_000)fail('Choose an audio file smaller than 35 MB.');
 const buf=await file.arrayBuffer(),w=readWav(buf);if(w)return w;
 const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)fail('This audio format requires browser audio decoding. Try a PCM WAV.');
 const ctx=new C();try{
 let b;try{b=await ctx.decodeAudioData(buf);}catch{fail('This browser could not decode that file. Try a PCM WAV.');}
 validateAudio(b.sampleRate,b.length,b.numberOfChannels);
 return {rate:b.sampleRate,channels:Array.from({length:b.numberOfChannels},(_,c)=>new Float32Array(b.getChannelData(c)))};
 }finally{await ctx.close().catch(()=>{});}
}
function wav(a,name){
 const {rate,channels}=a,n=channels[0].length,ch=channels.length;validateAudio(rate,n,ch);
 if(channels.some(x=>x.length!==n))fail('Audio channels must have equal lengths.');
 const b=new ArrayBuffer(44+n*ch*2),d=new DataView(b),str=(at,v)=>[...v].forEach((x,i)=>d.setUint8(at+i,x.charCodeAt(0)));
 str(0,'RIFF');d.setUint32(4,b.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,ch,true);d.setUint32(24,rate,true);d.setUint32(28,rate*ch*2,true);d.setUint16(32,ch*2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,n*ch*2,true);
 for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const v=Math.max(-1,Math.min(1,channels[c][i]));d.setInt16(44+2*(i*ch+c),Math.round(v<0?v*32768:v*32767),true);}
 return result(new Blob([b],{type:'audio/wav'}),name+'.wav',(n/rate).toFixed(2)+' s · '+rate+' Hz · '+ch+' channel(s).');
}
const pcm=(a,fn)=>({...a,channels:a.channels.map((v,c)=>Float32Array.from(v,(x,i)=>fn(x,i,c,v)))});
const mono=(a)=>({rate:a.rate,channels:[Float32Array.from(a.channels[0],(_,i)=>a.channels.reduce((s,v)=>s+v[i],0)/a.channels.length)]});
const portion=(a,from,to)=>({...a,channels:a.channels.map(x=>x.slice(from,to))});
function resample(a,rate){const n=Math.round(a.channels[0].length*rate/a.rate);validateAudio(rate,n,a.channels.length);return {rate,channels:a.channels.map(v=>Float32Array.from({length:n},(_,i)=>{const at=i*a.rate/rate,j=Math.min(v.length-1,Math.floor(at));return v[j]+((v[j+1]??v[j])-v[j])*(at-j);}))};}
function audio(id,name,example,process,opts={}){
 add(id,name,'Audio studio',opts.sub||'Edit audio',example,async(fs,s)=>{
 const a=await decode(fs[0]);const out=await process(a,s,fs);return out&&out.channels?wav(out,'makekit-'+id):out;
 },{file:true,accept:audioAccept,hint:audioLabel+(opts.hint?' '+opts.hint:''),...opts});
}
function bounds(a,s){const [x,y]=numbers(s,2),n=a.channels[0].length;if(x<0||y<=x||y>n/a.rate+1e-7)fail('Choose a start before the end, inside the clip.');return [Math.round(x*a.rate),Math.min(n,Math.round(y*a.rate))];}
audio('wav-converter','Convert audio to WAV','',a=>a,{sub:'Convert & share'});
audio('trim-audio','Trim audio to a time range','0.25 1.25',(a,s)=>portion(a,...bounds(a,s)),{param:'Start and end, in seconds'});
audio('remove-audio-range','Remove an audio segment','0.25 0.5',(a,s)=>{const [x,y]=bounds(a,s);return {...a,channels:a.channels.map(v=>{const t=new Float32Array(v.length-y+x);t.set(v.subarray(0,x));t.set(v.subarray(y),x);return t;})};},{param:'Start and end of the removed span, in seconds'});
audio('reverse-audio','Reverse an audio clip','',a=>({...a,channels:a.channels.map(v=>v.slice().reverse())}));
audio('audio-gain','Adjust audio gain','-6',(a,s)=>{const gain=10**(finite(numbers(s,1)[0],-48,24)/20);return pcm(a,x=>x*gain)},{param:'Gain in decibels',hint:'Positive gain can clip; verify the result.'});
audio('peak-normalize','Peak normalize a recording','-1',(a,s)=>{const g=10**(finite(numbers(s,1)[0],-36,0)/20),p=Math.max(...a.channels.map(peak));return p?pcm(a,x=>x*g/p):a;},{param:'Target peak level in dBFS'});
audio('audio-fade','Fade audio in and out','0.2 0.3',(a,s)=>{let [p,q]=numbers(s,2);const n=a.channels[0].length,l=n/a.rate;p=Math.round(finite(p,0,l)*a.rate);q=Math.round(finite(q,0,l)*a.rate);if(p+q>n)fail('The two fades exceed the clip length.');return pcm(a,(x,i)=>x*Math.min(p?i/p:1,q?(n-1-i)/q:1,1));},{param:'Fade-in and fade-out time, in seconds'});
audio('audio-mono','Downmix audio to mono','',mono,{sub:'Convert & share'});
audio('audio-channel','Extract one audio channel','1',(a,s)=>({rate:a.rate,channels:[a.channels[integer(numbers(s,1)[0],1,a.channels.length)-1]]}),{param:'Channel number, starting at 1'});
audio('stereo-swap','Swap left and right stereo channels','',a=>{if(a.channels.length!==2)fail('Choose stereo audio.');return {...a,channels:[a.channels[1],a.channels[0]]};});
audio('audio-speed','Change audio playback speed','1.25',(a,s)=>{const k=finite(numbers(s,1)[0],.5,2),r=Math.round(a.rate/k);validateAudio(r,Math.round(a.channels[0].length*r/a.rate),a.channels.length);return {...resample(a,r),rate:a.rate};},{param:'Speed multiplier (0.5–2)',hint:'Playback speed and pitch change together.'});
audio('audio-resample','Change audio sample rate','16000',(a,s)=>resample(a,integer(numbers(s,1)[0],8000,96000)),{param:'Output rate in hertz',sub:'Convert & share',hint:'Uses linear interpolation, appropriate for rough edits and previews.'});
audio('silence-trim','Trim quiet audio edges','-35',(a,s)=>{
 const t=10**(finite(numbers(s,1)[0],-75,-3)/20),n=a.channels[0].length,active=i=>a.channels.some(v=>Math.abs(v[i])>=t);
 let x=0,y=n;while(x<n&&!active(x))x++;while(y>x&&!active(y-1))y--;if(y===x)fail('No samples met the threshold.');
 const pad=Math.round(a.rate*.025);return portion(a,Math.max(0,x-pad),Math.min(n,y+pad));
},{param:'Silence threshold, in dBFS'});
audio('audio-inspector','Inspect audio duration and levels','',a=>JSON.stringify({seconds:+(a.channels[0].length/a.rate).toFixed(3),sampleRate:a.rate,channels:a.channels.map((v,i)=>({channel:i+1,peak:db(peak(v)),rms:db(rms(v)),nearFullScale:v.reduce((s,x)=>s+(Math.abs(x)>=.999),0)}))},null,2),{sub:'Measure'});
audio('audio-dc','Remove constant audio offset','',a=>{const means=a.channels.map(v=>v.reduce((s,x)=>s+x,0)/v.length);return pcm(a,(x,_,c)=>x-means[c]);});
audio('split-audio','Split audio into equal WAV clips','1',(a,s)=>{const sec=finite(numbers(s,1)[0],.25,120),n=a.channels[0].length,k=Math.round(sec*a.rate);if(Math.ceil(n/k)>60)fail('Choose a longer clip size: maximum 60 clips.');
 return (async()=>{const entries={};for(let i=0;i<n;i+=k){const b=wav(portion(a,i,Math.min(n,i+k)),'part');entries['part-'+String(i/k+1).padStart(2,'0')+'.wav']=new Uint8Array(await b.blob.arrayBuffer());}return result(new Blob([zipSync(entries,{level:0})],{type:'application/zip'}),'makekit-audio-clips.zip','Generated '+Object.keys(entries).length+' WAV clip(s).');})();
},{param:'Seconds per clip',sub:'Convert & share'});
async function many(fs){if(fs.length<2||fs.length>6||fs.reduce((n,x)=>n+x.size,0)>40_000_000)fail('Choose two to six audio files, at most 40 MB together.');
 const a=[];let total=0;for(const file of fs){const b=await decode(file);total+=b.channels.length*b.channels[0].length;if(total>10_000_000)fail('Choose shorter audio files: 10 million decoded input samples maximum.');a.push(b);}return a;}
async function combine(fs,mix){
 const raw=await many(fs),rate=raw[0].rate;
 const outputLengths=raw.map(x=>Math.round(x.channels[0].length*rate/x.rate));if(outputLengths.reduce((n,x)=>n+x,0)>10_000_000)fail('Resampled inputs are too large; choose shorter clips.');
 const a=raw.map(x=>resample(mono(x),rate).channels[0]),n=mix?Math.max(...a.map(v=>v.length)):a.reduce((s,v)=>s+v.length,0);validateAudio(rate,n,1);
 const out=new Float32Array(n);let offset=0;
 for(const v of a){if(mix){for(let i=0;i<v.length;i++)out[i]+=v[i]/a.length;}else{out.set(v,offset);offset+=v.length;}}
 return wav({rate,channels:[out]},mix?'makekit-mixed-audio':'makekit-joined-audio');
}
for(const [id,name,isMix] of [['join-audio','Join audio clips in order',false],['mix-audio','Mix parallel audio tracks',true]])add(id,name,'Audio studio','Combine tracks','',fs=>combine(fs,isMix),{file:true,multiple:true,minFiles:2,accept:audioAccept,hint:isMix?'Layers two to six clips from time zero, averaged to limit clipping. Output is mono WAV.':'Joins two to six clips in the order selected. Output is mono WAV.'});
function synth(kind,sec,hz=440,bpm=120){const rate=22050,n=Math.round(rate*sec);const v=Float32Array.from({length:n},(_,i)=>{if(kind==='silence')return 0;const t=i/rate;if(kind==='metronome'){const time=t%(60/bpm);return time<.045?Math.sin(2*Math.PI*1200*time)*.4*Math.exp(-time*90):0;}return Math.sin(2*Math.PI*hz*t)*.33*Math.min(1,t/.01,(sec-t)/.01);});return wav({rate,channels:[v]},'makekit-'+kind);}
add('sine-tone','Generate a sine tone','Audio studio','Generate audio','440 1',s=>{const [hz,sec]=numbers(s,2);return synth('tone',finite(sec,.1,20),finite(hz,20,8000));},{hint:'Frequency in hertz, then duration in seconds. Starts and ends with a short ramp.'});
add('audio-silence','Generate a silent WAV','Audio studio','Generate audio','2',s=>synth('silence',finite(numbers(s,1)[0],.1,60)),{hint:'Enter duration in seconds.'});
add('metronome','Generate a metronome track','Audio studio','Generate audio','120 4',s=>{const [bpm,sec]=numbers(s,2);return synth('metronome',finite(sec,1,45),440,finite(bpm,30,300));},{hint:'Beats per minute, then duration in seconds.'});

const CAP='1\n00:00:00,200 --> 00:00:01,100\nWelcome, everyone.\n\n2\n00:00:01,400 --> 00:00:02,700\nThis is a short demo.\n\n3\n00:00:04,200 --> 00:00:05,600\nThanks for watching!';
const VTT='WEBVTT\n\n00:00:00.200 --> 00:00:01.100\nWelcome, everyone.';
const timeRead=(s)=>{const p=/^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(s);if(!p)fail('Invalid subtitle timestamp: '+s.slice(0,40));return ((+(p[1]||0)*60+ +p[2])*60+ +p[3])*1000+ +p[4];};
const p2=x=>String(x).padStart(2,'0');
function timeTag(ms,vtt){if(!Number.isFinite(ms)||ms<0||ms>=3_600_000_000)fail('Resulting timestamp is outside zero to 999 hours.');const n=Math.round(ms);return p2(Math.floor(n/3600000))+':'+p2(Math.floor(n/60000)%60)+':'+p2(Math.floor(n/1000)%60)+(vtt?'.':',')+String(n%1000).padStart(3,'0');}
function cues(raw){
 const s=String(raw).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();if(!s||s.length>140000)fail('Paste an SRT or WebVTT file under 140,000 characters.');
 const chunks=s.split(/\n[^\S\n]*\n+/);const out=[];
 for(const chunk of chunks){
 const l=chunk.split('\n');if(/^(WEBVTT(?:\s|$)|NOTE(?:\s|$)|STYLE$|REGION$)/.test(l[0]))continue;
 const idx=l.findIndex(x=>x.includes('-->'));if(idx<0||idx>1)fail('Every cue must contain a timestamp line.');
 const m=/^(\S+)\s*-->\s*(\S+)(?:\s+(.*))?$/.exec(l[idx].trim());if(!m)fail('Invalid cue timestamp line.');
 const start=timeRead(m[1]),end=timeRead(m[2]);if(start>=end)fail('Each cue must end after it starts.');
 const lines=l.slice(idx+1);if(!lines.length)fail('A cue has no subtitle text.');
 out.push({start,end,text:lines.join('\n'),settings:m[3]||''});if(out.length>1000)fail('Use at most 1,000 cues.');
 }
 if(!out.length)fail('No subtitle cues found.');return out;
}
function captionOutput(a,vtt=false){if(!a.length)fail('No cues remain after this operation.');return (vtt?'WEBVTT\n\n':'')+a.map((x,i)=>(vtt?'':i+1+'\n')+timeTag(x.start,vtt)+' --> '+timeTag(x.end,vtt)+(vtt&&x.settings?' '+x.settings:'')+'\n'+x.text).join('\n\n')+'\n';}
const plain=s=>s.replace(/<\/?(?:b|i|u|ruby|rt|c|v|lang)(?:[ .][^<>\n]*|)>/gi,'').replace(/<\d{2}:\d{2}(?::\d{2})?\.\d{3}>/g,'');
const words=s=>plain(s).trim().split(/\s+/).filter(Boolean);
const oneLine=s=>plain(s).trim().replace(/\s+/g,' ');
function captool(id,name,fn,opts={}){
 add(id,name,'Subtitles & captions',opts.sub||'Subtitle editing',opts.example??CAP,(s,p)=>fn(cues(s),p),{hint:'Paste SRT or WebVTT text. '+(opts.paired?'Fill the second field as shown. ':'')+(opts.hint||''),...(opts.paired?{paired:true,example2:opts.example2,labelA:'Subtitles (SRT or WebVTT)',labelB:opts.labelB}:{}),...opts});
}
function pairedCap(id,name,example2,labelB,fn,opts={}){captool(id,name,fn,{paired:true,example2,labelB,...opts});}
captool('srt-to-vtt','Convert SRT captions to WebVTT',a=>captionOutput(a,true),{sub:'Convert & export'});
captool('vtt-to-srt','Convert WebVTT captions to SRT',a=>captionOutput(a),{sub:'Convert & export',example:VTT,hint:'WebVTT positioning and styling settings are not included in SRT.'});
captool('subtitle-transcript','Extract a clean subtitle transcript',a=>a.map(x=>oneLine(x.text)).join('\n'),{sub:'Convert & export'});
captool('timestamp-transcript','Build a timestamped transcript',a=>a.map(x=>'['+timeTag(x.start,true)+'] '+oneLine(x.text)).join('\n'),{sub:'Convert & export'});
captool('subtitle-json','Export subtitle cues as JSON',a=>JSON.stringify(a.map(x=>({startMs:x.start,endMs:x.end,text:x.text})),null,2),{sub:'Convert & export'});
add('json-to-srt','Build SRT from timestamped JSON','Subtitles & captions','Convert & export','[{"startMs":200,"endMs":1200,"text":"Welcome."}]',s=>{
 if(s.length>140000)fail('Use JSON under 140,000 characters.');
 const a=JSON.parse(s);if(!Array.isArray(a)||!a.length||a.length>1000)fail('Provide a list of 1–1,000 subtitle cues.');
 return captionOutput(a.map(x=>{if(!x||!Number.isInteger(x.startMs)||!Number.isInteger(x.endMs)||x.startMs<0||x.endMs<=x.startMs||typeof x.text!=='string'||!x.text.trim()||/\n\s*\n|-->/.test(x.text))fail('Every cue needs valid startMs, endMs and text.');return {start:x.startMs,end:x.endMs,text:x.text.trim()};}));
},{hint:'Enter a JSON array with startMs, endMs, and text for each cue.'});
pairedCap('subtitle-offset','Shift subtitle timestamps','0.4','Offset in seconds', (a,s)=>{
 const ms=Math.round(finite(numbers(s,1)[0],-86400,86400)*1000);return captionOutput(a.filter(x=>x.end+ms>0).map(x=>({...x,start:Math.max(0,x.start+ms),end:x.end+ms})));
},{hint:'Cues moved entirely before zero are discarded.'});
pairedCap('subtitle-retime','Retime subtitles for video speed','1.25','Playback speed multiplier', (a,s)=>{
 const v=finite(numbers(s,1)[0],.25,4);const scaled=a.map(x=>({...x,start:Math.round(x.start/v),end:Math.round(x.end/v)}));return captionOutput(scaled.filter(x=>x.end>x.start));
},{hint:'For example, 1.25 makes subtitles run at 125% speed.'});
pairedCap('subtitle-window','Extract captions for a time window','0.5 3','Start and end, in seconds', (a,s)=>{
 let [start,end]=numbers(s,2).map(x=>Math.round(x*1000));if(start<0||end<=start)fail('Enter a nonnegative start earlier than the end.');
 return captionOutput(a.filter(x=>x.start<end&&x.end>start).map(x=>({...x,start:Math.max(x.start,start)-start,end:Math.min(x.end,end)-start})));
},{hint:'Cues overlapping the selected window are clamped and the excerpt starts at zero.'});
captool('subtitle-srt-cleanup','Sort and renumber subtitle cues',a=>captionOutput(a.sort((x,y)=>x.start-y.start||x.end-y.end)),{hint:'Orders cues by start time and generates consistent SRT numbering.'});
captool('strip-caption-style','Remove subtitle style tags',a=>captionOutput(a.map(x=>({...x,text:plain(x.text)}))),{hint:'Removes common styling tags and WebVTT inline timestamps.'});
pairedCap('subtitle-wrap','Rewrap subtitle lines','24','Maximum characters per line',(a,s)=>{
 const n=integer(numbers(s,1)[0],8,80);
 return captionOutput(a.map(x=>{const rows=[];let line='';for(const w of words(x.text)){if(line&&[...line+' '+w].length>n){rows.push(line);line=w;}else line=line?line+' '+w:w;}if(line)rows.push(line);return {...x,text:rows.join('\n')||x.text};}));
},{hint:'Long individual words are preserved.'});
captool('subtitle-overlaps','Find overlapping subtitle cues',a=>{const ordered=a.map((x,i)=>({...x,cue:i+1})).sort((x,y)=>x.start-y.start),r=[];
 for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length&&ordered[j].start<ordered[i].end;j++){r.push({cueA:ordered[i].cue,cueB:ordered[j].cue,overlapMs:Math.min(ordered[i].end,ordered[j].end)-ordered[j].start});if(r.length===200)return JSON.stringify({matches:r,truncated:true},null,2);}
 return JSON.stringify({matches:r,truncated:false},null,2);
},{sub:'Caption QA'});
pairedCap('subtitle-reading-rate','Flag captions that are too fast','17','Characters per second threshold',(a,s)=>{
 const t=finite(numbers(s,1)[0],2,80);return JSON.stringify(a.map((x,i)=>({cue:i+1,charactersPerSecond:+([...oneLine(x.text)].length*1000/(x.end-x.start)).toFixed(2),text:oneLine(x.text)})).filter(x=>x.charactersPerSecond>t),null,2);
},{sub:'Caption QA'});
pairedCap('subtitle-gap-report','Find long gaps in subtitles','1','Minimum gap in seconds',(a,s)=>{
 const t=finite(numbers(s,1)[0],.1,600)*1000,r=[];let until=0;
 for(const x of a.sort((x,y)=>x.start-y.start)){if(x.start>until&&x.start-until>=t)r.push({from:timeTag(until,true),to:timeTag(x.start,true),seconds:(x.start-until)/1000});until=Math.max(until,x.end);}return JSON.stringify(r,null,2);
},{sub:'Caption QA'});
captool('subtitle-time-summary','Summarize subtitle timing and coverage',a=>{
 const orden=a.slice().sort((x,y)=>x.start-y.start);let start=orden[0].start,end=orden[0].end,covered=0;
 for(const x of orden.slice(1)){if(x.start>end){covered+=end-start;start=x.start;}end=Math.max(end,x.end);}
 covered+=end-start;return JSON.stringify({cues:a.length,spokenWords:a.reduce((n,x)=>n+words(x.text).length,0),lastCueEnds:timeTag(end,true),coveredSeconds:covered/1000,coveragePercent:+(100*covered/end).toFixed(1)},null,2);
},{sub:'Caption QA'});
captool('subtitle-merge-repeats','Merge adjacent repeated captions',a=>{
 const out=[];for(const x of a.sort((x,y)=>x.start-y.start)){const p=out.at(-1);if(p&&oneLine(p.text)===oneLine(x.text)&&x.start-p.end<=250)p.end=Math.max(p.end,x.end);else out.push({...x});}return captionOutput(out);
},{hint:'Combines identical neighboring cues when separated by no more than 250 ms.'});

const imageAccept='.png,.jpg,.jpeg,.webp,.avif,.gif,.bmp,image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp';
function imgLimit(w,h){if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>14_000_000)fail('Image size must be at most 8,192 px per side and 14 megapixels.');}
async function openImage(file){
 if(!file||file.size<1||file.size>24_000_000)fail('Choose a raster image under 24 MB.');
 if(!/\.(png|jpe?g|webp|avif|gif|bmp)$/i.test(file.name)&&!/^image\/(png|jpeg|webp|avif|gif|bmp)$/i.test(file.type))fail('Use a supported PNG, JPEG, WebP, AVIF, GIF or BMP image.');
 const url=URL.createObjectURL(file);try{const image=new Image();await new Promise((yes,no)=>{image.onload=yes;image.onerror=()=>no(Error('This browser could not open the image.'));image.src=url;});imgLimit(image.naturalWidth,image.naturalHeight);return image;}finally{URL.revokeObjectURL(url);}
}
function canvas(w,h){imgLimit(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)fail('This browser could not create an image canvas.');return {c,ctx};}
async function pngOut(c,name){const blob=await new Promise((yes,no)=>c.toBlob(v=>v?yes(v):no(Error('Image export failed.')),'image/png'));return result(blob,'makekit-'+name+'.png',c.width+' × '+c.height+' PNG',true);}
function img(id,name,example,process,opts={}){
 add(id,name,'Images',opts.sub||'Advanced photo tools',example,async(fs,s)=>{const a=await openImage(fs[0]);return process(a,s,fs[0]);},{file:true,accept:imageAccept,...opts});
}
img('resize-cover','Fit an image to an exact frame','1280 720',(a,s)=>{const [w,h]=numbers(s,2),{c,ctx}=canvas(w,h),r=Math.max(w/a.naturalWidth,h/a.naturalHeight);const x=a.naturalWidth*r,y=a.naturalHeight*r;ctx.drawImage(a,(w-x)/2,(h-y)/2,x,y);return pngOut(c,'cover-fit');},{param:'Frame width and height in pixels',hint:'Fills the frame without distortion and crops from the center.'});
img('solid-padding','Pad an image with a solid background','48\n#efece1',(a,s)=>{
 const [n,color='#ffffff']=s.trim().split(/\s+/),d=integer(+n,0,700);if(!/^#[0-9a-f]{6}$/i.test(color))fail('Enter a color like #efece1.');
 const {c,ctx}=canvas(a.naturalWidth+2*d,a.naturalHeight+2*d);ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(a,d,d);return pngOut(c,'padded-image');
},{param:'Padding in pixels and a hex color',hint:'Adds an equal border on all sides while preserving the original image size.'});
img('flatten-transparency','Replace transparency with a custom color','#efece1',(a,s)=>{const v=s.trim();if(!/^#[0-9a-f]{6}$/i.test(v))fail('Enter a six-digit hex color.');const {c,ctx}=canvas(a.naturalWidth,a.naturalHeight);ctx.fillStyle=v;ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(a,0,0);return pngOut(c,'solid-image');},{param:'Background color, e.g. #efece1'});
img('image-text-watermark','Watermark a photo with text','DRAFT PREVIEW',(a,s)=>{
 const label=s.trim();if(!label||[...label].length>55||/[\r\n]/.test(label))fail('Use one line of up to 55 characters.');
 const {c,ctx}=canvas(a.naturalWidth,a.naturalHeight);ctx.drawImage(a,0,0);const size=Math.max(7,Math.min(72,Math.floor(c.width/17)));const pad=Math.min(Math.max(3,Math.round(size*.55)),c.width*.05);ctx.font='700 '+size+'px system-ui, sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';
 ctx.fillStyle='rgba(20,20,20,.72)';ctx.fillRect(0,Math.max(0,c.height-size-2*pad),c.width,size+2*pad);ctx.fillStyle='#fff';ctx.fillText(label,c.width-pad,c.height-pad,Math.max(1,c.width-pad*2));return pngOut(c,'watermarked-photo');
},{param:'Watermark text',hint:'The watermark is flattened into a new PNG while the original file stays unchanged.'});
function pixelInfo(a){const {c,ctx}=canvas(a.naturalWidth,a.naturalHeight);ctx.drawImage(a,0,0);return {c,ctx};}
const hex=n=>n.toString(16).padStart(2,'0');
img('image-color-sample','Sample a pixel color','2 3',(a,s)=>{
 const [x,y]=numbers(s,2).map((v,i)=>integer(v,0,(i?a.naturalHeight:a.naturalWidth)-1)),{ctx}=pixelInfo(a);const d=[...ctx.getImageData(x,y,1,1).data];return JSON.stringify({x,y,rgb:d.slice(0,3),alpha:d[3],hex:'#'+d.map(hex).join('')},null,2);
},{param:'X and Y pixel coordinates',sub:'Measure & inspect'});
img('palette-from-photo','Extract a dominant image palette','6',(a,s)=>{
 const k=integer(numbers(s,1)[0],2,12),r=Math.min(1,120/Math.max(a.naturalWidth,a.naturalHeight)),w=Math.max(1,Math.round(a.naturalWidth*r)),h=Math.max(1,Math.round(a.naturalHeight*r)),{ctx}=canvas(w,h);ctx.drawImage(a,0,0,w,h);
 const d=ctx.getImageData(0,0,w,h).data,m=new Map();let meaningful=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;meaningful++;const key=((d[i]>>5)<<6)|((d[i+1]>>5)<<3)|(d[i+2]>>5);const s=m.get(key)||[0,0,0,0];s[0]+=d[i];s[1]+=d[i+1];s[2]+=d[i+2];s[3]++;m.set(key,s);}
 return JSON.stringify([...m.values()].sort((x,y)=>y[3]-x[3]).slice(0,k).map(v=>({hex:'#'+v.slice(0,3).map(n=>hex(Math.round(n/v[3]))).join(''),sampledPercent:+(100*v[3]/meaningful).toFixed(1)})),null,2);
},{param:'Maximum number of colors (2–12)',sub:'Measure & inspect',hint:'Estimates dominant tones from a small copy; highly transparent pixels are ignored.'});
img('transparency-report','Inspect image transparency','',a=>{
 const {c,ctx}=pixelInfo(a);const d=ctx.getImageData(0,0,c.width,c.height).data;let zero=0,partial=0;for(let i=3;i<d.length;i+=4){if(d[i]===0)zero++;else if(d[i]<255)partial++;}
 return JSON.stringify({width:c.width,height:c.height,fullyTransparentPixels:zero,partiallyTransparentPixels:partial,opaquePixels:c.width*c.height-zero-partial},null,2);
},{sub:'Measure & inspect'});
img('pixelate-area','Pixelate an area of a photo','2 2 8 8 4',(a,s)=>{
 const [x,y,w,h,b]=numbers(s,5);integer(x,0,a.naturalWidth-1);integer(y,0,a.naturalHeight-1);integer(w,1,a.naturalWidth-x);integer(h,1,a.naturalHeight-y);integer(b,2,128);
 const {c,ctx}=pixelInfo(a),v=canvas(Math.max(1,Math.ceil(w/b)),Math.max(1,Math.ceil(h/b)));
 v.ctx.drawImage(c,x,y,w,h,0,0,v.c.width,v.c.height);ctx.clearRect(x,y,w,h);ctx.imageSmoothingEnabled=false;ctx.drawImage(v.c,x,y,w,h);return pngOut(c,'pixelated-photo');
},{param:'Left, top, width, height, block size (pixels)',hint:'Creates a visual effect. Do not treat pixelation as secure redaction.'});
add('photo-contact-sheet','Create a photo contact sheet','Images','Advanced photo tools','3',async(fs,s)=>{
 const cols=integer(numbers(s,1)[0],1,5);if(fs.length<2||fs.length>20||fs.reduce((n,f)=>n+f.size,0)>55_000_000)fail('Choose two to twenty images under 55 MB total.');
 const w=256,rows=Math.ceil(fs.length/cols),{c,ctx}=canvas(cols*w,rows*w);ctx.fillStyle='#eeeae1';ctx.fillRect(0,0,c.width,c.height);
 for(const [i,f] of fs.entries()){const a=await openImage(f),r=Math.min((w-16)/a.naturalWidth,(w-16)/a.naturalHeight),x=(i%cols)*w+(w-a.naturalWidth*r)/2,y=Math.floor(i/cols)*w+(w-a.naturalHeight*r)/2;ctx.drawImage(a,x,y,a.naturalWidth*r,a.naturalHeight*r);}
 return pngOut(c,'photo-contact-sheet');
},{file:true,multiple:true,minFiles:2,accept:imageAccept,param:'Number of columns (1–5)',hint:'Arranges selected images in a printable grid, without cropping.'});
