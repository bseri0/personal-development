// Run with: node test_rules.js
const assert = require('node:assert'), fs = require('node:fs'), { score, ranked, geojson } = require('./rules.js'), window = {}; eval(fs.readFileSync(__dirname + '/data.js', 'utf8')); const { assets } = window.INSPECT;
assert.equal(score({ kind: 'Hydrant', condition: 'Good', issue: '', monthsAgo: 12 }).points, 0); assert.equal(score({ kind: 'Hydrant', condition: 'Good', issue: '', monthsAgo: 13 }).late, 1);
assert.equal(score({ kind: 'Stop sign', condition: 'Poor', issue: 'Bent post', monthsAgo: 99 }).points, 60);
assert.equal(score({ kind: 'Hydrant', condition: 'Failed', issue: 'Will not open', monthsAgo: 14 }).why, 'Failed: will not open, inspection 2 months late');
assert.equal(assets.length, 90); assert.equal(new Set(assets.map(a => a.id)).size, 90); assert.ok(assets.every(a => (a.condition === 'Good') === (a.issue === '')));
const r = ranked(assets), lastFailed = r.findLastIndex(a => a.condition === 'Failed'), firstOther = r.findIndex(a => a.condition !== 'Failed'); assert.ok(lastFailed < firstOther, 'failed assets always come first');
const g = geojson(assets); assert.equal(g.features.length, 90); assert.ok(g.features.every(f => f.geometry.coordinates[0] < -76 && f.geometry.coordinates[1] > 40), 'longitude first');
console.log('Inspection rules pass', Object.entries(Object.groupBy(assets, a => a.condition)).map(([k, v]) => `${k} ${v.length}`).join(', '));
