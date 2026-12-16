export function checkOrcid(input) {
  const match=/^(?:https?:\/\/orcid\.org\/)?([0-9]{4}-?[0-9]{4}-?[0-9]{4}-?[0-9]{3}[0-9Xx])$/i.exec(String(input).trim());
  if(!match || (match[1].includes('-') && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dXx]$/.test(match[1])))throw Error('Enter a 16-character ORCID iD, with consistent hyphens or no hyphens.');
  const raw=match[1].replaceAll('-','').toUpperCase();
  let total=0;for(const digit of raw.slice(0,15))total=(total+Number(digit))*2;
  const check=(12-total%11)%11, expected=check===10?'X':String(check);
  if(raw[15]!==expected)throw Error('Invalid ORCID checksum. Check the identifier for typos.');
  return 'https://orcid.org/'+raw.match(/.{4}/g).join('-');
}
export function checkGeojson(text) {
  if(typeof text!=='string'||text.length>1000000)throw Error('Enter GeoJSON up to one million characters.');
  let root;try {root=JSON.parse(text)} catch {throw Error('Input is not valid JSON.');}
  let features=0, geometries=0, positions=0;
  function fail(path,msg){throw Error(path+': '+msg);}
  function pos(v,p){if(!Array.isArray(v)||v.length<2||v.length>3||!v.every(Number.isFinite))fail(p,'expected two or three finite numbers');if(Math.abs(v[0])>180||Math.abs(v[1])>90)fail(p,'longitude or latitude is out of range');positions++;}
  function seq(v,p,min,fn){if(!Array.isArray(v)||v.length<min)fail(p,'expected an array with at least '+min+' entries');v.forEach((entry,i)=>fn(entry,p+'['+i+']'));}
  function line(v,p){seq(v,p,2,pos);}
  function ring(v,p){seq(v,p,4,pos);const a=v[0],b=v.at(-1);if(a.length!==b.length||a.some((n,i)=>n!==b[i]))fail(p,'linear ring is not closed');}
  function poly(v,p){seq(v,p,1,ring);}
  function obj(v,p){if(!v||typeof v!=='object'||Array.isArray(v))fail(p,'expected an object');}
  const coordinateCheck=new Map([['Point',pos],['MultiPoint',(v,p)=>seq(v,p,1,pos)],['LineString',line],['MultiLineString',(v,p)=>seq(v,p,1,line)],['Polygon',poly],['MultiPolygon',(v,p)=>seq(v,p,1,poly)]]);
  function geometry(v,p,depth){
    obj(v,p);if(depth>32)fail(p,'too many nested geometry collections');
    geometries++;
    if(v.type==='GeometryCollection'){seq(v.geometries,p+'.geometries',0,(g,path)=>geometry(g,path,depth+1));return;}
    const fn=coordinateCheck.get(v.type);if(!fn)fail(p,'unrecognized geometry type');fn(v.coordinates,p+'.coordinates');
  }
  function feature(v,p){obj(v,p);if(v.type!=='Feature')fail(p,'expected a Feature');if(v.properties!==null)obj(v.properties,p+'.properties');if(v.geometry!==null)geometry(v.geometry,p+'.geometry',0);features++;}
  obj(root,'$');
  if(root.type==='FeatureCollection')seq(root.features,'$.features',0,feature);
  else if(root.type==='Feature')feature(root,'$');else geometry(root,'$',0);
  return {features,geometries,positions};
}
export const fastReferenceTools=[
 {id:'orcid-checksum-normalizer',name:'Check an ORCID iD checksum',group:'Research',sub:'Research identifiers',aliases:'ORCID scholar identifier checksum validator MOD 11-2',hint:'Checks the format and checksum locally and gives the canonical link. It does not look up a person or confirm the iD was issued.',labelA:'ORCID iD or link',example:'0000-0002-1825-0097',run:checkOrcid},
 {id:'geojson-shape-position-check',name:'Check GeoJSON shape and coordinates',group:'GeoJSON & maps',sub:'Geometry QA',aliases:'RFC 7946 GIS validator feature collection coordinates longitude latitude polygon ring',hint:'Checks GeoJSON types, nonempty coordinate arrays, 2D or 3D positions, ranges and closed rings. Does not check topology, ring orientation, or bounding boxes.',labelA:'Paste GeoJSON',example:'{"type":"Point","coordinates":[73.6,18.5]}',run(text){const d=checkGeojson(text);return 'Passed shape and coordinate checks\nFeatures: '+d.features+'\nGeometries: '+d.geometries+'\nPositions: '+d.positions;}}
];
