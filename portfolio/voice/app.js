const LABEL = { name: 'Name', phone: 'Phone', address: 'Address', service: 'Service', type: 'Request', urgency: 'Urgency', when: 'Best time' };
const PICK = { service: ['Plumbing', 'Heating and cooling', 'Electrical', 'Other'], type: ['Repair', 'Quote', 'Follow-up'], urgency: ['Emergency', 'Soon', 'Routine'] };
let requests = pastRequests(new Date()), current, seconds = 0;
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
$('said').oninput = () => { stop(); seconds = 0; fill(); };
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

// Speech to text. The browser's own service shows words live. The page also records, so if that service returns nothing, transcribe.js turns the recording into text on this device.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
// Phones often let only one thing use the microphone at a time, so there the recording is used only after the service has failed.
const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let service = !!Speech, session = null, worker = null;
const note = t => { $('micnote').textContent = t; };
const micProblem = e => e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'The microphone is blocked for this page. Click the icon beside the web address, allow the microphone, then try again.' : e.name === 'NotFoundError' ? 'No microphone was found. Plug one in, type below or try a sample.' : e.name === 'NotReadableError' ? 'Another program is using the microphone. Close it and try again.' : 'The microphone could not start. Type below or try a sample.';
function buttons(on) { $('talk').classList.toggle('on', on); $('talk').textContent = on ? 'Stop' : 'Start talking'; $('level').hidden = !on || !session?.stream; }
function close(s) { clearInterval(s.timer); s.stream?.getTracks().forEach(t => t.stop()); s.ctx?.close(); }
// Leaves the current recording and ignores anything it still returns.
function stop() { const s = session; if (!s) return; session = null; s.live = false; try { s.speech?.abort(); } catch {} if (s.rec?.state === 'recording') s.rec.stop(); close(s); buttons(false); }
function listMics(current) {
  navigator.mediaDevices.enumerateDevices().then(all => { const mics = all.filter(d => d.kind === 'audioinput' && d.deviceId);
    $('mics').innerHTML = mics.map(d => `<option value="${esc(d.deviceId)}"${d.label === current ? ' selected' : ''}>${esc(d.label || 'Microphone')}</option>`).join(''); $('micpick').hidden = mics.length < 2; });
}
function startService(s, track) {
  const r = s.speech = new Speech(); r.lang = 'en-US'; r.continuous = true; r.interimResults = true; const before = s.words;
  r.onresult = e => { if (session !== s) return; s.words = (before + ' ' + [...e.results].map(x => x[0].transcript.trim()).join(' ')).trim(); $('said').value = s.words; seconds = Math.round((Date.now() - s.began) / 1000); fill(); if (s.live) note('Listening. Press Stop when you finish.'); };
  r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') s.failed = e.error; };
  // The service ends itself after a pause, so start it again until the visitor presses Stop.
  r.onend = () => { if (session !== s) return; if (!s.live) return s.done?.(); if (!s.failed && s.tries++ < 40) setTimeout(() => { if (session === s && s.live) startService(s, track); }, 250); else if (!s.stream) { service = false; stop(); note("Your browser's speech service isn't answering. Press Start talking again and this page will record you instead."); } };
  try { track ? r.start(track) : r.start(); } catch { try { r.start(); } catch { s.failed = 'start'; } }
}
async function begin() {
  const s = session = { words: '', live: true, tries: 0, peak: 0, chunks: [], began: Date.now() };
  $('said').value = ''; fill(); buttons(true); note('Waiting for the microphone. If your browser asks, choose Allow.');
  if (!phone || !service) {
    try {
      const id = $('mics').value; s.stream = await navigator.mediaDevices.getUserMedia({ audio: id ? { deviceId: { ideal: id } } : true });
    } catch (e) { if (session === s) { session = null; buttons(false); note(micProblem(e)); } return; }
    if (session !== s) return close(s);
    const track = s.stream.getAudioTracks()[0]; listMics(track.label); s.began = Date.now();
    s.ctx = new AudioContext(); s.ctx.resume(); const an = s.ctx.createAnalyser(), buf = new Float32Array(an.fftSize = 1024); s.ctx.createMediaStreamSource(s.stream).connect(an);
    s.rec = new MediaRecorder(s.stream); s.rec.ondataavailable = e => s.chunks.push(e.data); s.rec.start(1000);
    let loud = 0; s.timer = setInterval(() => {
      an.getFloatTimeDomainData(buf); const v = Math.max(...buf.map(Math.abs)); s.peak = Math.max(s.peak, v); if (v > .03) loud++; $('level').value = Math.min(1, Math.sqrt(v) * 1.4);
      const t = Date.now() - s.began; if (s.words) return;
      if (t > 4000 && s.peak < .01) note(`No sound is coming from "${track.label || 'this microphone'}". Check that it isn't muted, or pick another below.`);
      else if (t > 6000 && loud > 10) note('I can hear you. Press Stop when you finish and the words will appear.');
    }, 100);
    buttons(true); note('Listening. Press Stop when you finish.'); if (service) startService(s, track);
  } else { note('Listening. Press Stop when you finish.'); startService(s); }
}
async function finish() {
  const s = session; s.live = false; seconds = Math.round((Date.now() - s.began) / 1000); buttons(false); $('talk').disabled = true; note('Finishing up.');
  const recorded = s.rec && new Promise(ok => { s.rec.onstop = ok; s.rec.stop(); });
  if (s.speech && !s.failed) await new Promise(ok => { s.done = ok; setTimeout(ok, 1500); try { s.speech.stop(); } catch { ok(); } });
  await recorded; const quiet = s.peak < .01; close(s); $('talk').disabled = false; if (session !== s) return;
  if (s.words) { session = null; return note('Stopped. Check the form below.'); }
  if (!s.rec) { session = null; service = false; return note("Your browser's speech service returned nothing. Press Start talking again and this page will record you instead."); }
  if (quiet) { session = null; return note('No sound reached this page. Check that the microphone is not muted, or pick another below.'); }
  service = false; // It heard sound and returned nothing, so skip it next time.
  note('Turning your recording into text on this device.');
  try {
    const data = await new Blob(s.chunks, { type: s.rec.mimeType }).arrayBuffer(), audio = await new OfflineAudioContext(1, 16000, 16000).decodeAudioData(data);
    const text = await transcribe(audio.getChannelData(0), m => { if (session === s) note(m); }); if (session !== s) return; session = null;
    if (!text) return note('No words were found in that recording. Try again a little closer to the microphone.');
    $('said').value = text; fill(); note('Done. Check the form below.');
  } catch { if (session === s) { session = null; note('That recording could not be turned into text. Check your internet connection, type below or try a sample.'); } }
}
function transcribe(samples, say) {
  worker ||= new Worker('transcribe.js?v=1', { type: 'module' });
  return new Promise((ok, no) => {
    worker.onerror = e => { worker = null; no(e); };
    worker.onmessage = ({ data: d }) => { if (d.loading != null) say(`Getting the speech reader ready, first time only: ${d.loading}%`); else if (d.working) say('Turning your recording into text on this device.'); else d.error ? no(d.error) : ok(d.text); };
    worker.postMessage(samples);
  });
}
if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder || Speech) $('talk').onclick = () => { if (session?.live) finish(); else { stop(); begin(); } };
else { $('talk').disabled = true; note("This browser can't record sound. Type below or try a sample."); }
$('mics').onchange = () => { if (session?.live) { stop(); begin(); } };
if (window.speechSynthesis) { $('listen').hidden = false; $('listen').onclick = () => { speechSynthesis.cancel(); if ($('said').value.trim()) speechSynthesis.speak(new SpeechSynthesisUtterance($('said').value)); }; }
$('said').value = CALLS[0].text; seconds = Math.round(CALLS[0].text.split(' ').length / 2.4); fill(); office();
