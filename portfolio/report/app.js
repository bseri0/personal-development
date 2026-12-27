const reports = samples(new Date());
$('form').innerHTML = `<label class="field"><span>Who did the job?</span><select name="tech"><option value="">Choose</option>${TECHS.map(t => `<option>${t}</option>`).join('')}</select><small class="err" data-e="tech"></small></label>
<label class="field"><span>Customer</span><input name="customer" autocomplete="off"><small class="err" data-e="customer"></small></label>
<div class="row" style="flex-wrap:nowrap;align-items:start"><label class="field"><span>Hours</span><input name="hours" inputmode="decimal" placeholder="1.5"><small class="err" data-e="hours"></small></label><label class="field"><span>Parts cost ($)</span><input name="parts" inputmode="decimal" placeholder="0"><small class="err" data-e="parts"></small></label></div>
<fieldset class="yn"><legend>Is the job finished?</legend><label><input type="radio" name="done" value="Yes">Yes</label><label><input type="radio" name="done" value="No">No, going back</label><small class="err" data-e="done"></small></fieldset>
<label class="field"><span id="notelabel">What was done?</span><textarea name="note" rows="3"></textarea><small class="err" data-e="note"></small></label><button id="send">Send report</button><p id="sent" role="status" style="margin:12px 0 0;font-weight:600"></p>`;
const read = () => Object.fromEntries(['tech', 'customer', 'hours', 'parts', 'done', 'note'].map(k => [k, $('form').elements[k].value.trim()]));
const show = bad => document.querySelectorAll('[data-e]').forEach(e => { e.textContent = bad[e.dataset.e] || ''; });
let tried = false;
$('form').oninput = () => { $('notelabel').textContent = read().done === 'No' ? 'What is left to do?' : 'What was done?'; if (tried) show(problems(read())); $('sent').textContent = ''; };
$('form').onsubmit = e => { e.preventDefault(); const r = read(), bad = problems(r); tried = true; show(bad); const first = Object.keys(bad)[0];
  if (first) { const f = $('form').elements[first]; (f.length && !f.options ? f[0] : f).focus(); return; }
  reports.push({ ...r, hours: +r.hours, parts: +r.parts || 0, at: new Date().toISOString(), added: true }); const tech = r.tech; $('form').reset(); $('form').elements.tech.value = tech; tried = false; show({}); $('notelabel').textContent = 'What was done?'; $('sent').textContent = 'Sent. It is in the list and the summary.'; draw(); };
function draw() {
  const now = new Date(), w = weekly(reports, now), list = [...reports].sort((a, b) => new Date(b.at) - new Date(a.at));
  $('log').innerHTML = '<tr><th>Day</th><th>Who</th><th>Customer</th><th class="num">Hours</th><th class="num">Parts</th><th>Note</th></tr>' + list.slice(0, 12).map(r => `<tr${r.added ? ' class="new"' : ''}><td style="white-space:nowrap">${new Date(r.at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${esc(r.tech)}</td><td>${esc(r.customer)}</td><td class="num">${r.hours}</td><td class="num">${usd(r.parts)}</td><td>${r.done === 'No' ? '<span class="tag">Going back</span> ' : ''}${esc(r.note)}</td></tr>`).join('');
  $('stats').innerHTML = [[w.now.jobs, 'jobs in 7 days'], [+w.now.hours.toFixed(1), 'hours on site'], [usd(w.now.parts), 'in parts'], [w.now.back, 'return visits']].map(s => `<p><b class="big">${s[0]}</b>${s[1]}</p>`).join('');
  $('subject').textContent = `Weekly job summary, ${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`; $('mail').textContent = email(w);
}
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('subject').textContent + '\n\n' + $('mail').textContent); $('did').textContent = 'Copied.'; } catch { $('did').textContent = 'Select the text and copy it by hand.'; } };
$('csv').onclick = () => save(toCSV([['when', 'who', 'customer', 'hours', 'parts', 'finished', 'note'], ...reports.map(r => [r.at, r.tech, r.customer, r.hours, r.parts, r.done, r.note])]), 'job-reports.csv');
draw();
