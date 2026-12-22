const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { JSDOM } = require('jsdom');
const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra !== undefined ? '-> ' + JSON.stringify(extra) : ''); } };

/* ---------- fake Google Drive ---------- */
function makeDrive() {
  const files = new Map(); let seq = 0;
  const md5 = t => crypto.createHash('md5').update(t, 'utf8').digest('hex');
  const mk = (name, text, parent, mime) => { const id = 'id' + (++seq); const f = { id, name, text, md5: md5(text), parent, mime, created: seq }; files.set(id, f); return f; };
  const resp = (obj, status = 200) => ({ ok: status < 300, status, json: async () => obj, text: async () => typeof obj === 'string' ? obj : JSON.stringify(obj) });
  const fetchStub = async (url, opts = {}) => {
    url = String(url); const m = opts.method || 'GET'; drive.calls.push(m + ' ' + url.replace(/\?.*/, ''));
    if (drive.offline) throw new TypeError('Failed to fetch');
    if (url.includes('/about')) return resp({ user: { emailAddress: 'me@example.com' } });
    if (url.includes('/upload/drive/v3/files?uploadType=multipart') && m === 'POST') {
      const b = /boundary=(.+)$/.exec(opts.headers['Content-Type'])[1], parts = opts.body.split('--' + b);
      const meta = JSON.parse(parts[1].split('\r\n\r\n')[1].replace(/\r\n$/, '')), text = parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
      const f = mk(meta.name, text, meta.parents[0], meta.mimeType); return resp({ id: f.id, md5Checksum: f.md5 });
    }
    let mm;
    if ((mm = /\/upload\/drive\/v3\/files\/([^?]+)\?uploadType=media/.exec(url)) && m === 'PATCH') { const f = files.get(mm[1]); f.text = opts.body; f.md5 = md5(f.text); return resp({ id: f.id, md5Checksum: f.md5 }); }
    if ((mm = /\/drive\/v3\/files\/([^?]+)\?alt=media/.exec(url))) return resp(files.get(mm[1]).text);
    if (/\/drive\/v3\/files\?q=/.test(url)) {
      const q = decodeURIComponent(/q=([^&]+)/.exec(url)[1]);
      if (q.includes('vnd.google-apps.folder')) return resp({ files: [...files.values()].filter(f => f.mime === 'application/vnd.google-apps.folder' && f.name === 'PersonalDashboard').map(f => ({ id: f.id, name: f.name })) });
      const pid = /'([^']+)' in parents/.exec(q)[1];
      return resp({ files: [...files.values()].filter(f => f.parent === pid).sort((a, b) => a.created - b.created).map(f => ({ id: f.id, name: f.name, md5Checksum: f.md5 })) });
    }
    if (/\/drive\/v3\/files\?fields=id/.test(url) && m === 'POST') { const meta = JSON.parse(opts.body); const f = mk(meta.name, '', null, meta.mimeType); return resp({ id: f.id }); }
    return resp('not found', 404);
  };
  const drive = { files, fetchStub, calls: [], offline: false, byName: n => [...files.values()].find(f => f.name === n), setText(n, t) { const f = drive.byName(n); f.text = t; f.md5 = md5(t); } };
  return drive;
}


(async () => {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://localhost/', pretendToBeVisual: true });
  const w = dom.window; const drive = makeDrive();
  w.indexedDB = indexedDB; w.IDBKeyRange = IDBKeyRange; w.matchMedia = () => ({ matches: false }); w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {};
  Object.defineProperty(w, 'crypto', { value: crypto.webcrypto, configurable: true }); w.TextEncoder = TextEncoder; w.fetch = drive.fetchStub; w.confirm = () => true;
  const auth = { granted: false, calls: [] };
  const wb = { snaps: [], outbox: [], saveSnapshot: async o => { wb.snaps.push(JSON.parse(o.json)); }, takeOutbox: async () => ({ json: JSON.stringify(wb.outbox) }), ackOutbox: async o => { const ids = JSON.parse(o.json); wb.outbox = wb.outbox.filter(e => !ids.includes(e.id)); } };
  w.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', registerPlugin: n => n === 'WidgetBridge' ? wb : ({ authorize: async o => { auth.calls.push(o.interactive); if (auth.granted) return { status: 'ok', accessToken: 'tok' + auth.calls.length, scopes: [] }; if (!o.interactive) return { status: 'needs_ui' }; auth.granted = true; return { status: 'ok', accessToken: 'tok' + auth.calls.length, scopes: [] }; } }) };
  let swRegs = 0; Object.defineProperty(w.navigator, 'serviceWorker', { value: { register: () => { swRegs++; return Promise.resolve({ update() { return Promise.resolve(); } }); }, controller: null, addEventListener() {} }, configurable: true });
  const jsErrors = []; w.addEventListener('error', e => jsErrors.push(e.message));
  w.eval("window.PERSONALDASH_CONFIG = { clientId: '' };");
  for (const f of ['js/core.js', 'js/app.js']) w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n//# sourceURL=' + f);
  const doc = w.document, $ = s => doc.querySelector(s), L = () => w.PersonalDash;
  await sleep(300);
  ok(!!$('#page') && jsErrors.length === 0, 'native: app starts', jsErrors);
  ok(/Not connected to Google Drive/.test($('#page').textContent), 'native: shows not connected before first sign-in');
  ok(swRegs === 0, 'native: no service worker registered', swRegs);
  L().go('settings'); await sleep(100);
  ok(!$('#cid') && /Android app/.test($('#page').textContent), 'native: no Client ID field, Android card present');
  w.PersonalDash.ACTIONS.connect(); await sleep(1500);
  ok(auth.calls[0] === false && auth.calls[1] === true && auth.calls.length >= 2, 'native: connect = silent try, then Google screen once', auth.calls);
  ok(!!drive.byName('settings.csv') && !!drive.byName('expenses.csv'), 'native: Drive folder and CSV files created via native token', drive.calls.slice(0, 6));
  ok(w.localStorage.getItem('personaldash.signedIn') === '1' && L().SYNC.state === 'synced', 'native: signed in and synced', L().SYNC.state);
  ok(doc.querySelectorAll('script[src*="gsi"]').length === 0, 'native: Google web script never loaded');
  // token expires -> silent refresh, no screen
  const interactiveBefore = auth.calls.filter(Boolean).length; L().AUTH.exp = 0; L().AUTH.token = null;
  await L().syncAll({ force: true }); await sleep(200);
  ok(auth.calls.filter(Boolean).length === interactiveBefore && auth.calls.length > 2, 'native: expired token refreshed silently, no screen', auth.calls);
  // consent revoked and expired -> background sync waits quietly, no popup
  auth.granted = false; L().AUTH.exp = 0; L().AUTH.token = null; const before = auth.calls.length;
  await L().syncAll({}); await sleep(200);
  ok(L().SYNC.state === 'auth' && auth.calls.slice(before).every(x => x === false), 'native: background sync without consent shows Reconnect, opens no screen', [L().SYNC.state, auth.calls.slice(before)]);
  // tapping the chip asks interactively
  L().ACTIONS.syncChip(); await sleep(800);
  ok(auth.calls.slice(before).includes(true) && L().SYNC.state === 'synced', 'native: tapping the chip reconnects', [L().SYNC.state, auth.calls.slice(before)]);

  /* ---- home-screen widget bridge ---- */
  {
    await sleep(1200);
    const sn = wb.snaps[wb.snaps.length - 1];
    ok(!!sn && sn.v === 1 && /^\d{4}-\d{2}$/.test(sn.month) && typeof sn.spent === 'string' && Array.isArray(sn.subs) && sn.subs.length > 50 && sn.curs.length >= 1 && sn.defCur && Array.isArray(sn.trips) && typeof sn.due === 'number' && sn.at > 0, 'widget: snapshot written with spend, lists, trips, due', sn && Object.keys(sn));
    const sub0 = sn.subs[0], cur0 = sn.defCur, n0 = L().S.expenses.tbl.rows.length, d0 = new w.Date(); const pad = x => String(x).padStart(2, '0'), today = d0.getFullYear() + '-' + pad(d0.getMonth() + 1) + '-' + pad(d0.getDate());
    wb.outbox = [{ id: 'w-test0001', date: today, amount: '12.5', cur: cur0, sub: sub0, pay: '', note: 'from widget', at: 1 }, { id: 'w-bad00001', date: today, amount: '5', cur: cur0, sub: 'No such sub', pay: '', note: '', at: 2 }];
    w.document.dispatchEvent(new w.Event('visibilitychange')); await sleep(500);
    const rows = L().S.expenses.tbl.rows, got = rows.find(r => r['ID'] === 'w-test0001');
    ok(rows.length === n0 + 1 && got && got['Amount'] === '12.5' && got['Note'] === 'from widget' && got['Subcategory'] === sub0 && got['Category'], 'widget: outbox entry becomes an expense with a category', got);
    ok(wb.outbox.length === 1 && wb.outbox[0].id === 'w-bad00001', 'widget: imported entry removed from the outbox, unreadable one kept', wb.outbox.map(e => e.id));
    wb.outbox = [{ id: 'w-test0001', date: today, amount: '12.5', cur: cur0, sub: sub0, pay: '', note: 'from widget', at: 1 }];
    w.document.dispatchEvent(new w.Event('visibilitychange')); await sleep(400);
    ok(L().S.expenses.tbl.rows.filter(r => r['ID'] === 'w-test0001').length === 1 && wb.outbox.length === 0, 'widget: the same entry is never imported twice');
    L().S.expenses.tbl.rows.push(Object.assign(L().blankRow('expenses'), { 'Date': today, 'Category': 'Food', 'Subcategory': sub0, 'Currency': cur0, 'Amount': '3', 'ID': 'e-widgetcheck' })); L().commit('expenses'); await sleep(1200);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(sn.day) && typeof sn.today === 'string' && typeof sn.top === 'string', 'widget: snapshot carries today and top category for the extra lines', [sn.day, sn.today, sn.top]);
    ok(wb.snaps[wb.snaps.length - 1].spent !== sn.spent, 'widget: snapshot refreshes after a change', [sn.spent, wb.snaps[wb.snaps.length - 1].spent]);
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
