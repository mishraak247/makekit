import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGridAreas,urgentGrid3Tools} from './urgent-grid3.mjs';
import {fixtureCases} from './urgent-grid3.fixtures.mjs';
const tool=urgentGrid3Tools[0],fixture=fixtureCases[tool.id];
test('portable UI fixture returns template, area selectors and rectangularity error',()=>{
 assert.match(tool.run(tool.example),/grid-template-areas/);
 assert.ok(fixture.verify(tool.run(fixture.a)));
 assert.throws(()=>tool.run(fixture.badA),/row 2, column 2/);
});
test('rejects disconnected areas, missing cells and blank rows',()=>{
 assert.throws(()=>buildGridAreas('x . x'),/row 1, column 2/);
 assert.throws(()=>buildGridAreas('one one\ntwo'),/expected 2/);
 assert.throws(()=>buildGridAreas('.\n\n.'),/Row 2 is blank/);
});
test('safe CSS grammar does not accept injection, keywords, Unicode, or oversized grids',()=>{
 for (const x of ['x;}','url(abc)','initial','inherit','span','revert-layer','default','😎','X'])assert.throws(()=>buildGridAreas(x),/use a dot/);
 assert.throws(()=>buildGridAreas(Array(25).fill('x').join(' ')),/24 columns/);
 assert.throws(()=>buildGridAreas(Array(25).fill('x').join('\n')),/24 rows/);
});
test('allows tabs, CRLF, lower-case hyphen or underscore names and an all-empty grid',()=>{
 assert.match(buildGridAreas('left_bar\tmain-area\r\nleft_bar main-area'),/\.area-main-area/);
 assert.match(buildGridAreas('. .'),/"\. \."/);
 assert.doesNotMatch(buildGridAreas('. .'),/grid-area:/);
});
