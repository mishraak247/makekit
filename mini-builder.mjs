export const operationLabels=Object.freeze({
 trim:'Trim whitespace',upper:'Uppercase',lower:'Lowercase',sort:'Sort lines',unique:'Remove duplicate lines',
 blank:'Remove blank lines',words:'Count words',lines:'Count lines',pretty:'Format JSON',compact:'Minify JSON',
 slug:'Make URL slug',urlencode:'URL-encode text',urldecode:'URL-decode text',bullets:'Add Markdown bullets'
});
export function valid(spec){
  if(!spec||typeof spec.name!=='string')throw Error('Name your tool.');
  const name=spec.name.trim();if(!name||[...name].length>50||/[\u0000-\u001f\u007f]/.test(name))throw Error('Use a name from 1 to 50 characters, without line breaks.');
  if(!Array.isArray(spec.steps)||spec.steps.length<1||spec.steps.length>6||spec.steps.some(k=>!Object.hasOwn(operationLabels,k)))throw Error('Choose between one and six supported operations.');
  return {name,steps:spec.steps};
}
export function runPipeline(input,steps){
  if(typeof input!=='string'||input.length>100000)throw Error('Input may be at most 100,000 characters.');
  const ops={
    trim:s=>s.trim(),upper:s=>s.toUpperCase(),lower:s=>s.toLowerCase(),
    sort:s=>s.split(/\r?\n/).sort((a,b)=>a.localeCompare(b)).join('\n'),
    unique:s=>[...new Set(s.split(/\r?\n/))].join('\n'),
    blank:s=>s.split(/\r?\n/).filter(x=>x.trim()).join('\n'),
    words:s=>String(s.trim().match(/\S+/gu)?.length||0),
    lines:s=>String(s?s.split(/\r?\n/).length:0),
    pretty:s=>JSON.stringify(JSON.parse(s),null,2),compact:s=>JSON.stringify(JSON.parse(s)),
    slug:s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),
    urlencode:s=>encodeURIComponent(s),urldecode:s=>decodeURIComponent(s),
    bullets:s=>s.split(/\r?\n/).filter(x=>x.trim()).map(x=>'- '+x.trim()).join('\n')
  };
  let s=input;
  for(const op of steps){if(!Object.hasOwn(ops,op))throw Error('Unsupported operation.');s=ops[op](s);if(s.length>250000)throw Error('Result exceeds 250,000 characters.');}
  return s;
}
const encoded=s=>JSON.stringify(s).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const escapeHTML=s=>s.replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[x]);
export const miniStyle='body{box-sizing:border-box;font:16px/1.45 system-ui;background:#f7f4e9;color:#202e27;min-width:280px;max-width:720px;margin:auto;padding:18px}h1{font:32px Georgia;margin:.2em 0}textarea{box-sizing:border-box;width:100%;margin:4px 0 9px;padding:8px;border:1px solid #adb39d;border-radius:7px;background:#fffdf6;font:13px monospace}button{padding:7px 12px;background:#202e27;color:white;border:0;border-radius:7px;margin:0 6px 8px 0}label{display:block;font-weight:600}';
export function miniScript(spec){
  const {steps}=valid(spec);
  return '"use strict";\n'+runPipeline.toString()+'\nconst steps = '+encoded(steps)+';\n'+
    'document.getElementById("run").addEventListener("click",()=>{const out=document.getElementById("out"),status=document.getElementById("status");try{out.value=runPipeline(document.getElementById("in").value,steps);status.textContent="Done.";}catch(e){out.value="";status.textContent=e.message;}});';
}
export function miniHTML(spec,ext=false){
  const {name}=valid(spec);
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src '+(ext?"'self'":"'unsafe-inline'")+'; script-src '+(ext?"'self'":"'unsafe-inline'")+';"><title>'+escapeHTML(name)+'</title>'+
    (ext?'<link rel="stylesheet" href="mini.css">':'<style>'+miniStyle+'</style>')+
    '<body><p>MakeKit · Offline tool</p><h1>'+escapeHTML(name)+'</h1><p>This tool processes input on your device.</p><label for="in">Input</label><textarea id="in" rows="6" maxlength="100000"></textarea><button type="button" id="run">Run</button><p id="status" role="status"></p><label for="out">Output</label><textarea id="out" readonly rows="6"></textarea>'+
    (ext?'<script src="mini.js"></script>':'<script>'+miniScript(spec)+'</script>')+'</body></html>';
}
export function skill(name,description,steps,asWorkflow=false){
  if(typeof name!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)||name.length>57)throw Error('Use a short lowercase name, such as review-a-report.');
  if(typeof description!=='string'||!description.trim()||description.length>400)throw Error('Enter a description of up to 400 characters.');
  const v=typeof steps==='string'?steps.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):[];
  if(!v.length||v.length>30||v.some(x=>x.length>350))throw Error('Enter 1–30 steps, each up to 350 characters.');
  if(asWorkflow)return JSON.stringify({name,description:description.trim(),steps:v.map((text,i)=>({order:i+1,text})),execution:'manual-review-required'},null,2);
  return ['---','name: '+name,'description: '+JSON.stringify(description.trim()),'---','','# '+name,'','## Steps','',...v.map((x,i)=>(i+1)+'. '+x),'','Review instructions before installing or running this skill. This export does not grant any permissions.',''].join('\n');
}
