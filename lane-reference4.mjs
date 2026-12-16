export function publicationCodes(raw) {
 if (typeof raw!=='string'||raw.length>24000) throw Error('Paste up to 24,000 characters.');
 const rows=raw.trim().split(/\r\n|\r|\n/);
 if (!raw.trim()||rows.length>250) throw Error('Paste 1 to 250 identifiers, one on each line.');
 return rows.flatMap((line,i)=>{
  if(!line.trim())return [];
  const value=line.trim(), hit=/^(?:(ISSN|ISMN)\s*:?\s*)?([\dXx -]+)$/i.exec(value);
  const row={line:i+1}, errored=(type,error)=>[Object.assign(row,{type,valid:false,error})];
  if(!hit)return errored(null,'Expected an ISSN or 13-digit ISMN.');
  const tag=hit[1]?.toUpperCase(), v=hit[2].replace(/[ -]/g,'').toUpperCase();
  if(tag!=='ISMN'&&/^\d{7}[0-9X]$/.test(v)){
   const sum=[...v.slice(0,7)].reduce((s,n,i)=>s+Number(n)*(8-i),0);
   const expected=(11-sum%11)%11, digit=expected===10?'X':String(expected);
   return v[7]===digit?[Object.assign(row,{type:'ISSN',valid:true,normalized:v.slice(0,4)+'-'+v.slice(4)})]:errored('ISSN','Checksum mismatch.');
  }
  if(tag!=='ISSN'&&/^9790\d{9}$/.test(v)){
   const sum=[...v.slice(0,12)].reduce((s,n,i)=>s+Number(n)*(i%2===0?1:3),0);
   const digit=String((10-sum%10)%10);
   return v[12]===digit?[Object.assign(row,{type:'ISMN',valid:true,normalized:v})]:errored('ISMN','Checksum mismatch.');
  }
  return errored(tag||null,'Expected an 8-character ISSN or a 13-digit ISMN beginning 9790.');
 });
}
export const reference4Tools=[{
 id:'issn-ismn-list-validation',name:'Check ISSNs and printed-music ISMNs',group:'Research',sub:'Publication identifiers',
 hint:'Checks formats and check digits only. One ISSN or 13-digit ISMN per line. Does not verify that a number was assigned or look up a publication.',
 aliases:'serial journal magazine periodical ISSN ISMN check digit checksum sheet music 9790',
 labelA:'Publication numbers',example:'ISSN 0317-8471\nISMN 979-0-2600-0043-8',
 run:raw=>JSON.stringify(publicationCodes(raw),null,2)
}];
