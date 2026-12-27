// Small helpers shared by the demos.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const countBy = (a, f) => Object.entries(a.reduce((m, x) => (m[f(x)] = (m[f(x)] || 0) + 1, m), {})).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
// Text starting with = + - or @ would run as a formula in a spreadsheet, so it gets a quote mark in front. Plain numbers like -50 don't.
function toCSV(rows) {
  const cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && /^[=@]|^[+\-](?![\d.,]+$)/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
function save(data, name, type = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
// Horizontal bars as plain HTML: [label, value] pairs, each bar labeled with its value.
const bars = (pairs, fmt = v => v) => { const top = Math.max(1, ...pairs.map(p => p[1]));
  return `<div class="bars">${pairs.map(([k, v]) => `<span>${esc(k)}</span><div><i style="width:${v / top * 78}%"></i><b>${esc(fmt(v))}</b></div>`).join('')}</div>`; };
if (typeof module !== 'undefined') module.exports = { toCSV, countBy, plural };
