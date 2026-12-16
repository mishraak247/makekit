const insist=(ok,msg)=>{if(!ok)throw Error(msg);};
const maxBytes=10_000_000;
export const name='Check a variable font’s CSS weight range';
export const id='variable-font-css-weight-range';
export function readWeightAxis(bytes){
 insist(bytes instanceof Uint8Array&&bytes.length>=12&&bytes.length<=maxBytes,'Choose one TrueType or OpenType font up to 10 MB.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u16=i=>view.getUint16(i),u32=i=>view.getUint32(i);
 const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
 const n=u16(4),dirEnd=12+16*n;
 insist(u32(0)===0x00010000||tag(0)==='OTTO','Use an uncompressed .ttf or .otf font, not WOFF or a font collection.');
 insist(n>=1&&n<=512&&dirEnd<=bytes.length,'Malformed font table directory.');
 let offset,size;
 for(let i=12;i<dirEnd;i+=16){
  if(tag(i)!=='fvar')continue;
  insist(offset===undefined,'Duplicate font variations table.');
  offset=u32(i+8);size=u32(i+12);
 }
 insist(offset!==undefined,'No font variations table; this may be a static font.');
 insist(offset>=dirEnd&&offset%4===0&&size>=16&&size<=bytes.length-offset,'Malformed font variations table bounds.');
 insist(u16(offset)===1&&u16(offset+2)===0&&u16(offset+6)===2,'Unsupported font variations table header.');
 const start=u16(offset+4),count=u16(offset+8),stride=u16(offset+10);
 insist(start>=16&&count>0&&count<=256&&stride===20&&start+count*stride<=size,'Malformed font variation axes.');
 let result;
 for(let p=offset+start;p<offset+start+count*stride;p+=stride){
  if(tag(p)!=='wght')continue;
  insist(!result,'Duplicate font weight axis.');
  const fixed=i=>view.getInt32(i)/65536;
  result={min:fixed(p+4),default:fixed(p+8),max:fixed(p+12)};
  insist(result.min>=1&&result.max<=1000&&result.min<=result.default&&result.default<=result.max,'Malformed or out-of-range OpenType weight axis.');
 }
 insist(result,'The font is variable but does not have a wght axis.');
 return result;
}
export function declaredWeight(value){
 insist(typeof value==='string'&&value.length<=160,'Enter a single CSS font-weight declaration (up to 160 characters).');
 const parts=value.trim().replace(/^font-weight\s*:\s*/i,'').replace(/;\s*$/,'').split(/\s+/);
 insist(parts.length>=1&&parts.length<=2&&parts.every(v=>/^(?:normal|bold|[+]?(?:\d+(?:\.\d+)?|\.\d+))$/i.test(v)),'Use one or two CSS weights, e.g. 300 700 or font-weight: 300 700; browser-dependent keywords and expressions are excluded.');
 const [min,max=min]=parts.map(v=>({normal:400,bold:700})[v.toLowerCase()]??Number(v));
 insist(min>=1&&max<=1000&&min<=max,'Use ascending CSS weights from 1 through 1000.');
 return {min,max};
}
export function compareWeight(bytes,css){
 const font=readWeightAxis(bytes),declaration=declaredWeight(css);
 const issues=[];
 if(declaration.min<font.min)issues.push('Declaration starts below the font minimum.');
 if(declaration.max>font.max)issues.push('Declaration ends above the font maximum.');
 return {font,declaration,fits:issues.length===0,issues};
}
export const urgentAudit3Tools=[{
 id,name,group:'Color & CSS',sub:'Typography',file:true,param:true,accept:'.ttf,.otf,font/ttf,font/otf',
 aliases:'font-face descriptor font weight axis wght fvar OpenType TrueType variable typography',
 hint:'Choose one local .ttf or .otf (10 MB max) and paste one font-weight declaration, e.g. font-weight: 300 700;. Compares only the declared range with the actual weight axis; files are not uploaded.',
 example:'font-weight: 300 700;',
 async run(files,input){
  insist(files?.length===1&&files[0].size<=maxBytes,'Choose one local .ttf or .otf file up to 10 MB.');
  return JSON.stringify(compareWeight(new Uint8Array(await files[0].arrayBuffer()),input),null,2);
 },
}];
