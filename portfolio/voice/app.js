const LABEL = { name: 'Name', phone: 'Phone', address: 'Address', service: 'Service', type: 'Request', urgency: 'Urgency', when: 'Best time' };
const PICK = { service: ['Plumbing', 'Heating and cooling', 'Electrical', 'Other'], type: ['Repair', 'Quote', 'Follow-up'], urgency: ['Emergency', 'Soon', 'Routine'] };
let requests = pastRequests(new Date()), current, seconds = 0, heard = null;
$('calls').innerHTML = CALLS.map((c, i) => `<button class="quiet" data-i="${i}">${esc(c.label)}</button>`).join('');
$('form').innerHTML = Object.entries(LABEL).map(([k, l]) => `<label class="field" data-k="${k}"><span>${l}</span>${PICK[k] ? `<select name="${k}"><option value="">Not clear</option>${PICK[k].map(o => `<option>${o}</option>`).join('')}</select>` : `<input name="${k}" autocomplete="off">`}</label>`).join('');
const input = k => $('form').elements[k];
function fill() {
  const text = $('said').value; current = extract(text); $('added').textContent = '';
  for (const k in LABEL) input(k).value = text.trim() ? current.fields[k]?.value ?? '' : '';
  $('danger').hidden = !current.danger;
  // Underline the words each answer came from.
  const spans = Object.entries(current.fields).flatMap(([k, f]) => (f?.from || []).map(([a, b]) => ({ a, b, k }))).sort((x, y) => x.a - y.a || y.b - x.b); let at = 0, html = '';
  for (const s of spans) { if (s.a < at) continue; html += esc(text.slice(at, s.a)) + `<mark>${esc(text.slice(s.a, s.b))}<small>${LABEL[s.k]}</small></mark>`; at = s.b; }
  $('marked').innerHTML = text.trim() ? html + esc(text.slice(at)) : 'Talk, type or pick a sample call above.'; status();
}
function status() {
  const none = !$('said').value.trim(), gaps = REQUIRED.filter(k => !input(k).value.trim());
  for (const k in LABEL) document.querySelector(`[data-k=${k}]`).classList.toggle('empty', !none && gaps.includes(k));
  $('check').textContent = none ? '' : gaps.length ? `Not clear from the call: ${gaps.map(k => LABEL[k].toLowerCase()).join(', ')}. Fill in what you can, or add it and someone will call to ask.` : 'Everything needed is here. Check it, then add it.';
  $('add').disabled = none;
}
$('form').oninput = status; $('form').onsubmit = e => e.preventDefault();
$('said').oninput = () => { seconds = 0; fill(); };
$('calls').onclick = e => { const b = e.target.closest('button'); if (!b) return; stop(); const c = CALLS[b.dataset.i]; $('said').value = c.text; seconds = Math.round(c.text.split(' ').length / 2.4); fill(); };
$('add').onclick = () => {
  const r = Object.fromEntries(Object.keys(LABEL).map(k => [k, input(k).value.trim()])); stop();
  requests.push({ ...r, urgency: r.urgency || 'Routine', received: new Date().toISOString(), text: $('said').value.trim(), seconds, status: 'New', added: true });
  office(); $('said').value = ''; fill(); $('added').textContent = 'Added. It is in the list and the summary below.';
};
const when = d => new Date(d).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
function office() {
  const r = report(requests, new Date()), n = r.week.length, last = r.before.length;
  $('queue').innerHTML = '<tr><th>Urgency</th><th>Customer</th><th>Phone</th><th>Service</th><th>Request</th><th>Best time</th><th>Came in</th><th></th></tr>' + (r.open.map(q => `<tr${q.added ? ' class="new"' : ''}><td><span class="tag${q.urgency === 'Emergency' ? ' hot' : ''}">${esc(q.urgency)}</span></td><td>${esc(q.name) || 'Not given'}${q.address ? `<br><span class="small">${esc(q.address)}</span>` : ''}</td><td style="white-space:nowrap">${esc(q.phone) || 'Not given'}</td><td>${esc(q.service) || 'Not clear'}</td><td>${esc(q.type)}</td><td>${esc(q.when)}</td><td style="white-space:nowrap">${when(q.received)}</td><td><button class="quiet" data-i="${requests.indexOf(q)}">Done</button></td></tr>`).join('') || '<tr><td colspan="8">Nobody is waiting.</td></tr>');
  $('stats').innerHTML = [[n, `requests in 7 days, ${last} the week before`], [r.afterHours, 'came in outside office hours'], [`${r.minutes} min`, 'of calls turned into text']].map(s => `<p><b class="big">${s[0]}</b>${s[1]}</p>`).join('');
  $('svc').innerHTML = bars(r.byService); $('urg').innerHTML = bars(r.byUrgency);
  const top = r.byService[0], hot = r.byUrgency[0][1], quotes = r.byType.find(t => t[0] === 'Quote')?.[1] || 0, waiting = r.open.length;
  $('words').textContent = `In words: ${plural(n, 'request')} came in over the last 7 days. ${top[0]} was the most common, with ${top[1]}. ${plural(hot, 'was an emergency', 'were emergencies')} and ${plural(quotes, 'was a price request', 'were price requests')}. ${plural(waiting, 'customer is', 'customers are')} still waiting for a call back.`;
}
$('queue').onclick = e => { const b = e.target.closest('button'); if (b) { requests[b.dataset.i].status = 'Done'; office(); } };
$('csv').onclick = () => save(toCSV([['received_at', 'name', 'phone', 'address', 'service', 'request_type', 'urgency', 'best_time', 'transcript', 'status'], ...requests.map(r => [r.received, r.name, r.phone, r.address, r.service, r.type, r.urgency, r.when, r.text, r.status])]), 'service-requests.csv');

// Speech to text built into the browser. Chrome, Edge and Safari have it; elsewhere, typing and samples still work.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const PROBLEM = { 'not-allowed': 'The microphone is blocked. Allow it in your browser, or type below.', 'service-not-allowed': 'Speech is turned off in this browser. Type below or try a sample.', 'audio-capture': 'No microphone was found. Type below or try a sample.', network: 'The speech service could not be reached. Type below or try a sample.', 'no-speech': "Nothing was heard. Try again a little closer to the microphone." };
let started = 0;
function stop() { if (heard) { const h = heard; heard = null; h.stop(); } $('talk').classList.remove('on'); $('talk').textContent = 'Start talking'; }
if (Speech) {
  $('privacy').textContent = 'Requests stay in this page and disappear when you close it. If you use the microphone, your browser may send the sound to its maker (such as Google or Apple) to turn it into text.';
  $('talk').onclick = () => {
    if (heard) { seconds = Math.round((Date.now() - started) / 1000); stop(); $('micnote').textContent = 'Stopped. Check the form below.'; return; }
    const s = new Speech(); s.lang = 'en-US'; s.continuous = true; s.interimResults = true; $('said').value = ''; fill(); let failed = false;
    s.onresult = e => { if (heard !== s && !started) return; $('said').value = [...e.results].map(r => r[0].transcript.trim()).join(' '); seconds = Math.round((Date.now() - started) / 1000); fill(); };
    s.onerror = e => { failed = true; $('micnote').textContent = PROBLEM[e.error] || 'Speech stopped working. Type below or try a sample.'; };
    s.onend = () => { if (heard === s) { heard = null; stop(); if (!failed) $('micnote').textContent = 'Stopped. Check the form below, or start again.'; } };
    try { s.start(); heard = s; started = Date.now(); $('talk').classList.add('on'); $('talk').textContent = 'Stop'; $('micnote').textContent = 'Listening. Press Stop when you finish.'; } catch { $('micnote').textContent = PROBLEM.network; }
  };
} else { $('talk').disabled = true; $('micnote').textContent = "This browser can't turn speech into text. Use Chrome, Edge or Safari, or type below."; }
if (window.speechSynthesis) { $('listen').hidden = false; $('listen').onclick = () => { speechSynthesis.cancel(); if ($('said').value.trim()) speechSynthesis.speak(new SpeechSynthesisUtterance($('said').value)); }; }
$('said').value = CALLS[0].text; seconds = Math.round(CALLS[0].text.split(' ').length / 2.4); fill(); office();
