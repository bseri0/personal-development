// Reads a CSV and explains what looks wrong, in plain English. Test with: node test_rules.js
function parseCSV(text) {
  text = text.replace(/^\ufeff/, ''); const first = text.split(/\r?\n/, 1)[0], sep = [',', ';', '\t'].map(c => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const kept = rows.filter(r => r.some(c => c.trim())), wide = Math.max(0, ...kept.map(r => r.length));
  const head = (kept.shift() || []).map((h, i) => h.trim() || `Column ${i + 1}`); while (head.length < wide) head.push(`Column ${head.length + 1}`);
  return { head, rows: kept.map(r => head.map((_, i) => r[i] ?? '')) };
}
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function readNumber(s) { let t = s.trim(); const neg = /^\(.*\)$/.test(t); t = t.replace(/^\(|\)$/g, '').replace(/^(-?)\s*\$\s*/, '$1').replace(/%$/, ''); return /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t) ? (neg ? -1 : 1) * Number(t.replace(/,/g, '')) : null; }
function readDate(s) {
  const t = s.trim(); let m, y, mo, d, style;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, mo, d, style] = [+m[1], +m[2], +m[3], '2026-03-14'];
  else if ((m = t.match(/^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/))) [mo, d, y, style] = [+m[1], +m[3], +m[4], m[4].length === 2 ? '3/14/26' : '3/14/2026'];
  else if ((m = t.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i)) && MONTHS.includes(m[1].toLowerCase())) [mo, d, y, style] = [MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2], +m[3], 'Mar 14, 2026'];
  else return null;
  if (y < 100) y += 2000; const x = new Date(Date.UTC(y, mo - 1, d)); return { ok: x.getUTCMonth() === mo - 1 && x.getUTCDate() === d, time: x.getTime(), style };
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function apart(a, b) { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; } return row[b.length]; }
function columnKind(name, values) {
  const v = values.filter(x => x.trim()); if (v.length < 3) return 'text'; const share = f => v.filter(f).length / v.length;
  if (/e-?mail/i.test(name) || share(x => EMAIL.test(x.trim())) > .7) return 'email';
  if (/\b(id|number|no|invoice|order)\b\.?|#/i.test(name) && new Set(v).size / v.length > .8) return 'id';
  if (/phone|zip|postal/i.test(name)) return 'text';
  if (share(x => readDate(x)) > .7) return 'date'; if (share(x => readNumber(x) != null) > .7) return 'number';
  return new Set(v.map(x => x.trim().toLowerCase())).size <= Math.max(2, v.length / 3) ? 'group' : 'text';
}
// Each finding: { level: 'fix' | 'look', title, detail, cells: [[row, column], ...] }. Row 0 is the first row under the headings.
function check({ head, rows }) {
  const out = [], line = r => r + 2, list = a => a.slice(0, 6).map(line).join(', ') + (a.length > 6 ? ` and ${a.length - 6} more` : ''), at = a => `Row${a.length === 1 ? '' : 's'} ${list(a)}`;
  const add = (level, title, detail, cells) => out.push({ level, title, detail, cells }), count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const twice = head.filter((h, i) => head.findIndex(x => x.toLowerCase() === h.toLowerCase()) !== i); if (twice.length) add('fix', `Two columns are both called ${twice[0]}`, 'Formulas and imports may read the wrong one.', []);
  const seen = new Map(), dup = []; rows.forEach((r, i) => { const k = JSON.stringify(r.map(c => c.trim().toLowerCase())); seen.has(k) ? dup.push([i, seen.get(k)]) : seen.set(k, i); });
  if (dup.length) add('fix', count(dup.length, 'row is an exact repeat', 'rows are exact repeats'), `${dup.slice(0, 4).map(([a, b]) => `Row ${line(a)} repeats row ${line(b)}`).join('. ')}. Any total that includes them is too high.`, dup.flatMap(([a]) => head.map((_, c) => [a, c])));
  const repeats = new Set(dup.map(d => d[0]));
  const kinds = head.map((h, c) => columnKind(h, rows.map(r => r[c])));
  head.forEach((h, c) => {
    const all = rows.map((r, i) => [i, r[c]]), full = all.filter(([, v]) => v.trim()), blank = all.filter(([, v]) => !v.trim()).map(x => x[0]), kind = kinds[c], cells = a => a.map(i => [i, c]);
    if (blank.length && full.length / rows.length >= .6) add(kind === 'number' || kind === 'id' ? 'fix' : 'look', `${h} is blank in ${count(blank.length, 'row', 'rows')}`, `${at(blank)}. The other ${full.length} rows have it.`, cells(blank));
    if (kind === 'id') { const ids = new Map(); full.filter(([i]) => !repeats.has(i)).forEach(([i, v]) => { const k = v.trim().toLowerCase(); ids.set(k, [...(ids.get(k) || []), i]); }); const same = [...ids.values()].filter(a => a.length > 1);
      if (same.length) add('fix', `${count(same.length, `${h} is`, `values of ${h} are`)} used twice for different things`, same.slice(0, 4).map(a => `${rows[a[0]][c].trim()} is on rows ${a.map(line).join(' and ')}`).join('. ') + '.', cells(same.flat())); }
    if (kind === 'number') { const bad = full.filter(([, v]) => readNumber(v) == null), nums = full.map(([i, v]) => [i, readNumber(v)]).filter(x => x[1] != null);
      if (bad.length) add('fix', `${h} has ${count(bad.length, "value that isn't a number", "values that aren't numbers")}`, `${bad.slice(0, 4).map(([i, v]) => `Row ${line(i)} says "${v.trim()}"`).join('. ')}. A spreadsheet total will skip them.`, cells(bad.map(x => x[0])));
      const neg = nums.filter(x => x[1] < 0); if (neg.length && neg.length / nums.length < .1) add('look', `${h} is negative in ${count(neg.length, 'row', 'rows')}`, `${at(neg.map(x => x[0]))}. It could be a refund or a typing mistake.`, cells(neg.map(x => x[0])));
      if (nums.length >= 12) { const s = nums.map(x => x[1]).sort((a, b) => a - b), q = p => { const k = (s.length - 1) * p, f = Math.floor(k); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (k - f); }, gap = q(.75) - q(.25), odd = gap > 0 ? nums.filter(x => x[1] > q(.75) + 3 * gap || (x[1] < q(.25) - 3 * gap && x[1] >= 0)) : [];
        if (odd.length) add('look', `${h} has ${count(odd.length, 'unusually large or small value', 'unusually large or small values')}`, `${odd.slice(0, 4).map(([i, v]) => `Row ${line(i)} is ${v.toLocaleString('en-US')}`).join('. ')}. The middle value is ${q(.5).toLocaleString('en-US')}.`, cells(odd.map(x => x[0]))); } }
    if (kind === 'date') { const read = full.map(([i, v]) => [i, v, readDate(v)]), bad = read.filter(x => !x[2]?.ok), styles = {}; read.filter(x => x[2]?.ok).forEach(x => (styles[x[2].style] ??= []).push(x[0]));
      if (bad.length) add('fix', `${h} has ${count(bad.length, "value that isn't a real date", "values that aren't real dates")}`, `${bad.slice(0, 4).map(([i, v]) => `Row ${line(i)} says "${v.trim()}"`).join('. ')}.`, cells(bad.map(x => x[0])));
      const s = Object.entries(styles).sort((a, b) => b[1].length - a[1].length); if (s.length > 1) add('look', `${h} is written ${s.length} different ways`, `Most look like ${s[0][0]}, but ${s.slice(1).map(([k, a]) => `${a.length} look${a.length === 1 ? 's' : ''} like ${k}`).join(' and ')}. Sorting may put them in the wrong order.`, cells(s.slice(1).flatMap(x => x[1]))); }
    if (kind === 'email') { const bad = full.filter(([, v]) => !EMAIL.test(v.trim())); if (bad.length) add('fix', `${count(bad.length, "email address won't", "email addresses won't")} work`, bad.slice(0, 4).map(([i, v]) => `Row ${line(i)} says "${v.trim()}"`).join('. ') + '.', cells(bad.map(x => x[0]))); }
    if (kind === 'group') { const forms = new Map(); full.forEach(([i, v]) => { const t = v.trim(); forms.set(t, [...(forms.get(t) || []), i]); });
      const names = [...forms.keys()].sort((a, b) => forms.get(b).length - forms.get(a).length), used = new Set(), simple = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const n of names) { if (used.has(n)) continue; const like = names.filter(o => o !== n && !used.has(o) && forms.get(o).length <= forms.get(n).length && (simple(o) === simple(n) || (simple(n).length >= 5 && !/\d/.test(o + n) && forms.get(o).length <= 2 && apart(simple(o), simple(n)) === 1)));
        if (like.length) { like.concat(n).forEach(x => used.add(x)); add('fix', `${h} spells "${n}" ${like.length + 1} ways`, `Also written ${like.map(l => `"${l}"`).join(', ')}. Totals by ${h.toLowerCase()} will be split between them.`, cells(like.flatMap(l => forms.get(l)))); } } }
    const spaced = full.filter(([, v]) => v !== v.trim()).map(x => x[0]); if (spaced.length) add('look', `${h} has stray spaces in ${count(spaced.length, 'row', 'rows')}`, `${at(spaced)}. Lookups can miss these even though they look right.`, cells(spaced));
  });
  return { kinds, findings: out.sort((a, b) => (a.level === 'look') - (b.level === 'look')) };
}
// Only changes that can't lose information: trim stray spaces and drop exact repeats.
function safeFixes({ head, rows }) { const seen = new Set(); let spaces = 0, repeats = 0; const kept = [];
  for (const r of rows) { const t = r.map(c => { const x = c.trim(); if (x !== c) spaces++; return x; }), k = JSON.stringify(t.map(c => c.toLowerCase())); if (seen.has(k)) { repeats++; continue; } seen.add(k); kept.push(t); }
  return { head, rows: kept, spaces, repeats }; }
if (typeof module !== 'undefined') module.exports = { parseCSV, readNumber, readDate, check, safeFixes };
