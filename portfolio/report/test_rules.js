// Run with: node test_rules.js
const assert = require('node:assert'), { problems, weekly, email, samples } = require('./rules.js');
const ok = { tech: 'Beth', customer: 'Ames', hours: '1.5', parts: '', done: 'Yes', note: '' };
assert.deepEqual(problems(ok), {}); for (const [k, v] of [['tech', ''], ['customer', '  '], ['hours', '0'], ['hours', ''], ['hours', '40'], ['hours', 'x'], ['parts', '-5'], ['parts', 'x'], ['done', '']]) assert.ok(problems({ ...ok, [k]: v })[k], `${k}=${v}`);
assert.ok(problems({ ...ok, done: 'No' }).note);
const now = new Date(2026, 11, 27, 14), s = samples(now), w = weekly(s, now);
assert.equal(w.now.jobs + w.before.jobs, 28); assert.equal(w.techs.reduce((a, t) => a + t.jobs, 0), w.now.jobs); assert.equal(w.techs.reduce((a, t) => a + t.hours, 0), w.now.hours); assert.equal(w.open.length, w.now.back);
assert.match(email(w), /2 jobs need a return visit/); assert.equal(email(weekly([], now)), 'No jobs were reported in the last 7 days.');
const one = weekly([{ ...ok, at: now.toISOString(), hours: 2, parts: 0 }], now); assert.match(email(one), /finished 1 of 1 job in/);
console.log(`Report rules pass (${w.now.jobs} jobs this week, ${w.before.jobs} the week before)`);
