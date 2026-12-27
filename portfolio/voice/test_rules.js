// Run with: node test_rules.js
const assert = require('node:assert'), { extract, report } = require('./rules.js'), { CALLS, pastRequests } = require('./samples.js');
const get = t => { const e = extract(t); return { ...Object.fromEntries(Object.entries(e.fields).map(([k, f]) => [k, f?.value])), missing: e.missing, danger: e.danger }; };
const is = (text, want) => { const got = get(text); for (const k in want) assert.deepEqual(got[k], want[k], `${k} in "${text.slice(0, 60)}" was ${JSON.stringify(got[k])}`); };
is(CALLS[0].text, { name: 'Karen Moyer', phone: '717-555-0142', address: '142 Maple Street, Camp Hill', service: 'Plumbing', type: 'Repair', urgency: 'Soon', when: 'Today, tomorrow, morning', danger: false });
is(CALLS[1].text, { name: 'Luis Castillo', phone: '717-555-0187', address: '2210 North Third Street, Harrisburg', service: 'Electrical', type: 'Quote', urgency: 'Routine', when: 'Weekday, evenings, after 5' });
is(CALLS[2].text, { name: 'Dan Weaver', phone: '717-555-0119', address: '18 Cedar Lane, Hummelstown', service: 'Heating and cooling', urgency: 'Emergency', danger: true });
is(CALLS[3].text, { name: 'Priya Nair', type: 'Follow-up', service: 'Heating and cooling', when: 'Any time, Thursday' });
is(CALLS[4].text, { name: undefined, phone: undefined, service: undefined, missing: ['name', 'phone', 'service'] });
// How browsers often write speech: no punctuation, few capitals
is('hi this is john smith my toilet is clogged at 45 north 21st street harrisburg call me at 7175550100', { name: 'John Smith', phone: '717-555-0100', address: '45 North 21st Street, Harrisburg', service: 'Plumbing' });
is('one seven one seven five five five zero one nine nine is my number', { phone: '717-555-0199' });
is("I'm calling about my furnace", { name: undefined, service: 'Heating and cooling' });
is("this is an emergency there's water pouring from the ceiling", { name: undefined, urgency: 'Emergency' });
is("It's not an emergency, the sink is just slow", { urgency: 'Routine', service: 'Plumbing' });
is('No rush but I smell gas', { urgency: 'Emergency', danger: true });
is("There's no smoke, one outlet just stopped working", { urgency: 'Routine', danger: false, service: 'Electrical' });
is('The water heater is 12 years old at 45 Elm Street', { address: '45 Elm Street' });
is('It started last Tuesday', { when: undefined });
is('Call 555 0142', { phone: undefined });                                        // no area code: don't guess
is('The light over the sink flickers when I use the outlet', { service: undefined }); // one word each way: ask a person
is('', { missing: ['name', 'phone', 'service'], urgency: 'Routine' });
for (const c of CALLS) for (const f of Object.values(extract(c.text).fields)) for (const [a, b] of f?.from || []) assert.ok(a >= 0 && b > a && b <= c.text.length);
const now = new Date(2026, 11, 27, 14), past = pastRequests(now), r = report(past, now);
assert.equal(past.length, 44); assert.ok(past.every(p => new Date(p.received) < now)); assert.equal(new Set(past.map(p => p.phone)).size, 44);
assert.equal(r.byService.reduce((s, x) => s + x[1], 0), r.week.length); assert.equal(r.byUrgency.reduce((s, x) => s + x[1], 0), r.week.length);
assert.equal(r.open.length, 4); console.log(`Voice rules pass (${r.week.length} this week, ${r.before.length} last week, ${r.minutes} minutes, ${r.afterHours} after hours)`);
