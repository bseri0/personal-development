// The checking rules, separate from the page so they can be tested on their own (node test_rules.js).
const YEAR = 2026;
const CUSTOMERS = ['Miller Plumbing', 'Oak Street Bakery', 'Reyes Landscaping', 'Hill Dental', 'Dutch Electric'];
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

function parseDate(raw) {
  const s = raw.trim().toLowerCase();
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/), mo, d, y;
  if (m) [mo, d, y] = [+m[1], +m[2], m[3]];
  else if ((m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/))) [mo, d, y] = [MONTHS.indexOf(m[1]) + 1, +m[2], m[3]];
  else return null;
  y = y ? (+y < 100 ? 2000 + +y : +y) : YEAR;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return mo >= 1 && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}
function parseMoney(raw) {
  const s = raw.replace(/[$\s]/g, '').replace(/,(?=\d{3}(\D|$))/g, '');
  return /^\d+(\.\d{1,2})?$/.test(s) ? +s : null;
}
function parsePaid(raw) {
  const s = raw.trim().toLowerCase().replace(/\.$/, '');
  if (['y', 'yes', 'pd', 'paid', 'x'].includes(s)) return true;
  if (['n', 'no', 'owes', 'unpaid', 'bill', 'due'].includes(s)) return false;
  return null;
}
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
const plain = s => s.toLowerCase().replace(/\bst\b\.?/g, 'street').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
// Close spellings are corrected. A partial or unclear name is only suggested, for a person to confirm.
function matchCustomer(raw) {
  const s = plain(raw);
  if (!s) return { name: null, guess: null };
  const ranked = CUSTOMERS.map(name => ({ name, d: distance(s, plain(name)) })).sort((a, b) => a.d - b.d);
  if (ranked[0].d <= 2 && ranked[1].d > ranked[0].d + 1) return { name: ranked[0].name };
  const first = CUSTOMERS.filter(n => plain(n).split(' ')[0] === s.split(' ')[0]);
  return { name: null, guess: first.length === 1 ? first[0] : null };
}
// rows: [date, customer, job, amount, paid]. answers: {"<row>:<field>": value} given by a person.
function process(rows, answers = {}) {
  const jobs = [], asks = [], fixes = [], seen = new Map();
  rows.forEach((r, i) => {
    if (r.every(c => !c.trim())) return;
    const has = f => `${i}:${f}` in answers, given = f => answers[`${i}:${f}`], c = matchCustomer(r[1]);
    const job = { line: i + 1, date: has('date') ? given('date') : parseDate(r[0]), customer: has('customer') ? given('customer') : c.name,
      job: r[2].trim(), amount: has('amount') ? given('amount') : parseMoney(r[3]), paid: has('paid') ? given('paid') : parsePaid(r[4]) };
    const open = ['date', 'customer', 'amount', 'paid'].filter(f => job[f] == null);
    open.forEach(f => asks.push({ row: i, field: f, raw: r[{ date: 0, customer: 1, amount: 3, paid: 4 }[f]], guess: f === 'customer' ? c.guess : null, job }));
    if (!has('customer') && job.customer && job.customer !== r[1].trim()) fixes.push(`Line ${i + 1}: "${r[1].trim()}" is ${job.customer}`);
    if (open.length) return;
    const key = [job.date, job.customer, plain(job.job), job.amount].join('|');
    if (seen.has(key) && !has('dup')) { asks.push({ row: i, field: 'dup', of: seen.get(key), job }); return; }
    if (given('dup') === 'same') { fixes.push(`Line ${i + 1}: removed as a repeat`); return; }
    if (!seen.has(key)) seen.set(key, i + 1);
    jobs.push(job);
  });
  return { jobs, asks, fixes };
}
if (typeof module !== 'undefined') module.exports = { parseDate, parseMoney, parsePaid, matchCustomer, process };
