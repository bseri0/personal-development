// Turns a spoken request into form fields. Every field keeps the exact words it came from, and nothing is guessed:
// a field the caller didn't mention stays empty for a person to fill in. Test with: node test_rules.js
const DIGIT = { zero: 0, oh: 0, o: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TOWNS = ['Harrisburg', 'Camp Hill', 'Mechanicsburg', 'Hershey', 'Hummelstown', 'Steelton', 'Lemoyne', 'New Cumberland', 'Middletown', 'Progress', 'Penbrook', 'Paxtang'];
const NOT_NAMES = new Set('a an the and or but at from with in on for to of i my me we our you your it is not no just calling call here about regarding over having have got getting looking trying wondering hoping interested emergency urgent really very so still also going gonna sure sorry one two that this there because need want customer homeowner tenant landlord manager speaking leaving giving again back been was please hi hello bad pretty kind like ok okay fine happy leaking broken nothing something'.split(' '));
const SERVICES = {
  Plumbing: ['water heater', 'hot water', 'leak', 'leaks', 'leaking', 'pipe', 'pipes', 'toilet', 'faucet', 'drain', 'drains', 'clogged', 'sewer', 'sink', 'shower', 'plumber', 'plumbing', 'sump pump', 'garbage disposal', 'flooding', 'burst'],
  'Heating and cooling': ['furnace', 'no heat', 'heat', 'heating', 'heat pump', 'boiler', 'radiator', 'thermostat', 'air conditioner', 'air conditioning', 'ac', 'a c', 'hvac', 'cooling', 'gas smell', 'smell gas'],
  Electrical: ['outlet', 'outlets', 'breaker', 'breakers', 'electrician', 'electrical', 'wiring', 'panel', 'sparks', 'sparking', 'lights', 'light switch', 'ceiling fan', 'generator', 'power', 'charger'] };
const EMERGENCY = ['smell gas', 'smelling gas', 'gas smell', 'smells like gas', 'gas leak', 'carbon monoxide', 'sparks', 'sparking', 'burning smell', 'smoke', 'flooding', 'flooded', 'burst', 'no heat', 'emergency', 'pouring'];
const LEAVE_NOW = ['smell gas', 'smelling gas', 'gas smell', 'smells like gas', 'gas leak', 'carbon monoxide', 'smoke'];
const SOON = ['urgent', 'as soon as possible', 'asap', 'right away', 'today', 'tonight', 'getting worse'];
const NO_RUSH = ['no rush', 'not urgent', 'whenever', 'no hurry', 'not an emergency', 'any time'];
const FOLLOW = ['following up', 'follow up', 'you were here', 'you came out', 'came out last', 'called before', 'called last', 'reschedule', 'my invoice', 'my bill', 'the invoice', 'still waiting'];
const QUOTE = ['quote', 'estimate', 'how much', 'price', 'pricing', 'cost', 'install', 'installed', 'replace', 'replaced', 'upgrade'];

const phrase = p => new RegExp(`\\b${p.replace(/ /g, '[\\s-]+')}\\b`, 'gi');
// Where a phrase appears, skipping "not flooding", "isn't an emergency", "no smoke".
function hits(text, list) {
  const found = [];
  for (const p of list) for (const m of text.matchAll(phrase(p))) {
    if (/\b(no|not|isn't|isnt|wasn't|aren't|don't|never|without)\s+(an?\s+|any\s+|really\s+)?$/i.test(text.slice(0, m.index)) && !/^no/i.test(p)) continue;
    found.push([m.index, m.index + m[0].length]);
  }
  return found.sort((a, b) => a[0] - b[0]);
}
const title = s => s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s");

function findPhone(text) {
  // Runs of digits and digit words: "717 555 0142" or "seven one seven, five five five, oh one four two"
  const words = [...text.matchAll(/[A-Za-z]+|\d+/g)]; let run = [];
  const done = () => { const d = run.map(r => r.d).join(''), n = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
    const out = n.length === 10 ? { value: `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`, from: [run[0].i, run.at(-1).end] } : null; run = []; return out; };
  for (const w of words) {
    const d = /^\d+$/.test(w[0]) ? w[0] : DIGIT[w[0].toLowerCase()], gap = run.length ? text.slice(run.at(-1).end, w.index) : '';
    if (run.length && (d === undefined || !/^[\s().,+-]*$/.test(gap))) { const r = done(); if (r) return r; }
    if (d !== undefined) { run.push({ d: String(d), i: w.index, end: w.index + w[0].length });
      const n = run.reduce((s, r) => s + r.d.length, 0); if (n >= 10 && !(n === 10 && run[0].d === '1')) { const r = done(); if (r) return r; } }
  }
  return done();
}
function findName(text) {
  for (const re of [/\bmy name(?:'s| is)\s+/gi, /\bthis is\s+/gi, /\b(?:i'm|i am|it's)\s+/gi, /\bname is\s+/gi]) for (const m of text.matchAll(re)) {
    const start = m.index + m[0].length, picked = [];
    for (const w of text.slice(start).matchAll(/([A-Za-z][A-Za-z'-]*)([.,!?]*)\s*/g)) {
      if (picked.length === 2 || NOT_NAMES.has(w[1].toLowerCase())) break;
      picked.push(w); if (w[2]) break;
    }
    // "I'm" and "it's" often start a sentence that isn't a name, so those need two names or a capital letter.
    if (!picked.length || (/^(i|it)/i.test(m[0]) && picked.length < 2 && !/^[A-Z]/.test(picked[0][1]))) continue;
    if (/ing$/i.test(picked[0][1]) && !/^[A-Z]/.test(picked[0][1])) continue;
    return { value: title(picked.map(w => w[1]).join(' ')), from: [start, start + picked.at(-1).index + picked.at(-1)[1].length] };
  }
  return null;
}
function findAddress(text) {
  const mid = "(?:(?!(?:at|and|or|is|the|in|on|my|years?|old|days?|weeks?|months?|hours?|minutes?|am|pm|ago|about)\\b)[A-Za-z.']+|\\d{1,3}(?:st|nd|rd|th))";
  const kind = 'street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|way|place|circle|pike|terrace';
  const m = new RegExp(`\\b\\d{1,5}\\s+${mid}(?:\\s+${mid}){0,3}?\\s+(?:${kind})\\b`, 'i').exec(text);
  if (!m) return null;
  let end = m.index + m[0].length, value = title(m[0]).replace(/\d(St|Nd|Rd|Th)\b/g, s => s.toLowerCase());
  const town = new RegExp(`^[.,]?\\s*(?:in\\s+)?(${TOWNS.join('|')})\\b`, 'i').exec(text.slice(end));
  if (town) { end += town[0].length; value += ', ' + title(town[1]); }
  return { value, from: [m.index, end] };
}
function findTime(text) {
  const re = /\b(?:(?:this|next)\s+(?:week|weekend|monday|tuesday|wednesday|thursday|friday|saturday)|today|tonight|tomorrow|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|weekdays?|weekends?|mornings?|afternoons?|evenings?|(?:after|before|around)\s+(?:\d{1,2}(?::\d\d)?|noon|one|two|three|four|five|six|seven|eight|nine|ten|eleven)(?:\s*(?:am|pm|a\.m\.|p\.m\.|o'clock))?|any\s?time)\b/gi;
  const found = [...text.matchAll(re)].filter(m => !/\b(last|since|until|good|every|started|from|was out)\s+$/i.test(text.slice(0, m.index)) && !/^\s+(ago|night's)/i.test(text.slice(m.index + m[0].length)));
  if (!found.length) return null;
  const value = [...new Set(found.map(m => m[0].toLowerCase()))].join(', ').replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday)/g, d => title(d));
  return { value: value[0].toUpperCase() + value.slice(1), from: found.map(m => [m.index, m.index + m[0].length]) };
}
const REQUIRED = ['name', 'phone', 'service'];
function extract(text) {
  const wrap = f => f && (Array.isArray(f.from[0]) ? f : { ...f, from: [f.from] });
  const phone = wrap(findPhone(text));
  const rest = phone ? text.slice(0, phone.from[0][0]) + ' '.repeat(phone.from[0][1] - phone.from[0][0]) + text.slice(phone.from[0][1]) : text;
  const scores = Object.entries(SERVICES).map(([k, list]) => [k, hits(rest, list)]).sort((a, b) => b[1].length - a[1].length);
  const service = scores[0][1].length && scores[0][1].length > scores[1][1].length ? { value: scores[0][0], from: scores[0][1] } : null;     // a tie is left for a person
  const hot = hits(rest, EMERGENCY), soon = hits(rest, SOON), easy = hits(rest, NO_RUSH), follow = hits(rest, FOLLOW), quote = hits(rest, QUOTE);
  const danger = hits(rest, LEAVE_NOW).length > 0, calm = easy.length && !danger && hot.length < 2;
  const urgency = hot.length && !calm ? { value: 'Emergency', from: hot } : easy.length ? { value: 'Routine', from: easy } : soon.length ? { value: 'Soon', from: soon } : { value: 'Routine', from: [] };
  const type = follow.length ? { value: 'Follow-up', from: follow } : quote.length ? { value: 'Quote', from: quote } : { value: 'Repair', from: [] };
  const fields = { name: wrap(findName(rest)), phone, address: wrap(findAddress(rest)), service, type, urgency, when: wrap(findTime(rest)) };
  return { fields, missing: REQUIRED.filter(k => !fields[k]), danger };
}
// Rows for the report. now is passed in so the result can be tested.
function report(requests, now) {
  const day = 864e5, age = r => (now - new Date(r.received)) / day, week = requests.filter(r => age(r) < 7), before = requests.filter(r => age(r) >= 7 && age(r) < 14);
  const tally = (a, k) => Object.entries(a.reduce((m, r) => (m[r[k] || 'Not clear'] = (m[r[k] || 'Not clear'] || 0) + 1, m), {})).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const open = requests.filter(r => r.status === 'New'), rank = { Emergency: 0, Soon: 1, Routine: 2 };
  return { week, before, byService: tally(week, 'service'), byType: tally(week, 'type'), byUrgency: ['Emergency', 'Soon', 'Routine'].map(u => [u, week.filter(r => r.urgency === u).length]),
    afterHours: week.filter(r => { const h = new Date(r.received).getHours(), d = new Date(r.received).getDay(); return h < 8 || h >= 17 || d === 0 || d === 6; }).length,
    minutes: Math.round(week.reduce((s, r) => s + (r.seconds || 0), 0) / 60),
    open: open.sort((a, b) => rank[a.urgency] - rank[b.urgency] || new Date(a.received) - new Date(b.received)) };
}
if (typeof module !== 'undefined') module.exports = { extract, report };
