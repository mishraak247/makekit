const CAP=2*1024*1024, MAX=3000;
const envelope=/^From [!-~]{1,254} (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?: [1-9]|0[1-9]|[12][0-9]|3[01]) (?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9] [0-9]{4}$/;
const messageId=/^<[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+(?:\.[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+)*@[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+(?:\.[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+)*>$/;
const need=(ok,msg)=>{if(!ok)throw Error(msg);};
export function reviewMbox(bytes){
 need(bytes instanceof Uint8Array&&bytes.length<=CAP,'Choose one MBOX file up to 2 MB.');
 const text=new TextDecoder('windows-1252',{ignoreBOM:true}).decode(bytes);
 need(!text.includes('\0')&&!/\r(?!\n)/.test(text),'Unsupported binary data or line endings.');
 const lines=text.split(/\r?\n/);
 // Scan lines only. mboxrd body lines beginning with From are escaped.
 const groups=new Map();
 let count=0, missing=0, unsupported=0, mode='boundary', fields=[], field=null, hSize=0;
 function closeHeaders(){
   const ids=fields.filter(f=>f[0]==='message-id');
   if(ids.length===0)missing++;
   else if(ids.length!==1||!messageId.test(ids[0][1].trim()))unsupported++;
   else{const id=ids[0][1].trim();if(!groups.has(id))groups.set(id,[]);groups.get(id).push(count);}
 }
 for(let i=0;i<lines.length;i++){
   const line=lines[i];
   if(line.startsWith('From ')||mode==='boundary'){
     need(envelope.test(line),'Unsupported or ambiguous MBOX envelope at line '+(i+1)+'. Use standard mboxrd with escaped body From lines.');
     need(mode!=='headers','Message '+count+' has no header/body blank line.');
     need(++count<=MAX,'Limit exceeded: 3,000 messages.');
     mode='headers';fields=[];field=null;hSize=0;continue;
   }
   if(mode!=='headers')continue;
   if(line===''){
     need(fields.length>0&&i<lines.length-1,'Message '+count+' has no complete header block.');
     closeHeaders();mode='body';continue;
   }
   hSize+=line.length+1;need(hSize<=65536,'Message '+count+' headers exceed 64 KB.');
   if(/^[ \t]/.test(line)){
     need(field!==null,'Invalid folded header in message '+count+'.');
     field[1]+=' '+line.trim();continue;
   }
   const m=/^([!-9;-~]+):[ \t]*(.*)$/.exec(line);need(m,'Unrecognized header in message '+count+'.');
   field=[m[1].toLowerCase(),m[2]];fields.push(field);
 }
 need(mode==='body','Message '+count+' has no complete header block.');
 const duplicates=[...groups].filter(([,positions])=>positions.length>1).map(([messageId,messageNumbers])=>({messageId,messageNumbers}));
 return {messageCount:count,duplicateGroups:duplicates.length,duplicates,missingMessageId:missing,unsupportedMessageId:unsupported,note:'Restricted mboxrd-style envelopes only. Message IDs are compared exactly; missing, repeated, or unsupported ID headers are excluded. Body, attachments, and links were not opened. Report can contain private message IDs.'};
}
export const doc4Tools=[{
 id:'mbox-message-id-review',name:'Find duplicate Message-IDs in an MBOX archive',group:'Document & research lab',sub:'Review',
 file:true,accept:'.mbox,.mbx,application/mbox',aliases:'mailbox archive mboxrd duplicate emails Message-ID metadata report',
 hint:'Checks a local mboxrd archive for repeated Message-IDs, without opening messages or attachments. Standard weekday/month envelope, at most 2 MB and 3,000 messages. Preview may contain private IDs.',
 async run(files){need(files?.length===1&&files[0].size<=CAP,'Choose one MBOX file up to 2 MB.');return JSON.stringify(reviewMbox(new Uint8Array(await files[0].arrayBuffer())),null,2);}
}];
