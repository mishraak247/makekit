const bad = message => {throw new Error(message)};
const text = (source,label,max=180000) => {
 if(typeof source!=='string'||source.length>max)bad(label+' must be text up to '+max.toLocaleString('en-US')+' characters.');
 return source;
};
const json = x => JSON.stringify(x,null,2);
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);

export function npmPreview(source,command) {
 source=text(source,'package.json',120000);
 let pkg;
 try {pkg=JSON.parse(source)} catch {bad('Enter valid package.json JSON.')}
 if(!pkg||typeof pkg!=='object'||Array.isArray(pkg))bad('package.json must be a JSON object.');
 const scripts=own(pkg,'scripts')?pkg.scripts:{};
 if(!scripts||typeof scripts!=='object'||Array.isArray(scripts)||Object.values(scripts).some(x=>typeof x!=='string'))bad('scripts must be an object of script names and text commands.');
 if(typeof command!=='string'||command.length>120)bad('Enter one supported npm operation.');
 command=command.trim();
 const lists={
  'npm install':['preinstall','install','postinstall','prepublish','preprepare','prepare','postprepare'],
  'npm ci':['preinstall','install','postinstall','prepublish','preprepare','prepare','postprepare'],
  'npm pack':['prepack','prepare','postpack'],
  'npm publish':['prepublishOnly','prepack','prepare','postpack','publish','postpublish']
 };
 let order, missingNamedScript=false;
 if(own(lists,command))order=lists[command];
 else {
  const match=/^npm run ([a-zA-Z0-9][a-zA-Z0-9:_.-]{0,79})$/.exec(command);
  if(!match)bad('Use npm install, npm ci, npm pack, npm publish, or npm run NAME, without flags or arguments.');
  const name=match[1]; order=['pre'+name,name,'post'+name];missingNamedScript=!own(scripts,name);
 }
 const declaredSteps=missingNamedScript?[]:order.filter(name=>own(scripts,name)).map(name=>({name,command:scripts[name]}));
 return {operation:command,declaredSteps,missingNamedScript,
  note:'Static preview of declared root scripts for normal local operations. Does not run commands, inspect the filesystem, expand nested commands, account for flags or model dependencies, workspaces, default scripts, dry runs, or runtime failures.'};
}

export function jsonSequenceToLines(source) {
 source=text(source,'JSON text sequence');
 const rs='\x1e';
 if(!source.startsWith(rs))bad('The input must start with the actual ASCII Record Separator (U+001E), not the six characters of a JSON escape.');
 const records=source.slice(1).split(rs);
 if(records.length>2000)bad('Use at most 2,000 records.');
 return records.map((raw,i)=>{
  const row=i+1;
  if(!raw.endsWith('\n'))bad('Record '+row+' is missing its terminating LF.');
  try{JSON.parse(raw)}catch{bad('Record '+row+' is not valid JSON.');}
  let quoted=false,escaped=false,out='';
  for(const ch of raw){
   if(quoted){out+=ch;if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;}
   else if(ch==='"'){out+=ch;quoted=true;}
   else if(!(/[ \t\r\n]/).test(ch))out+=ch;
  }
  return out;
 }).join('\n')+'\n';
}

export function fixedWidthRows(source,spec) {
 source=text(source,'Fixed-width input',120000);
 spec=text(spec,'Column widths',400).trim();
 if(!/^\d{1,4}(?:\s*,\s*\d{1,4}){0,49}$/.test(spec))bad('Use a comma-separated list of 1–50 whole column widths.');
 const widths=spec.split(',').map(Number),total=widths.reduce((a,b)=>a+b,0);
 if(widths.includes(0)||total>4000)bad('Widths must be positive and the combined width must be at most 4,000.');
 const lines=source.split(/\r?\n/);
 if(lines.at(-1)==='')lines.pop();
 if(!lines.length||lines.length>2000)bad('Enter between 1 and 2,000 rows.');
 return {widths,rows:lines.map((line,i)=>{
  if(/[\x00-\x1f\x7f]/.test(line))bad('Row '+(i+1)+' contains a control character or a tab.');
  const points=[...line];
  if(points.length!==total)bad('Row '+(i+1)+' has '+points.length+' code points; expected '+total+'.');
  let start=0; return widths.map(w=>{const cell=points.slice(start,start+w).join('');start+=w;return cell;});
 }),note:'Widths count Unicode code points, not UTF-8 bytes, grapheme clusters, or visual columns. Space padding is preserved.'};
}

function manifest(source,label) {
 source=text(source,label,180000);
 const found=new Map();
 for(const [i,line] of source.split(/\r?\n/).entries()){
  if(!line)continue;
  const match=/^([a-fA-F0-9]{64}) [ *]([^\x00-\x1f\x7f]+)$/.exec(line);
  if(!match)bad(label+', line '+(i+1)+': expected unmangled GNU sha256sum format; escaped filenames and non-SHA-256 lines are unsupported.');
  const file=match[2];if(found.has(file))bad(label+', line '+(i+1)+': duplicate filename.');
  if(found.size>=1500)bad(label+' has more than 1,500 file entries.');
  found.set(file,match[1].toLowerCase());
 }
 if(!found.size)bad(label+' contains no file entries.');
 return found;
}
export function compareSha256Manifests(left,right) {
 const a=manifest(left,'Original manifest'),b=manifest(right,'New manifest');
 const added=[],removed=[],changed=[];let unchanged=0;
 for(const [file,oldDigest] of a){
  if(!b.has(file))removed.push(file);
  else if(b.get(file)!==oldDigest)changed.push({file,oldDigest,newDigest:b.get(file)});
  else unchanged++;
 }
 for(const file of b.keys())if(!a.has(file))added.push(file);
 return {added,removed,changed,unchanged,note:'Only manifest text is compared. Files are not opened; digests, signatures and provenance are not independently verified.'};
}
const manifestExample='a'.repeat(64)+'  report.txt\n'+'b'.repeat(64)+' *old.bin';
export const urgentData2Tools=[
 {id:'urgent-data-npm-lifecycle-preview',name:'Preview npm package lifecycle scripts',group:'Developer',sub:'Package releases',
 aliases:'npm package json script install ci pack publish run order static lifecycle hooks no execution',
 paired:true,labelA:'Paste package.json',labelB:'Operation',
 example:'{"scripts":{"prepack":"echo prepare","prepare":"echo build","postpack":"echo done"}}',example2:'npm pack',
 hint:'Preview declared root scripts in order for one npm operation. This only reads the pasted JSON and never executes anything.',
 run:(a,b)=>json(npmPreview(a,b))},
 {id:'urgent-data-json-text-sequence',name:'Convert RFC 7464 JSON sequence to JSON Lines',group:'Developer',sub:'Data formats',
 aliases:'json-seq jsonlines jsonl ndjson rfc 7464 ascii record separator RS framed json',
 labelA:'Paste JSON text sequence with actual U+001E separators',
 example:'\x1e{\n "id": 9007199254740993, "message": "keep  spaces"\n}\n\x1e[1, 2]\n',
 hint:'Convert LF-terminated JSON records prefixed by ASCII RS to JSON Lines, preserving exact number tokens and string escapes.',run:jsonSequenceToLines},
 {id:'urgent-data-fixed-width-table',name:'Split fixed-width text into table rows',group:'Developer',sub:'Data formats',
 aliases:'fixed column offsets legacy report bank table parse Unicode code point',
 paired:true,labelA:'Fixed-width text',labelB:'Comma-separated column widths',
 example:'A001North  42\nA002South 103',example2:'4,6,3',
 hint:'Split strictly equal-width lines by column widths. Returns JSON and preserves padding. Widths count Unicode code points.',
 run:(a,b)=>json(fixedWidthRows(a,b))},
 {id:'urgent-data-compare-sha256-manifests',name:'Compare GNU SHA-256 checksum manifests',group:'Developer',sub:'Package releases',
 aliases:'compare sha256sum snapshot manifests release file integrity digest changed added removed',
 paired:true,labelA:'Original sha256sum output',labelB:'New sha256sum output',
 example:manifestExample,example2:'c'.repeat(64)+'  report.txt\n'+'d'.repeat(64)+' *new.bin',
 hint:'Compare two GNU sha256sum lists by exact path. Reports added, removed and changed checksums without reading or validating actual files.',
 run:(a,b)=>json(compareSha256Manifests(a,b))}
];
