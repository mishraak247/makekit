function rgb(hex){
 if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Use #RRGGBB colors.');
 return Array.from(hex.slice(1).matchAll(/../g),m=>{
  const c=parseInt(m[0],16)/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
 });
}
function luminance(hex){const [r,g,b]=rgb(hex);return 0.2126*r+0.7152*g+0.0722*b;}
export function ringCheck(input){
 if(typeof input!=='string'||input.length>2000)throw Error('Paste one small JSON object like the example.');
 let o;try{o=JSON.parse(input)}catch{throw Error('Paste a JSON object like the example.');}
 if(!o||typeof o!=='object'||Array.isArray(o))throw Error('Paste a JSON object like the example.');
 const {width:w,height:h,thickness:t,offset=0,background,outline}=o;
 if(![w,h,t,offset].every(Number.isFinite)||w<=0||h<=0||t<=0||offset<0||Math.max(w,h)>10000||Math.max(t,offset)>100)throw Error('Use positive sizes up to 10,000px, a positive outline thickness up to 100px, and an offset between 0 and 100px.');
 const a=luminance(background),b=luminance(outline);
 const contrast=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05),reference=4*(w+h);
 const area=2*t*(w+h+4*offset)+4*t*t;
 return {contrast:Math.round(contrast*1000)/1000,minimumContrast:3,areaPx2:Math.round(area*1000)/1000,referenceAreaPx2:Math.round(reference*1000)/1000,contrastAtLeast3:contrast>=3,areaAtLeastReference:area>=reference,note:'Advisory only. Assumes a solid rectangular outline on a flat background with no clipping, rounding, overlap, or transparency. This does not establish WCAG conformance.'};
}
export const urgentFocus3Tools=[{id:'rectangular-focus-outline-check',name:'Check a keyboard focus outline',group:'Color & CSS',sub:'Accessibility design',aliases:'WCAG focus appearance keyboard ring outline unchanged pixel contrast area AAA',hint:'Estimate color change and area for a solid rectangular CSS focus outline on a flat background. Does not audit the page or prove accessibility conformance.',labelA:'Focus outline JSON',example:'{"width":100,"height":40,"thickness":3,"offset":2,"background":"#ffffff","outline":"#000000"}',run:input=>JSON.stringify(ringCheck(input),null,2)}];
