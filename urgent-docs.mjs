const limit = 200_000;
const maximumTables = 60;
const maximumCells = 10_000;
const maximumFindings = 300;
const scopeValues = new Set(['row','col','rowgroup','colgroup']);
const clean = value => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
const spaces = value => String(value ?? '').split(/[\t\n\f\r ]+/).filter(Boolean);
const tableExample = '<table>\n  <caption>Scores</caption>\n  <tr><th id="student" scope="col">Student</th><th id="score" scope="col">Score</th></tr>\n  <tr><th id="mira" scope="row">Mira</th><td headers="mira score">92</td></tr>\n</table>';

export function auditTableHeaders(input, doc = globalThis.document) {
  if (typeof input !== 'string' || input.length > limit) throw new Error('Paste up to 200,000 characters of HTML.');
  if (!doc?.createElement) throw new Error('This audit needs a browser with HTML template support.');
  // Template contents live in their own inert document. Never attach, clone or render this markup.
  const template = doc.createElement('template');
  template.innerHTML = input;
  const tables = [...template.content.querySelectorAll('table')];
  if (!tables.length) throw new Error('No HTML tables found. Paste HTML containing a <table> element.');
  if (tables.length > maximumTables) throw new Error('Paste HTML with at most 60 tables per audit.');
  const ids = new Map();
  // Duplicate IDs elsewhere in the source can also make a header reference ambiguous.
  for (const elem of template.content.querySelectorAll('[id]')) {
    const value = elem.getAttribute('id');
    if (!value) continue;
    if (ids.has(value)) {
      ids.get(value).count++;
    } else ids.set(value,{ count:1, elem });
  }
  const findings = [];
  const report = (table, position, code, message) => {
    if (findings.length < maximumFindings) findings.push({ table, ...position, code, message });
    else truncated = true;
  };
  const summaries = [];
  let numCells = 0;
  let truncated = false;
  for (const [i, table] of tables.entries()) {
    const which = i + 1;
    const caption = clean(table.caption?.textContent);
    const role = spaces(table.getAttribute('role')).map(v=>v.toLowerCase());
    if (role[0] === 'none' || role[0] === 'presentation') {
      summaries.push({table:which,caption,status:'skipped-presentation-role'});
      continue;
    }
    const rows = [...table.rows].map(row=>[...row.cells]);
    const all = rows.flat();
    numCells += all.length;
    if (numCells > maximumCells) throw new Error('Paste HTML with at most 10,000 cells across non-presentational tables.');
    const scoped = (cell) => (cell.getAttribute('scope') || '').trim().toLowerCase();
    const complex = all.some(cell=>cell.colSpan !== 1 || cell.rowSpan !== 1 || ['rowgroup','colgroup'].includes(scoped(cell)));
    let dataCells=0, statusUnclear=0, explicit=0, inferred=0, issues=0;
    const finding = (position,code,message) => { issues++; report(which,position,code,message); };
    if (!all.some(cell=>cell.localName === 'th') && all.some(cell=>cell.localName === 'td')) {
      finding({},'no-header-cells','No native <th> header cells are marked in this table.');
    }
    const previousColumnHeader = new Set();
    for (const [r, row] of rows.entries()) {
      let previousRowHeader = false;
      for (const [c, cell] of row.entries()) {
        const position = { row:r+1, cell:c+1 };
        const isHeader = cell.localName === 'th';
        const scope = scoped(cell);
        if (isHeader && (scope === 'col' || (!scope && r === 0))) previousColumnHeader.add(c);
        if (isHeader && (scope === 'row' || (!scope && c === 0))) previousRowHeader = true;
        if (isHeader && cell.hasAttribute('scope') && !scopeValues.has(scope)) finding(position,'invalid-scope','Use row, col, rowgroup or colgroup for an explicit scope.');
        if (!isHeader) dataCells++;
        if (cell.hasAttribute('headers')) {
          const refs = [...new Set(spaces(cell.getAttribute('headers')))];
          let valid = true;
          if (!refs.length) {
            finding(position,'empty-headers','A headers attribute is present but contains no IDs.');
            valid = false;
          }
          for (const id of refs) {
            const item = ids.get(id);
            const shown = JSON.stringify(clean(id));
            let problem = null;
            if (!item) problem = ['missing-header-id',`Header ID ${shown} is absent.`];
            else if (item.count > 1) problem = ['duplicate-header-id',`Header ID ${shown} is ambiguous because it occurs more than once.`];
            else if (item.elem === cell) problem = ['self-header-id',`Header ID ${shown} points back to this cell.`];
            else if (item.elem.localName !== 'th' || item.elem.closest('table') !== table) problem = ['wrong-header-target',`Header ID ${shown} must refer to a <th> in this same table.`];
            if (problem) { finding(position,...problem); valid = false; }
          }
          if (!isHeader && valid) explicit++;
          continue;
        }
        if (isHeader) continue;
        if (complex) { statusUnclear++; continue; }
        if (previousRowHeader || previousColumnHeader.has(c)) inferred++;
        else finding(position,'no-simple-association','No explicit headers or simple row/column header association found. Review this cell.');
      }
    }
    if (statusUnclear) report(which,{},'complex-table-review',`${statusUnclear} data cell(s) need manual header review: this table uses spans or group scopes, so automatic associations were not inferred.`);
    summaries.push({table:which,caption,status:complex?'complex-review':'simple-heuristic',dataCells,explicitAssociations:explicit,inferredAssociations:inferred,manualReviewCells:statusUnclear,issues});
  }
  return {scope:'Static checks for native HTML tables. Row and cell positions are markup order. Simple associations are heuristic; manually verify complex tables and assistive technology. This is not WCAG conformance testing.',tables:summaries,findings,truncated};
}

export const urgentDocTools = [{
  id:'doc-urgent-html-table-headers', name:'Audit HTML table header associations',
  group:'Document & research lab', sub:'Accessibility checks',
  aliases:'html table wcag data table accessibility header scope th td screen reader missing ambiguous headers id',
  labelA:'HTML source (pasted text)',
  hint:'Inspect native HTML table header references locally without rendering the source. Missing and ambiguous IDs are reported; simple row/column associations are heuristic and complex tables require manual review.',
  example:tableExample,
  run(input) { return JSON.stringify(auditTableHeaders(input),null,2); }
}];
