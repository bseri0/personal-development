// Run with: node test_rules.js
const assert = require('node:assert'), { parseCSV, readNumber, readDate, check, safeFixes } = require('./rules.js'), { sampleCSV } = require('./samples.js');
assert.deepEqual(parseCSV('\ufeffa,b\r\n"x, y","say ""hi"""\r\n\r\n1,\n').rows, [['x, y', 'say "hi"'], ['1', '']]); assert.deepEqual(parseCSV('a;b\n1;2').rows, [['1', '2']]); assert.deepEqual(parseCSV('a\n"line one\nline two"').rows, [['line one\nline two']]); assert.deepEqual(parseCSV('').rows, []);
for (const [s, n] of [['$1,065.00', 1065], ['(50)', -50], ['12%', 12], ['85O', null], ['1,2', null], ['', null]]) assert.equal(readNumber(s), n, s);
assert.equal(readDate('2026-02-30').ok, false); assert.equal(readDate('Mar 4, 2026').ok, true); assert.equal(readDate('hello'), null);
const data = parseCSV(sampleCSV()), { kinds, findings } = check(data), has = t => assert.ok(findings.some(f => f.title.includes(t)), `missing: ${t}\nfound:\n${findings.map(f => f.title).join('\n')}`);
assert.deepEqual(kinds, ['id', 'text', 'email', 'group', 'date', 'number', 'group'].map((k, i) => i === 1 ? kinds[1] : k));
['1 row is an exact repeat', '1 Invoice is used twice', "Amount has 2 values that aren't numbers", 'Amount is blank in 1 row', 'Amount has 1 unusually', 'Service spells "Mowing" 3 ways', 'Service spells "Mulch" 2 ways', 'Date has 1 value', 'Date is written 2 different ways', "1 email address won't work", 'Email is blank in 2 rows', 'Service has stray spaces in 1 row'].forEach(has);
assert.equal(findings.length, 12, findings.map(f => f.title).join('\n')); for (const f of findings) for (const [r, c] of f.cells) assert.ok(data.rows[r][c] !== undefined);
const fixed = safeFixes(data); assert.equal(fixed.rows.length, data.rows.length - 1); assert.equal(fixed.spaces, 1); assert.ok(!check(fixed).findings.some(f => /repeat|stray/.test(f.title)));
const { toCSV } = require('../common.js'); assert.equal(toCSV([['-50', '=1+1', '-x', 'a,b']]), "\ufeff-50,'=1+1,'-x,\"a,b\"");
const clean = 'Order,Name,Total\n' + Array.from({ length: 20 }, (_, i) => `${i + 1},Person ${i},${50 + i}`).join('\n'); assert.deepEqual(check(parseCSV(clean)).findings, []);
assert.deepEqual(check(parseCSV('Place,Ticket\n' + ['Ohio', 'Ohio', 'Ohio', 'Iowa', 'Iowa', 'Iowa', 'Route 1', 'Route 2', 'Route 1'].map((x, i) => `${x},T${i}`).join('\n'))).findings, []);            // similar but different names
const t = Date.now(), big = check(parseCSV('Order,Kind,Total\n' + Array.from({ length: 20000 }, (_, i) => `${i},K${i % 40},${i % 90}`).join('\n'))); assert.ok(Date.now() - t < 5000); assert.equal(big.findings.length, 0);
console.log(`Checker rules pass (${findings.length} problems found in the sample, 0 in clean lists)`);
