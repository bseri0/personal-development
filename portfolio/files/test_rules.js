// Run with: node test_rules.js
const assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { readName, findDate, plan } = require('./rules.js'), { CUSTOMERS, FILES } = require('./samples.js'), { organize } = require('./organize.js');
for (const [s, d] of [['a 2026-03-15', '2026-03-15'], ['x_20260212', '2026-02-12'], ['q 1-28-26', '2026-01-28'], ['r 4.21.26', '2026-04-21'], ['June 5 2026', '2026-06-05'], ['2026-13-40', null], ['inv 1042', null]]) assert.equal(findDate(s)?.iso ?? null, d, s);
assert.deepEqual(readName('inv1042 moyer.pdf', CUSTOMERS), { ext: 'pdf', type: 'Invoice', customer: 'Moyer', date: null, number: '1042' });
assert.equal(readName('Castilo_permit_20260212.pdf', CUSTOMERS).customer, 'Castillo'); assert.equal(readName('moyer vs huber.pdf', CUSTOMERS).customer, null);   // two customers: ask
const p = plan(FILES, CUSTOMERS), to = n => p.find(r => r.from === n), n = s => p.filter(r => r.status === s).length;
assert.equal(to('moyer contract FINAL v2 (signed).pdf').to, 'Moyer/Contracts/2026-03-11 Moyer Contract.pdf'); assert.equal(to('Copy of moyer contract FINAL v2 (signed).pdf').status, 'duplicate');
assert.equal(to('moyer contract FINAL.pdf').status, 'older'); assert.equal(to('huber_deck_plan_NEW.pdf').status, 'ready'); assert.equal(to('Castillo quote 1-28-26.pdf').to, 'Castillo/Estimates/2026-01-28 Castillo Estimate.pdf');
assert.equal(p.length, FILES.length); assert.equal(new Set(p.map(r => r.to.toLowerCase())).size, FILES.length, 'no two files share a new name');
const i = FILES.findIndex(f => f.name === 'Invoice 1049.pdf'); assert.equal(plan(FILES, CUSTOMERS, { [i]: { customer: 'Huber' } })[i].to, 'Huber/Invoices/2026-06-19 Huber Invoice 1049.pdf');
// The command-line tool, on real files
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'org-')), src = path.join(tmp, 'in'), out = path.join(tmp, 'out'); fs.mkdirSync(path.join(src, 'old'), { recursive: true });
fs.writeFileSync(path.join(src, 'inv 7 moyer.pdf'), 'one'); fs.writeFileSync(path.join(src, 'old', 'Moyer invoice 2026-01-02.pdf'), 'two'); fs.writeFileSync(path.join(src, 'copy moyer invoice 2026-01-02.pdf'), 'two'); fs.writeFileSync(path.join(src, 'x.txt'), '?');
const before = JSON.stringify(fs.readdirSync(src, { recursive: true }));
assert.equal(organize(src, out, CUSTOMERS, false).length, 4); assert.ok(!fs.existsSync(out), 'a preview writes nothing');
const done = organize(src, out, CUSTOMERS, true); done.forEach(r => assert.ok(fs.existsSync(path.join(out, r.to)))); assert.equal(JSON.stringify(fs.readdirSync(src, { recursive: true })), before, 'originals untouched');
assert.throws(() => organize(src, out, CUSTOMERS, true), 'never overwrites'); assert.throws(() => organize(src, path.join(src, 'new'), CUSTOMERS, true)); fs.rmSync(tmp, { recursive: true });
console.log(`File rules pass: ${n('ready')} ready, ${n('older')} older, ${n('duplicate')} duplicates, ${n('review')} to review`);
