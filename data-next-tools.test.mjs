import assert from 'node:assert/strict';
import test from 'node:test';
import {sortSemverPrecedence, countGraphemes, dataNextTools, MAX_SEMVER_INPUT, MAX_VERSIONS, MAX_VERSION_LENGTH, MAX_GRAPHEME_INPUT} from './data-next-tools.mjs';

const split = s => s.split('\n');
const join = xs => xs.join('\n');
test('sorts the canonical SemVer precedence chain, ascending', () => {
 const expected = ['1.0.0-alpha','1.0.0-alpha.1','1.0.0-alpha.beta','1.0.0-beta','1.0.0-beta.2','1.0.0-beta.11','1.0.0-rc.1','1.0.0','2.0.0','2.1.0','2.1.1'];
 assert.deepEqual(split(sortSemverPrecedence(join([...expected].reverse()))), expected);
});
test('compares ASCII, keeps build metadata and preserves stable ties incl duplicates', () => {
 assert.equal(sortSemverPrecedence('1.0.0+two\r\n  1.0.0-a+z\t\r1.0.0-A\n\n1.0.0+one\n1.0.0+007\n1.0.0+one'), '1.0.0-A\n1.0.0-a+z\n1.0.0+two\n1.0.0+one\n1.0.0+007\n1.0.0+one');
 assert.equal(sortSemverPrecedence('1.0.0--\n1.0.0-0A\n1.0.0-0'), '1.0.0-0\n1.0.0--\n1.0.0-0A');
});
test('preserves exact ordering of core and prerelease integers beyond JS numeric precision', () => {
 assert.equal(sortSemverPrecedence('9007199254740993.0.0\n9007199254740992.0.0'), '9007199254740992.0.0\n9007199254740993.0.0');
 assert.equal(sortSemverPrecedence('1.0.0-rc.9007199254740993\n1.0.0-rc.9007199254740992'), '1.0.0-rc.9007199254740992\n1.0.0-rc.9007199254740993');
});
test('rejects tags, missing components, invalid suffixes, whitespace and zero-prefixed numeric identifiers', () => {
 for (const line of ['v1.0.0','1.0','1.0.0-rc.01','01.0.0','1.02.0','1.0.03','1.0.0+','1.0.0--.','1.0.0-alpha..beta','1.0.0-beta_2','1.0.0-démo','1.0.0-beta xyz','1.0.0\u2028','1.0.0\u2029','1.0.0+v+2']) {
  assert.throws(() => sortSemverPrecedence(`0.1.0\r\n\r\n${line}`), /Line 3: /, line);
 }
 assert.throws(() => sortSemverPrecedence('\r\n \t '), /at least one/);
});
test('applies declared input, version and record limits without returning partial results', () => {
 assert.throws(() => sortSemverPrecedence('1'.repeat(MAX_SEMVER_INPUT + 1)), /150,000/);
 assert.throws(() => sortSemverPrecedence('1.0.0\n' + '1'.repeat(MAX_VERSION_LENGTH + 1)), /Line 2.*1,024/);
 assert.throws(() => sortSemverPrecedence('1.0.0\n'.repeat(MAX_VERSIONS + 1)), /5,000/);
});
test('counts astral code points, combining marks, keycaps, ZWJ and flags without normalizing', () => {
 const count = (s,g,p,c) => assert.deepEqual(countGraphemes(s), {graphemeClusters:g,unicodeCodePoints:p,utf16CodeUnits:c});
 count('👨‍👩‍👧‍👦',1,7,11);
 count('e\u0301',1,2,2);
 count('é',1,1,1);
 count('🇮🇳',1,2,4);
 count('6️⃣',1,3,3);
 count('👋🏾',1,2,4);
 count('\r\n',1,2,2);
 count('',0,0,0);
 count('   ',3,3,3);
});
test('asks for a supported browser, and rejects malformed or oversized text', () => {
 assert.throws(() => countGraphemes('a', {}), /Intl\.Segmenter/);
 assert.throws(() => countGraphemes('a', null), /Intl\.Segmenter/);
 assert.throws(() => countGraphemes('\uD800'), /unpaired/);
 assert.throws(() => countGraphemes('\uDFFF'), /unpaired/);
 assert.throws(() => countGraphemes('x'.repeat(MAX_GRAPHEME_INPUT + 1)), /40,000/);
});
test('catalog entries have unique IDs and examples produce tool-facing text', () => {
 assert.equal(new Set(dataNextTools.map(t => t.id)).size, 2);
 assert.equal(dataNextTools[0].run(dataNextTools[0].example), '0.9.9\n1.0.0-rc.2\n1.0.0-rc.10\n1.0.0\n1.0.0+desktop');
 assert.equal(dataNextTools[1].run(dataNextTools[1].example), 'Grapheme clusters: 2\nUnicode code points: 9\nUTF-16 code units: 13');
});
