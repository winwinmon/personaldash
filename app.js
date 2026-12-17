/* app.js - PersonalDash UI, local store, Google Drive sync, error log. Needs core.js. */
(function () {
'use strict';
const { FILES } = Core;
const FOLDER_NAME = 'PersonalDashboard';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const ORDER = ['settings', 'categories', 'currencies', 'payment_types', 'fx_current', 'fx_history', 'trips', 'expenses', 'error_log'];
const WIDGETS = { trip: 'Next trip countdown', summary: 'Spending summary', trend: 'Monthly trend', categories: 'Category breakdown' };
const NAV = [['dashboard', '🏠', 'Home'], ['expenses', '🧾', 'Expenses'], ['trips', '✈️', 'Trips'], ['fx', '💱', 'FX rates'], ['data', '🗂️', 'Master data'], ['settings', '⚙️', 'Settings'], ['log', '🐞', 'Error log']];
const SECONDARY = ['data', 'settings', 'log'];
const EMOJI = '🍜 ☕ 🍺 🛒 🥗 🍰 🚇 🚕 🛵 ✈️ 🏨 🚢 🎮 🎬 🎵 📚 🎟️ 💄 💅 💇 🧴 🏥 🦷 💊 🏋️ 🧖 🏠 🛋️ 🧹 💡 📱 🌐 🧾 🏦 💰 📈 🎁 ❤️ 👨‍👩‍👧 🧑‍🤝‍🧑 🤝 🛍️ 👕 👟 💻 🐶 🐱 🌴 ⛽ 🔧 📄 🎓 💍 🧳 🎉 ⭐'.split(' ');

/* ---------------- helpers ---------------- */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get: (k, d = null) => { try { const v = localStorage.getItem('personaldash.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem('personaldash.' + k, v); } catch (e) {} },
  del: k => { try { localStorage.removeItem('personaldash.' + k); } catch (e) {} }
};
const todayStr = () => Core.today();
const ago = ts => { const s = (Date.now() - ts) / 1000; return s < 45 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago'; };
const fmtNum = n => (isNaN(n) ? '' : Number(Number(n).toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 }));
function money(v, cur) {
  cur = cur || D.report;
  if (v == null || isNaN(v)) return '—';
  const a = Math.abs(v), neg = v < 0 ? '−' : '';
  if (cur === 'IDR') return neg + 'Rp ' + Math.round(a).toLocaleString('en-US');
  if (cur === 'SGD') return neg + 'S$' + a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const d = cur === 'KRW' || cur === 'JPY' ? 0 : 2;
  return neg + cur + ' ' + a.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function compact(v) {
  const a = Math.abs(v);
  if (D.report === 'IDR') return a >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(v / 1e3) + 'k' : String(Math.round(v));
  return a >= 1e4 ? (v / 1e3).toFixed(0) + 'k' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'k' : String(Math.round(v));
}
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------------- IndexedDB (local copy; survives offline / closing the app) ---------------- */
const idb = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open('personaldash', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  get(k) { return new Promise((res, rej) => { if (!this.db) return res(undefined); const q = this.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  set(k, v) { return new Promise((res, rej) => { if (!this.db) return res(); const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); },
  clear() { return new Promise((res, rej) => { if (!this.db) return res(); const t = this.db.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
};

/* ---------------- state ---------------- */
const S = {};   // per file: {tbl, dirty, rev, remoteId, baseMd5, baseText, blocked}
const D = {};   // derived data
const UI = { page: 'dashboard', ym: Core.ymOf(todayStr()), search: '', allMonths: false, open: new Set(), fxAll: false, logInfo: false, filter: null };
const SYNC = { state: 'local', last: null, running: false, queued: false, timer: null, msg: '', folderId: LS.get('folderId') };
const AUTH = { token: null, exp: 0, tc: null, pending: null };
const SESSION = [];     // in-memory activity (info/warn/error), newest first
const DEVICE = (() => { let d = LS.get('device'); if (!d) { d = (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Phone' : 'PC') + '-' + Math.random().toString(36).slice(2, 6); LS.set('device', d); } return d; })();
const clientId = () => (LS.get('clientId') || (window.PERSONALDASH_CONFIG && window.PERSONALDASH_CONFIG.clientId) || '').trim();

function defaultFilter() { return { basis: 'total', cat: { mode: 'exclude', sel: [] }, sub: { mode: 'exclude', sel: [] }, tag: { mode: 'exclude', sel: [] } }; }
try { UI.filter = Object.assign(defaultFilter(), JSON.parse(LS.get('filter') || '{}')); } catch (e) { UI.filter = defaultFilter(); }

/* ---------------- error log ---------------- */
const recentLog = new Map();
function log(level, area, message, detail) {
  const entry = { Timestamp: new Date().toISOString(), Device: DEVICE, Level: level, Area: area, Message: String(message), Detail: String(detail || '').slice(0, 600) };
  SESSION.unshift(entry); if (SESSION.length > 200) SESSION.pop();
  (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)('[' + area + ']', message, detail || '');
  if ((level === 'error' || level === 'warn') && S.error_log) {
    const key = level + area + message, now = Date.now();
    if (!(recentLog.has(key) && now - recentLog.get(key) < 60000)) {   // don't flood the file with repeats
      recentLog.set(key, now);
      const st = S.error_log, rows = st.tbl.rows;
      rows.push(entry); if (rows.length > 1000) rows.splice(0, rows.length - 1000);
      st.dirty = true; st.rev++; persistNow('error_log');   // goes to Drive on the next sync; never triggers one itself
    }
  }
  if (UI.page === 'log' && D.exp) renderPageSoon();
}
window.addEventListener('error', e => log('error', 'js', e.message || 'Script error', (e.filename || '') + ':' + e.lineno + ':' + e.colno + '\n' + ((e.error && e.error.stack) || '')));
window.addEventListener('unhandledrejection', e => { const r = e.reason; log('error', 'promise', (r && r.message) || String(r), (r && r.stack) || ''); });

/* ---------------- local store ---------------- */
const textOf = name => Core.toText(S[name].tbl.cols, S[name].tbl.rows);
async function persistNow(name) {
  const s = S[name]; if (!s) return;
  try { await idb.set('file:' + name, { text: textOf(name), dirty: s.dirty, remoteId: s.remoteId, baseMd5: s.baseMd5, baseText: s.baseText }); }
  catch (e) { console.error('persist failed', name, e); }
}
async function loadLocal(name) {
  const spec = FILES[name];
  let rec = null; try { rec = await idb.get('file:' + name); } catch (e) {}
  let tbl = null;
  if (rec) { try { tbl = Core.tableFromText(rec.text, spec.cols); } catch (e) { setTimeout(() => log('error', 'store', 'Local copy of ' + spec.file + ' was unreadable; reset to defaults', e.message), 0); rec = null; } }
  if (rec && tbl) S[name] = { tbl, dirty: !!rec.dirty, rev: 0, remoteId: rec.remoteId || null, baseMd5: rec.baseMd5 || null, baseText: rec.baseText || null };
  else { S[name] = { tbl: { cols: spec.cols.slice(), rows: Core.seedRows(name) }, dirty: false, rev: 0, remoteId: null, baseMd5: null, baseText: null }; await persistNow(name); }
}
function commit(name, opts) {
  const s = S[name]; s.dirty = true; s.rev++; persistNow(name);
  derive(); render();
  if (!opts || opts.sync !== false) scheduleSync();
}
function flushAll() { ORDER.forEach(n => { if (S[n] && S[n].dirty) persistNow(n); }); }
const getSet = (k, d) => { const r = S.settings.tbl.rows.find(r => r['Key'] === k); return r ? r['Value'] : (d === undefined ? '' : d); };
function setSet(k, v) {
  const rows = S.settings.tbl.rows, r = rows.find(r => r['Key'] === k);
  if (r) { if (r['Value'] === String(v)) return; r['Value'] = String(v); } else rows.push({ Key: k, Value: String(v) });
  commit('settings');
}
const sigOf = r => JSON.stringify(S.expenses.tbl.cols.map(c => r[c] || ''));

/* ---------------- derived data ---------------- */
const issueSeen = new Set();
function logOnce(level, area, msg, detail) { if (issueSeen.has(msg)) return; issueSeen.add(msg); log(level, area, msg, detail); }
function derive() {
  D.nowYM = Core.ymOf(todayStr());
  D.fx = Core.buildFx(S.fx_current.tbl.rows, S.fx_history.tbl.rows, D.nowYM);
  D.fx.bad.slice(0, 3).forEach(m => logOnce('warn', 'fx', 'Unreadable FX row: ' + m));
  // categories
  D.cats = []; D.byCat = new Map(); D.subMap = new Map();
  S.categories.tbl.rows.forEach(r => {
    const c = r['Category'], s = r['Subcategory']; if (!c || !s) return;
    let o = D.byCat.get(c); if (!o) { o = { name: c, icon: '', subs: [] }; D.byCat.set(c, o); D.cats.push(o); }
    if (!o.icon && r['Icon']) o.icon = r['Icon'];
    o.subs.push(s); D.subMap.set(s.toLowerCase(), { cat: c, sub: s });
  });
  D.cats.forEach(c => { if (!c.icon) c.icon = '🏷️'; });
  // masters
  D.currencies = S.currencies.tbl.rows.map(r => String(r['Currency']).trim().toUpperCase()).filter(Boolean);
  const dr = S.currencies.tbl.rows.find(r => /^y/i.test(r['Default'] || ''));
  D.defaultCur = dr ? dr['Currency'].trim().toUpperCase() : (D.currencies.includes('SGD') ? 'SGD' : D.currencies[0] || 'SGD');
  D.pays = S.payment_types.tbl.rows.map(r => r['Payment Type']).filter(Boolean);
  D.report = String(getSet('report_currency', 'SGD')).toUpperCase() === 'IDR' ? 'IDR' : 'SGD';
  const w = getSet('widgets', 'trip,summary,trend,categories').split(',').map(x => x.trim()).filter(x => WIDGETS[x]);
  D.widgets = w;
  // expenses
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 90); const cut = Core.today(cutoff);
  D.subUse = new Map(); D.curUse = new Map(); D.payUse = new Map(); D.tags = new Map(); const fresh = new Map();
  let unknownSub = 0, bad = 0, noRate = new Set();
  D.exp = S.expenses.tbl.rows.map((r, i) => {
    const e = Core.normExpense(r); e.idx = i;
    const m = D.subMap.get((e.sub || '').toLowerCase());
    if (m) { e.cat = m.cat; e.sub = m.sub; if (r['Category'] !== m.cat) r['Category'] = m.cat; if (r['Subcategory'] !== m.sub) r['Subcategory'] = m.sub; }
    else if (e.sub) { e.unknownSub = true; unknownSub++; }
    Core.convertExpense(e, D.fx, D.report);
    if (e.issue) bad++; if (e.missingRate) noRate.add(e.missingRate);
    const k = (e.sub || '').toLowerCase(); D.subUse.set(k, (D.subUse.get(k) || 0) + 1);
    if (e.date && e.date >= cut) fresh.set(e.sub, (fresh.get(e.sub) || 0) + 1);
    D.curUse.set(e.cur, (D.curUse.get(e.cur) || 0) + 1); D.payUse.set(e.pay.toLowerCase(), (D.payUse.get(e.pay.toLowerCase()) || 0) + 1);
    e.tags.forEach(t => { const lk = t.toLowerCase(); const o = D.tags.get(lk) || { name: t, n: 0, last: '' }; o.n++; if ((e.date || '') >= o.last) { o.last = e.date || ''; o.name = t; } D.tags.set(lk, o); });
    return e;
  });
  D.badRows = bad; D.freqSubs = [...fresh.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]).filter(s => D.subMap.has(s.toLowerCase()));
  D.noRate = [...noRate];
  if (bad) logOnce('warn', 'data', bad + ' expense row(s) have an invalid date/amount/currency and are excluded from reports', 'Fix them in Expenses (flagged ⚠) or in expenses.csv');
  if (unknownSub) logOnce('warn', 'data', unknownSub + ' expense row(s) use a subcategory that is not in Master data', 'Rename in Master data or fix the CSV. They still count under their stored category.');
  if (noRate.size) logOnce('warn', 'fx', 'No FX rate for: ' + [...noRate].join(', ') + ' - those expenses are not converted', 'Add the rate on the FX page');
  // trips
  D.trips = S.trips.tbl.rows.map((r, i) => ({ i, name: r['Name'], start: Core.parseDate(r['Start Date']), end: Core.parseDate(r['End Date']) || Core.parseDate(r['Start Date']), note: r['Note'], row: r })).filter(t => t.start).sort((a, b) => a.start.localeCompare(b.start));
}

/* ---------------- filtering / aggregation ---------------- */
function passes(e) {
  const F = UI.filter;
  const test = (dim, has) => { const d = F[dim]; if (!d.sel.length) return true; return d.mode === 'exclude' ? !has(d.sel) : has(d.sel); };
  if (!test('cat', sel => sel.includes(e.cat))) return false;
  if (!test('sub', sel => sel.includes(e.sub))) return false;
  if (!test('tag', sel => { const s = new Set(sel.map(x => x.toLowerCase())); return e.tags.some(t => s.has(t.toLowerCase())); })) return false;
  return true;
}
const valOf = e => UI.filter.basis === 'billed' ? e.bil : e.tot;
const activeFilterCount = () => ['cat', 'sub', 'tag'].reduce((n, d) => n + UI.filter[d].sel.length, 0) + (UI.filter.basis === 'billed' ? 1 : 0);
function aggByMonth(list) {
  const by = new Map();
  for (const e of list) {
    let m = by.get(e.ym); if (!m) { m = { sum: 0, n: 0, est: 0, miss: 0 }; by.set(e.ym, m); }
    m.n++; const v = valOf(e);
    if (v == null) m.miss++; else { m.sum += v; if (e.est) m.est++; }
  }
  return by;
}

/* ---------------- Google auth ---------------- */
function loadGIS() {
  return new Promise((res, rej) => {
    if (window.google && google.accounts && google.accounts.oauth2) return res();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => res(); s.onerror = () => { const e = new Error('Could not load Google sign-in script (offline?)'); e.offline = true; rej(e); };
    document.head.appendChild(s);
  });
}
function requestToken(prompt) {
  if (AUTH.pending) return AUTH.pending;
  AUTH.pending = new Promise(async (resolve, reject) => {
    try {
      await loadGIS();
      if (!AUTH.tc) AUTH.tc = google.accounts.oauth2.initTokenClient({ client_id: clientId(), scope: SCOPE, callback: () => {}, error_callback: () => {} });
      AUTH.tc.callback = r => {
        if (r.error) { const e = new Error(r.error_description || r.error); e.needAuth = true; return reject(e); }
        AUTH.token = r.access_token; AUTH.exp = Date.now() + (Number(r.expires_in || 3600) - 120) * 1000;
        LS.set('signedIn', '1'); resolve(AUTH.token);
      };
      AUTH.tc.error_callback = er => { const e = new Error('Google sign-in: ' + (er.message || er.type || 'failed')); e.needAuth = true; e.type = er.type; reject(e); };
      const hint = LS.get('email');
      AUTH.tc.requestAccessToken(Object.assign({ prompt }, hint ? { hint } : {}));
    } catch (e) { reject(e); }
  }).finally(() => { AUTH.pending = null; });
  return AUTH.pending;
}
async function getToken(interactive) {
  if (AUTH.token && Date.now() < AUTH.exp) return AUTH.token;
  return requestToken(interactive && !LS.get('signedIn') ? 'select_account' : '');
}
async function gfetch(url, opts, tries) {
  opts = opts || {}; tries = tries === undefined ? 2 : tries;
  const token = await getToken(false);
  let res;
  try { res = await fetch(url, Object.assign({}, opts, { headers: Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + token }) })); }
  catch (e) { const er = new Error('Network error: ' + e.message); er.offline = true; throw er; }
  if (res.status === 401 && tries > 0) { AUTH.token = null; return gfetch(url, opts, tries - 1); }
  if ((res.status === 429 || res.status >= 500) && tries > 0) { await new Promise(r => setTimeout(r, 1500)); return gfetch(url, opts, tries - 1); }
  if (!res.ok) {
    const t = await res.text().catch(() => ''); const er = new Error('Drive ' + res.status + ': ' + t.slice(0, 300)); er.status = res.status;
    if (res.status === 403 && /insufficient|scope/i.test(t)) { er.needAuth = true; er.message = 'Drive permission was not granted. Reconnect and tick the Drive access checkbox. (' + t.slice(0, 120) + ')'; }
    throw er;
  }
  return res;
}
async function findOrCreateFolder() {
  const q = encodeURIComponent("name='" + FOLDER_NAME + "' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const r = await (await gfetch(API + '/files?q=' + q + '&fields=files(id,name)&orderBy=createdTime&pageSize=10')).json();
  if (r.files && r.files.length) { if (r.files.length > 1) log('warn', 'sync', 'More than one "' + FOLDER_NAME + '" folder exists in Drive; using the oldest'); return r.files[0].id; }
  const c = await (await gfetch(API + '/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }) })).json();
  log('info', 'sync', 'Created Drive folder ' + FOLDER_NAME); return c.id;
}
async function listFolder() {
  const q = encodeURIComponent("'" + SYNC.folderId + "' in parents and trashed=false");
  const r = await (await gfetch(API + '/files?q=' + q + '&fields=files(id,name,md5Checksum)&orderBy=createdTime&pageSize=200')).json();
  const m = new Map(); (r.files || []).forEach(f => { if (m.has(f.name)) log('warn', 'sync', 'Duplicate file in Drive folder: ' + f.name + ' (using the oldest)'); else m.set(f.name, { id: f.id, md5: f.md5Checksum }); });
  return m;
}
const driveDownload = async id => (await gfetch(API + '/files/' + id + '?alt=media')).text();
async function driveCreate(name, text) {
  const b = 'ledgerb' + Math.random().toString(36).slice(2);
  const body = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name, parents: [SYNC.folderId], mimeType: 'text/csv' }) + '\r\n--' + b + '\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n' + text + '\r\n--' + b + '--';
  return (await gfetch(UPLOAD + '/files?uploadType=multipart&fields=id,md5Checksum', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body })).json();
}
async function driveUpdate(id, text) {
  return (await gfetch(UPLOAD + '/files/' + id + '?uploadType=media&fields=id,md5Checksum', { method: 'PATCH', headers: { 'Content-Type': 'text/csv; charset=UTF-8' }, body: text })).json();
}

/* ---------------- sync engine ---------------- */
const pendingCount = () => ORDER.filter(n => n !== 'error_log' && S[n] && S[n].dirty).length;
function setSync(state, msg) { SYNC.state = state; SYNC.msg = msg || ''; if (D.exp) renderTop(); }
function scheduleSync(ms) { if (!clientId() || !LS.get('signedIn')) { setSync(clientId() ? 'auth' : 'local'); return; } clearTimeout(SYNC.timer); SYNC.timer = setTimeout(() => syncAll(), ms || 1500); if (SYNC.state === 'synced') setSync('pending'); }
function finishUpload(name, snap, resp) {
  const s = S[name]; s.remoteId = resp.id; s.baseMd5 = resp.md5Checksum || null; s.baseText = snap.text;
  if (s.rev === snap.rev) s.dirty = false; return persistNow(name);
}
async function syncFile(name, listing) {
  const spec = FILES[name], s = S[name], R = listing.get(spec.file); s.blocked = false;
  const snapshot = () => ({ text: textOf(name), rev: s.rev });
  if (!R) {
    if (s.remoteId) log('warn', 'sync', spec.file + ' was missing in Drive (deleted?) - re-created from this device');
    const snap = snapshot(); const r = await driveCreate(spec.file, snap.text); await finishUpload(name, snap, r); return;
  }
  if (s.remoteId === R.id && s.baseMd5 === R.md5) {
    if (s.dirty) { const snap = snapshot(); const r = await driveUpdate(R.id, snap.text); await finishUpload(name, snap, r); }
    return;
  }
  // Drive copy changed (or first connect)
  const remoteText = await driveDownload(R.id);
  let remoteTbl;
  try { remoteTbl = Core.tableFromText(remoteText, spec.cols); }
  catch (e) { s.blocked = true; log('error', 'sync', spec.file + ' on Drive cannot be read: ' + e.message + '. Left untouched on both sides.', 'Fix the header row in Drive, or delete the file in Drive so it is re-created from this device.'); return; }
  if (remoteTbl.missingCols && remoteTbl.missingCols.length) logOnce('warn', 'data', spec.file + ' is missing column(s): ' + remoteTbl.missingCols.join(', ') + ' (treated as blank)');
  if (!s.dirty) {
    s.tbl = { cols: remoteTbl.cols, rows: remoteTbl.rows }; s.remoteId = R.id; s.baseMd5 = R.md5; s.baseText = remoteText;
    await persistNow(name); derive(); renderSafe(); return;
  }
  let baseTbl = { cols: spec.cols, rows: [] };
  if (s.baseText) { try { baseTbl = Core.tableFromText(s.baseText, spec.cols); } catch (e) {} }
  const m = Core.merge3(baseTbl, s.tbl, remoteTbl, spec.key);
  if (name === 'error_log' && m.rows.length > 1000) m.rows.splice(0, m.rows.length - 1000);
  s.tbl = { cols: m.cols, rows: m.rows }; s.rev++;
  if (name !== 'error_log') log('info', 'sync', 'Merged ' + spec.file + ' with changes made elsewhere (+' + m.stats.addedLocal + ' local, -' + m.stats.removedLocal + ' local)');
  const snap = snapshot(); const r = await driveUpdate(R.id, snap.text);
  s.remoteId = R.id; await finishUpload(name, snap, r); derive(); renderSafe();
}
async function syncAll(opts) {
  opts = opts || {};
  if (SYNC.running) { SYNC.queued = true; return; }
  if (!clientId()) { setSync('local'); return; }
  if (!navigator.onLine) { setSync('offline'); return; }
  if (SYNC.state === 'auth' && !opts.interactive && !opts.force) return;
  SYNC.running = true; setSync('syncing');
  try {
    if (opts.interactive) await getToken(true); else await getToken(false);
    if (!SYNC.folderId) { SYNC.folderId = await findOrCreateFolder(); LS.set('folderId', SYNC.folderId); }
    let listing;
    try { listing = await listFolder(); }
    catch (e) { if (e.status === 404) { LS.del('folderId'); SYNC.folderId = await findOrCreateFolder(); LS.set('folderId', SYNC.folderId); listing = await listFolder(); } else throw e; }
    for (const name of ORDER) await syncFile(name, listing);
    SYNC.last = Date.now(); LS.set('lastSync', String(SYNC.last));
    setSync(pendingCount() ? 'pending' : 'synced');
  } catch (e) {
    if (e.offline || !navigator.onLine) { setSync('offline'); logOnce('warn', 'sync', 'Sync postponed: offline. Changes are kept on this device and will upload automatically.', e.message); issueSeen.delete('Sync postponed: offline. Changes are kept on this device and will upload automatically.'); }
    else if (e.needAuth) { setSync('auth', e.message); log('warn', 'auth', 'Google sign-in needed again: ' + e.message); }
    else { setSync('error', e.message); log('error', 'sync', 'Sync failed: ' + e.message, e.stack); }
  } finally {
    SYNC.running = false;
    if (SYNC.queued) { SYNC.queued = false; scheduleSync(300); }
  }
}
async function connectDrive() {
  if (!clientId()) { toast('Paste your Google Client ID first'); return; }
  AUTH.tc = null; AUTH.token = null;
  await syncAll({ interactive: true });
  if (AUTH.token) { try { const r = await (await gfetch(API + '/about?fields=user(emailAddress)')).json(); if (r.user && r.user.emailAddress) LS.set('email', r.user.emailAddress); } catch (e) {} }
  render();
}
function disconnectDrive() {
  try { if (AUTH.token && window.google) google.accounts.oauth2.revoke(AUTH.token, () => {}); } catch (e) {}
  AUTH.token = null; LS.del('signedIn'); LS.del('email'); LS.del('folderId'); SYNC.folderId = null;
  ORDER.forEach(n => { S[n].remoteId = null; S[n].baseMd5 = null; S[n].baseText = null; persistNow(n); });
  setSync('local'); render(); toast('Disconnected. Data stays on this device.');
}

/* ---------------- toast / sheets ---------------- */
let toastT;
function toast(msg, actLabel, act) {
  const t = $('#toast'); t.innerHTML = '<span>' + esc(msg) + '</span>' + (actLabel ? '<button data-a="toastAct">' + esc(actLabel) + '</button>' : '');
  t.style.display = 'flex'; ACTIONS.toastAct = () => { t.style.display = 'none'; act && act(); };
  clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, actLabel ? 6000 : 2500);
}
function openSheet(html, sticky) {
  $('#sheetRoot').innerHTML = '<div class="ov"' + (sticky ? '' : ' data-a="ovClick"') + '><div class="sheet" role="dialog" aria-modal="true">' + html + '</div></div>';
  document.body.classList.add('sheet-open');
}
function closeSheet() { $('#sheetRoot').innerHTML = ''; document.body.classList.remove('sheet-open'); }
const sheetOpen = () => document.body.classList.contains('sheet-open');

/* ---------------- rendering ---------------- */
let rafId = 0;
function render() { renderTop(); renderNav(); renderPage(); }
function renderPageSoon() { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(renderPage); }
function renderSafe() { renderTop(); const a = document.activeElement; if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && $('#page').contains(a)) return; if (sheetOpen()) return; renderPage(); }
function statusLabel() {
  const n = pendingCount();
  switch (SYNC.state) {
    case 'local': return '☁ Not connected';
    case 'syncing': return '⟳ Syncing…';
    case 'synced': return '✓ Synced ' + (SYNC.last ? ago(SYNC.last) : '');
    case 'pending': return '⏳ ' + (n || 'Some') + ' pending';
    case 'offline': return '⚡ Offline' + (n ? ' · ' + n + ' pending' : '');
    case 'auth': return '🔑 Reconnect';
    default: return '⚠ Sync error';
  }
}
function renderTop() {
  $('#top').innerHTML = '<div class="brand"><span class="lg">📒 </span><b>PersonalDash</b></div>' +
    '<div class="seg" role="group" aria-label="Reporting currency">' + ['SGD', 'IDR'].map(c => '<button class="' + (c === D.report ? 'on' : '') + '" data-a="setReport" data-v="' + c + '">' + c + '</button>').join('') + '</div>' +
    '<button class="chip sync ' + SYNC.state + '" data-a="syncChip" title="' + esc(SYNC.msg) + '">' + statusLabel() + '</button>';
}
const logUnseen = () => S.error_log ? S.error_log.tbl.rows.filter(r => r['Level'] === 'error' && r['Timestamp'] > (LS.get('logSeen') || '')).length : 0;
function renderNav() {
  const dot = logUnseen() > 0;
  const sec = SECONDARY.includes(UI.page) || UI.page === 'more';
  $('#nav').innerHTML = NAV.map(([id, ic, lb]) => '<a href="#/' + id + '" class="' + (UI.page === id ? 'on ' : '') + (SECONDARY.includes(id) ? 'sec' : '') + '"><span>' + ic + '</span><em>' + lb + '</em>' + (id === 'log' && dot ? '<i class="dot"></i>' : '') + '</a>').join('') +
    '<a href="#/more" class="more ' + (sec ? 'on' : '') + '"><span>☰</span><em>More</em>' + (dot ? '<i class="dot"></i>' : '') + '</a>';
}
function renderPage() {
  const fn = PAGES[UI.page] || PAGES.dashboard;
  const y = window.scrollY;
  try { $('#page').innerHTML = fn(); } catch (e) { $('#page').innerHTML = '<div class="card"><b class="bad">This page failed to render.</b><br><small>' + esc(e.message) + '</small></div>'; log('error', 'render', 'Page "' + UI.page + '" failed: ' + e.message, e.stack); }
  if (UI.page === 'log') LS.set('logSeen', new Date().toISOString());
  window.scrollTo(0, y);
}
const monthNav = () => '<div class="mnav"><button data-a="monthPrev" aria-label="Previous month">‹</button><button class="mlabel" data-a="monthNow">' + Core.monthLabel(UI.ym) + '</button><button data-a="monthNext" aria-label="Next month">›</button></div>';
const card = (title, body, cls) => '<section class="card ' + (cls || '') + '">' + (title ? '<h3>' + title + '</h3>' : '') + body + '</section>';
const catIcon = name => (D.byCat.get(name) || { icon: '🏷️' }).icon;

/* ---- dashboard ---- */
const W = {
  trip() {
    const today = todayStr();
    const t = D.trips.find(t => t.end >= today);
    if (!t) return card('Next trip', '<div class="empty">No upcoming trip.<br><a href="#/trips">Add one</a> to start a countdown.</div>');
    const until = Core.dayDiff(today, t.start), len = Core.dayDiff(t.start, t.end) + 1;
    let big, sub;
    if (until > 0) { big = until + (until === 1 ? ' day' : ' days'); sub = 'until <b>' + esc(t.name) + '</b>'; }
    else { const k = Core.dayDiff(t.start, today) + 1; big = 'Day ' + k + ' of ' + len; sub = '<b>' + esc(t.name) + '</b> is on now'; }
    return card('Next trip', '<div class="big">' + big + '</div><div>' + sub + '</div><small>' + t.start + (t.end !== t.start ? ' → ' + t.end : '') + (t.note ? ' · ' + esc(t.note) : '') + '</small>');
  },
  summary(c) {
    const cur = c.by.get(UI.ym) || { sum: 0, n: 0, est: 0, miss: 0 }, pm = Core.addMonths(UI.ym, -1), prev = c.by.get(pm);
    const isNow = UI.ym === D.nowYM, days = isNow ? Number(todayStr().slice(8)) : Core.daysInMonth(UI.ym);
    let delta = '';
    if (prev && prev.sum > 0) { const d = cur.sum - prev.sum; delta = '<div><span class="' + (d > 0 ? 'bad' : 'ok') + '">' + (d > 0 ? '▲' : '▼') + ' ' + Math.abs(d / prev.sum * 100).toFixed(0) + '%</span> vs ' + Core.monthLabel(pm) + (isNow ? ' in full' : '') + ' (' + money(prev.sum) + ')</div>'; }
    let warn = '';
    if (cur.est) warn += '<div class="warn">≈ ' + cur.est + ' entr' + (cur.est > 1 ? 'ies use' : 'y uses') + ' an estimated FX rate · <a href="#/fx">fix</a></div>';
    if (cur.miss) warn += '<div class="bad">' + cur.miss + ' not converted (missing FX rate) · <a href="#/fx">fix</a></div>';
    if (D.badRows) warn += '<div class="bad">' + D.badRows + ' row(s) with invalid data are excluded · <a href="#/expenses">review</a></div>';
    return card('Spent in ' + Core.monthLabel(UI.ym) + (UI.filter.basis === 'billed' ? ' (billed)' : ''),
      '<div class="big">' + money(cur.sum) + '</div>' + delta + '<small>' + cur.n + ' entr' + (cur.n === 1 ? 'y' : 'ies') + ' · avg ' + money(cur.sum / days) + '/day' + (activeFilterCount() ? ' · filters on' : '') + '</small>' + warn);
  },
  trend(c) {
    const months = []; for (let i = 11; i >= 0; i--) months.push(Core.addMonths(UI.ym, -i));
    const vals = months.map(m => Math.max(0, (c.by.get(m) || { sum: 0 }).sum)), max = Math.max.apply(null, vals.concat([1]));
    const Wd = 360, H = 156, pl = 4, pb = 18, pt = 18, bw = (Wd - pl * 2) / 12, ph = H - pb - pt;
    const nz = vals.filter(v => v > 0), avg = nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0;
    let g = '';
    months.forEach((m, i) => {
      const x = pl + i * bw, h = ph * vals[i] / max, y = H - pb - h, sel = m === UI.ym;
      g += '<g data-a="setMonth" data-ym="' + m + '"><rect x="' + x + '" y="0" width="' + bw + '" height="' + H + '" fill="transparent"/><rect class="bar' + (sel ? ' sel' : '') + '" x="' + (x + bw * .15) + '" y="' + y + '" width="' + (bw * .7) + '" height="' + Math.max(h, vals[i] > 0 ? 1.5 : 0) + '" rx="3"><title>' + Core.monthLabel(m) + ': ' + money(vals[i]) + '</title></rect>' +
        '<text class="cl" x="' + (x + bw / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + Core.MON[Number(m.slice(5)) - 1] + '</text>' + (sel ? '<text class="cv" x="' + (x + bw / 2) + '" y="' + Math.max(y - 4, 10) + '" text-anchor="middle">' + compact(vals[i]) + '</text>' : '') + '</g>';
    });
    const ay = H - pb - ph * avg / max;
    return card('Monthly trend (12 months)', '<svg class="chart" viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="Monthly spending">' + (avg ? '<line class="avgl" x1="0" x2="' + Wd + '" y1="' + ay + '" y2="' + ay + '"/>' : '') + g + '</svg><small>Dashed line = average of months with spending (' + money(avg) + '). Tap a bar to select that month.</small>');
  },
  categories(c) {
    const items = c.list.filter(e => e.ym === UI.ym), cats = new Map(); let total = 0;
    items.forEach(e => { const v = valOf(e); if (v == null) return; total += v; let o = cats.get(e.cat); if (!o) { o = { sum: 0, subs: new Map() }; cats.set(e.cat, o); } o.sum += v; o.subs.set(e.sub, (o.subs.get(e.sub) || 0) + v); });
    if (!cats.size) return card('Where it went · ' + Core.monthLabel(UI.ym), '<div class="empty">Nothing recorded for this month.</div>');
    const sorted = [...cats.entries()].sort((a, b) => b[1].sum - a[1].sum), top = sorted[0][1].sum || 1;
    return card('Where it went · ' + Core.monthLabel(UI.ym), '<div class="bars">' + sorted.map(([name, o]) =>
      '<details class="brow" data-cat="' + esc(name) + '"' + (UI.open.has(name) ? ' open' : '') + '><summary><div class="bline"><span>' + esc(catIcon(name)) + ' ' + esc(name) + '</span><span><b>' + money(o.sum) + '</b> <small>' + (total ? Math.round(o.sum / total * 100) : 0) + '%</small></span></div><div class="btrack"><i style="width:' + Math.max(2, o.sum / top * 100) + '%"></i></div></summary>' +
      [...o.subs.entries()].sort((a, b) => b[1] - a[1]).map(([s, v]) => '<div class="sub"><span>' + esc(s) + '</span><span>' + money(v) + '</span></div>').join('') + '</details>').join('') + '</div>');
  }
};
function dashboardPage() {
  let h = '';
  if (!clientId()) h += card('', '☁️ <b>Not connected to Google Drive</b> - data is saved on this device only. <a href="#/settings">Connect in Settings</a>.', 'note');
  const n = activeFilterCount();
  h += '<div class="toolbar">' + monthNav() + '<button class="chip' + (n ? ' on' : '') + '" data-a="openFilter">⚙︎ Filters' + (n ? ' <span class="badge">' + n + '</span>' : '') + '</button></div>';
  if (!D.exp.length) h += card('', '<div class="empty">No expenses yet.<br>Tap <b>+</b> to add your first one.</div>');
  const list = D.exp.filter(e => !e.issue && passes(e));
  const ctx = { list, by: aggByMonth(list) };
  h += '<div class="grid2">' + D.widgets.map(w => '<div class="' + (w === 'trend' || w === 'categories' ? 'full' : '') + '">' + W[w](ctx) + '</div>').join('') + '</div>';
  return h;
}

/* ---- expenses ---- */
function expenseRow(e) {
  const showOrig = e.cur !== D.report && !isNaN(e.amt);
  return '<button class="row" data-a="editExp" data-i="' + e.idx + '"><span class="ico">' + esc(catIcon(e.cat)) + '</span><span class="mid"><b>' + (e.issue ? '⚠ ' : '') + esc(e.sub || '(no subcategory)') + (e.unknownSub ? ' ⚠' : '') + '</b><small>' + esc(e.cat) + (e.channel ? ' · ' + esc(e.channel) : '') + (e.pay ? ' · ' + esc(e.pay) : '') + '</small>' +
    (e.note ? '<small class="note">' + esc(e.note) + '</small>' : '') + (e.tags.length ? '<span>' + e.tags.map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</span>' : '') +
    (e.issue ? '<small class="bad">' + esc(e.issue) + ': "' + esc(e.row['Date'] + ' / ' + e.row['Amount']) + '"</small>' : '') + '</span>' +
    '<span class="amt"><b>' + (e.tot == null ? '—' : (e.est ? '≈ ' : '') + money(e.tot)) + '</b>' + (showOrig ? '<small>' + fmtNum(e.amt) + ' ' + esc(e.cur) + '</small>' : '') + (e.bill != null ? '<small>billed ' + fmtNum(e.bill) + ' ' + esc(e.billCur || D.report) + '</small>' : '') + '</span></button>';
}
function expensesPage() {
  const q = UI.search.trim().toLowerCase();
  const hay = e => [e.sub, e.cat, e.note, e.channel, e.pay, e.cur, e.tags.join(' '), String(e.row['Amount']), e.row['Date']].join(' ').toLowerCase();
  let list = D.exp.filter(e => !e.issue && (q && UI.allMonths ? true : e.ym === UI.ym) && (!q || hay(e).includes(q)));
  const bad = D.exp.filter(e => e.issue);
  list.sort((a, b) => b.date.localeCompare(a.date) || b.idx - a.idx);
  const capped = list.length > 250; if (capped) list = list.slice(0, 250);
  let tot = 0; list.forEach(e => { if (e.tot != null) tot += e.tot; });
  const byDay = new Map(); list.forEach(e => { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); });
  let h = '<div class="toolbar">' + (q && UI.allMonths ? '<b>All months</b>' : monthNav()) + '<span class="mut">' + list.length + ' · ' + money(tot) + '</span></div>' +
    '<div class="two3" style="margin-bottom:10px"><input type="search" id="q" placeholder="Search note, tag, subcategory…" value="' + esc(UI.search) + '" data-input="search"><label class="tick" style="padding:0"><input type="checkbox" data-change="allMonths"' + (UI.allMonths ? ' checked' : '') + '> all months</label></div>';
  if (bad.length) h += card('⚠ Needs fixing (' + bad.length + ')', bad.map(expenseRow).join(''), 'note');
  h += '<div id="results" class="card">' + (list.length ? [...byDay.entries()].map(([d, es]) => { let s = 0; es.forEach(e => { if (e.tot != null) s += e.tot; }); const dt = new Date(d + 'T00:00:00'); return '<div class="dayh"><span>' + dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '</span><span>' + money(s) + '</span></div>' + es.map(expenseRow).join(''); }).join('') + (capped ? '<div class="empty">Showing the 250 newest matches. Narrow your search.</div>' : '') : '<div class="empty">No entries' + (q ? ' match.' : ' this month.') + '</div>') + '</div>';
  return h;
}

/* ---- trips ---- */
function tripsPage() {
  const today = todayStr(), up = D.trips.filter(t => t.end >= today), past = D.trips.filter(t => t.end < today).reverse();
  const row = t => { const d = Core.dayDiff(today, t.start); return '<button class="row" data-a="editTrip" data-i="' + t.i + '"><span class="ico">✈️</span><span class="mid"><b>' + esc(t.name) + '</b><small>' + t.start + (t.end !== t.start ? ' → ' + t.end : '') + '</small>' + (t.note ? '<small class="note">' + esc(t.note) + '</small>' : '') + '</span><span class="amt"><b>' + (t.end < today ? 'done' : d > 0 ? 'in ' + d + 'd' : 'now') + '</b></span></button>'; };
  return '<div class="toolbar"><h2 style="margin:0">Trips</h2><button class="btn pri" data-a="addTrip">+ Trip</button></div>' +
    card('Upcoming', up.length ? up.map(row).join('') : '<div class="empty">Nothing planned.</div>') + (past.length ? card('Past', past.map(row).join('')) : '') +
    '<small>Phase 3 will turn this into a calendar with per-trip budgets and expense totals.</small>';
}
function openTrip(i) {
  const t = i == null ? null : D.trips.find(x => x.i === i);
  openSheet('<div class="sheet-h"><b>' + (t ? 'Edit' : 'New') + ' trip</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Name</label><input type="text" id="t_name" value="' + esc(t ? t.name : '') + '" placeholder="e.g. Tokyo">' +
    '<div class="two"><div><label class="f">Start</label><input type="date" id="t_start" value="' + (t ? t.start : todayStr()) + '"></div><div><label class="f">End</label><input type="date" id="t_end" value="' + (t ? t.end : todayStr()) + '"></div></div>' +
    '<label class="f">Note</label><input type="text" id="t_note" value="' + esc(t ? t.note : '') + '"><div class="err" id="t_err"></div>' +
    '<div class="btnrow">' + (t ? '<button class="btn dan" data-a="delTrip" data-i="' + t.i + '">Delete</button>' : '') + '<span class="grow"></span><button class="btn pri" data-a="saveTrip" data-i="' + (t ? t.i : '') + '">Save</button></div>', true);
}

/* ---- FX ---- */
function fxMissing() {
  const seen = new Map();
  for (const e of D.exp) {
    if (e.issue || e.cur === D.report || e.ym >= D.nowYM) continue;
    [e.cur, D.report].forEach(c => { if (c === 'IDR') return; const h = D.fx.hist[c]; if (h && h[e.ym]) return; const k = e.ym + '|' + c; seen.set(k, (seen.get(k) || 0) + (c === e.cur ? 1 : 0)); });
  }
  return [...seen.entries()].map(([k, n]) => { const [ym, cur] = k.split('|'); return { ym, cur, n }; }).sort((a, b) => b.ym.localeCompare(a.ym) || a.cur.localeCompare(b.cur));
}
function fxPage() {
  const curs = D.currencies.filter(c => c !== 'IDR');
  const prevYM = Core.addMonths(D.nowYM, -1), missing = fxMissing();
  const hist = S.fx_history.tbl.rows.map((r, i) => ({ r, i, d: Core.parseDate(r['Date']) || r['Date'] })).sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const shown = UI.fxAll ? hist : hist.slice(0, 40);
  const edited = getSet('fx_updated', '');
  let h = '<h2>FX rates</h2>' + card('How it works', '<small>Each rate is <b>IDR per 1 unit</b> of that currency. Any pair is derived (THB→SGD = THB rate ÷ SGD rate), so you only maintain one number per currency. <b>Current month</b> uses the table below; <b>past months</b> use the month-end rate you logged for that month. If a month has no logged rate, the nearest logged month is used and the entry is flagged ≈.</small>');
  h += card('Current rates' + (edited ? ' · edited ' + esc(edited) : ''), '<table><tr><th>Currency</th><th>IDR per 1</th><th>in SGD</th></tr><tr><td>IDR</td><td>1</td><td>' + (D.fx.cur.SGD ? (1 / D.fx.cur.SGD).toFixed(6) : '—') + '</td></tr>' +
    curs.map(c => { const r = D.fx.cur[c]; return '<tr><td><b>' + esc(c) + '</b></td><td><input type="text" inputmode="decimal" data-change="fxCur" data-cur="' + esc(c) + '" value="' + (r ? r : '') + '" placeholder="missing!"></td><td>' + (r && D.fx.cur.SGD ? (r / D.fx.cur.SGD).toPrecision(4) : '—') + '</td></tr>'; }).join('') + '</table><small>Add a new currency under Master data first.</small>');
  h += card('Log month-end rates', '<div class="two"><div><label class="f">Month</label><input type="month" id="snapYM" value="' + prevYM + '"></div><div style="display:flex;align-items:flex-end"><button class="btn pri" style="width:100%" data-a="snapshotFx">Save current rates as that month-end</button></div></div><small>Do this at the start of each month. It copies the table above into the history for the last day of that month.</small>');
  if (missing.length) h += card('Months missing a rate (' + missing.length + ')', '<small>These use an estimated rate. Type the real month-end rate to fix it.</small><table>' + missing.slice(0, 30).map(m => '<tr><td>' + Core.monthLabel(m.ym) + '</td><td><b>' + esc(m.cur) + '</b>' + (m.n ? ' <small>' + m.n + ' entries</small>' : '') + '</td><td><input type="text" inputmode="decimal" data-change="fxMissing" data-ym="' + m.ym + '" data-cur="' + esc(m.cur) + '" placeholder="IDR per 1"></td></tr>').join('') + '</table>' + (missing.length > 30 ? '<small>…and ' + (missing.length - 30) + ' more.</small>' : ''), 'note');
  h += card('History (' + hist.length + ')', '<table><tr><th>Date</th><th>Currency</th><th>IDR per 1</th><th></th></tr>' + shown.map(x => '<tr><td>' + esc(x.d) + '</td><td>' + esc(x.r['Currency']) + '</td><td><input type="text" inputmode="decimal" data-change="fxHist" data-i="' + x.i + '" value="' + esc(x.r['Rate to IDR']) + '"></td><td><button data-a="delFxHist" data-i="' + x.i + '" aria-label="Delete">✕</button></td></tr>').join('') + '</table>' +
    (hist.length > 40 ? '<button class="btn" style="margin-top:8px" data-a="fxAll">' + (UI.fxAll ? 'Show fewer' : 'Show all') + '</button>' : '') +
    '<label class="f">Add a row manually</label><div class="two3"><input type="date" id="h_date" value="' + Core.eom(prevYM) + '"><select id="h_cur">' + curs.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></div><div class="two3" style="margin-top:8px"><input type="text" inputmode="decimal" id="h_rate" placeholder="IDR per 1"><button class="btn" data-a="addFxHist">Add</button></div>');
  return h;
}
function upsertHist(date, cur, rate) {
  const ym = Core.ymOf(date), rows = S.fx_history.tbl.rows;
  for (let i = rows.length - 1; i >= 0; i--) { const d = Core.parseDate(rows[i]['Date']); if (d && d.slice(0, 7) === ym && rows[i]['Currency'].toUpperCase() === cur) rows.splice(i, 1); }
  rows.push({ Date: date, Currency: cur, 'Rate to IDR': String(rate) });
}

/* ---- master data ---- */
function dataPage() {
  let h = '<h2>Master data</h2>';
  h += card('Categories & subcategories', D.cats.map(c => '<div class="cat-h"><button class="ico" data-a="pickIcon" data-cat="' + esc(c.name) + '" aria-label="Change icon">' + esc(c.icon) + '</button><b>' + esc(c.name) + '</b><small>' + c.subs.length + '</small><button data-a="renameCat" data-cat="' + esc(c.name) + '" aria-label="Rename">✎</button><button data-a="addSub" data-cat="' + esc(c.name) + '" aria-label="Add subcategory">＋</button><button data-a="delCat" data-cat="' + esc(c.name) + '" aria-label="Delete category">🗑</button></div><div class="chips">' +
    c.subs.map(s => '<button class="chip" data-a="editSub" data-sub="' + esc(s) + '">' + esc(s) + (D.subUse.get(s.toLowerCase()) ? ' <small>' + D.subUse.get(s.toLowerCase()) + '</small>' : '') + '</button>').join('') + '</div>').join('') + '<div class="btnrow"><button class="btn" data-a="addCat">+ Category</button></div>');
  h += card('Currencies', '<small>Tap ★ to set the default for new expenses.</small>' + D.currencies.map(c => '<div class="row"><button data-a="defCur" data-cur="' + esc(c) + '" aria-label="Set default" style="font-size:20px">' + (c === D.defaultCur ? '★' : '☆') + '</button><span class="mid"><b>' + esc(c) + '</b><small>' + (c === 'IDR' || D.fx.cur[c] ? 'rate set' : '<span class="bad">no FX rate yet</span>') + ' · ' + (D.curUse.get(c) || 0) + ' expenses</small></span><button data-a="delCur" data-cur="' + esc(c) + '" aria-label="Delete">🗑</button></div>').join('') + '<div class="two3" style="margin-top:10px"><input type="text" id="newCur" maxlength="3" placeholder="e.g. JPY" style="text-transform:uppercase"><button class="btn" data-a="addCur">Add currency</button></div>');
  h += card('Payment types', D.pays.map(p => '<div class="row"><span class="mid"><b>' + esc(p) + '</b><small>' + (D.payUse.get(p.toLowerCase()) || 0) + ' expenses</small></span><button data-a="renamePay" data-p="' + esc(p) + '" aria-label="Rename">✎</button><button data-a="delPay" data-p="' + esc(p) + '" aria-label="Delete">🗑</button></div>').join('') + '<div class="two3" style="margin-top:10px"><input type="text" id="newPay" placeholder="e.g. GoPay"><button class="btn" data-a="addPay">Add</button></div>');
  return h;
}
function replaceInExpenses(col, from, to) {
  let n = 0; S.expenses.tbl.rows.forEach(r => { if ((r[col] || '').toLowerCase() === from.toLowerCase() && r[col] !== to) { r[col] = to; n++; } }); return n;
}

/* ---- settings ---- */
function settingsPage() {
  const connected = clientId() && LS.get('signedIn');
  const all = D.widgets.concat(Object.keys(WIDGETS).filter(k => !D.widgets.includes(k)));
  let h = '<h2>Settings</h2>';
  h += card('Google Drive', '<div>' + (connected ? '✅ Connected' + (LS.get('email') ? ' as <b>' + esc(LS.get('email')) + '</b>' : '') : '☁ Not connected') + '</div><small>Folder: <b>' + FOLDER_NAME + '</b> in My Drive · ' + (SYNC.last ? 'last sync ' + ago(SYNC.last) : 'not synced yet') + (SYNC.msg ? ' · <span class="bad">' + esc(SYNC.msg) + '</span>' : '') + '</small>' +
    '<label class="f">OAuth Client ID</label><input type="text" id="cid" value="' + esc(LS.get('clientId') || '') + '" placeholder="' + (window.PERSONALDASH_CONFIG && window.PERSONALDASH_CONFIG.clientId ? 'using config.js value' : 'xxxx.apps.googleusercontent.com') + '"><small>Easier: put it in config.js once so every device has it.</small>' +
    '<div class="btnrow"><button class="btn pri" data-a="connect">' + (connected ? 'Reconnect' : 'Connect to Drive') + '</button><button class="btn" data-a="syncNow">Sync now</button>' + (connected ? '<button class="btn dan" data-a="disconnect">Disconnect</button>' : '') + '</div>');
  h += card('Dashboard widgets', all.map((k, i) => '<div class="tick"><input type="checkbox" data-change="widget" data-k="' + k + '"' + (D.widgets.includes(k) ? ' checked' : '') + '><span style="flex:1">' + WIDGETS[k] + '</span>' + (D.widgets.includes(k) ? '<button data-a="widgetUp" data-k="' + k + '" aria-label="Move up">↑</button><button data-a="widgetDown" data-k="' + k + '" aria-label="Move down">↓</button>' : '') + '</div>').join(''));
  h += card('This device', '<small>Device name in the error log: <b>' + esc(DEVICE) + '</b></small><div class="btnrow">' +
    '<button class="btn" data-a="dl" data-n="expenses">⬇ expenses.csv</button><button class="btn" data-a="dl" data-n="fx_history">⬇ fx_history.csv</button><button class="btn" data-a="resetLocal">Reset local cache</button></div><small>Reset clears this device\'s copy and reloads from Drive. Anything not yet synced is lost, so check the status chip first.</small>');
  return h;
}

/* ---- log ---- */
function logPage() {
  const persisted = S.error_log.tbl.rows.slice().reverse();
  const rows = UI.logInfo ? SESSION.slice() : persisted;
  return '<div class="toolbar"><h2 style="margin:0">Error log</h2><label class="tick" style="padding:0"><input type="checkbox" data-change="logInfo"' + (UI.logInfo ? ' checked' : '') + '> this session (incl. info)</label></div>' +
    '<div class="btnrow" style="margin:0 0 10px"><button class="btn" data-a="copyLog">Copy</button><button class="btn" data-a="dl" data-n="error_log">⬇ CSV</button><button class="btn dan" data-a="clearLog">Clear</button></div>' +
    '<small>Warnings and errors are saved on this device and uploaded to <b>error_log.csv</b> in Drive with the next sync, so you can read them from any device.</small>' +
    '<div class="card" style="margin-top:10px">' + (rows.length ? rows.slice(0, 300).map(r => '<div class="logrow"><span class="lvl ' + esc(r['Level']) + '">' + esc(r['Level']) + '</span><b>' + esc(r['Area']) + '</b> · ' + esc(r['Message']) + '<br><small>' + esc((r['Timestamp'] || '').replace('T', ' ').slice(0, 19)) + ' UTC · ' + esc(r['Device']) + '</small>' + (r['Detail'] ? '<br><code>' + esc(r['Detail']) + '</code>' : '') + '</div>').join('') : '<div class="empty">No entries. 🎉</div>') + '</div>';
}
function morePage() {
  return '<h2>More</h2>' + card('', [['data', '🗂️', 'Master data', 'Categories, currencies, payment types'], ['settings', '⚙️', 'Settings', 'Drive connection, dashboard widgets'], ['log', '🐞', 'Error log', logUnseen() ? logUnseen() + ' new error(s)' : 'Sync and data problems']].map(([id, ic, t, s]) => '<a class="row" href="#/' + id + '" style="text-decoration:none;color:inherit"><span class="ico">' + ic + '</span><span class="mid"><b>' + t + '</b><small>' + s + '</small></span><span>›</span></a>').join(''));
}
const PAGES = { dashboard: dashboardPage, expenses: expensesPage, trips: tripsPage, fx: fxPage, data: dataPage, settings: settingsPage, log: logPage, more: morePage };

/* ---------------- expense sheet ---------------- */
const EXP = { ctx: null };
const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l == null ? v : l) + '</option>';
function openExpense(row, o) {
  o = o || {}; const edit = !!row && !o.dup;
  const v = row ? { Date: Core.parseDate(row['Date']) || todayStr(), Sub: row['Subcategory'], Cur: (row['Currency'] || D.defaultCur).toUpperCase(), Amt: row['Amount'], Bill: row['Billed Amount'] || '', BillCur: (row['Billed Currency'] || D.report).toUpperCase(), Pay: row['Payment Type'], Ch: row['Channel'], Note: row['Note'], Tag: Core.splitTags(row['Tag']).join('; ') }
    : { Date: o.date || todayStr(), Sub: '', Cur: D.defaultCur, Amt: '', Bill: '', BillCur: D.report, Pay: '', Ch: '', Note: '', Tag: '' };
  if (o.dup) v.Date = todayStr();
  EXP.ctx = { row: edit ? row : null, sig: edit ? sigOf(row) : null };
  const known = D.subMap.has((v.Sub || '').toLowerCase());
  const curs = D.currencies.includes(v.Cur) ? D.currencies : D.currencies.concat([v.Cur]);
  const pays = v.Pay && !D.pays.some(p => p.toLowerCase() === v.Pay.toLowerCase()) ? D.pays.concat([v.Pay]) : D.pays;
  openSheet('<div class="sheet-h"><b>' + (edit ? 'Edit expense' : 'Add expense') + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<form id="expForm" autocomplete="off" data-submit="saveExp">' +
    '<label class="f">Date</label><input type="date" id="f_date" value="' + esc(v.Date) + '" data-input="expPreview">' +
    '<label class="f">Subcategory</label>' + (D.freqSubs.length && !edit ? '<div class="chips" style="margin:0 0 6px">' + D.freqSubs.map(s => '<button type="button" class="chip" data-a="pickSub" data-sub="' + esc(s) + '">' + esc(catIcon(D.subMap.get(s.toLowerCase()).cat)) + ' ' + esc(s) + '</button>').join('') + '</div>' : '') +
    '<select id="f_sub" data-change="subChange"><option value="">Select subcategory…</option>' + D.cats.map(c => '<optgroup label="' + esc(c.icon + ' ' + c.name) + '">' + c.subs.map(s => opt(s, s, s.toLowerCase() === (v.Sub || '').toLowerCase())).join('') + '</optgroup>').join('') + (v.Sub && !known ? opt(v.Sub, '⚠ ' + v.Sub + ' (not in master data)', true) : '') + '</select>' +
    '<div id="catChip"></div>' +
    '<div class="two3"><div><label class="f">Amount</label><input type="text" inputmode="decimal" id="f_amt" value="' + esc(v.Amt) + '" placeholder="0.00" data-input="expPreview"></div><div><label class="f">Currency</label><select id="f_cur" data-change="expPreview">' + curs.map(c => opt(c, c, c === v.Cur)).join('') + '</select></div></div>' +
    '<div id="f_prev" class="mut" style="margin-top:6px;min-height:1.2em"></div>' +
    '<label class="f">Billed amount <button type="button" data-a="billInfo" aria-label="What is billed amount?" style="color:var(--acc);font-size:15px">ⓘ</button></label>' +
    '<div class="two3"><input type="text" inputmode="decimal" id="f_bill" value="' + esc(v.Bill) + '" placeholder="= total amount"><select id="f_billcur">' + D.currencies.map(c => opt(c, c, c === v.BillCur)).join('') + '</select></div>' +
    '<div class="help" id="billHelp" hidden>Leave blank and billed = total amount. If your card statement charged a different amount (bank FX margin, fees, rounding), type what was actually billed here and pick the currency it was billed in. Defaults to your reporting currency (' + esc(D.report) + '). Reports can switch to "billed" in Filters.</div>' +
    '<label class="f">Payment type</label><select id="f_pay"><option value="">—</option>' + pays.map(p => opt(p, p, p.toLowerCase() === (v.Pay || '').toLowerCase())).join('') + '</select>' +
    '<div class="two"><div><label class="f">Channel</label><input type="text" id="f_ch" value="' + esc(v.Ch) + '" placeholder="Shop / app / website"></div><div><label class="f">Note</label><input type="text" id="f_note" value="' + esc(v.Note) + '"></div></div>' +
    '<label class="f">Tag</label><input type="text" id="f_tag" value="' + esc(v.Tag) + '" placeholder="separate with ;" data-input="tagInput"><div class="chips" id="tagSug"></div>' +
    '<div class="err" id="f_err"></div>' +
    '<div class="btnrow">' + (edit ? '<button type="button" class="btn dan" data-a="delExp">Delete</button><button type="button" class="btn" data-a="dupExp">Duplicate</button>' : '') + '<span class="grow"></span>' + (!edit ? '<button type="button" class="btn" data-a="saveExp" data-more="1">Save + another</button>' : '') + '<button type="submit" class="btn pri">Save</button></div></form>', true);
  updateCat(); updatePreview(); tagSuggest();
  if (matchMedia('(min-width:900px)').matches && !edit) $('#f_amt').focus();
}
function updateCat() {
  const m = D.subMap.get(($('#f_sub').value || '').toLowerCase());
  $('#catChip').innerHTML = m ? '<span class="catchip">' + esc(catIcon(m.cat)) + ' ' + esc(m.cat) + '</span>' : '';
}
function updatePreview() {
  const el = $('#f_prev'); if (!el) return;
  const cur = $('#f_cur').value, amt = Core.parseNum($('#f_amt').value), date = Core.parseDate($('#f_date').value);
  if (!date || isNaN(amt)) { el.textContent = ''; return; }
  const f = D.fx.factor(cur, D.report, date.slice(0, 7));
  if (!f) { el.innerHTML = '<span class="bad">No FX rate for ' + esc(cur) + ' - add it on the FX page (it will count as 0 until then)</span>'; return; }
  const v = amt * f.f;
  el.innerHTML = 'Total ≈ <b>' + money(v) + '</b>' + (cur !== D.report ? ' <small>(1 ' + esc(cur) + ' = ' + Number(f.f.toPrecision(5)) + ' ' + D.report + ')</small>' : '') + (f.est ? ' <span class="warn">estimated rate</span>' : '');
  $('#f_bill').placeholder = '= ' + (D.report === 'IDR' ? Math.round(v) : v.toFixed(2));
}
function tagSuggest() {
  const inp = $('#f_tag'), box = $('#tagSug'); if (!inp || !box) return;
  const parts = inp.value.split(/[;,]/), last = (parts.pop() || '').trim().toLowerCase(), have = new Set(parts.map(s => s.trim().toLowerCase()).filter(Boolean));
  const sug = [...D.tags.entries()].filter(([k]) => !have.has(k) && (!last || k.includes(last)))
    .sort((a, b) => (b[0].startsWith(last) - a[0].startsWith(last)) || b[1].last.localeCompare(a[1].last) || b[1].n - a[1].n).slice(0, 8);
  box.innerHTML = sug.map(([, o]) => '<button type="button" class="chip" data-a="pickTag" data-t="' + esc(o.name) + '">' + esc(o.name) + '</button>').join('');
}
function saveExp(more) {
  const g = id => $('#' + id).value.trim(), errs = [];
  const date = Core.parseDate(g('f_date')), sub = g('f_sub'), amt = Core.parseNum(g('f_amt')), billRaw = g('f_bill'), bill = billRaw === '' ? null : Core.parseNum(billRaw);
  if (!date) errs.push('Date'); if (!sub) errs.push('Subcategory'); if (isNaN(amt) || amt === 0) errs.push('Amount'); if (billRaw !== '' && isNaN(bill)) errs.push('Billed amount');
  if (errs.length) { $('#f_err').textContent = 'Check: ' + errs.join(', '); return; }
  const m = D.subMap.get(sub.toLowerCase());
  const data = { 'Date': date, 'Category': m ? m.cat : '', 'Subcategory': m ? m.sub : sub, 'Currency': g('f_cur'), 'Amount': String(amt), 'Billed Amount': bill === null ? '' : String(bill), 'Billed Currency': bill === null ? '' : g('f_billcur'), 'Payment Type': g('f_pay'), 'Channel': g('f_ch'), 'Note': g('f_note'), 'Tag': Core.splitTags(g('f_tag')).join('; ') };
  const rows = S.expenses.tbl.rows, ctx = EXP.ctx;
  const full = () => { const o = {}; S.expenses.tbl.cols.forEach(c => o[c] = ''); return Object.assign(o, data); };
  if (ctx && ctx.row) {
    let i = rows.indexOf(ctx.row); if (i < 0) i = rows.findIndex(r => sigOf(r) === ctx.sig);
    if (i >= 0) Object.assign(rows[i], data); else { rows.push(full()); toast('The original row changed on Drive - saved as a new entry'); }
  } else rows.push(full());
  commit('expenses');
  if (more) { openExpense(null, { date }); toast('Saved ✓'); } else { closeSheet(); toast('Saved ✓'); }
}

/* ---------------- filter sheet ---------------- */
function openFilter() { openSheet('<div id="filterBody"></div>'); renderFilter(); }
function renderFilter() {
  const F = UI.filter, body = $('#filterBody'); if (!body) return; const sc = body.parentNode.scrollTop;
  const chip = (dim, v, label) => '<button class="chip' + (F[dim].sel.includes(v) ? ' on' : '') + '" data-a="fToggle" data-dim="' + dim + '" data-v="' + esc(v) + '">' + esc(label || v) + '</button>';
  const modeSeg = dim => '<div class="seg" style="margin:6px 0"><button class="' + (F[dim].mode === 'exclude' ? 'on' : '') + '" data-a="fMode" data-dim="' + dim + '" data-v="exclude">Exclude selected</button><button class="' + (F[dim].mode === 'include' ? 'on' : '') + '" data-a="fMode" data-dim="' + dim + '" data-v="include">Only selected</button></div>';
  const tags = [...D.tags.values()].sort((a, b) => b.n - a.n);
  body.innerHTML = '<div class="sheet-h"><b>Filters</b><button data-a="closeSheet" aria-label="Close">✕</button></div><small>Applies to the dashboard. Tip: exclude <b>Saving</b> to see pure spending.</small>' +
    '<label class="f">Amount basis</label><div class="seg"><button class="' + (F.basis === 'total' ? 'on' : '') + '" data-a="fBasis" data-v="total">Total amount</button><button class="' + (F.basis === 'billed' ? 'on' : '') + '" data-a="fBasis" data-v="billed">Billed amount</button></div>' +
    '<label class="f">Categories</label>' + modeSeg('cat') + '<div class="chips">' + D.cats.map(c => chip('cat', c.name, c.icon + ' ' + c.name)).join('') + '</div>' +
    '<label class="f">Subcategories</label>' + modeSeg('sub') + D.cats.map(c => '<div class="mut" style="margin-top:8px;font-size:12px">' + esc(c.icon + ' ' + c.name) + '</div><div class="chips">' + c.subs.map(s => chip('sub', s)).join('') + '</div>').join('') +
    '<label class="f">Tags</label>' + modeSeg('tag') + '<div class="chips">' + (tags.length ? tags.map(t => chip('tag', t.name)).join('') : '<small>No tags used yet.</small>') + '</div>' +
    '<div class="btnrow"><button class="btn" data-a="clearFilter">Clear all</button><span class="grow"></span><button class="btn pri" data-a="closeSheet">Done</button></div>';
  body.parentNode.scrollTop = sc;
}
function saveFilter() { LS.set('filter', JSON.stringify(UI.filter)); renderPage(); renderFilter(); }

/* ---------------- master data sheets ---------------- */
function openEditSub(sub) {
  const m = D.subMap.get(sub.toLowerCase()); if (!m) return;
  const n = D.subUse.get(sub.toLowerCase()) || 0;
  openSheet('<div class="sheet-h"><b>Edit subcategory</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Name</label><input type="text" id="s_name" value="' + esc(m.sub) + '"><label class="f">Category</label><select id="s_cat">' + D.cats.map(c => opt(c.name, c.icon + ' ' + c.name, c.name === m.cat)).join('') + '</select>' +
    '<small>' + n + ' expense' + (n === 1 ? '' : 's') + ' use this. Renaming or moving updates them all.</small><div class="err" id="s_err"></div>' +
    '<div class="btnrow"><button class="btn dan" data-a="delSub" data-sub="' + esc(m.sub) + '">Delete</button><span class="grow"></span><button class="btn pri" data-a="saveSub" data-sub="' + esc(m.sub) + '">Save</button></div>', true);
}
function openEmoji(cat) {
  openSheet('<div class="sheet-h"><b>Icon for ' + esc(cat) + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div><div class="emo">' + EMOJI.map(e => '<button data-a="setIcon" data-cat="' + esc(cat) + '" data-e="' + e + '">' + e + '</button>').join('') + '</div>' +
    '<label class="f">Or type / paste any emoji</label><div class="two3"><input type="text" id="emoCustom" maxlength="8"><button class="btn" data-a="setIcon" data-cat="' + esc(cat) + '" data-e="">Use</button></div>');
}

/* ---------------- actions ---------------- */
const ACTIONS = {
  closeSheet: () => closeSheet(),
  ovClick: (t, e) => { if (e.target === t) closeSheet(); },
  addExp: () => openExpense(null),
  editExp: t => { const r = S.expenses.tbl.rows[Number(t.dataset.i)]; if (r) openExpense(r); },
  dupExp: () => { const r = EXP.ctx && EXP.ctx.row; if (r) openExpense(r, { dup: true }); },
  delExp: () => {
    const r = EXP.ctx && EXP.ctx.row; if (!r) return;
    const rows = S.expenses.tbl.rows; let i = rows.indexOf(r); if (i < 0) i = rows.findIndex(x => sigOf(x) === EXP.ctx.sig); if (i < 0) { closeSheet(); return; }
    const [gone] = rows.splice(i, 1); commit('expenses'); closeSheet();
    toast('Expense deleted', 'Undo', () => { S.expenses.tbl.rows.splice(Math.min(i, S.expenses.tbl.rows.length), 0, gone); commit('expenses'); });
  },
  saveExp: t => saveExp(t.dataset.more === '1'),
  pickSub: t => { $('#f_sub').value = t.dataset.sub; updateCat(); },
  pickTag: t => { const inp = $('#f_tag'), parts = inp.value.split(/[;,]/); parts.pop(); const keep = parts.map(s => s.trim()).filter(Boolean); keep.push(t.dataset.t); inp.value = keep.join('; ') + '; '; inp.focus(); tagSuggest(); },
  billInfo: () => { const h = $('#billHelp'); h.hidden = !h.hidden; },
  setReport: t => setSet('report_currency', t.dataset.v),
  syncChip: () => { if (SYNC.state === 'local') go('settings'); else syncAll({ interactive: SYNC.state === 'auth', force: true }); },
  monthPrev: () => { UI.ym = Core.addMonths(UI.ym, -1); renderPage(); },
  monthNext: () => { UI.ym = Core.addMonths(UI.ym, 1); renderPage(); },
  monthNow: () => { UI.ym = D.nowYM; renderPage(); },
  setMonth: t => { UI.ym = t.dataset.ym; renderPage(); },
  openFilter: () => openFilter(),
  fToggle: t => { const sel = UI.filter[t.dataset.dim].sel, v = t.dataset.v, i = sel.indexOf(v); if (i >= 0) sel.splice(i, 1); else sel.push(v); saveFilter(); },
  fMode: t => { UI.filter[t.dataset.dim].mode = t.dataset.v; saveFilter(); },
  fBasis: t => { UI.filter.basis = t.dataset.v; saveFilter(); },
  clearFilter: () => { UI.filter = defaultFilter(); saveFilter(); },
  addTrip: () => openTrip(null), editTrip: t => openTrip(Number(t.dataset.i)),
  saveTrip: t => {
    const name = $('#t_name').value.trim(), s = Core.parseDate($('#t_start').value), e = Core.parseDate($('#t_end').value);
    if (!name || !s || !e) { $('#t_err').textContent = 'Name, start and end date are required'; return; }
    if (e < s) { $('#t_err').textContent = 'End date is before the start date'; return; }
    const data = { 'Name': name, 'Start Date': s, 'End Date': e, 'Note': $('#t_note').value.trim() };
    if (t.dataset.i !== '') { const tr = D.trips.find(x => x.i === Number(t.dataset.i)); if (tr) Object.assign(tr.row, data); } else { const o = {}; S.trips.tbl.cols.forEach(c => o[c] = ''); S.trips.tbl.rows.push(Object.assign(o, data)); }
    commit('trips'); closeSheet();
  },
  delTrip: t => { const tr = D.trips.find(x => x.i === Number(t.dataset.i)); if (!tr || !confirm('Delete trip "' + tr.name + '"?')) return; const i = S.trips.tbl.rows.indexOf(tr.row); if (i >= 0) S.trips.tbl.rows.splice(i, 1); commit('trips'); closeSheet(); },
  snapshotFx: () => {
    const ym = $('#snapYM').value; if (!/^\d{4}-\d{2}$/.test(ym)) { toast('Pick a month'); return; }
    const exist = S.fx_history.tbl.rows.some(r => (Core.parseDate(r['Date']) || '').slice(0, 7) === ym);
    if (exist && !confirm('Rates for ' + Core.monthLabel(ym) + ' already exist. Overwrite them with the current rates?')) return;
    const d = Core.eom(ym); let n = 0;
    D.currencies.filter(c => c !== 'IDR' && D.fx.cur[c]).forEach(c => { upsertHist(d, c, D.fx.cur[c]); n++; });
    commit('fx_history'); toast('Saved ' + n + ' rates for ' + Core.monthLabel(ym));
  },
  delFxHist: t => { S.fx_history.tbl.rows.splice(Number(t.dataset.i), 1); commit('fx_history'); },
  fxAll: () => { UI.fxAll = !UI.fxAll; renderPage(); },
  addFxHist: () => {
    const d = Core.parseDate($('#h_date').value), c = $('#h_cur').value, r = Core.parseNum($('#h_rate').value);
    if (!d || !c || !(r > 0)) { toast('Enter a date, currency and rate'); return; }
    upsertHist(d, c, r); commit('fx_history');
  },
  pickIcon: t => openEmoji(t.dataset.cat),
  setIcon: t => { const e = t.dataset.e || ($('#emoCustom') ? $('#emoCustom').value.trim() : ''); if (!e) return; S.categories.tbl.rows.forEach(r => { if (r['Category'] === t.dataset.cat) r['Icon'] = e; }); commit('categories'); closeSheet(); },
  renameCat: t => {
    const old = t.dataset.cat, nn = (prompt('Rename category', old) || '').trim(); if (!nn || nn === old) return;
    S.categories.tbl.rows.forEach(r => { if (r['Category'] === old) r['Category'] = nn; }); replaceInExpenses('Category', old, nn);
    commit('categories'); S.expenses.dirty = true; S.expenses.rev++; persistNow('expenses'); scheduleSync();
  },
  addCat: () => {
    const c = (prompt('New category name') || '').trim(); if (!c) return;
    if (D.byCat.has(c)) { toast('That category already exists'); return; }
    const s = (prompt('First subcategory in "' + c + '"') || '').trim(); if (!s) return;
    if (D.subMap.has(s.toLowerCase())) { toast('A subcategory with that name already exists'); return; }
    S.categories.tbl.rows.push({ Category: c, Subcategory: s, Icon: '🏷️' }); commit('categories');
  },
  addSub: t => {
    const cat = t.dataset.cat, s = (prompt('New subcategory in "' + cat + '"') || '').trim(); if (!s) return;
    if (D.subMap.has(s.toLowerCase())) { toast('A subcategory with that name already exists'); return; }
    S.categories.tbl.rows.push({ Category: cat, Subcategory: s, Icon: catIcon(cat) }); commit('categories');
  },
  delCat: t => {
    const c = D.byCat.get(t.dataset.cat); if (!c) return;
    const used = c.subs.reduce((n, s) => n + (D.subUse.get(s.toLowerCase()) || 0), 0);
    if (used) { alert('"' + c.name + '" is used by ' + used + ' expense(s). Move its subcategories to another category first (tap a subcategory → change category).'); return; }
    if (!confirm('Delete category "' + c.name + '" and its ' + c.subs.length + ' subcategories?')) return;
    S.categories.tbl.rows = S.categories.tbl.rows.filter(r => r['Category'] !== c.name); commit('categories');
  },
  editSub: t => openEditSub(t.dataset.sub),
  saveSub: t => {
    const old = t.dataset.sub, nn = $('#s_name').value.trim(), cat = $('#s_cat').value; if (!nn) { $('#s_err').textContent = 'Name required'; return; }
    const clash = D.subMap.get(nn.toLowerCase()); if (clash && clash.sub.toLowerCase() !== old.toLowerCase()) { $('#s_err').textContent = 'Another subcategory already uses that name'; return; }
    const r = S.categories.tbl.rows.find(r => r['Subcategory'].toLowerCase() === old.toLowerCase()); if (!r) return;
    r['Subcategory'] = nn; r['Category'] = cat; r['Icon'] = catIcon(cat);
    replaceInExpenses('Subcategory', old, nn); S.expenses.dirty = true; S.expenses.rev++; persistNow('expenses');
    commit('categories'); closeSheet();
  },
  delSub: t => {
    const s = t.dataset.sub, n = D.subUse.get(s.toLowerCase()) || 0;
    if (n) { $('#s_err').textContent = n + ' expense(s) use this. Rename it or move it instead of deleting.'; return; }
    if (!confirm('Delete subcategory "' + s + '"?')) return;
    S.categories.tbl.rows = S.categories.tbl.rows.filter(r => r['Subcategory'].toLowerCase() !== s.toLowerCase()); commit('categories'); closeSheet();
  },
  defCur: t => { S.currencies.tbl.rows.forEach(r => { r['Default'] = r['Currency'].toUpperCase() === t.dataset.cur ? 'Y' : ''; }); commit('currencies'); },
  addCur: () => {
    const c = $('#newCur').value.trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) { toast('Use a 3-letter code, e.g. JPY'); return; }
    if (D.currencies.includes(c)) { toast('Already exists'); return; }
    S.currencies.tbl.rows.push({ Currency: c, Default: '' }); commit('currencies'); toast('Added ' + c + ' - now set its rate on the FX page');
  },
  delCur: t => {
    const c = t.dataset.cur, n = D.curUse.get(c) || 0;
    if (c === 'IDR' || c === 'SGD') { alert(c + ' is needed for the reporting toggle and cannot be removed.'); return; }
    if (n) { alert(n + ' expense(s) use ' + c + '. Change those first.'); return; }
    if (c === D.defaultCur) { alert('Pick another default currency first.'); return; }
    if (!confirm('Remove ' + c + '? (its FX rates stay in the FX tables)')) return;
    S.currencies.tbl.rows = S.currencies.tbl.rows.filter(r => r['Currency'].toUpperCase() !== c); commit('currencies');
  },
  addPay: () => { const p = $('#newPay').value.trim(); if (!p) return; if (D.pays.some(x => x.toLowerCase() === p.toLowerCase())) { toast('Already exists'); return; } S.payment_types.tbl.rows.push({ 'Payment Type': p }); commit('payment_types'); },
  renamePay: t => {
    const old = t.dataset.p, nn = (prompt('Rename payment type', old) || '').trim(); if (!nn || nn === old) return;
    S.payment_types.tbl.rows.forEach(r => { if (r['Payment Type'] === old) r['Payment Type'] = nn; }); replaceInExpenses('Payment Type', old, nn);
    commit('payment_types'); S.expenses.dirty = true; S.expenses.rev++; persistNow('expenses'); scheduleSync();
  },
  delPay: t => {
    const p = t.dataset.p, n = D.payUse.get(p.toLowerCase()) || 0; if (n) { alert(n + ' expense(s) use "' + p + '". Rename it instead, or edit those expenses first.'); return; }
    if (!confirm('Delete payment type "' + p + '"?')) return;
    S.payment_types.tbl.rows = S.payment_types.tbl.rows.filter(r => r['Payment Type'] !== p); commit('payment_types');
  },
  widgetUp: t => moveWidget(t.dataset.k, -1), widgetDown: t => moveWidget(t.dataset.k, 1),
  connect: () => { const v = $('#cid').value.trim(); if (v !== (LS.get('clientId') || '')) { if (v) LS.set('clientId', v); else LS.del('clientId'); AUTH.tc = null; } connectDrive(); },
  syncNow: () => syncAll({ interactive: SYNC.state === 'auth', force: true }),
  disconnect: () => { if (confirm('Disconnect from Google Drive? Data stays on this device and in Drive.')) disconnectDrive(); },
  dl: t => { const n = t.dataset.n; download(FILES[n].file, textOf(n)); },
  resetLocal: async () => {
    if (pendingCount() && !confirm(pendingCount() + ' file(s) have changes not yet synced. They will be LOST. Continue?')) return;
    if (!pendingCount() && !confirm('Clear this device\'s local copy and reload from Drive?')) return;
    await idb.clear(); location.reload();
  },
  copyLog: async () => { const rows = (UI.logInfo ? SESSION : S.error_log.tbl.rows.slice().reverse()).slice(0, 100); const txt = rows.map(r => [r['Timestamp'], r['Device'], r['Level'], r['Area'], r['Message'], r['Detail']].filter(Boolean).join(' | ')).join('\n'); try { await navigator.clipboard.writeText(txt || '(empty)'); toast('Copied ' + rows.length + ' entries'); } catch (e) { toast('Copy failed - use ⬇ CSV'); } },
  clearLog: () => { if (!confirm('Clear the error log (also in Drive)?')) return; S.error_log.tbl.rows = []; SESSION.length = 0; S.error_log.dirty = true; S.error_log.rev++; persistNow('error_log'); scheduleSync(); renderPage(); }
};
function moveWidget(k, d) { const w = D.widgets.slice(), i = w.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= w.length) return; [w[i], w[j]] = [w[j], w[i]]; setSet('widgets', w.join(',')); }
const CHANGES = {
  subChange: () => updateCat(), expPreview: () => updatePreview(),
  allMonths: el => { UI.allMonths = el.checked; renderPage(); },
  logInfo: el => { UI.logInfo = el.checked; renderPage(); },
  widget: el => { const k = el.dataset.k, w = D.widgets.filter(x => x !== k); if (el.checked) w.push(k); setSet('widgets', w.join(',')); },
  fxCur: el => {
    const c = el.dataset.cur, v = Core.parseNum(el.value); if (!(v > 0)) { toast('Enter a positive number'); renderPage(); return; }
    const r = S.fx_current.tbl.rows.find(r => r['Currency'].toUpperCase() === c); if (r) r['Rate to IDR'] = String(v); else S.fx_current.tbl.rows.push({ Currency: c, 'Rate to IDR': String(v) });
    setSetQuiet('fx_updated', todayStr()); commit('fx_current');
  },
  fxMissing: el => { const v = Core.parseNum(el.value); if (!(v > 0)) return; upsertHist(Core.eom(el.dataset.ym), el.dataset.cur, v); commit('fx_history'); },
  fxHist: el => { const v = Core.parseNum(el.value); const r = S.fx_history.tbl.rows[Number(el.dataset.i)]; if (!r || !(v > 0)) { renderPage(); return; } r['Rate to IDR'] = String(v); commit('fx_history'); }
};
function setSetQuiet(k, v) { const rows = S.settings.tbl.rows, r = rows.find(r => r['Key'] === k); if (r) r['Value'] = v; else rows.push({ Key: k, Value: v }); S.settings.dirty = true; S.settings.rev++; persistNow('settings'); }
const INPUTS = {
  search: el => { UI.search = el.value; const keep = el.selectionStart; renderPage(); const n = $('#q'); if (n) { n.focus(); try { n.setSelectionRange(keep, keep); } catch (e) {} } },
  expPreview: () => updatePreview(), tagInput: () => tagSuggest()
};
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) return; const fn = ACTIONS[t.dataset.a]; if (!fn) return; if (t.tagName === 'A') return; try { const r = fn(t, e); if (r && r.catch) r.catch(err => log('error', 'ui', 'Action ' + t.dataset.a + ' failed: ' + err.message, err.stack)); } catch (err) { log('error', 'ui', 'Action ' + t.dataset.a + ' failed: ' + err.message, err.stack); toast('Something went wrong - see Error log'); } });
document.addEventListener('change', e => { const t = e.target.closest('[data-change]'); if (t && CHANGES[t.dataset.change]) try { CHANGES[t.dataset.change](t, e); } catch (err) { log('error', 'ui', 'Change ' + t.dataset.change + ' failed: ' + err.message, err.stack); } });
document.addEventListener('input', e => { const t = e.target.closest('[data-input]'); if (t && INPUTS[t.dataset.input]) try { INPUTS[t.dataset.input](t, e); } catch (err) { log('error', 'ui', 'Input ' + t.dataset.input + ' failed: ' + err.message, err.stack); } });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.submit === 'saveExp') saveExp(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
document.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS' && d.dataset.cat) { if (d.open) UI.open.add(d.dataset.cat); else UI.open.delete(d.dataset.cat); } }, true);
document.addEventListener('pointerdown', () => { if (SYNC.state === 'auth' && clientId() && LS.get('signedIn') && !SYNC.running && Date.now() - (SYNC.lastTry || 0) > 120000) { SYNC.lastTry = Date.now(); syncAll({ interactive: true }); } }, { passive: true });

/* ---------------- routing ---------------- */
function go(p) { location.hash = '#/' + p; }
function route() { const p = (location.hash.replace(/^#\/?/, '') || 'dashboard'); UI.page = PAGES[p] ? p : 'dashboard'; if (sheetOpen()) closeSheet(); render(); window.scrollTo(0, 0); }
window.addEventListener('hashchange', route);

/* ---------------- boot ---------------- */
async function boot() {
  try { await idb.open(); } catch (e) { setTimeout(() => log('error', 'store', 'Local storage (IndexedDB) is unavailable - data will only live in Drive and this session', e.message), 0); }
  for (const n of Object.keys(FILES)) await loadLocal(n);
  derive();
  UI.page = PAGES[location.hash.replace(/^#\/?/, '')] ? location.hash.replace(/^#\/?/, '') : 'dashboard';
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => log('warn', 'pwa', 'Offline mode (service worker) unavailable: ' + e.message));
  window.addEventListener('online', () => syncAll({ force: true }));
  window.addEventListener('offline', () => setSync('offline'));
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { flushAll(); return; }
    if (D.nowYM !== Core.ymOf(todayStr())) { derive(); render(); }
    if (Date.now() - (SYNC.last || 0) > 30000) syncAll();
  });
  setInterval(() => { if (document.visibilityState === 'visible') { renderTop(); syncAll(); } }, 60000);
  SYNC.last = Number(LS.get('lastSync')) || null;
  if (!clientId()) setSync('local');
  else if (!LS.get('signedIn')) setSync('local');
  else syncAll();
}
window.PersonalDash = { S, D, UI, SYNC, ACTIONS, log, derive, render, boot, go };   // handy for debugging in the browser console
boot().catch(e => { document.body.insertAdjacentHTML('afterbegin', '<pre style="color:#b91c1c;padding:12px">PersonalDash failed to start: ' + esc(e.stack || e.message) + '</pre>'); });
})();
