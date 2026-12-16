export function axisFixture({tag='wght',min=200,def=400,max=800}={}){
 const bytes=new Uint8Array(64),view=new DataView(bytes.buffer);const char=(i,s)=>bytes.set([...s].map(c=>c.charCodeAt(0)),i);
 view.setUint32(0,0x00010000);view.setUint16(4,1);
 char(12,'fvar');view.setUint32(20,28);view.setUint32(24,36);
 view.setUint16(28,1);view.setUint16(32,16);view.setUint16(34,2);view.setUint16(36,1);view.setUint16(38,20);
 char(44,tag);view.setInt32(48,min*65536);view.setInt32(52,def*65536);view.setInt32(56,max*65536);view.setUint16(62,256);
 return bytes;
}
export const browserCases=[
 {css:'font-weight: 100 900;',expected:{font:{min:200,default:400,max:800},declaration:{min:100,max:900},fits:false,issues:['Declaration starts below the font minimum.','Declaration ends above the font maximum.']}},
 {css:'300 700',expected:{font:{min:200,default:400,max:800},declaration:{min:300,max:700},fits:true,issues:[]}},
];
