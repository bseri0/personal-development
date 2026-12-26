// Receives the job table from the web page, makes a Google Sheet, shares it view-only, returns its link.
// It can only see files it made itself, not the rest of the Drive it runs in.
const PREFIX = 'Demo job table ';
const DAILY_LIMIT = 100;      // sheets per day
const MAX_ROWS = 50;
const KEEP_HOURS = 24;

function doPost(e) {
  try {
    const jobs = checkJobs(JSON.parse(e.postData.contents).jobs);
    countToday();
    const sheet = Sheets.Spreadsheets.create(buildSheet(jobs));
    Drive.Permissions.create({ type: 'anyone', role: 'reader' }, sheet.spreadsheetId);
    return reply({ url: sheet.spreadsheetUrl });
  } catch (err) {
    console.error(err);
    return reply({ error: 'The sheet could not be made.' });
  }
}

const reply = data => ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);

// Never trust what arrives: check every field, and refuse web links so nobody can use this to post spam.
function checkJobs(jobs) {
  if (!Array.isArray(jobs) || !jobs.length || jobs.length > MAX_ROWS) throw new Error('Bad row count');
  const words = v => {
    if (typeof v !== 'string' || v.length > 80 || /https?:|www\.|\.(com|net|org|io|ru|xyz)\b/i.test(v)) throw new Error('Bad text');
    return v;
  };
  return jobs.map(j => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? Date.parse(j.date) / 864e5 + 25569 : NaN;
    if (!Number.isFinite(day) || !Number.isInteger(j.line) || typeof j.paid !== 'boolean' ||
        typeof j.amount !== 'number' || !(j.amount >= 0 && j.amount <= 1e6)) throw new Error('Bad value');
    return { line: j.line, day, customer: words(j.customer), job: words(j.job), amount: j.amount, paid: j.paid };
  });
}

function countToday() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const store = PropertiesService.getScriptProperties(), today = new Date().toISOString().slice(0, 10);
    const [day, n] = (store.getProperty('count') || '').split('|'), used = day === today ? Number(n) : 0;
    if (used >= DAILY_LIMIT) throw new Error('Daily limit reached');
    store.setProperty('count', today + '|' + (used + 1));
  } finally { lock.releaseLock(); }
}

function buildSheet(jobs) {
  const money = { numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0.00' } }, date = { numberFormat: { type: 'DATE', pattern: 'mmm d, yyyy' } };
  const head = { textFormat: { bold: true }, backgroundColor: { red: 1, green: 0.94, blue: 0.66 } };
  // stringValue is always plain text, so typing "=..." into the page can't run a formula here.
  const text = (v, f) => ({ userEnteredValue: { stringValue: v }, userEnteredFormat: f });
  const num = (v, f) => ({ userEnteredValue: { numberValue: v }, userEnteredFormat: f });
  const calc = (v, f) => ({ userEnteredValue: { formulaValue: v }, userEnteredFormat: f });
  const end = jobs.length + 1, col = c => `Jobs!$${c}$2:$${c}$${end}`;
  const names = [...new Set(jobs.map(j => j.customer))].sort(), last = names.length + 1;
  const tab = (id, title, rows, widths) => ({ properties: { sheetId: id, title, gridProperties: { frozenRowCount: 1 } },
    data: [{ rowData: rows.map(values => ({ values })), columnMetadata: widths.map(pixelSize => ({ pixelSize })) }] });
  return { properties: { title: PREFIX + new Date().toISOString().slice(0, 16).replace('T', ' ') }, sheets: [
    tab(1, 'Jobs', [['Log line', 'Date', 'Customer', 'Job', 'Amount', 'Paid'].map(h => text(h, head)),
      ...jobs.map(j => [num(j.line), num(j.day, date), text(j.customer), text(j.job), num(j.amount, money), text(j.paid ? 'Yes' : 'No')])],
      [70, 100, 180, 200, 100, 60]),
    tab(2, 'Customers', [['Customer', 'Jobs', 'Billed', 'Owed'].map(h => text(h, head)),
      ...names.map((c, i) => [text(c), calc(`=SUMPRODUCT(--(${col('C')}=A${i + 2}))`),
        calc(`=SUMPRODUCT((${col('C')}=A${i + 2})*${col('E')})`, money),
        calc(`=SUMPRODUCT((${col('C')}=A${i + 2})*(${col('F')}="No")*${col('E')})`, money)]),
      [text('Total', head), text(''), calc(`=SUM(C2:C${last})`, money), calc(`=SUM(D2:D${last})`, money)]],
      [180, 60, 100, 100])] };
}

// Permanently deletes this script's own sheets once they are a day old.
function cleanUp() {
  const before = new Date(Date.now() - KEEP_HOURS * 36e5).toISOString();
  let page;
  do {
    const found = Drive.Files.list({ q: `mimeType='application/vnd.google-apps.spreadsheet' and 'me' in owners and createdTime < '${before}'`,
      fields: 'nextPageToken,files(id,name)', pageSize: 100, pageToken: page });
    (found.files || []).filter(f => f.name.startsWith(PREFIX)).forEach(f => Drive.Files.remove(f.id));
    page = found.nextPageToken;
  } while (page);
}

// Run this once by hand. It asks for permission and schedules the hourly clean-up.
function setup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'cleanUp').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('cleanUp').timeBased().everyHours(1).create();
}
