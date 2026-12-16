import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkOrcid,checkGeojson} from './fast-reference-tools.mjs';
test('normalizes compact and checks X checksum',()=>{
 assert.equal(checkOrcid('0000000218250097'),'https://orcid.org/0000-0002-1825-0097');
 assert.equal(checkOrcid('https://orcid.org/0000-0002-1694-233x'),'https://orcid.org/0000-0002-1694-233X');
 assert.throws(()=>checkOrcid('0000-0002-1825-0098'),/checksum/);
 assert.throws(()=>checkOrcid('00000002-1825-0097'),/hyphens/);
});
test('counts nested synthetic geometries, features and positions',()=>{
 assert.deepEqual(checkGeojson(JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'GeometryCollection',geometries:[{type:'LineString',coordinates:[[1,2],[3,4]]}]}},{type:'Feature',properties:null,geometry:null}]})),{features:2,geometries:2,positions:2});
});
test('reports exact paths and rejects open rings and string coordinates',()=>{
 assert.throws(()=>checkGeojson('{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[181,0]]]}'),/coordinates\[0\]\[3\].*range/);
 assert.throws(()=>checkGeojson('{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[1,0]]]}'),/not closed/);
 assert.throws(()=>checkGeojson('{"type":"Point","coordinates":["0",0]}'),/finite/);
});
