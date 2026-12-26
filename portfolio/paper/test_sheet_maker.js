// Runs sheet-maker/Code.gs against stand-ins for Google's services: node test_sheet_maker.js
const assert = require('node:assert'), vm = require('node:vm'), fs = require('node:fs');
const store = {}, made = [], shared = [], removed = [];
const g = { console: { error() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] ?? null, setProperty: (k, v) => { store[k] = v; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => t }) },
  Sheets: { Spreadsheets: { create: b => { made.push(b); return { spreadsheetId: 'id1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/id1/edit' }; } } },
  Drive: { Permissions: { create: (p, id) => shared.push([p.type, p.role, id]) },
    Files: { list: () => ({ files: [{ id: 'a', name: 'Demo job table x' }, { id: 'b', name: 'My taxes' }] }), remove: id => removed.push(id) } } };
vm.createContext(g); vm.runInContext(fs.readFileSync(__dirname + '/sheet-maker/Code.gs', 'utf8'), g);
const job = { line: 1, date: '2026-12-04', customer: 'Karen Hill', job: '=1+1', amount: 9.5, paid: false };
const post = jobs => JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ jobs }) } }));
assert.match(post([job]).url, /^https:\/\/docs\.google\.com/);
assert.deepEqual(shared, [['anyone', 'reader', 'id1']]);
const cells = made[0].sheets[0].data[0].rowData[1].values;
assert.equal(cells[3].userEnteredValue.stringValue, '=1+1'); assert.equal(cells[1].userEnteredValue.numberValue, 46360);
for (const bad of [[], Array(51).fill(job), [{ ...job, customer: 'visit www.spam.example' }], [{ ...job, amount: '9' }], [{ ...job, date: 'x' }], [null], 'x', undefined]) assert.ok(post(bad).error);
assert.equal(made.length, 1);
for (let i = 0; i < 99; i++) assert.ok(post([job]).url);
assert.ok(post([job]).error, 'daily limit'); assert.equal(made.length, 100);
g.cleanUp(); assert.deepEqual(removed, ['a']);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(made[0]));
console.log('Sheet maker passes');
