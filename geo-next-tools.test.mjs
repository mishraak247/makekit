import test from 'node:test';
import assert from 'node:assert/strict';
import {geoNextTools,inspectGeoUri,inspectQuadkey} from './geo-next-tools.mjs';

test('normalizes WGS84 URI syntax while preserving precise decimal content',()=>{
  const r=inspectGeoUri('GEO:51.500,-000.1200,0;CRS=WGS84;U=020.0');
  assert.deepEqual(r,{uri:'geo:51.5,-0.12,0;u=20',crs:'WGS84',latitudeDegrees:'51.5',longitudeDegrees:'-0.12',altitudeMeters:'0',uncertaintyMeters:'20',uninterpretedExtensions:[]});
  assert.equal(inspectGeoUri('89.9999999999999999999,180').latitudeDegrees,'89.9999999999999999999');
  assert.equal(inspectGeoUri('00, -0.0').uri,'geo:0,0');
  assert.equal(inspectGeoUri('-90,-180').uri,'geo:-90,-180');
});
test('distinguishes absent altitude/uncertainty from explicitly known zero',()=>{
  assert.deepEqual([inspectGeoUri('1,2').altitudeMeters,inspectGeoUri('1,2').uncertaintyMeters],[null,null]);
  assert.deepEqual([inspectGeoUri('1,2,0;u=0').altitudeMeters,inspectGeoUri('1,2,0;u=0').uncertaintyMeters],['0','0']);
  assert.deepEqual(inspectGeoUri('geo:0,0;u=5;x-name=some%20example;flag-1').uninterpretedExtensions,['x-name=some%20example','flag-1']);
});
test('limits URI input, precision, geographic range and reserved parameter syntax',()=>{
  for(const invalid of [
    '',null,'https://example.com','1','1,2,','1,2,3,4','geo:1, 2','-90.0000000000000000001,0','0,180.00001',
    '1e1,2','+1,2','001,002','1,2;u=-1','geo:1,2;u=0;u=2','geo:1,2;u=1;crs=wgs84','geo:1,2;crs=morning',
    'geo:1,2;crs=wgs84;crs=wgs84','geo:1,2;x-value=thing;u=1','geo:1,2;x=%fg','geo:1,2;','geo:1,2;u=',
    'geo:1,2;x=hello world','9,9.'+'1'.repeat(33),' '.repeat(500)
  ])assert.throws(()=>inspectGeoUri(invalid),undefined,String(invalid).slice(0,80));
});
test('round-trips Microsoft sample quadkey and preserves leading zeros',()=>{
  const v={quadkey:'213',zoom:3,x:3,y:5};
  assert.deepEqual(inspectQuadkey('213'),v);
  assert.deepEqual(inspectQuadkey('3, 3, 5'),v);
  assert.equal(inspectQuadkey('3,0,1').quadkey,'002');
  assert.deepEqual(inspectQuadkey('002'),{quadkey:'002',zoom:3,x:0,y:1});
});
test('validates tile bounds and largest documented zoom without integer overflow',()=>{
  assert.deepEqual(inspectQuadkey('23,8388607,8388607'),{quadkey:'3'.repeat(23),zoom:23,x:8388607,y:8388607});
  for(const bad of ['','3'.repeat(24),'124','1 2','0,0,0','2,4,0','2,0,4','1,-1,0','1,0,0.2','24,0,0','100000000,0,0','1,1','1,1,1,',' '.repeat(121)]){
    assert.throws(()=>inspectQuadkey(bad),undefined,bad);
  }
});
test('generated tile coordinates round-trip over several zooms, including odd tile edges',()=>{
  for(let z=1;z<=23;z++){
    const lim=2**z-1;
    for(const [x,y] of [[0,0],[lim,lim],[lim,0],[Math.floor(lim/3),Math.floor(lim*2/3)],[0,lim]]){
      const p=inspectQuadkey(`${z},${x},${y}`);
      assert.deepEqual(inspectQuadkey(p.quadkey),p);
    }
  }
});
test('catalog entry points return valid, deterministic visible browser reports',()=>{
  assert.deepEqual(geoNextTools.map(t=>t.id),['geo-uri-compose-inspect','bing-quadkey-convert']);
  assert.equal(JSON.parse(geoNextTools[0].run(geoNextTools[0].example)).uri,'geo:51.5,-0.12;u=20');
  assert.deepEqual(JSON.parse(geoNextTools[1].run(geoNextTools[1].example)),{quadkey:'213',zoom:3,x:3,y:5});
});
