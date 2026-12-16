const hex=n=>Buffer.from((n.toString(16).length%2?'0':'')+n.toString(16),'hex');
const element=(id,body=Buffer.alloc(0))=>{
 const p=Buffer.isBuffer(body)?body:Buffer.concat(body);
 for(let w=1;w<=4;w++)if(p.length<2**(7*w)-1){
  const code=Buffer.alloc(w);code.writeUIntBE(2**(7*w)+p.length,0,w);
  return Buffer.concat([hex(id),code,p]);
 }
 throw Error('Synthetic fixture is too large.');
};
const s=(id,t)=>element(id,Buffer.from(t));
const n=(id,v)=>element(id,hex(v));
const display=(title,lang)=>element(0x80,[s(0x85,title),s(0x437c,lang)]);
const chapter=element(0xb6,[n(0x73c4,7),n(0x91,9007199254740993n),display('Opening','eng'),display('Ouverture','fra'),
 element(0xb6,[n(0x73c4,8),n(0x91,9007199254741000n),display('Inside','eng')])]);
const tracks=element(0x1654ae6b,[
 element(0xae,[n(0xd7,1),n(0x83,2),s(0x86,'A_OPUS')]),
 element(0xae,[n(0xd7,2),n(0x83,17),s(0x86,'S_TEXT/UTF8'),n(0x88,0),n(0x55aa,1),s(0x22b59d,'fr-CA')])
]);
export function fixture({doc='matroska',unknownCluster=false,unknownSegment=false,clusterBytes=10}={}){
 const media=unknownCluster?Buffer.concat([hex(0x1f43b675),Buffer.from([0xff])]):element(0x1f43b675,Buffer.alloc(clusterBytes,255));
 const chapters=element(0x1043a770,[element(0x45b9,[n(0x45bc,9),n(0x45db,1),chapter])]);
 const parts=[tracks,media,chapters];
 const segment=unknownSegment?Buffer.concat([hex(0x18538067),Buffer.from([0xff]),...parts]):element(0x18538067,parts);
 return Buffer.concat([element(0x1a45dfa3,[s(0x4282,doc)]),segment]);
}
