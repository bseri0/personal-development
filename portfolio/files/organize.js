#!/usr/bin/env node
// Organizes a real folder with the same rules as the web page.
//   node organize.js "Shared files" "Organized files" --customers customers.txt            shows the plan, changes nothing
//   node organize.js "Shared files" "Organized files" --customers customers.txt --apply    copies the files
// It only ever copies. The original folder is never changed, and nothing is overwritten.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { plan } = require('./rules.js'), { toCSV } = require('../common.js');
function organize(source, target, customers, apply) {
  source = path.resolve(source); target = path.resolve(target);
  if (target === source || target.startsWith(source + path.sep) || source.startsWith(target + path.sep)) throw new Error('Choose a new folder outside the one being organized.');
  const files = [];
  (function walk(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.isFile() && !e.name.startsWith('.')) { const s = fs.statSync(p); files.push({ path: p, name: e.name, size: s.size, modified: s.mtime.toISOString().slice(0, 10), hash: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') }); } } })(source);
  const rows = plan(files, customers);
  if (apply) {
    for (const r of rows) { const to = path.join(target, r.to); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(files[r.i].path, to, fs.constants.COPYFILE_EXCL); }
    fs.writeFileSync(path.join(target, 'plan.csv'), toCSV([['original', 'new', 'status', 'reason'], ...rows.map(r => [path.relative(source, files[r.i].path), r.to, r.status, r.why || ''])]), { flag: 'wx' });
  }
  return rows;
}
if (require.main === module) {
  const a = process.argv.slice(2), at = a.indexOf('--customers'), list = at < 0 ? null : a[at + 1], apply = a.includes('--apply'), [source, target] = a.filter((x, i) => x !== '--apply' && i !== at && (at < 0 || i !== at + 1));
  if (!source || !target || !list) { console.log('Usage: node organize.js <folder> <new folder> --customers customers.txt [--apply]'); process.exit(1); }
  const rows = organize(source, target, fs.readFileSync(list, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean), apply);
  rows.forEach(r => console.log(`${r.status.padEnd(10)} ${r.from}  ->  ${r.to}`)); console.log(apply ? `\nCopied ${rows.length} files.` : `\n${rows.length} files planned. Nothing was changed. Add --apply to copy them.`);
}
module.exports = { organize };
