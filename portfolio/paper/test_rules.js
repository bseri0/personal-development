// Run with: node test_rules.js
const assert = require('node:assert'), r = require('./rules.js');
for (const s of ['12/4', 'Dec 4', 'Dec. 4', '12-4-26', 'December 4, 2026']) assert.equal(r.parseDate(s), '2026-12-04', s);
for (const s of ['13/40', '2/30', 'soon', '']) assert.equal(r.parseDate(s), null, s);
assert.equal(r.parseMoney('$1,065.00'), 1065); assert.equal(r.parseMoney('$ 612'), 612);
for (const s of ['38?', '', '1,2', '-5']) assert.equal(r.parseMoney(s), null, s);
assert.equal(r.parsePaid('pd'), true); assert.equal(r.parsePaid('bill'), false); assert.equal(r.parsePaid('?'), null);
assert.equal(r.matchCustomer('Millar Plumbing').name, 'Miller Plumbing'); assert.equal(r.matchCustomer('Tom Oakly').name, 'Tom Oakley');
assert.deepEqual(r.matchCustomer('Reyes'), { name: null, guess: 'Reyes Landscaping' }); assert.equal(r.matchCustomer('Smith Roofing').name, null);
const twice = [['12/5', 'Karen Hill', 'Inspection', '65', 'no'], ['12/5', 'Karen Hill', 'inspection', '$65', 'no']];
assert.equal(r.process(twice).asks[0].field, 'dup');
assert.equal(r.process(twice, { '1:dup': 'same' }).jobs.length, 1); assert.equal(r.process(twice, { '1:dup': 'both' }).jobs.length, 2);
const x = require('./export.js'), job = { line: 1, date: '2026-12-04', customer: 'A, B', job: '=1+1', amount: 9.5, paid: false };
assert.equal(x.toCSV([job]).split('\r\n')[1], `1,2026-12-04,"A, B",'=1+1,9.5,No`); assert.equal(x.toTSV([job]).split('\n')[1].split('\t').length, 6);
console.log('All rules pass');
