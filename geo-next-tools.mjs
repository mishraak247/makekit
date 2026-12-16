// Input-only utilities. Nothing here opens URLs, requests maps or persists coordinates.
const fail=message=>{throw new Error(message);};
const trimmed=(input,max,label)=>{
  if(typeof input!=='string'||input.length>max)fail(label+' must contain at most '+max+' characters.');
  return input.trim();
};
// Keep exact decimal strings rather than rounding through binary floats. Latitude and
// longitude range checking must not accept a value marginally beyond a pole/dateline.
function decimal(raw,label,{unsigned=false,digits=32,max}={}){
  const m=/^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if(!m || (unsigned&&m[1]) || m[2].length>digits || (m[3]?.length??0)>32){
    fail(label+' must be '+(unsigned?'a nonnegative':'a')+' decimal with no units or exponent.');
  }
  const whole=m[2].replace(/^0+(?=\d)/,'');
  const fraction=(m[3]??'').replace(/0+$/,'');
  if(max!==undefined && (Number(whole)>max || (Number(whole)===max&&fraction))){
    fail(label+' must be from −'+max+' to '+max+' degrees.');
  }
  return (m[1]&&(whole!=='0'||fraction)?'-':'')+whole+(fraction?'.'+fraction:'');
}
const extension=/^([A-Za-z0-9-]+)(?:=((?:[A-Za-z0-9_.!~*'()\[\]:&+$-]|%[0-9A-Fa-f]{2})+))?$/;
// WGS84 subset of RFC 5870. Extensions retained as opaque syntax; never decoded,
// executed or used as a source of coordinate system, altitude or uncertainty.
export function inspectGeoUri(input){
  const text=trimmed(input,384,'Input');
  const uri=/^geo:/i.test(text);
  let [raw,...params]=(uri?text.slice(4):text).split(';');
  const coords=raw.split(',').map(v=>uri?v:v.trim());
  if(coords.length<2||coords.length>3)fail('Enter latitude, longitude and optionally altitude, separated by commas.');
  const latitudeDegrees=decimal(coords[0],'Latitude',{digits:2,max:90});
  const longitudeDegrees=decimal(coords[1],'Longitude',{digits:3,max:180});
  const altitudeMeters=coords.length===3?decimal(coords[2],'Altitude'):null;
  let crsSeen=false,uncertaintyMeters=null;
  const uninterpretedExtensions=[];
  for(const [index,param] of params.entries()){
    if(/^crs(?:=|$)/i.test(param)){
      if(crsSeen||index!==0)fail('The crs parameter may appear once and must come first.');
      if(!/^crs=wgs84$/i.test(param))fail('Only the WGS84 coordinate reference system is supported.');
      crsSeen=true;
    }else if(/^u(?:=|$)/i.test(param)){
      if(uncertaintyMeters!==null||uninterpretedExtensions.length)fail('Uncertainty may appear once, before any extension parameters.');
      if(!/^u=/i.test(param))fail('Use u= followed by uncertainty in meters.');
      uncertaintyMeters=decimal(param.slice(2),'Uncertainty',{unsigned:true});
    }else{
      if(!extension.test(param))fail('Invalid geo URI parameter.');
      uninterpretedExtensions.push(param);
    }
  }
  const normalizedUri='geo:'+ [latitudeDegrees,longitudeDegrees,altitudeMeters].filter(v=>v!==null).join(',')
    +(uncertaintyMeters===null?'':';u='+uncertaintyMeters)
    +uninterpretedExtensions.map(x=>';'+x).join('');
  return {uri:normalizedUri,crs:'WGS84',latitudeDegrees,longitudeDegrees,altitudeMeters,uncertaintyMeters,uninterpretedExtensions};
}
const asInteger=(s,label,limit)=>{
  if(!/^\d{1,8}$/.test(s))fail(label+' must be a nonnegative whole number.');
  const n=Number(s);
  if(n>limit)fail(label+' must be at most '+limit+'.');
  return n;
};
// Quadkeys preserve leading zeros. Use arithmetic, not signed bitwise shifts.
export function inspectQuadkey(input){
  const text=trimmed(input,120,'Input');
  if(!text.includes(',')){
    if(!/^[0-3]{1,23}$/.test(text))fail('Enter a 1–23 digit quadkey containing only 0, 1, 2, 3, or enter zoom, x, y.');
    let x=0,y=0;
    for(const c of text){const q=Number(c);x=x*2+q%2;y=y*2+Math.floor(q/2);}
    return {quadkey:text,zoom:text.length,x,y};
  }
  const parts=text.split(',').map(x=>x.trim());
  if(parts.length!==3)fail('Enter exactly three fields in zoom, x, y order.');
  const zoom=asInteger(parts[0],'Zoom',23);
  if(zoom<1)fail('Zoom must be from 1 to 23.');
  const max=2**zoom-1;
  const x=asInteger(parts[1],'X',max),y=asInteger(parts[2],'Y',max);
  let quadkey='';
  for(let step=2**(zoom-1);step>=1;step/=2){
    quadkey+=String(Math.floor(x/step)%2+2*(Math.floor(y/step)%2));
  }
  return {quadkey,zoom,x,y};
}
export const geoNextTools=[
  {id:'geo-uri-compose-inspect',name:'Compose or inspect a geo URI',group:'GeoJSON & maps',sub:'Coordinates and tiles',
    hint:'Enter a WGS84 geo URI or latitude, longitude[, altitude][;u=uncertainty]. Altitude and uncertainty are in meters. Coordinates stay in the browser; no map opens.',
    labelA:'Geo URI or coordinates',example:'51.5,-0.12;u=20',
    run(input){return JSON.stringify(inspectGeoUri(input),null,2);}},
  {id:'bing-quadkey-convert',name:'Convert a Bing Maps quadkey and tile coordinates',group:'GeoJSON & maps',sub:'Coordinates and tiles',
    hint:'Enter a quadkey (keep leading zeroes), or type zoom, x, y to make one. Zoom levels 1–23. No tiles are requested.',
    labelA:'Quadkey or zoom, x, y',example:'213',
    run(input){return JSON.stringify(inspectQuadkey(input),null,2);}}
];
