// Works out where each file belongs from its name. Used by this page and by the command-line tool, so both agree.
const TYPES = { Contract: ['contract', 'agreement', 'signed'], Invoice: ['invoice', 'inv', 'bill'], Estimate: ['estimate', 'est', 'quote', 'bid'], Permit: ['permit'], Receipt: ['receipt', 'rcpt'], Drawing: ['drawing', 'plan', 'plans', 'floorplan', 'sketch'], Photo: ['photo', 'photos', 'pic', 'before', 'after'] };
const PHOTO_EXT = new Set(['jpg', 'jpeg', 'png', 'heic']), MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function editDistance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
}
function findDate(s) {
  let m, y, mo, d;
  if ((m = s.match(/(?<!\d)(20\d\d)[-_. ]?(\d\d)[-_. ]?(\d\d)(?!\d)/))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/(?<!\d)(\d{1,2})[-_.](\d{1,2})[-_.](20\d\d|\d\d)(?!\d)/))) [mo, d, y] = [+m[1], +m[2], +m[3] < 100 ? 2000 + +m[3] : +m[3]];
  else if ((m = s.match(new RegExp(`(?<![a-z])(${MON.join('|')})[a-z]*[-_. ]*(\\d{1,2})[-_., ]+(20\\d\\d)`, 'i')))) [mo, d, y] = [MON.indexOf(m[1].toLowerCase()) + 1, +m[2], +m[3]];
  else return null;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? { iso: t.toISOString().slice(0, 10), text: m[0] } : null;
}
function readName(name, customers) {
  const dot = name.lastIndexOf('.'), ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '', stem = dot > 0 ? name.slice(0, dot) : name;
  const date = findDate(stem), rest = date ? stem.replace(date.text, ' ') : stem;
  const words = rest.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z])(\d)/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  let type = null; for (const [t, list] of Object.entries(TYPES)) if (words.some(w => list.includes(w))) { type = t; break; }
  if (!type && PHOTO_EXT.has(ext)) type = 'Photo';
  let who = customers.filter(c => words.includes(c.toLowerCase()));
  if (!who.length) who = customers.filter(c => c.length >= 5 && words.some(w => w.length >= 4 && editDistance(w, c.toLowerCase()) === 1));
  const number = type === 'Photo' ? null : words.find(w => /^\d{3,6}$/.test(w)) || null;
  return { ext, type, customer: who.length === 1 ? who[0] : null, date: date?.iso ?? null, number };
}
// files: [{ name, size, modified: 'YYYY-MM-DD', hash }]. fixes: { "<index>": { customer, type } } chosen by a person.
function plan(files, customers, fixes = {}) {
  const rows = files.map((f, i) => { const r = readName(f.name, customers), x = fixes[i] || {}; return { i, from: f.name, modified: f.modified, hash: f.hash, ...r, customer: x.customer || r.customer, type: x.type || r.type }; });
  const byHash = {}; rows.forEach(r => (byHash[r.hash] ??= []).push(r));
  for (const same of Object.values(byHash)) if (same.length > 1) {           // identical contents: keep the best-named one
    const keep = [...same].sort((a, b) => (!!b.customer - !!a.customer) || (!!b.type - !!a.type) || a.from.length - b.from.length || a.i - b.i)[0];
    same.forEach(r => { if (r !== keep) { r.status = 'duplicate'; r.why = `Same contents as ${keep.from}`; } });
  }
  const live = rows.filter(r => !r.status);
  live.filter(r => !r.customer || !r.type).forEach(r => { r.status = 'review'; r.why = !r.customer && !r.type ? "Can't tell the customer or the type" : !r.customer ? "Can't tell the customer" : "Can't tell what it is"; });
  const versions = {}; live.filter(r => !r.status && r.type !== 'Photo').forEach(r => (versions[[r.customer, r.type, r.number || '']] ??= []).push(r));
  for (const v of Object.values(versions)) { v.sort((a, b) => (a.modified < b.modified ? 1 : a.modified > b.modified ? -1 : b.i - a.i)); v.slice(1).forEach(r => { r.status = 'older'; r.why = `Newer version is ${v[0].from}`; }); }
  const used = new Set();
  for (const r of rows) {
    r.status ??= 'ready'; r.day = r.date || r.modified; const ext = r.ext ? '.' + r.ext : '';
    const clean = `${r.day} ${r.customer} ${r.type}${r.number ? ' ' + r.number : ''}`, folder = r.type && r.type + 's';
    const base = r.status === 'duplicate' ? `_Duplicates/${r.from.slice(0, ext ? -ext.length : undefined)}` : r.status === 'review' ? `_Needs a person/${r.from.slice(0, ext ? -ext.length : undefined)}` : r.status === 'older' ? `${r.customer}/${folder}/Older versions/${clean}` : `${r.customer}/${folder}/${clean}`;
    let to = base + ext; for (let n = 2; used.has(to.toLowerCase()); n++) to = `${base} (${n})${ext}`;
    used.add(to.toLowerCase()); r.to = to;
  }
  return rows;
}
if (typeof module !== 'undefined') module.exports = { readName, findDate, plan, TYPES };
