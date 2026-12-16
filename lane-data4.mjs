const LIMIT=1500000;
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const escapePointer=x=>String(x).replaceAll('~','~0').replaceAll('/','~1');
export function inspectLocalJsonLd(input){
 if(typeof input!=='string'||input.length>LIMIT)throw Error('Use up to 1.5 million characters of JSON-LD.');
 let data;try{data=JSON.parse(input);}catch{throw Error('Enter valid JSON.');}
 if(!isObject(data)&&!Array.isArray(data))throw Error('Use a JSON object or array.');
 const ids=new Map(), stack=[{value:data,path:''}];let contextsSkipped=0, invalidIds=0, visited=0, reportChars=0;
 while(stack.length){
  const {value,path}=stack.pop();
  if(++visited>100000||path.length>4000)throw Error('Document structure exceeds the inspection limit.');
  if(Array.isArray(value)){
   for(let i=value.length-1;i>=0;i--)if(isObject(value[i])||Array.isArray(value[i]))stack.push({value:value[i],path:path+'/'+i});
  }else if(isObject(value)){
   if(Object.hasOwn(value,'@context'))contextsSkipped++;
   if(Object.hasOwn(value,'@value'))continue;
   if(Object.hasOwn(value,'@id')){
    const id=value['@id'];
    if(typeof id!=='string'||!id.trim()||id.length>4000)invalidIds++;
    else{
     reportChars+=path.length+id.length+32;
     if(reportChars>750000)throw Error("Literal ID report exceeds the output limit. Use a smaller document.");
     if(!ids.has(id)&&ids.size>=5000)throw Error('Document contains more than 5,000 distinct literal IDs.');
     if(!ids.has(id))ids.set(id,{id,declarationLike:[],referenceOnly:[]});
     const entry=ids.get(id);
     const role=Object.keys(value).some(key=>!['@id','@context','@index'].includes(key))?'declarationLike':'referenceOnly';
     if(entry[role].length>=500)throw Error('A literal ID occurs more than 500 times in one role.');
     entry[role].push(path);
    }
   }
   const keys=Object.keys(value);
   for(let i=keys.length-1;i>=0;i--){
    const key=keys[i], child=value[key];
    if(key!=='@context'&&(isObject(child)||Array.isArray(child)))stack.push({value:child,path:path+'/'+escapePointer(key)});
   }
  }
 }
 return {distinctLiteralIds:ids.size,contextsSkipped,invalidIds,ids:[...ids.values()].map(row=>({...row,hasLocalDeclaration:row.declarationLike.length>0})),note:'Groups exact literal @id strings only. A reference with no declaration here may be valid elsewhere. Paths are JSON Pointers (empty string is the root). Contexts, aliases, base IRIs, and graph scopes are not resolved.'};
}
export function inspectUtf8Lines(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>10*1024*1024)throw Error('Choose one text file up to 10 MiB.');
 const bom=bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf;
 if((bytes[0]===0xff&&bytes[1]===0xfe)||(bytes[0]===0xfe&&bytes[1]===0xff))throw Error('This appears to be UTF-16 or UTF-32, not UTF-8.');
 if(bytes.includes(0))throw Error('File contains a NUL byte. This inspector accepts plain UTF-8 text only.');
 try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('File does not decode as UTF-8. No alternative encoding is guessed.');}
 const counts={LF:0,CRLF:0,CR:0},firstLocations={LF:[],CRLF:[],CR:[]};
 let line=1,finalTerminator=null;
 for(let i=bom?3:0;i<bytes.length;i++){
  const offset=i;
  let kind;
  if(bytes[i]===13){kind=bytes[i+1]===10?'CRLF':'CR';if(kind==='CRLF')i++;}
  else if(bytes[i]===10)kind='LF';
  if(kind){counts[kind]++;if(firstLocations[kind].length<10)firstLocations[kind].push({line,offset});line++;if(i===bytes.length-1)finalTerminator=kind;}
 }
 return {byteLength:bytes.length,utf8Bom:bom,counts,mixed:Object.values(counts).filter(n=>n>0).length>1,finalTerminator,firstLocations,note:'Offsets are zero-based original file bytes; line numbers start at 1. Displays at most ten locations per convention. The file is not rewritten.'};
}
const pretty=o=>JSON.stringify(o,null,2);
export const data4Tools=[
 {id:'json-ld-literal-id-inventory',name:'Inventory literal JSON-LD IDs',group:'Developer',sub:'Structured data',aliases:'JSON LD JSON-LD local literal @id identifier graph reference index',labelA:'JSON-LD document',example:'{"@graph":[{"@id":"#book","author":{"@id":"#person"}},{"@id":"#person","name":"Pat"}]}',hint:'Group identical literal @id values and distinguish objects containing properties from reference-only objects. Does not interpret contexts or resolve identifiers, and never connects to external sites.',run:text=>pretty(inspectLocalJsonLd(text))},
 {id:'utf8-file-line-ending-inventory',name:'Inspect a UTF-8 file’s line endings',group:'Developer',sub:'Text file diagnostics',aliases:'CRLF LF CR file newline end of line EOL final newline UTF8 BOM mixed',file:true,accept:'.txt,.csv,.tsv,.md,.js,.css,.html,.json,.log,.xml,.yaml,.yml,text/*',hint:'Count LF, CRLF and CR, locate the first occurrences by byte, and check for a UTF-8 BOM or missing final line break. Reads one UTF-8 file of up to 10 MiB without uploading or altering it.',
  async run(files){if(files?.length!==1||files[0].size>10*1024*1024)throw Error('Choose one text file up to 10 MiB.');return pretty(inspectUtf8Lines(new Uint8Array(await files[0].arrayBuffer())));}
 }
];
