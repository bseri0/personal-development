// Checks one job report, and turns a list of them into the weekly summary. Test with: node test_rules.js
function problems(r) {
  const bad = {}, hours = Number(r.hours), parts = Number(r.parts === '' ? 0 : r.parts);
  if (!r.tech) bad.tech = 'Choose who did the job.';
  if (!r.customer?.trim()) bad.customer = 'Enter the customer.';
  if (r.hours === '' || r.hours == null || !(hours > 0 && hours <= 16)) bad.hours = 'Enter hours between 0.25 and 16.';
  if (!(parts >= 0 && parts <= 50000)) bad.parts = 'Enter the parts cost as a number.';
  if (!r.done) bad.done = 'Say whether the job is finished.';
  if (r.done === 'No' && !r.note?.trim()) bad.note = 'Say what is left to do.';
  return bad;
}
function weekly(reports, now) {
  const age = r => (now - new Date(r.at)) / 864e5, add = (a, k) => a.reduce((s, r) => s + Number(r[k] || 0), 0);
  const part = a => ({ jobs: a.length, hours: add(a, 'hours'), parts: add(a, 'parts'), back: a.filter(r => r.done === 'No').length });
  const week = reports.filter(r => age(r) >= 0 && age(r) < 7), before = reports.filter(r => age(r) >= 7 && age(r) < 14);
  const techs = [...new Set(week.map(r => r.tech))].sort().map(t => ({ tech: t, ...part(week.filter(r => r.tech === t)) }));
  return { now: part(week), before: part(before), techs, open: week.filter(r => r.done === 'No').sort((a, b) => new Date(a.at) - new Date(b.at)) };
}
const usd = n => '$' + Math.round(n).toLocaleString('en-US'), hrs = n => `${+n.toFixed(1)} hours`, jobs = n => `${n} job${n === 1 ? '' : 's'}`;
function change(a, b, f) { return a === b ? 'the same as the week before' : `${a > b ? 'up' : 'down'} from ${f(b)} the week before`; }
function email(w) {
  const { now: n, before: b } = w;
  if (!n.jobs) return 'No jobs were reported in the last 7 days.';
  return [`The crew finished ${n.jobs - n.back} of ${jobs(n.jobs)} in the last 7 days. The total was ${change(n.jobs, b.jobs, String)}.`,
    `Time on site was ${hrs(n.hours)}, ${change(n.hours, b.hours, hrs)}. Parts came to ${usd(n.parts)}, ${change(n.parts, b.parts, usd)}.`,
    n.back ? `${n.back === 1 ? 'One job needs' : `${n.back} jobs need`} a return visit:\n${w.open.map(r => `- ${r.customer} (${r.tech}): ${r.note}`).join('\n')}` : 'No jobs need a return visit.',
    `By person:\n${w.techs.map(t => `- ${t.tech}: ${jobs(t.jobs)}, ${hrs(t.hours)}, ${usd(t.parts)} in parts`).join('\n')}`].join('\n\n');
}
const TECHS = ['Andre', 'Beth', 'Carlos'];
function samples(now) {
  const who = 'Ames Barlow Dunn Eckert Fields Garza Huber Ito Jarvis Keller Lentz Nolan Ortiz Pruitt Quinn Rusk Sauer Tran Ulrich Voss Yoder Zook Bishop Cole Drake Engle Frey Graham'.split(' ');
  const work = ['Replaced kitchen faucet', 'Furnace tune-up', 'Cleared main drain', 'New thermostat', 'Water heater install', 'Fixed leaking valve', 'Boiler service'], left = { 4: 'Waiting on a replacement igniter', 11: 'Needs a second person to lift the unit', 19: 'Customer wants a price for new piping' };
  return who.map((customer, i) => { const at = new Date(now); at.setDate(at.getDate() - (i < 15 ? i * 6 / 15 | 0 : 7 + ((i - 15) * 6 / 13 | 0)) - 1); at.setHours(9 + i * 3 % 8, i * 17 % 60, 0, 0);
    return { at: at.toISOString(), tech: TECHS[i % 3], customer, hours: [1.5, 1, 2.5, .75, 4, 1.25, 3][i % 7], parts: [84, 22, 0, 129, 640, 31, 58][i % 7], done: left[i] ? 'No' : 'Yes', note: left[i] || work[i % 7] }; });
}
if (typeof module !== 'undefined') module.exports = { problems, weekly, email, samples, TECHS };
