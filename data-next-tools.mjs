const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const NUMERIC = /^[0-9]+$/;
export const MAX_SEMVER_INPUT = 150_000;
export const MAX_VERSIONS = 5_000;
export const MAX_VERSION_LENGTH = 1_024;
export const MAX_GRAPHEME_INPUT = 40_000;

function parseVersion(value, line) {
 const match = VERSION.exec(value);
 if (!match || match[0].length !== value.length) throw new Error(`Line ${line}: expected a strict SemVer 2 version (for example, 1.2.3-rc.1).`);
 const [, major, minor, patch, rawPre] = match;
 const prerelease = rawPre?.split('.') ?? [];
 if (prerelease.some(id => id.length > 1 && id.startsWith('0') && NUMERIC.test(id))) {
  throw new Error(`Line ${line}: a numeric prerelease identifier cannot have a leading zero.`);
 }
 return { value, line, core: [major, minor, patch], prerelease };
}

function compareASCII(left, right) {
 return left < right ? -1 : left > right ? 1 : 0;
}

function compareIntegerStrings(left, right) {
 // There are no leading zeros. String comparisons avoid Number precision loss.
 return left.length - right.length || compareASCII(left, right);
}

function compareVersions(left, right) {
 for (let i = 0; i < 3; i++) {
  const order = compareIntegerStrings(left.core[i], right.core[i]);
  if (order) return order;
 }
 const a = left.prerelease;
 const b = right.prerelease;
 if (!a.length || !b.length) return Number(!a.length) - Number(!b.length);
 for (let i = 0; i < Math.min(a.length, b.length); i++) {
  const x = a[i];
  const y = b[i];
  if (x === y) continue;
  const xn = NUMERIC.test(x);
  const yn = NUMERIC.test(y);
  if (xn !== yn) return xn ? -1 : 1;
  return xn ? compareIntegerStrings(x, y) : compareASCII(x, y);
 }
 return a.length - b.length;
}

export function sortSemverPrecedence(input) {
 if (typeof input !== 'string' || input.length > MAX_SEMVER_INPUT) {
  throw new Error('Paste up to 150,000 characters of version lines.');
 }
 const versions = [];
 const lines = input.split(/\r\n|[\r\n]/);
 for (let n = 0; n < lines.length; n++) {
  const value = lines[n].replace(/^[ \t]+|[ \t]+$/g, '');
  if (!value) continue;
  if (versions.length >= MAX_VERSIONS) throw new Error('Use up to 5,000 version lines.');
  if (value.length > MAX_VERSION_LENGTH) throw new Error(`Line ${n + 1}: a version cannot exceed 1,024 characters.`);
  versions.push(parseVersion(value, n + 1));
 }
 if (!versions.length) throw new Error('Enter at least one version, one per line.');
 return versions.sort((a, b) => compareVersions(a, b) || a.line - b.line).map(item => item.value).join('\n');
}

export function countGraphemes(input, intl = globalThis.Intl) {
 if (typeof input !== 'string' || input.length > MAX_GRAPHEME_INPUT) {
  throw new Error('Enter up to 40,000 UTF-16 code units of text.');
 }
 if (typeof intl?.Segmenter !== 'function') {
  throw new Error('This browser does not support Unicode grapheme segmentation (Intl.Segmenter). Use an up-to-date browser.');
 }
 let unicodeCodePoints = 0;
 for (const ch of input) {
  const code = ch.codePointAt(0);
  if (code >= 0xD800 && code <= 0xDFFF) {
   throw new Error('Input contains an unpaired UTF-16 surrogate. Replace the malformed character and retry.');
  }
  unicodeCodePoints++;
 }
 // Do not normalize: the scalar and UTF-16 counts should describe the supplied text.
 const result = new intl.Segmenter(undefined, {granularity:'grapheme'}).segment(input);
 let graphemeClusters = 0;
 for (const _ of result) graphemeClusters++;
 return {graphemeClusters, unicodeCodePoints, utf16CodeUnits:input.length};
}

export const dataNextTools = [
 {
  id:'data-next-semver-precedence', name:'Sort SemVer versions by precedence',
  group:'Developer', sub:'Package releases',
  aliases:'semver semantic version sort order precedence prerelease release candidate build metadata',
  labelA:'Versions (one per line)',
  hint:'Sort strict Semantic Versioning 2.0 versions from lowest to highest. Blank lines are ignored; equal precedence keeps input order. Build metadata is kept but does not affect precedence.',
  example:'1.0.0\n1.0.0-rc.10\n1.0.0-rc.2\n1.0.0+desktop\n0.9.9',
  run:sortSemverPrecedence
 },
 {
  id:'data-next-unicode-graphemes', name:'Count Unicode graphemes',
  group:'Text', sub:'Unicode analysis',
  aliases:'grapheme cluster user perceived character count emoji codepoint code point utf16 UTF-16 uncombined accents segmenter',
  labelA:'Text to measure',
  hint:'Compare grapheme clusters (user-perceived characters), Unicode code points and UTF-16 code units. Whitespace counts. No normalization is applied. Grapheme rules depend on your browser Unicode version and require Intl.Segmenter.',
  example:'👨‍👩‍👧‍👦é',
  run(input){
   const x=countGraphemes(input);
   return `Grapheme clusters: ${x.graphemeClusters}\nUnicode code points: ${x.unicodeCodePoints}\nUTF-16 code units: ${x.utf16CodeUnits}`;
  }
 }
];
