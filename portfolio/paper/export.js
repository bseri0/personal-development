// Builds the exports in the browser: CSV, tab-separated text for pasting, and a real .xlsx workbook. No libraries.
const JOB_HEAD = ['Log line', 'Date', 'Customer', 'Job', 'Amount', 'Paid'];
const jobRows = jobs => jobs.map(j => [j.line, j.date, j.customer, j.job, j.amount, j.paid ? 'Yes' : 'No']);
// Text starting with = + - or @ would run as a formula in a spreadsheet, so it gets a quote mark in front.
const safe = v => typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : String(v);
function toCSV(jobs) {
  const q = v => /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  return '\ufeff' + [JOB_HEAD, ...jobRows(jobs)].map(r => r.map(v => q(safe(v))).join(',')).join('\r\n');
}
const toTSV = jobs => [JOB_HEAD, ...jobRows(jobs)].map(r => r.map(v => safe(v).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');

const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (ref, v, s = 0) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
const num = (ref, v, s = 0, f = '') => `<c r="${ref}" s="${s}">${f && `<f>${xml(f)}</f>`}<v>${v}</v></c>`;
const serial = iso => Date.parse(iso) / 864e5 + 25569;
function sheet(widths, rows) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>' + rows.map((r, i) => `<row r="${i + 1}">${r}</row>`).join('') + '</sheetData></worksheet>';
}
// Styles: 1 bold heading, 2 date, 3 money, 4 bold money
const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF0A8"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" applyNumberFormat="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function toXLSX(jobs) {
  const col = i => 'ABCDEF'[i], end = jobs.length + 1, head = h => h.map((t, i) => text(col(i) + 1, t, 1)).join('');
  const jobSheet = sheet([9, 12, 24, 24, 12, 8], [head(JOB_HEAD), ...jobs.map((j, i) => { const n = i + 2;
    return num('A' + n, j.line) + num('B' + n, serial(j.date), 2) + text('C' + n, j.customer) + text('D' + n, j.job) + num('E' + n, j.amount, 3) + text('F' + n, j.paid ? 'Yes' : 'No'); })]);
  const names = [...new Set(jobs.map(j => j.customer))].sort(), add = f => jobs.filter(f).reduce((s, j) => s + Math.round(j.amount * 100), 0) / 100;
  const range = c => `Jobs!$${c}$2:$${c}$${end}`, last = names.length + 1;
  const custSheet = sheet([24, 8, 12, 12], [head(['Customer', 'Jobs', 'Billed', 'Owed']), ...names.map((c, i) => { const n = i + 2;
    return text('A' + n, c) + num('B' + n, jobs.filter(j => j.customer === c).length, 0, `COUNTIF(${range('C')},A${n})`) +
      num('C' + n, add(j => j.customer === c), 3, `SUMIFS(${range('E')},${range('C')},A${n})`) +
      num('D' + n, add(j => j.customer === c && !j.paid), 3, `SUMIFS(${range('E')},${range('C')},A${n},${range('F')},"No")`); }),
    ...(names.length ? [text('A' + (last + 1), 'Total', 1) + num('C' + (last + 1), add(() => true), 4, `SUM(C2:C${last})`) + num('D' + (last + 1), add(j => !j.paid), 4, `SUM(D2:D${last})`)] : [])]);
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return zip({
    '[Content_Types].xml': H + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/></Types>`,
    '_rels/.rels': H + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': H + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="Jobs" sheetId="1" r:id="rId1"/><sheet name="Customers" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': H + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES, 'xl/worksheets/sheet1.xml': jobSheet, 'xl/worksheets/sheet2.xml': custSheet });
}
// An .xlsx file is a zip of XML files. This writes one without compression.
function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); }
  return ~c >>> 0;
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  const pack = list => { const v = new DataView(new ArrayBuffer(list.reduce((s, x) => s + x[0], 0))); let o = 0;
    for (const [size, n] of list) { size === 2 ? v.setUint16(o, n, true) : v.setUint32(o, n, true); o += size; } return new Uint8Array(v.buffer); };
  for (const [name, body] of Object.entries(files)) {
    const n = enc.encode(name), d = enc.encode(body);
    const meta = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    parts.push(pack([[4, 0x04034b50], ...meta]), n, d);
    dir.push(pack([[4, 0x02014b50], [2, 20], ...meta, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), count = Object.keys(files).length, all = [...parts, ...dir, pack([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]])];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
if (typeof module !== 'undefined') module.exports = { toCSV, toTSV, toXLSX };
