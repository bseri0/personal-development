const fixes = {}; let rows, opened = new Set(['Moyer']);
$('before').innerHTML = FILES.map(f => `<li>${esc(f.name)}</li>`).join('');
function draw() {
  rows = plan(FILES, CUSTOMERS, fixes); const n = s => rows.filter(r => r.status === s).length, asks = rows.filter(r => r.status === 'review');
  $('stats').innerHTML = [[n('ready'), 'ready with a clear name'], [n('older'), 'older versions, kept'], [n('duplicate'), 'exact duplicates, set aside'], [n('review'), 'need a person']].map(s => `<p><b class="big">${s[0]}</b>${s[1]}</p>`).join('');
  $('asks').innerHTML = asks.length ? asks.map(r => `<div class="ask"><p><b>${esc(r.from)}</b><br>${esc(r.why)}. Last changed ${r.modified}.</p><div class="row">${[['customer', CUSTOMERS, 'Customer'], ['type', Object.keys(TYPES), 'Type']].map(([k, list, label]) => `<select data-i="${r.i}" data-k="${k}" aria-label="${label} for ${esc(r.from)}"><option value="">${label}?</option>${list.map(o => `<option${r[k] === o ? ' selected' : ''}>${o}</option>`).join('')}</select>`).join('')}</div></div>`).join('') : '<p style="margin:0"><b>Every file has a place.</b></p>';
  const groups = {}; rows.forEach(r => { const p = r.to.split('/'); ((groups[p[0]] ??= {})[p.slice(1, -1).join(' / ')] ??= []).push([p.at(-1), r]); });
  const order = Object.keys(groups).sort((a, b) => a.startsWith('_') - b.startsWith('_') || (a < b ? -1 : 1));
  $('after').innerHTML = order.map(g => `<details data-g="${esc(g)}"${opened.has(g) ? ' open' : ''}><summary>${esc(g.replace('_', ''))} (${sum(Object.values(groups[g]), x => x.length)})</summary>${Object.entries(groups[g]).sort().map(([f, list]) => `${f ? `<h4>${esc(f)}</h4>` : ''}<ul>${list.sort().map(([name, r]) => `<li>${esc(name)}<span class="small">${g.startsWith('_') ? esc(r.why) : 'was ' + esc(r.from)}</span></li>`).join('')}</ul>`).join('')}</details>`).join('');
}
$('after').addEventListener('toggle', e => { const g = e.target.dataset.g; e.target.open ? opened.add(g) : opened.delete(g); }, true);
$('asks').onchange = e => { const { i, k } = e.target.dataset; (fixes[i] ??= {})[k] = e.target.value; const to = plan(FILES, CUSTOMERS, fixes)[i]; if (to.status !== 'review') opened.add(to.customer); draw(); ($('asks').querySelector(`[data-i="${i}"][data-k="${k === 'type' ? 'customer' : 'type'}"]`) || $('asks').querySelector('select') || $('csv')).focus({ preventScroll: true }); };
$('csv').onclick = () => save(toCSV([['original', 'new', 'status', 'reason'], ...rows.map(r => [r.from, r.to, r.status, r.why || ''])]), 'folder-plan.csv');
draw();
