let data, result, name = 'sample-invoices'; const SHOW = 200, MAX_ROWS = 20000;
function load(text, label) {
  const d = parseCSV(text); if (!d.rows.length || d.head.length < 2) { $('msg').textContent = "That file doesn't look like a CSV list with headings and rows."; return; }
  if (d.rows.length > MAX_ROWS) { $('msg').textContent = `That list has ${d.rows.length.toLocaleString()} rows. This demo handles up to ${MAX_ROWS.toLocaleString()}.`; return; }
  data = d; name = label; result = check(d); draw();
}
function draw() {
  const { findings: f } = result, fix = f.filter(x => x.level === 'fix').length;
  $('sumup').textContent = f.length ? `2. ${plural(f.length, 'thing')} to look at` : '2. Nothing looks wrong';
  $('about').textContent = `${plural(data.rows.length, 'row')} and ${plural(data.head.length, 'column')} checked. ` + (f.length ? `${fix} ${fix === 1 ? 'is' : 'are'} probably a mistake. ${f.length - fix} may be fine, but worth a look.` : 'No repeats, gaps or odd values were found.');
  $('list').innerHTML = f.map((x, i) => `<div class="find"><span><span class="tag${x.level === 'fix' ? ' hot' : ''}">${x.level === 'fix' ? 'Fix' : 'Check'}</span></span><div><h3>${esc(x.title)}</h3><p>${esc(x.detail)}</p></div>${x.cells.some(c => c[0] < SHOW) ? `<button class="quiet" data-i="${i}">Show me</button>` : '<span></span>'}</div>`).join('');
  const s = safeFixes(data); $('fix').disabled = !s.spaces && !s.repeats; $('fixnote').textContent = s.spaces || s.repeats ? `Safe fixes remove ${plural(s.repeats, 'exact repeat')} and trim stray spaces in ${plural(s.spaces, 'cell')}. Everything else is left for you to decide.` : 'There is nothing that can be fixed safely without a person deciding.';
  const bad = new Set(f.flatMap(x => x.cells.map(c => c.join())));
  $('rownote').textContent = `Problem cells are highlighted.${data.rows.length > SHOW ? ` Showing the first ${SHOW} rows.` : ''} Row numbers match your spreadsheet, where the headings are row 1.`;
  $('grid').innerHTML = `<thead><tr><th>Row</th>${data.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${data.rows.slice(0, SHOW).map((r, i) => `<tr><td>${i + 2}</td>${r.map((c, j) => `<td data-c="${i},${j}"${bad.has(`${i},${j}`) ? ` class="bad${c.trim() ? '' : ' none'}"` : ''}>${esc(c.trim())}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
$('list').onclick = e => { const b = e.target.closest('button'); if (!b) return; document.querySelectorAll('.now').forEach(c => c.classList.remove('now')); const cells = result.findings[b.dataset.i].cells.map(c => document.querySelector(`[data-c="${c.join()}"]`)).filter(Boolean); cells.forEach(c => c.classList.add('now')); cells[0]?.scrollIntoView({ block: 'center', inline: 'center' }); };
$('sample').onclick = () => { $('msg').textContent = ''; load(sampleCSV(), 'sample-invoices'); };
async function open(file) { if (!file) return; if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) { $('msg').textContent = 'That is a spreadsheet file. Save or download it as CSV first, then choose the CSV.'; return; }
  if (file.size > 1e7) { $('msg').textContent = 'That file is over 10 MB, which is too big for this demo.'; return; } $('msg').textContent = `Checked ${file.name}.`; load(await file.text(), file.name.replace(/\.[^.]*$/, '')); }
$('pick').onclick = () => $('file').click(); $('file').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
for (const t of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(t, e => { e.preventDefault(); $('drop').classList.toggle('over', t === 'dragover'); if (t === 'drop') open(e.dataTransfer.files[0]); });
$('fix').onclick = () => { const s = safeFixes(data); save(toCSV([s.head, ...s.rows]), `${name}-fixed.csv`); };
$('report').onclick = () => save(`${$('about').textContent}\n\n${result.findings.map(f => `[${f.level === 'fix' ? 'Fix' : 'Check'}] ${f.title}\n${f.detail}`).join('\n\n')}\n`, `${name}-report.txt`, 'text/plain');
$('sample').click();
