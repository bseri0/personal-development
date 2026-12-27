const { assets, streets } = window.INSPECT, LEVELS = ['Good', 'Fair', 'Poor', 'Failed'], KINDS = ['Hydrant', 'Stop sign', 'Utility pole'], mark = a => a.condition === 'Failed' ? '!' : a.kind[0];
let kind = '', chosen = null, pins = {};
const map = L.map('map', { preferCanvas: true, scrollWheelZoom: false, zoomSnap: .25, minZoom: 12, maxZoom: 18 });
map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>').addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
map.on('focus', () => map.scrollWheelZoom.enable()); map.on('blur', () => map.scrollWheelZoom.disable());
const color = v => { const e = document.createElement('i'); e.style.color = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
const base = L.layerGroup().addTo(map), over = L.layerGroup().addTo(map);
function roads() { base.clearLayers(); for (const w of [0, 1, 2, 3]) L.polyline(streets.filter(s => s[0] === w).map(s => s[1]), { color: color(w > 1 ? '--soft' : '--rule'), opacity: w > 1 ? .55 : 1, weight: [1.4, 2, 2.4, 4][w], interactive: false }).addTo(base); }
$('kinds').innerHTML = [['', 'All'], ...KINDS.map(k => [k, k + 's'])].map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('');
$('kinds').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.v; chosen = null; draw(); } };
$('key').innerHTML = LEVELS.map(l => `<span><i class="pin ${l}" style="font-style:normal">${l === 'Failed' ? '!' : ''}</i>${l}</span>`).join('') + '<span>H hydrant, S stop sign, U utility pole</span>';
function draw() {
  const list = ranked(assets.filter(a => !kind || a.kind === kind)); over.clearLayers(); pins = {};
  document.querySelectorAll('#kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === kind));
  [...list].reverse().forEach(a => { pins[a.id] = L.marker(a.at, { icon: L.divIcon({ className: a.id === chosen ? 'on' : '', html: `<div class="pin ${a.condition}">${mark(a)}</div>`, iconSize: [28, 28] }), alt: `${a.kind} ${a.id}, ${a.condition}`, zIndexOffset: a.id === chosen ? 9999 : a.points * 10 }).bindTooltip(`${a.kind} ${a.id}: ${a.why}`).on('click', () => choose(a.id)).addTo(over); });
  const all = ranked(assets), failed = all.filter(a => a.condition === 'Failed').length, late = all.filter(a => a.late).length;
  $('lede').textContent = `${assets.length} assets, ${failed} failed and ${late} overdue for inspection. Pick one on the map or the list to see it or record a new inspection.`;
  $('cond').innerHTML = bars(LEVELS.map(l => [l, list.filter(a => a.condition === l).length])); $('late').innerHTML = bars((kind ? [kind] : KINDS).map(k => [k + 's', list.filter(a => a.kind === k && a.late).length]));
  side(list);
}
function side(list) {
  const a = list.find(x => x.id === chosen);
  if (!a) { $('side').innerHTML = `<h2>Fix first</h2><ul id="top">${list.slice(0, 12).map(x => `<li><button data-id="${x.id}"><span class="pin ${x.condition}">${mark(x)}</span><span><b>${x.kind} ${x.id}</b><br><span class="small">${esc(x.why)}</span></span></button></li>`).join('')}</ul>`; return; }
  $('side').innerHTML = `<button class="quiet" id="back" style="margin-bottom:16px">Back to the list</button><h2>${a.kind} ${a.id}</h2><div id="shot">${a.photo ? `<img src="${a.photo}" alt="Photo of ${a.id}">` : ''}</div><p>${esc(a.why)}.<br><span class="small">Last inspected ${a.monthsAgo ? plural(a.monthsAgo, 'month') + ' ago' : 'this month'}. Priority ${a.points}.</span></p>
<form id="visit"><h3>Record an inspection</h3><label class="field"><span>Condition</span><select name="condition">${LEVELS.map(l => `<option${l === a.condition ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="field"><span>What did you see?</span><input name="issue" value="${esc(a.issue)}" maxlength="80"></label><label class="field"><span>Photo (optional)</span><input name="photo" type="file" accept="image/*"></label><button>Save inspection</button></form>`;
}
function choose(id) { chosen = id; draw(); map.panTo(assets.find(a => a.id === id).at); if (innerWidth < 860) $('side').scrollIntoView({ block: 'nearest' }); }
$('side').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'back') { chosen = null; draw(); $('side').querySelector('button').focus({ preventScroll: true }); } else if (b.dataset.id) choose(b.dataset.id); };
$('side').onsubmit = e => { e.preventDefault(); const f = e.target.elements, a = assets.find(x => x.id === chosen), pic = f.photo.files[0];
  a.condition = f.condition.value; a.issue = a.condition === 'Good' ? '' : f.issue.value.trim(); a.monthsAgo = 0; if (pic) { if (a.photo) URL.revokeObjectURL(a.photo); a.photo = URL.createObjectURL(pic); } draw(); $('side').insertAdjacentHTML('afterbegin', '<p style="font-weight:600" role="status">Saved. The map and ranking are updated.</p>'); $('back').focus({ preventScroll: true }); };
$('geo').onclick = () => save(JSON.stringify(geojson(assets)), 'inspections.geojson', 'application/geo+json');
$('csv').onclick = () => save(toCSV([['id', 'kind', 'condition', 'issue', 'months_since_inspection', 'priority', 'latitude', 'longitude'], ...ranked(assets).map(a => [a.id, a.kind, a.condition, a.issue, a.monthsAgo, a.points, a.at[0], a.at[1]])]), 'inspections.csv');
const fit = () => map.fitBounds(L.latLngBounds(assets.map(a => a.at)), { padding: [24, 24], animate: false });
fit(); roads(); draw(); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', roads);
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; map.invalidateSize(); fit(); } });
