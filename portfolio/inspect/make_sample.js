// Places MADE-UP assets along real Harrisburg streets and writes data.js. Usage: node make_sample.js ../routes/data.js data.js
const fs = require('node:fs'), [, , from, to] = process.argv, window = {}; eval(fs.readFileSync(from, 'utf8'));
let seed = 42; const rnd = () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }, pick = a => a[rnd() * a.length | 0];
const inside = ([y, x]) => y > 40.258 && y < 40.292 && x > -76.862 && x < -76.808, near = window.ROUTES.streets.filter(s => s[1].some(inside)), spots = near.filter(s => s[0] < 3).flatMap(s => s[1]).filter(inside);
const ISSUES = { Hydrant: { Fair: ['Paint worn'], Poor: ['Cap missing', 'Leaning after impact'], Failed: ['Will not open', 'Leaking at base'] }, 'Stop sign': { Fair: ['Faded'], Poor: ['Bent post', 'Hidden by branches'], Failed: ['Knocked down'] }, 'Utility pole': { Fair: ['Tag missing'], Poor: ['Leaning', 'Woodpecker damage'], Failed: ['Cracked at the base'] } };
const assets = [];
while (assets.length < 90) {
  const p = pick(spots), at = [+(p[0] + (rnd() - .5) * .0003).toFixed(5), +(p[1] + (rnd() - .5) * .0003).toFixed(5)];
  if (assets.some(a => Math.hypot(a.at[0] - at[0], (a.at[1] - at[1]) * .76) < .0016)) continue;
  const kind = pick(['Hydrant', 'Stop sign', 'Utility pole']), r = rnd(), condition = r < .5 ? 'Good' : r < .8 ? 'Fair' : r < .94 ? 'Poor' : 'Failed';
  assets.push({ id: { Hydrant: 'H', 'Stop sign': 'S', 'Utility pole': 'U' }[kind] + '-' + (101 + assets.length), kind, at, condition, issue: condition === 'Good' ? '' : pick(ISSUES[kind][condition]), monthsAgo: Math.round(rnd() * { Hydrant: 20, 'Stop sign': 34, 'Utility pole': 80 }[kind]) });
}
fs.writeFileSync(to, 'window.INSPECT=' + JSON.stringify({ assets, streets: near }) + ';\n'); console.log(assets.length, 'assets,', near.length, 'street pieces');
