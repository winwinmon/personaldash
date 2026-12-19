/* app.js - PersonalDash UI, local store, Google Drive sync, error log. Needs core.js. */
(function () {
'use strict';
const { FILES } = Core;
const FOLDER_NAME = 'PersonalDashboard';
const APP_VERSION = 'v7';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const ORDER = ['settings', 'categories', 'currencies', 'payment_types', 'fx_current', 'fx_history', 'trips', 'accounts', 'balances', 'packages', 'package_usage', 'expenses', 'error_log'];
const THEMES = [['pink', 'Pink', '#ffd4fe', '#b0179e'], ['lavender', 'Lavender', '#e3dcff', '#6a45d6'], ['sky', 'Sky', '#dbeafe', '#2563eb'], ['mint', 'Mint', '#cdf1e3', '#0b7d60'], ['peach', 'Peach', '#ffe0cf', '#c2410c'], ['night', 'Night', '#3a2442', '#ff9cf5']];
const WIDGETS = { trip: 'Next trip countdown', summary: 'Spending summary', assets: 'Total assets', packages: 'Packages (sessions left)', trend: 'Monthly trend', categories: 'Category breakdown' };
const NAV = [['dashboard', '🏠', 'Home'], ['expenses', '🧾', 'Expenses'], ['assets', '🏦', 'Assets'], ['packages', '🎟️', 'Packages'], ['trips', '✈️', 'Trips'], ['fx', '💱', 'FX rates'], ['data', '🗂️', 'Master data'], ['settings', '⚙️', 'Settings'], ['log', '🐞', 'Error log']];
const SECONDARY = ['trips', 'fx', 'data', 'settings', 'log'];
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
const UI = { page: 'dashboard', ym: Core.ymOf(todayStr()), search: '', allMonths: false, pie: null, tripView: 'list', calYM: Core.ymOf(todayStr()), open: new Set(['md:cats']), fxAll: false, logInfo: false, filter: null };
const SYNC = { state: 'local', last: null, running: false, queued: false, timer: null, msg: '', folderId: LS.get('folderId') };
const AUTH = { token: null, exp: 0, tc: null, pending: null };
const SESSION = [];     // in-memory activity (info/warn/error), newest first
const DEVICE = (() => { let d = LS.get('device'); if (!d) { d = (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Phone' : 'PC') + '-' + Math.random().toString(36).slice(2, 6); LS.set('device', d); } return d; })();
const cfgClientId = () => ((window.PERSONALDASH_CONFIG && window.PERSONALDASH_CONFIG.clientId) || '').trim();
// Inside the Android app (Capacitor) Google access comes from a native plugin, so no web Client ID is needed there.
const NATIVE = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
const clientId = () => NATIVE ? 'native' : (cfgClientId() || LS.get('clientId') || '').trim();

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
  derive(); if (!opts || opts.render !== false) render();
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

function applyTheme(id) {
  const t = THEMES.find(x => x[0] === id) || THEMES[0];
  if (document.documentElement.getAttribute('data-theme') !== t[0]) document.documentElement.setAttribute('data-theme', t[0]);
  LS.set('theme', t[0]);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', t[0] === 'night' ? '#211a27' : t[2]);
}
/* ---------------- derived data ---------------- */
const issueSeen = new Set();
function logOnce(level, area, msg, detail) { if (issueSeen.has(msg)) return; issueSeen.add(msg); log(level, area, msg, detail); }
function markDirty(name) { const st = S[name]; st.dirty = true; st.rev++; persistNow(name); D.needSync = true; }
function derive() {
  D.nowYM = Core.ymOf(todayStr());
  D.fx = Core.buildFx(S.fx_current.tbl.rows, S.fx_history.tbl.rows, D.nowYM);
  D.fx.bad.slice(0, 3).forEach(m => logOnce('warn', 'fx', 'Unreadable FX row: ' + m));
  // ids (old files without them get them once; see Core.assignCategoryIds)
  D.needSync = false;
  if (Core.assignCategoryIds(S.categories.tbl.rows)) markDirty('categories');
  if (Core.assignExpenseIds(S.expenses.tbl.rows)) markDirty('expenses');
  // categories: D.allCats keeps archived ones (history still resolves), D.cats = only what can be picked for new entries
  D.allCats = []; D.byCat = new Map(); D.subMap = new Map(); D.subById = new Map(); D.catById = new Map();
  S.categories.tbl.rows.forEach(r => {
    const c = r['Category'], s = r['Subcategory']; if (!c || !s) return;
    let o = D.byCat.get(c); if (!o) { o = { id: r['Category ID'], name: c, icon: '', subs: [], allSubs: [] }; D.byCat.set(c, o); D.allCats.push(o); D.catById.set(o.id, o); }
    if (!o.icon && r['Icon']) o.icon = r['Icon'];
    const active = Core.isActiveFlag(r['Active']), so = { id: r['Subcategory ID'], name: s, active, cat: c, catId: o.id, row: r };
    o.allSubs.push(so); if (active) o.subs.push(s);
    D.subMap.set(s.toLowerCase(), { cat: c, sub: s, id: so.id, catId: o.id, active }); D.subById.set(so.id, so);
  });
  D.allCats.forEach(c => { if (!c.icon) c.icon = '🏷️'; c.active = c.subs.length > 0; });
  D.cats = D.allCats.filter(c => c.active);
  // masters
  D.currencies = S.currencies.tbl.rows.map(r => String(r['Currency']).trim().toUpperCase()).filter(Boolean);
  const dr = S.currencies.tbl.rows.find(r => /^y/i.test(r['Default'] || ''));
  D.defaultCur = dr ? dr['Currency'].trim().toUpperCase() : (D.currencies.includes('SGD') ? 'SGD' : D.currencies[0] || 'SGD');
  D.pays = S.payment_types.tbl.rows.map(r => r['Payment Type']).filter(Boolean);
  D.report = String(getSet('report_currency', 'SGD')).toUpperCase() === 'IDR' ? 'IDR' : 'SGD';
  D.theme = THEMES.some(t => t[0] === getSet('theme', 'pink')) ? getSet('theme', 'pink') : 'pink'; applyTheme(D.theme);
  const w = getSet('widgets', 'trip,summary,trend,categories').split(',').map(x => x.trim()).filter(x => WIDGETS[x]);
  D.widgets = w;
  // expenses
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 90); const cut = Core.today(cutoff);
  D.subUse = new Map(); D.curUse = new Map(); D.payUse = new Map(); D.tags = new Map(); const fresh = new Map();
  let unknownSub = 0, bad = 0, noRate = new Set(), expFix = false;
  D.exp = S.expenses.tbl.rows.map((r, i) => {
    const e = Core.normExpense(r); e.idx = i;
    const m = D.subMap.get((e.sub || '').toLowerCase());
    if (m) { e.cat = m.cat; e.sub = m.sub; if (r['Category'] !== m.cat) { r['Category'] = m.cat; expFix = true; } if (r['Subcategory'] !== m.sub) { r['Subcategory'] = m.sub; expFix = true; } }
    else if (e.sub) { e.unknownSub = true; unknownSub++; }
    Core.convertExpense(e, D.fx, D.report);
    if (e.issue) bad++; if (e.missingRate) noRate.add(e.missingRate);
    const k = (e.sub || '').toLowerCase(); D.subUse.set(k, (D.subUse.get(k) || 0) + 1);
    if (e.date && e.date >= cut) fresh.set(e.sub, (fresh.get(e.sub) || 0) + 1);
    D.curUse.set(e.cur, (D.curUse.get(e.cur) || 0) + 1); D.payUse.set(e.pay.toLowerCase(), (D.payUse.get(e.pay.toLowerCase()) || 0) + 1);
    e.tags.forEach(t => { const lk = t.toLowerCase(); const o = D.tags.get(lk) || { name: t, n: 0, last: '' }; o.n++; if ((e.date || '') >= o.last) { o.last = e.date || ''; o.name = t; } D.tags.set(lk, o); });
    return e;
  });
  if (expFix) markDirty('expenses');
  D.badRows = bad; D.freqSubs = [...fresh.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(s => { const m = D.subMap.get(s.toLowerCase()); return m && m.active; }).slice(0, 6);
  D.noRate = [...noRate];
  if (bad) logOnce('warn', 'data', bad + ' expense row(s) have an invalid date/amount/currency and are excluded from reports', 'Fix them in Expenses (flagged ⚠) or in expenses.csv');
  if (unknownSub) logOnce('warn', 'data', unknownSub + ' expense row(s) use a subcategory that is not in Master data', 'Rename in Master data or fix the CSV. They still count under their stored category.');
  if (noRate.size) logOnce('warn', 'fx', 'No FX rate for: ' + [...noRate].join(', ') + ' - those expenses are not converted', 'Add the rate on the FX page');
  // trips
  D.trips = S.trips.tbl.rows.map((r, i) => ({ i, name: r['Name'], start: Core.parseDate(r['Start Date']), end: Core.parseDate(r['End Date']) || Core.parseDate(r['Start Date']), note: r['Note'], row: r, tag: String(r['Tag'] || '').trim(), budget: (() => { const b = Core.parseNum(r['Budget']); return isNaN(b) || String(r['Budget']).trim() === '' ? null : b; })(), budgetCur: String(r['Budget Currency'] || '').trim().toUpperCase() })).filter(t => t.start).sort((a, b) => a.start.localeCompare(b.start));
  D.tripExp = Core.attributeToTrips(D.trips, D.exp);
  D.trips.forEach(t => {
    t.items = D.tripExp.get(t.i) || []; t.st = Core.tripStats(t, t.items); t.spent = t.st.spent;
    t.budgetCur = t.budgetCur || D.report; t.budRep = null;
    if (t.budget != null) { const f = D.fx.factor(t.budgetCur, D.report, Core.ymOf(t.start)); if (f) { t.budRep = t.budget * f.f; t.budEst = f.est; } else logOnce('warn', 'fx', 'No FX rate for ' + t.budgetCur + ' - the budget of trip "' + t.name + '" cannot be compared with your spending', 'Add the rate on the FX page'); }
  });
  // assets
  D.acc = []; D.accMap = new Map(); D.bal = new Map(); let badBal = 0, orphanBal = 0;
  S.accounts.tbl.rows.forEach((r, i) => {
    const name = String(r['Name'] || '').trim(); if (!name) return;
    const x = { i, row: r, name, country: r['Country'] || '', bank: r['Bank'] || '', type: r['Type'] || '', cur: String(r['Currency'] || '').trim().toUpperCase(), note: r['Note'] || '', active: !/^(n|no|0|false|inactive|closed)/i.test(String(r['Active'] || '').trim()) };
    D.acc.push(x); D.accMap.set(name.toLowerCase(), x);
  });
  S.balances.tbl.rows.forEach(r => {
    const ym = Core.parseMonth(r['Month']), amt = Core.parseNum(r['Amount']), key = String(r['Account'] || '').trim().toLowerCase();
    if (!ym || isNaN(amt)) { badBal++; return; }
    if (!D.accMap.has(key)) { orphanBal++; return; }
    let m = D.bal.get(key); if (!m) { m = new Map(); D.bal.set(key, m); } m.set(ym, { amt, row: r });
  });
  if (badBal) logOnce('warn', 'data', badBal + ' row(s) in balances.csv have an invalid month or amount and are ignored', 'Month like 2026-12, Amount a number');
  if (orphanBal) logOnce('warn', 'data', orphanBal + ' row(s) in balances.csv name an account that is not in accounts.csv and are ignored', 'Account names must match accounts.csv exactly');
  // packages
  D.pkgUse = new Map(); let orphanUse = 0; const pids = new Set(S.packages.tbl.rows.map(r => String(r['ID'] || '').trim().toLowerCase()));
  S.package_usage.tbl.rows.forEach((r, i) => { const id = String(r['Package'] || '').trim().toLowerCase(); if (!pids.has(id)) { orphanUse++; return; } const l = D.pkgUse.get(id) || []; l.push({ i, row: r, date: Core.parseDate(r['Date']) || String(r['Date'] || ''), note: r['Note'] || '' }); D.pkgUse.set(id, l); });
  const ptoday = todayStr();
  D.pkgs = S.packages.tbl.rows.map((r, i) => { const id = String(r['ID'] || '').trim(), use = D.pkgUse.get(id.toLowerCase()) || []; return { i, row: r, id, name: r['Name'] || id, provider: r['Provider'] || '', info: Core.packageInfo(r, use.length, ptoday), use: use.slice().sort((x, y) => String(y.date).localeCompare(String(x.date))) }; }).filter(p => p.id);
  if (orphanUse) logOnce('warn', 'data', orphanUse + ' row(s) in package_usage.csv name a package ID that is not in packages.csv and are ignored', 'The Package column must hold the ID from packages.csv');
  // numbers that could be read two ways (1,234 -> 1234 or 1.234?)
  let amb = 0, ambEx = ''; const chk = (rows, col) => rows.forEach(r => { if (Core.isAmbiguousNum(r[col], false)) { amb++; if (!ambEx) ambEx = String(r[col]); } });
  chk(S.expenses.tbl.rows, 'Amount'); chk(S.expenses.tbl.rows, 'Billed Amount'); chk(S.fx_current.tbl.rows, 'Rate to IDR'); chk(S.fx_history.tbl.rows, 'Rate to IDR'); chk(S.balances.tbl.rows, 'Amount'); chk(S.packages.tbl.rows, 'Price');
  if (D.needSync) setTimeout(() => scheduleSync(), 0);
  if (amb) logOnce('warn', 'data', amb + ' number(s) in your CSV files look ambiguous, e.g. "' + ambEx + '". A comma followed by 3 digits is read as thousands (1,234 = 1234), not as a decimal.', 'PersonalDash writes decimals with a dot. If you typed a decimal comma, change it to a dot in the CSV.');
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
function nativePlugin() {
  const C = window.Capacitor; if (!C) return null;
  try { if (typeof C.registerPlugin === 'function') { const p = C.registerPlugin('DriveAuth'); if (p) return p; } } catch (e) {}
  if (C.Plugins && C.Plugins.DriveAuth) return C.Plugins.DriveAuth;
  if (typeof C.nativePromise === 'function') return { authorize: o => C.nativePromise('DriveAuth', 'authorize', o || {}) };
  return null;
}
// Android: a fresh Drive token comes from Google Play services without any popup. It is asked for silently whenever one is
// needed (every ~hour, or after a restart); Google's own screen only appears when a person taps Connect/Reconnect/the chip.
async function nativeToken(interactive) {
  const P = nativePlugin(); if (!P) { const e = new Error('The Android sign-in component is missing from this build.'); e.needAuth = true; throw e; }
  let r = null;
  try { r = await P.authorize({ interactive: false }); } catch (e) { r = { status: 'error', message: e.message }; }
  if (r.status !== 'ok' && interactive) {
    try { r = await P.authorize({ interactive: true }); } catch (e) { const er = new Error('Google sign-in: ' + (e.message || 'cancelled')); er.needAuth = true; throw er; }
  }
  if (r.status === 'ok' && r.accessToken) { AUTH.token = r.accessToken; AUTH.exp = Date.now() + 50 * 60 * 1000; LS.set('signedIn', '1'); return AUTH.token; }
  const e = new Error('Google sign-in needed. Tap the status chip (🔑 Reconnect) to sync again. Your changes are safe on this device.'); e.needAuth = true; e.silent = true; throw e;
}
async function getToken(interactive) {
  if (AUTH.token && Date.now() < AUTH.exp) return AUTH.token;
  if (NATIVE) return nativeToken(interactive);
  // Google opens a popup for every new token, and browsers block popups that are not caused by a tap/click.
  // So only a click (Connect / Reconnect / Sync now / the status chip) may ask; everything else waits quietly.
  if (!interactive) { const e = new Error('Google sign-in expired. Tap the status chip (🔑 Reconnect) to sync again. Your changes are safe on this device.'); e.needAuth = true; e.silent = true; throw e; }
  return requestToken(!LS.get('signedIn') ? 'select_account' : '');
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
function scheduleSync(ms) { if (!clientId() || !LS.get('signedIn')) { setSync('local'); return; } clearTimeout(SYNC.timer); SYNC.timer = setTimeout(() => syncAll(), ms || 1500); if (SYNC.state === 'synced') setSync('pending'); }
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
    else if (e.needAuth) { setSync('auth', e.message); if (!e.silent) log('warn', 'auth', 'Google sign-in needed again: ' + e.message); }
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
function render() { renderTop(); renderNav(); renderPage(); if (typeof lockCheck === 'function') lockCheck(); }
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

/* ---- trips: budget helpers ---- */
const budgetBar = t => {
  if (t.budRep == null) return '';
  const pct = t.budRep > 0 ? t.spent / t.budRep : (t.spent > 0 ? 2 : 0), over = t.spent > t.budRep, w = Math.min(100, Math.round(pct * 100));
  return '<div class="pb' + (over ? ' over' : pct >= .85 ? ' near' : '') + '" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + w + '"><i style="width:' + w + '%"></i></div>' +
    '<div class="pb-t"><span><b>' + money(t.spent) + '</b> of ' + money(t.budRep) + (t.budEst ? ' ≈' : '') + '</span><span>' + (over ? '<b class="bad">⚠ over by ' + money(t.spent - t.budRep) + '</b>' : pct >= .85 ? '<b class="warn">⚠ ' + money(t.budRep - t.spent) + ' left</b>' : '<span class="ok">' + money(t.budRep - t.spent) + ' left</span>') + '</span></div>';
};
const tripWhen = (t, today) => t.end < today ? 'done' : Core.dayDiff(today, t.start) > 0 ? 'in ' + Core.dayDiff(today, t.start) + 'd' : 'now';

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
    let extra = budgetBar(t);
    if (t.budRep != null && until <= 0) { const left = Core.dayDiff(today, t.end) + 1; extra += '<div class="mut" style="font-size:13px;margin-top:4px">' + (t.spent < t.budRep ? money((t.budRep - t.spent) / left) + ' per remaining day (' + left + ' day' + (left === 1 ? '' : 's') + ')' : 'Budget used up') + '</div>'; }
    else if (t.budRep == null && t.st.n) extra = '<div class="mut" style="font-size:13px">Spent so far: <b>' + money(t.spent) + '</b> (' + t.st.n + ' expense' + (t.st.n === 1 ? '' : 's') + ')</div>';
    return card('Next trip', '<button class="plain" data-a="tripDetail" data-i="' + t.i + '" style="display:block;width:100%;text-align:left"><div class="big">' + big + '</div><div>' + sub + '</div><small>' + t.start + (t.end !== t.start ? ' → ' + t.end : '') + (t.note ? ' · ' + esc(t.note) : '') + '</small>' + (extra ? '<div style="margin-top:8px">' + extra + '</div>' : '') + '</button>');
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
  assets() {
    if (!D.acc.length) return card('Total assets', '<div class="empty">No accounts yet.<br><a href="#/assets">Add your accounts</a> and enter a balance each month.</div>');
    const A = Core.assetsAt(D.acc, D.bal, UI.ym, D.fx, D.report);
    return card('Total assets · ' + Core.monthLabel(UI.ym), '<a href="#/assets" style="text-decoration:none;color:inherit"><div id="wAssets">' + assetSummary(true) + '</div></a>' + barChart(last12(), Core.assetTrend(D.acc, D.bal, last12(), D.fx, D.report), UI.ym) + (A.items.length ? '' : ''));
  },
  packages() {
    const act = D.pkgs.filter(p => p.info.state === 'active').sort((a, b) => (a.info.exp ? 0 : 1) - (b.info.exp ? 0 : 1) || String(a.info.exp).localeCompare(String(b.info.exp)));
    if (!act.length) return card('Packages', '<div class="empty">No active packages.<br><a href="#/packages">Add one</a> to track sessions and expiry.</div>');
    return card('Packages', act.slice(0, 4).map(p => '<a class="row" href="#/packages" style="text-decoration:none;color:inherit"><span class="ico">🎟️</span><span class="mid"><b>' + esc(p.name) + '</b><small>' + (p.info.exp ? (p.info.days <= 30 ? '⚠ ' : '') + (p.info.days === 0 ? 'expires today' : 'expires in ' + p.info.days + ' days') : 'no expiry') + '</small></span><span class="amt"><b>' + p.info.left + ' left</b><small>of ' + p.info.total + '</small></span></a>').join('') + (act.length > 4 ? '<small>+' + (act.length - 4) + ' more · <a href="#/packages">see all</a></small>' : ''));
  },
  categories(c) {
    const items = c.list.filter(e => e.ym === UI.ym), cats = new Map(); let total = 0;
    items.forEach(e => { const v = valOf(e); if (v == null) return; total += v; let o = cats.get(e.cat); if (!o) { o = { sum: 0, subs: new Map() }; cats.set(e.cat, o); } o.sum += v; o.subs.set(e.sub, (o.subs.get(e.sub) || 0) + v); });
    const title = 'Where it went · ' + Core.monthLabel(UI.ym);
    if (!cats.size) return card(title, '<div class="empty">Nothing recorded for this month.</div>');
    const sorted = [...cats.entries()].sort((a, b) => b[1].sum - a[1].sum);
    // at most 8 slices: the top 7 + "Other" (a 9th colour would be indistinguishable)
    let rows = sorted.map(([name, o]) => ({ name, sum: o.sum, subs: [...o.subs.entries()].sort((a, b) => b[1] - a[1]), icon: catIcon(name) }));
    if (rows.length > 8) {
      const rest = rows.slice(7), merged = { name: 'Other', sum: 0, subs: [], icon: '…', other: true };
      rest.forEach(r => { merged.sum += r.sum; merged.subs.push([r.icon + ' ' + r.name, r.sum]); });
      rows = rows.slice(0, 7).concat([merged]);
    }
    const pos = rows.reduce((n, r) => n + Math.max(0, r.sum), 0) || 1;
    if (UI.pie && !rows.some(r => r.name === UI.pie)) UI.pie = null;
    const sel = UI.pie, cx = 80, cy = 80, R = 74, r0 = 46, P = (rad, a) => (cx + rad * Math.sin(a)).toFixed(2) + ' ' + (cy - rad * Math.cos(a)).toFixed(2);
    let ang = 0, paths = '';
    rows.forEach((r, i) => {
      const f = Math.max(0, r.sum) / pos, a0 = ang, a1 = ang + f * 2 * Math.PI; ang = a1; if (f <= 0) return;
      const cls = 'pie-s' + (sel && sel !== r.name ? ' dim' : ''), tip = '<title>' + esc(r.name) + ': ' + money(r.sum) + ' (' + Math.round(r.sum / pos * 100) + '%)</title>';
      if (f > 0.9999) paths += '<circle class="' + cls + '" cx="' + cx + '" cy="' + cy + '" r="' + (R + r0) / 2 + '" fill="none" stroke="var(--s' + (i + 1) + ')" stroke-width="' + (R - r0) + '" data-a="pieSel" data-n="' + esc(r.name) + '">' + tip + '</circle>';
      else paths += '<path class="' + cls + '" d="M' + P(R, a0) + ' A' + R + ' ' + R + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + P(R, a1) + ' L' + P(r0, a1) + ' A' + r0 + ' ' + r0 + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 0 ' + P(r0, a0) + ' Z" fill="var(--s' + (i + 1) + ')" stroke="var(--card)" stroke-width="2" data-a="pieSel" data-n="' + esc(r.name) + '">' + tip + '</path>';
    });
    const sr = sel && rows.find(r => r.name === sel);
    const centre = '<text class="pc-l" x="80" y="' + (sr ? 70 : 74) + '" text-anchor="middle">' + esc(sr ? sr.name : 'Total') + '</text><text class="pc-v" x="80" y="' + (sr ? 88 : 92) + '" text-anchor="middle">' + esc(compact(sr ? sr.sum : total)) + '</text>' + (sr ? '<text class="pc-l" x="80" y="104" text-anchor="middle">' + Math.round(sr.sum / pos * 100) + '%</text>' : '');
    const legend = rows.map((r, i) => {
      const on = sel === r.name;
      return '<div class="pl' + (on ? ' on' : '') + '"><button class="pl-h" data-a="pieSel" data-n="' + esc(r.name) + '" aria-expanded="' + on + '"><i class="sw-c" style="background:var(--s' + (i + 1) + ')"></i><span class="pl-n">' + esc(r.icon) + ' ' + esc(r.name) + '</span><span class="pl-v"><b>' + money(r.sum) + '</b> <small>' + Math.round(Math.max(0, r.sum) / pos * 100) + '%</small></span></button>' +
        (on ? '<div class="pl-subs">' + r.subs.map(([n, v]) => '<div class="sub"><span>' + esc(n) + '</span><span>' + money(v) + '</span></div>').join('') + '</div>' : '') + '</div>';
    }).join('');
    return card(title, '<div class="pie-wrap"><svg class="pie" viewBox="0 0 160 160" role="img" aria-label="Spending by category">' + paths + centre + '</svg><div class="pie-leg">' + legend + '</div></div><small>Tap a slice or a row to see its subcategories.' + (rows.some(r => r.other) ? ' Smaller categories are grouped as Other.' : '') + '</small>');
  }
};
function dashboardPage() {
  let h = '';
  if (!clientId() || !LS.get('signedIn')) h += card('', '☁️ <b>Not connected to Google Drive</b> - data is saved on this device only. <a href="#/settings">Connect in Settings</a>.', 'note');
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
  let h = '<div class="toolbar">' + (q && UI.allMonths ? '<b>All months</b>' : monthNav()) + '<span class="mut">' + list.length + ' · ' + money(tot) + '</span><button class="chip" data-a="openImport" data-kind="expenses">⬆ Import CSV</button></div>' +
    '<div class="two3" style="margin-bottom:10px"><input type="search" id="q" placeholder="Search note, tag, subcategory…" value="' + esc(UI.search) + '" data-input="search"><label class="tick" style="padding:0"><input type="checkbox" data-change="allMonths"' + (UI.allMonths ? ' checked' : '') + '> all months</label></div>';
  if (bad.length) h += card('⚠ Needs fixing (' + bad.length + ')', bad.map(expenseRow).join(''), 'note');
  h += '<div id="results" class="card">' + (list.length ? [...byDay.entries()].map(([d, es]) => { let s = 0; es.forEach(e => { if (e.tot != null) s += e.tot; }); const dt = new Date(d + 'T00:00:00'); return '<div class="dayh"><span>' + dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '</span><span>' + money(s) + '</span></div>' + es.map(expenseRow).join(''); }).join('') + (capped ? '<div class="empty">Showing the 250 newest matches. Narrow your search.</div>' : '') : '<div class="empty">No entries' + (q ? ' match.' : ' this month.') + '</div>') + '</div>';
  return h;
}

/* ---- trips ---- */
function calendarHTML(ym) {
  const [y, m] = ym.split('-').map(Number), n = Core.daysInMonth(ym), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, today = todayStr();
  const first = ym + '-01', last = ym + '-' + String(n).padStart(2, '0');
  const mine = D.trips.filter(t => t.start <= last && t.end >= first);
  const col = t => 'var(--s' + ((t.i % 8) + 1) + ')';
  let h = '<div class="cal">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => '<div class="cal-h">' + d + '</div>').join('');
  for (let i = 0; i < lead; i++) h += '<div class="cal-c off"></div>';
  for (let d = 1; d <= n; d++) {
    const date = ym + '-' + String(d).padStart(2, '0'), dow = (lead + d - 1) % 7, here = mine.filter(t => t.start <= date && t.end >= date);
    h += '<div class="cal-c' + (date === today ? ' today' : '') + '"><span class="cal-d">' + d + '</span>' + here.slice(0, 3).map(t => {
      const edgeL = t.start === date, edgeR = t.end === date, label = edgeL || d === 1 || dow === 0;
      return '<button class="cal-b' + (edgeL ? ' l' : '') + (edgeR ? ' r' : '') + '" style="background:' + col(t) + '" data-a="tripDetail" data-i="' + t.i + '" aria-label="' + esc(t.name) + ', ' + t.start + ' to ' + t.end + '">' + (label ? esc(t.name) : '&nbsp;') + '</button>';
    }).join('') + (here.length > 3 ? '<span class="cal-more">+' + (here.length - 3) + '</span>' : '') + '</div>';
  }
  const tail = (7 - ((lead + n) % 7)) % 7; for (let i = 0; i < tail; i++) h += '<div class="cal-c off"></div>';
  h += '</div>';
  h += '<div class="cal-leg">' + (mine.length ? mine.map(t => '<button class="chip" data-a="tripDetail" data-i="' + t.i + '"><i class="sw-c" style="background:' + col(t) + ';display:inline-block;vertical-align:-1px;margin-right:5px"></i>' + esc(t.name) + ' <small>' + t.start.slice(5) + (t.end !== t.start ? ' → ' + t.end.slice(5) : '') + '</small></button>').join('') : '<small>No trips this month.</small>') + '</div>';
  return h;
}
function tripsPage() {
  const today = todayStr(), up = D.trips.filter(t => t.end >= today), past = D.trips.filter(t => t.end < today).reverse();
  const row = t => '<button class="row" data-a="tripDetail" data-i="' + t.i + '"><span class="ico">✈️</span><span class="mid"><b>' + esc(t.name) + '</b><small>' + t.start + (t.end !== t.start ? ' → ' + t.end : '') + '</small>' + (t.note ? '<small class="note">' + esc(t.note) + '</small>' : '') + (t.budRep != null ? budgetBar(t) : t.st.n ? '<small>Spent ' + money(t.spent) + '</small>' : '') + '</span><span class="amt"><b>' + tripWhen(t, today) + '</b></span></button>';
  const cal = UI.tripView === 'cal';
  let h = '<div class="toolbar"><h2 style="margin:0">Trips</h2><span><button class="chip" data-a="openImport" data-kind="trips">⬆ Import CSV</button> <button class="btn pri" data-a="addTrip">+ Trip</button></span></div>' +
    '<div class="seg" id="tripSeg"><button class="' + (cal ? '' : 'on') + '" data-a="tripView" data-v="list">List</button><button class="' + (cal ? 'on' : '') + '" data-a="tripView" data-v="cal">Calendar</button></div>';
  if (cal) h += card('', '<div class="mnav"><button data-a="calPrev" aria-label="Previous month">‹</button><button class="mlabel" data-a="calNow">' + Core.monthLabel(UI.calYM) + '</button><button data-a="calNext" aria-label="Next month">›</button></div>' + calendarHTML(UI.calYM));
  else h += card('Upcoming', up.length ? up.map(row).join('') : '<div class="empty">Nothing planned.</div>') + (past.length ? card('Past', past.map(row).join('')) : '');
  const all = D.trips.filter(t => t.budRep != null);
  if (all.length) h += '<small>Budgets are compared with spending in ' + D.report + '. Spending counts if it is dated within the trip or carries the trip\'s tag.</small>';
  return h;
}
function openTripDetail(i) {
  const t = D.trips.find(x => x.i === i); if (!t) return;
  const today = todayStr(), st = t.st, len = Core.dayDiff(t.start, t.end) + 1, until = Core.dayDiff(today, t.start);
  const status = t.end < today ? 'Finished' : until > 0 ? 'Starts in ' + until + ' day' + (until === 1 ? '' : 's') : 'Day ' + (Core.dayDiff(t.start, today) + 1) + ' of ' + len;
  const elapsed = t.end < today ? len : until > 0 ? 0 : Core.dayDiff(t.start, today) + 1;
  let h = '<div class="sheet-h"><b>' + esc(t.name) + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<div class="mut">' + t.start + (t.end !== t.start ? ' → ' + t.end : '') + ' · ' + len + ' day' + (len === 1 ? '' : 's') + ' · <b>' + status + '</b></div>' + (t.note ? '<div class="mut">' + esc(t.note) + '</div>' : '');
  h += '<div class="card" style="margin:12px 0 0">' + (t.budRep != null ? '<h3>Budget · ' + money(t.budget, t.budgetCur) + (t.budgetCur !== D.report ? ' ≈ ' + money(t.budRep) : '') + '</h3>' + budgetBar(t) +
      (t.end >= today && t.spent < t.budRep ? '<div class="mut" style="font-size:13px;margin-top:6px">' + (until > 0 ? money(t.budRep / len) + ' per day if spread over the trip' : money((t.budRep - t.spent) / (Core.dayDiff(today, t.end) + 1)) + ' per remaining day') + '</div>' : '')
    : '<h3>Spending</h3><div class="big">' + money(t.spent) + '</div><div class="mut">No budget set. Tap Edit to add one.</div>') + '</div>';
  if (st.miss) h += '<div class="help"><b class="warn">⚠ ' + st.miss + ' expense' + (st.miss === 1 ? ' has' : 's have') + ' no FX rate</b> and ' + (st.miss === 1 ? 'is' : 'are') + ' not counted. Add the rate on the FX page.</div>';
  if (st.n) {
    h += '<div class="card" style="margin:12px 0 0"><h3>Summary</h3><div class="sub"><span>Spent' + (st.est ? ' (some rates estimated ≈)' : '') + '</span><b>' + money(st.spent) + '</b></div>' +
      '<div class="sub"><span>Expenses</span><span>' + st.n + '</span></div>' +
      (elapsed > 0 ? '<div class="sub"><span>Average per trip day</span><span>' + money(st.inside / elapsed) + '</span></div>' : '') +
      (st.outside > 0 ? '<div class="sub"><span>Outside the trip dates (tagged)</span><span>' + money(st.outside) + '</span></div>' : '') + '</div>';
    const maxC = st.cats[0] ? st.cats[0][1] : 1;
    h += '<div class="card" style="margin:12px 0 0"><h3>By category</h3>' + st.cats.slice(0, 7).map(([c, v]) => '<div class="hb"><span class="hb-n">' + esc(catIcon(c) + ' ' + c) + '</span><span class="hb-t"><i style="width:' + Math.max(2, Math.round(v / maxC * 100)) + '%"></i></span><span class="hb-v">' + money(v) + '</span></div>').join('') + (st.cats.length > 7 ? '<small>+ ' + (st.cats.length - 7) + ' more categories</small>' : '') + '</div>';
    if (len <= 31 && st.days.size) {
      const vals = []; for (let k = 0; k < len; k++) vals.push(st.days.get(addDays(t.start, k)) || 0);
      const mx = Math.max(...vals, 1), W2 = 300, H = 70, bw = W2 / len;
      h += '<div class="card" style="margin:12px 0 0"><h3>Per day</h3><svg class="chart" viewBox="0 0 ' + W2 + ' ' + (H + 14) + '" role="img" aria-label="Spending per day">' + vals.map((v, k) => { const hh = v / mx * H; return '<rect class="bar sel" x="' + (k * bw + bw * .12).toFixed(1) + '" y="' + (H - hh).toFixed(1) + '" width="' + (bw * .76).toFixed(1) + '" height="' + Math.max(hh, v > 0 ? 1.5 : 0).toFixed(1) + '" rx="2"><title>' + addDays(t.start, k) + ': ' + money(v) + '</title></rect>'; }).join('') +
        '<text class="cl" x="0" y="' + (H + 11) + '">' + t.start.slice(5) + '</text><text class="cl" x="' + W2 + '" y="' + (H + 11) + '" text-anchor="end">' + t.end.slice(5) + '</text></svg><small>Peak day ' + money(mx) + '</small></div>';
    }
    const list = t.items.slice().sort((a, b) => b.date.localeCompare(a.date) || b.idx - a.idx);
    h += '<div class="card" style="margin:12px 0 0"><h3>Expenses</h3>' + list.slice(0, 25).map(e => '<button class="row" data-a="editExp" data-i="' + e.idx + '"><span class="mid"><b>' + esc(e.sub) + '</b><small>' + e.date + (e.note ? ' · ' + esc(e.note) : '') + '</small></span><span class="amt"><b>' + (typeof e.tot === 'number' ? money(e.tot) : '—') + '</b>' + (e.cur !== D.report ? '<small>' + money(e.amt, e.cur) + '</small>' : '') + '</span></button>').join('') + (list.length > 25 ? '<small>Showing the latest 25 of ' + list.length + '. See all of them in Expenses by searching the trip tag.</small>' : '') + '</div>';
  } else h += '<div class="empty" style="margin-top:12px">No expenses yet. Anything dated within the trip' + (t.tag ? ' or tagged “' + esc(t.tag) + '”' : '') + ' will show up here.</div>';
  h += '<div class="btnrow"><button class="btn" data-a="editTrip" data-i="' + t.i + '">Edit trip</button><span class="grow"></span><button class="btn pri" data-a="closeSheet">Close</button></div>';
  openSheet(h, false);
}
const addDays = (d, k) => { const [y, m, dd] = d.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, dd + k)); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0'); };
function openTrip(i) {
  const t = i == null ? null : D.trips.find(x => x.i === i), tags = [...D.tags.values()].sort((a, b) => b.n - a.n).slice(0, 40).map(o => o.name);
  openSheet('<div class="sheet-h"><b>' + (t ? 'Edit' : 'New') + ' trip</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Name</label><input type="text" id="t_name" value="' + esc(t ? t.name : '') + '" placeholder="e.g. Tokyo">' +
    '<div class="two"><div><label class="f">Start</label><input type="date" id="t_start" value="' + (t ? t.start : todayStr()) + '"></div><div><label class="f">End</label><input type="date" id="t_end" value="' + (t ? t.end : todayStr()) + '"></div></div>' +
    '<div class="two3"><div><label class="f">Budget <small>(optional)</small></label><input type="text" inputmode="decimal" id="t_bud" value="' + esc(t && t.budget != null ? String(t.budget) : '') + '" placeholder="e.g. 1500"></div><div><label class="f">Budget currency</label>' + combo('t_budcur', curItems(D.currencies), t ? t.budgetCur : D.report) + '</div></div>' +
    '<label class="f">Trip tag <small>(optional)</small></label><input type="text" id="t_tag" list="t_taglist" value="' + esc(t ? t.tag : '') + '" placeholder="e.g. tokyo27" autocapitalize="off"><datalist id="t_taglist">' + tags.map(x => '<option value="' + esc(x) + '"></option>').join('') + '</datalist>' +
    '<small>Expenses dated within the trip count automatically. Add a tag to also count things outside the dates, like flights booked months before. Put the tag on those expenses.</small>' +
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
  let h = '<div class="toolbar"><h2 style="margin:0">FX rates</h2><button class="chip" data-a="openImport" data-kind="fx">⬆ Import CSV</button></div>' + card('How it works', '<small>Each rate is <b>IDR per 1 unit</b> of that currency. Any pair is derived (THB→SGD = THB rate ÷ SGD rate), so you only maintain one number per currency. <b>Current month</b> uses the table below; <b>past months</b> use the month-end rate you logged for that month. If a month has no logged rate, the nearest logged month is used and the entry is flagged ≈.</small>');
  h += card('Current rates' + (edited ? ' · edited ' + esc(edited) : ''), '<table><tr><th>Currency</th><th>IDR per 1</th><th>in SGD</th></tr><tr><td>IDR</td><td>1</td><td>' + (D.fx.cur.SGD ? (1 / D.fx.cur.SGD).toFixed(6) : '—') + '</td></tr>' +
    curs.map(c => { const r = D.fx.cur[c]; return '<tr><td><b>' + esc(c) + '</b></td><td><input type="text" inputmode="decimal" data-change="fxCur" data-cur="' + esc(c) + '" value="' + (r ? r : '') + '" placeholder="missing!"></td><td>' + (r && D.fx.cur.SGD ? (r / D.fx.cur.SGD).toPrecision(4) : '—') + '</td></tr>'; }).join('') + '</table><small>Add a new currency under Master data first.</small>');
  h += card('Log month-end rates', '<div class="two"><div><label class="f">Month</label><input type="month" id="snapYM" value="' + prevYM + '"></div><div style="display:flex;align-items:flex-end"><button class="btn pri" style="width:100%" data-a="snapshotFx">Save current rates as that month-end</button></div></div><small>Do this at the start of each month. It copies the table above into the history for the last day of that month.</small>');
  if (missing.length) h += card('Months missing a rate (' + missing.length + ')', '<small>These use an estimated rate. Type the real month-end rate to fix it.</small><table>' + missing.slice(0, 30).map(m => '<tr><td>' + Core.monthLabel(m.ym) + '</td><td><b>' + esc(m.cur) + '</b>' + (m.n ? ' <small>' + m.n + ' entries</small>' : '') + '</td><td><input type="text" inputmode="decimal" data-change="fxMissing" data-ym="' + m.ym + '" data-cur="' + esc(m.cur) + '" placeholder="IDR per 1"></td></tr>').join('') + '</table>' + (missing.length > 30 ? '<small>…and ' + (missing.length - 30) + ' more.</small>' : ''), 'note');
  h += card('History (' + hist.length + ')', '<table><tr><th>Date</th><th>Currency</th><th>IDR per 1</th><th></th></tr>' + shown.map(x => '<tr><td>' + esc(x.d) + '</td><td>' + esc(x.r['Currency']) + '</td><td><input type="text" inputmode="decimal" data-change="fxHist" data-i="' + x.i + '" value="' + esc(x.r['Rate to IDR']) + '"></td><td><button data-a="delFxHist" data-i="' + x.i + '" aria-label="Delete">✕</button></td></tr>').join('') + '</table>' +
    (hist.length > 40 ? '<button class="btn" style="margin-top:8px" data-a="fxAll">' + (UI.fxAll ? 'Show fewer' : 'Show all') + '</button>' : '') +
    '<label class="f">Add a row manually</label><div class="two3"><input type="date" id="h_date" value="' + Core.eom(prevYM) + '">' + combo('h_cur', curItems(curs), curs[0]) + '</div><div class="two3" style="margin-top:8px"><input type="text" inputmode="decimal" id="h_rate" placeholder="IDR per 1"><button class="btn" data-a="addFxHist">Add</button></div>');
  return h;
}
function upsertHist(date, cur, rate) {
  const ym = Core.ymOf(date), rows = S.fx_history.tbl.rows;
  for (let i = rows.length - 1; i >= 0; i--) { const d = Core.parseDate(rows[i]['Date']); if (d && d.slice(0, 7) === ym && rows[i]['Currency'].toUpperCase() === cur) rows.splice(i, 1); }
  rows.push({ Date: date, Currency: cur, 'Rate to IDR': String(rate) });
}

/* ---- master data ---- */
const useOf = name => D.subUse.get(String(name).toLowerCase()) || 0;
const catUse = c => c.allSubs.reduce((n, x) => n + useOf(x.name), 0);
function dataPage() {
  const op = k => UI.open.has(k) ? ' open' : '';
  const active = D.allCats.filter(c => c.active), archived = D.allCats.filter(c => !c.active);
  let h = '<h2>Master data</h2>';
  h += '<details class="card fold" data-k="md:cats"' + op('md:cats') + '><summary><h3>Categories &amp; subcategories</h3><small>' + active.length + ' categories · ' + active.reduce((n, c) => n + c.subs.length, 0) + ' subcategories</small></summary>' +
    '<div class="btnrow" style="margin-top:0"><button class="btn" data-a="editCat" data-id="">+ Category</button><button class="btn" data-a="mdAll" data-v="1">Expand</button><button class="btn" data-a="mdAll" data-v="0">Collapse</button></div>' +
    active.map(c => '<details class="catd" data-k="mc:' + esc(c.id) + '"' + op('mc:' + c.id) + '><summary><span class="ico">' + esc(c.icon) + '</span><span class="mid"><b>' + esc(c.name) + '</b><small>' + c.subs.length + ' subcategor' + (c.subs.length === 1 ? 'y' : 'ies') + ' · ' + catUse(c) + ' expense' + (catUse(c) === 1 ? '' : 's') + '</small></span><button class="chip" data-a="editCat" data-id="' + esc(c.id) + '">Edit</button></summary><div class="chips">' +
      c.allSubs.filter(x => x.active).map(x => '<span class="chip">' + esc(x.name) + (useOf(x.name) ? ' <small>' + useOf(x.name) + '</small>' : '') + '</span>').join('') + '</div></details>').join('') +
    (archived.length ? '<details class="catd" data-k="md:arch"' + op('md:arch') + '><summary><span class="mid"><b>Archived categories (' + archived.length + ')</b><small>hidden from pickers, history kept</small></span></summary>' + archived.map(c => '<div class="row"><span class="ico">' + esc(c.icon) + '</span><span class="mid"><b>' + esc(c.name) + '</b><small>' + catUse(c) + ' expenses</small></span><button class="btn" data-a="restoreCat" data-id="' + esc(c.id) + '">Restore</button></div>').join('') + '</details>' : '') +
    '</details>';
  h += '<details class="card fold" data-k="md:cur"' + op('md:cur') + '><summary><h3>Currencies</h3><small>' + D.currencies.length + '</small></summary><small>Tap ★ to set the default for new expenses.</small>' + D.currencies.map(c => '<div class="row"><button data-a="defCur" data-cur="' + esc(c) + '" aria-label="Set default" style="font-size:20px">' + (c === D.defaultCur ? '★' : '☆') + '</button><span class="mid"><b>' + esc(c) + '</b><small>' + (c === 'IDR' || D.fx.cur[c] ? 'rate set' : '<span class="bad">no FX rate yet</span>') + ' · ' + (D.curUse.get(c) || 0) + ' expenses</small></span><button data-a="delCur" data-cur="' + esc(c) + '" aria-label="Delete">🗑</button></div>').join('') + '<div class="two3" style="margin-top:10px"><input type="text" id="newCur" maxlength="3" placeholder="e.g. JPY" style="text-transform:uppercase"><button class="btn" data-a="addCur">Add currency</button></div></details>';
  h += '<details class="card fold" data-k="md:pay"' + op('md:pay') + '><summary><h3>Payment types</h3><small>' + D.pays.length + '</small></summary>' + D.pays.map(p => '<div class="row"><span class="mid"><b>' + esc(p) + '</b><small>' + (D.payUse.get(p.toLowerCase()) || 0) + ' expenses</small></span><button data-a="renamePay" data-p="' + esc(p) + '" aria-label="Rename">✎</button><button data-a="delPay" data-p="' + esc(p) + '" aria-label="Delete">🗑</button></div>').join('') + '<div class="two3" style="margin-top:10px"><input type="text" id="newPay" placeholder="e.g. GoPay"><button class="btn" data-a="addPay">Add</button></div></details>';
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
  h += card('Theme', '<div class="themes">' + THEMES.map(t => '<button class="theme' + (D.theme === t[0] ? ' on' : '') + '" data-a="setTheme" data-v="' + t[0] + '" aria-label="' + t[1] + ' theme"><i style="background:linear-gradient(135deg,' + t[2] + ' 50%,' + t[3] + ' 50%)"></i>' + t[1] + '</button>').join('') + '</div><small>Saved in settings.csv, so it follows you to your other devices.</small>');
  h += card('App lock', '<label class="sw"><input type="checkbox" role="switch" data-change="lockToggle"' + (lockOn() ? ' checked' : '') + '><span class="slider"></span><span>Ask for a PIN to open PersonalDash</span></label>' +
    (lockOn() ? '<label class="f" for="lk_mins">Lock after I leave the app for</label><select id="lk_mins" data-change="lockMins">' + [[0, 'As soon as I leave'], [1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes']].map(([v, l]) => '<option value="' + v + '"' + (lockMins() === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><div class="btnrow"><button class="btn" data-a="lockNow">🔒 Lock now</button><button class="btn" data-a="lockChange">Change PIN</button></div>' : '') +
    '<small>On or off and the timing are saved in settings.csv and follow you to your other devices. The PIN is set separately on each device and never leaves it. This is a screen lock for casual snooping, not encryption: your data is still readable by someone with technical access to this device, and your CSV files in Drive are unchanged.</small>');
  h += card('Import from CSV', '<small>Add new rows, or (your choice, with a preview first) update rows that already exist. Nothing is ever deleted.</small>' + [['expenses', '🧾', 'Expenses'], ['trips', '✈️', 'Trips'], ['fx', '💱', 'FX rates']].map(([k, ic, l]) => '<div class="row"><span class="mid"><b>' + ic + ' ' + l + '</b></span><button class="btn" data-a="dlTpl" data-kind="' + k + '">Template</button><button class="btn pri" data-a="openImport" data-kind="' + k + '">Import</button></div>').join(''));
  h += card('Google Drive', '<div>' + (connected ? '✅ Connected' + (LS.get('email') ? ' as <b>' + esc(LS.get('email')) + '</b>' : '') : '☁ Not connected') + '</div><small>Folder: <b>' + FOLDER_NAME + '</b> in My Drive · ' + (SYNC.last ? 'last sync ' + ago(SYNC.last) : 'not synced yet') + (SYNC.msg ? ' · <span class="bad">' + esc(SYNC.msg) + '</span>' : '') + '</small>' +
    (cfgClientId() || NATIVE ? '' : '<label class="f">OAuth Client ID</label><input type="text" id="cid" value="' + esc(LS.get('clientId') || '') + '" placeholder="xxxx.apps.googleusercontent.com"><small>Easier: put it in config.js once so every device has it, and this field disappears.</small>') +
    '<div class="btnrow"><button class="btn pri" data-a="connect">' + (connected ? 'Reconnect' : 'Connect to Drive') + '</button><button class="btn" data-a="syncNow">Sync now</button>' + (connected ? '<button class="btn dan" data-a="disconnect">Disconnect</button>' : '') + '</div>');
  if (NATIVE) h += card('Android app', '<small>This is the Android build. Your data is stored on this phone and syncs with the same Drive folder as the website. Google access comes from Google Play services, so there is no sign-in popup.</small><div class="btnrow"><button class="btn" data-a="phase0">Phase 0 checks</button></div>');
  h += card('Dashboard widgets', all.map((k, i) => '<div class="tick"><input type="checkbox" data-change="widget" data-k="' + k + '"' + (D.widgets.includes(k) ? ' checked' : '') + '><span style="flex:1">' + WIDGETS[k] + '</span>' + (D.widgets.includes(k) ? '<button data-a="widgetUp" data-k="' + k + '" aria-label="Move up">↑</button><button data-a="widgetDown" data-k="' + k + '" aria-label="Move down">↓</button>' : '') + '</div>').join(''));
  h += card('This device', '<small>App version: <b>' + APP_VERSION + '</b> · Device name in the error log: <b>' + esc(DEVICE) + '</b></small><div class="btnrow">' +
    '<button class="btn" data-a="dl" data-n="expenses">⬇ expenses.csv</button><button class="btn" data-a="dl" data-n="fx_history">⬇ fx_history.csv</button><button class="btn" data-a="updateApp">⟳ Update app now</button><button class="btn" data-a="resetLocal">Reset local cache</button></div><small>Reset clears this device\'s copy and reloads from Drive. Anything not yet synced is lost, so check the status chip first.</small>');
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
  return '<h2>More</h2>' + card('', [['trips', '✈️', 'Trips', 'Calendar, budgets and trip spending'], ['fx', '💱', 'FX rates', 'Current and month-end rates'], ['data', '🗂️', 'Master data', 'Categories, currencies, payment types'], ['settings', '⚙️', 'Settings', 'Drive connection, dashboard widgets'], ['log', '🐞', 'Error log', logUnseen() ? logUnseen() + ' new error(s)' : 'Sync and data problems']].map(([id, ic, t, s]) => '<a class="row" href="#/' + id + '" style="text-decoration:none;color:inherit"><span class="ico">' + ic + '</span><span class="mid"><b>' + t + '</b><small>' + s + '</small></span><span>›</span></a>').join(''));
}
const PAGES = { dashboard: dashboardPage, expenses: expensesPage, assets: assetsPage, packages: packagesPage, trips: tripsPage, fx: fxPage, data: dataPage, settings: settingsPage, log: logPage, more: morePage };

/* ---------------- typeable dropdowns ----------------
   <input> + filtered list. Typing filters; groups (e.g. the parent category of a subcategory) stay visible as headers.
   The chosen value lives in input.dataset.v (read with cbVal); picking fires a normal "change" event. */
const CB = new Map();
function combo(id, items, value, o) {
  o = o || {}; items.forEach((it, k) => { it.idx = k; }); CB.set(id, { items, act: -1, filtered: items });
  const cur = items.find(i => i.v === value);
  return '<div class="cb"><input type="text" class="cb-in" id="' + id + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '_l" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(cur ? cur.l : '') + '" data-v="' + esc(cur ? cur.v : '') + '" placeholder="' + esc(o.ph || 'Type to search…') + '"' + (o.change ? ' data-change="' + o.change + '"' : '') + (o.disabled ? ' disabled' : '') + '><div class="cb-list" id="' + id + '_l" role="listbox" hidden></div></div>';
}
const cbVal = id => { const el = $('#' + id); return el ? (el.dataset.v || '') : ''; };
function cbSet(id, v, fire) {
  const el = $('#' + id), reg = CB.get(id); if (!el || !reg) return;
  const it = reg.items.find(i => i.v === v) || { v: '', l: '' }; const was = el.dataset.v;
  el.value = it.l; el.dataset.v = it.v; if (fire && was !== it.v) el.dispatchEvent(new Event('change', { bubbles: true }));
}
function cbOpen(el, query) {
  const reg = CB.get(el.id), list = el.nextElementSibling; if (!reg || !list) return;
  const toks = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const words = it => ((it.l || '') + ' ' + (it.g || '')).toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/).filter(Boolean);
  if (toks.length) {   // match at the start of a word first ("ta" -> Taxi, not Rental); fall back to anywhere in the text
    reg.filtered = reg.items.filter(it => { const w = words(it); return toks.every(t => w.some(x => x.startsWith(t))); });
    if (!reg.filtered.length) reg.filtered = reg.items.filter(it => { const h = ((it.l || '') + ' ' + (it.g || '')).toLowerCase(); return toks.every(t => h.includes(t)); });
  } else reg.filtered = reg.items;
  reg.act = toks.length ? (reg.filtered.length ? 0 : -1) : reg.filtered.findIndex(it => it.v === el.dataset.v);
  cbPaint(el);
  list.hidden = false; el.setAttribute('aria-expanded', 'true');
  const r = el.getBoundingClientRect(); list.classList.toggle('up', innerHeight - r.bottom < 240 && r.top > 240);
  const a = list.querySelector('.act'); if (a) a.scrollIntoView({ block: 'nearest' });
}
function cbPaint(el) {
  const reg = CB.get(el.id), list = el.nextElementSibling; let h = '', last = null;
  reg.filtered.forEach((it, k) => {
    if (it.g && it.g !== last) { h += '<div class="cb-g">' + esc(it.g) + '</div>'; last = it.g; } else if (!it.g) last = null;
    h += '<div class="cb-o' + (k === reg.act ? ' act' : '') + (it.v === el.dataset.v ? ' sel' : '') + '" role="option" data-cbk="' + k + '">' + esc(it.l) + (it.s ? ' <small>' + esc(it.s) + '</small>' : '') + '</div>';
  });
  list.innerHTML = h || '<div class="cb-none">No match</div>';
}
function cbClose(el, revert) {
  const list = el.nextElementSibling; if (list) list.hidden = true; el.setAttribute('aria-expanded', 'false');
  if (revert) { const reg = CB.get(el.id), it = reg && reg.items.find(i => i.v === el.dataset.v); el.value = it ? it.l : ''; }
}
function cbPick(el, k, viaTouch) {
  const reg = CB.get(el.id), it = reg && reg.filtered[k]; if (!it) return;
  const was = el.dataset.v; el.value = it.l; el.dataset.v = it.v; cbClose(el, false);
  if (was !== it.v) el.dispatchEvent(new Event('change', { bubbles: true }));
  if (viaTouch && matchMedia('(pointer:coarse)').matches) el.blur();
}
document.addEventListener('focusin', e => { const el = e.target; if (el.classList && el.classList.contains('cb-in') && !el.disabled) { el.select(); cbOpen(el, ''); } });
document.addEventListener('input', e => { const el = e.target; if (el.classList && el.classList.contains('cb-in')) cbOpen(el, el.value); });
document.addEventListener('focusout', e => { const el = e.target; if (el.classList && el.classList.contains('cb-in')) setTimeout(() => { if (document.activeElement !== el) cbClose(el, true); }, 120); });
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.cb-list')) e.preventDefault(); });
document.addEventListener('click', e => { const o = e.target.closest && e.target.closest('.cb-o'); if (!o) return; const el = o.closest('.cb').querySelector('.cb-in'); cbPick(el, Number(o.dataset.cbk), true); }, true);
document.addEventListener('keydown', e => {
  const el = e.target; if (!(el.classList && el.classList.contains('cb-in'))) return;
  const reg = CB.get(el.id), list = el.nextElementSibling; if (!reg) return;
  const open = !list.hidden, n = reg.filtered.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!open) { cbOpen(el, ''); return; }
    if (n) { reg.act = e.key === 'ArrowDown' ? (reg.act + 1) % n : (reg.act - 1 + n) % n; cbPaint(el); const a = list.querySelector('.act'); if (a) a.scrollIntoView({ block: 'nearest' }); }
  } else if (e.key === 'Enter') { if (open && reg.act >= 0) { e.preventDefault(); cbPick(el, reg.act); } else if (open) e.preventDefault(); }
  else if (e.key === 'Tab') { if (open && reg.act >= 0 && el.value.trim() !== '' && el.value !== ((reg.items.find(i => i.v === el.dataset.v) || {}).l || '')) cbPick(el, reg.act); }
  else if (e.key === 'Escape' && open) { e.preventDefault(); cbClose(el, true); }
}, true);
const curItems = cs => cs.map(c => ({ v: c, l: c }));
function subItems(cur, o) {
  o = o || {}; const items = []; const lc = String(cur || '').toLowerCase();
  D.allCats.forEach(c => {
    const g = c.icon + ' ' + c.name;
    c.allSubs.forEach(x => { if (x.active) items.push({ v: x.name, l: x.name, g }); else if (x.name.toLowerCase() === lc) items.push({ v: x.name, l: x.name + ' (archived)', g }); });
  });
  if (cur && !D.subMap.has(lc)) items.push({ v: cur, l: '⚠ ' + cur + ' (not in master data)', g: 'Other' });
  return items;
}

/* ---------------- expense sheet ---------------- */
const EXP = { ctx: null, total: null };
const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l == null ? v : l) + '</option>';
function openExpense(row, o) {
  o = o || {}; const edit = !!row && !o.dup;
  const v = row ? { Date: Core.parseDate(row['Date']) || todayStr(), Sub: row['Subcategory'], Cur: (row['Currency'] || D.defaultCur).toUpperCase(), Amt: row['Amount'], Bill: row['Billed Amount'] || '', BillCur: (row['Billed Currency'] || D.report).toUpperCase(), Pay: row['Payment Type'], Ch: row['Channel'], Note: row['Note'], Tag: Core.splitTags(row['Tag']).join('; ') }
    : { Date: o.date || todayStr(), Sub: '', Cur: (o.cur && D.currencies.includes(o.cur)) ? o.cur : D.defaultCur, Amt: '', Bill: '', BillCur: D.report, Pay: '', Ch: '', Note: '', Tag: '' };
  if (o.dup) v.Date = todayStr();
  EXP.ctx = { row: edit ? row : null, sig: edit ? sigOf(row) : null };
  const km = D.subMap.get((v.Sub || '').toLowerCase()); if (km) v.Sub = km.sub;
  const billOn = String(v.Bill).trim() !== '';
  const curs = D.currencies.includes(v.Cur) ? D.currencies : D.currencies.concat([v.Cur]);
  const pm = D.pays.find(p => p.toLowerCase() === (v.Pay || '').toLowerCase()); if (pm) v.Pay = pm;
  const pays = v.Pay && !pm ? D.pays.concat([v.Pay]) : D.pays;
  EXP.total = null;
  openSheet('<div class="sheet-h"><b>' + (edit ? 'Edit expense' : 'Add expense') + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<form id="expForm" autocomplete="off" data-submit="saveExp">' +
    '<label class="f">Date</label><input type="date" id="f_date" value="' + esc(v.Date) + '" data-input="expPreview">' +
    '<label class="f">Subcategory</label>' + (D.freqSubs.length && !edit ? '<div class="chips" style="margin:0 0 6px">' + D.freqSubs.map(s => '<button type="button" class="chip" data-a="pickSub" data-sub="' + esc(s) + '">' + esc(catIcon(D.subMap.get(s.toLowerCase()).cat)) + ' ' + esc(s) + '</button>').join('') + '</div>' : '') +
    combo('f_sub', subItems(v.Sub), v.Sub, { change: 'subChange', ph: 'Type to search, e.g. cafe' }) +
    '<div id="catChip"></div>' +
    '<div class="two3"><div><label class="f">Amount</label><input type="text" inputmode="decimal" id="f_amt" value="' + esc(v.Amt) + '" placeholder="0.00" data-input="expPreview"></div><div><label class="f">Currency</label>' + combo('f_cur', curItems(curs), v.Cur, { change: 'expPreview' }) + '</div></div>' +
    '<div id="f_prev" class="mut" style="margin-top:6px;min-height:1.2em"></div>' +
    '<label class="f">Billed amount <button type="button" data-a="billInfo" aria-label="What is billed amount?" style="color:var(--acc);font-size:15px">ⓘ</button></label>' +
    '<label class="sw"><input type="checkbox" id="f_billon" role="switch" data-change="billToggle"' + (billOn ? ' checked' : '') + '><span class="slider"></span><span>Replace billed amount</span></label>' +
    '<div class="two3"><input type="text" inputmode="decimal" id="f_bill" value="' + esc(v.Bill) + '" placeholder="= total amount" aria-label="Billed amount">' + combo('f_billcur', curItems(D.currencies), v.BillCur) + '</div>' +
    '<div class="help" id="billHelp" hidden>Billed amount = what your card statement actually charged. It follows the total amount automatically. Switch on <b>Replace billed amount</b> only if the bank charged something different (FX margin, fees, rounding) and then type the real figure and its currency. Reports can switch to "billed" in Filters.</div>' +
    '<label class="f">Payment type</label>' + combo('f_pay', [{ v: '', l: '— none —' }].concat(pays.map(p => ({ v: p, l: p }))), v.Pay || '') +
    '<div class="two"><div><label class="f">Channel</label><input type="text" id="f_ch" value="' + esc(v.Ch) + '" placeholder="Shop / app / website"></div><div><label class="f">Note</label><input type="text" id="f_note" value="' + esc(v.Note) + '"></div></div>' +
    '<label class="f">Tag</label><input type="text" id="f_tag" value="' + esc(v.Tag) + '" placeholder="separate with ;" data-input="tagInput"><div class="chips" id="tagSug"></div>' +
    '<div class="err" id="f_err"></div>' +
    '<div class="btnrow">' + (edit ? '<button type="button" class="btn dan" data-a="delExp">Delete</button><button type="button" class="btn" data-a="dupExp">Duplicate</button>' : '') + '<span class="grow"></span>' + (!edit ? '<button type="button" class="btn" data-a="saveExp" data-more="1">Save + another</button>' : '') + '<button type="submit" class="btn pri">Save</button></div></form>', true);
  syncBill(); updateCat(); updatePreview(); tagSuggest();
  if (matchMedia('(min-width:900px)').matches && !edit) $('#f_amt').focus();
}
function updateCat() {
  const m = D.subMap.get(cbVal('f_sub').toLowerCase());
  $('#catChip').innerHTML = m ? '<span class="catchip">' + esc(catIcon(m.cat)) + ' ' + esc(m.cat) + '</span>' : '';
}
function updatePreview() {
  const el = $('#f_prev'); if (!el) return;
  const cur = cbVal('f_cur'), amt = Core.parseNum($('#f_amt').value), date = Core.parseDate($('#f_date').value);
  EXP.total = null;
  if (!date || isNaN(amt)) { el.textContent = ''; syncBill(); return; }
  const f = D.fx.factor(cur, D.report, date.slice(0, 7));
  if (!f) { el.innerHTML = '<span class="bad">No FX rate for ' + esc(cur) + ' - add it on the FX page (it will count as 0 until then)</span>'; syncBill(); return; }
  const v = amt * f.f; EXP.total = D.report === 'IDR' ? String(Math.round(v)) : v.toFixed(2);
  el.innerHTML = 'Total ≈ <b>' + money(v) + '</b>' + (cur !== D.report ? ' <small>(1 ' + esc(cur) + ' = ' + Number(f.f.toPrecision(5)) + ' ' + D.report + ')</small>' : '') + (f.est ? ' <span class="warn">estimated rate</span>' : '');
  syncBill();
}
/* Billed amount follows the total (read-only) unless "Replace billed amount" is on. */
function syncBill(fromToggle) {
  const sw = $('#f_billon'), b = $('#f_bill'); if (!sw || !b) return;
  const on = sw.checked; b.readOnly = !on; b.classList.toggle('ro', !on); const bc = $('#f_billcur'); if (bc) bc.disabled = !on;
  if (!on) { b.value = EXP.total == null ? '' : EXP.total; cbSet('f_billcur', D.report); }
  else if (fromToggle) { if (b.value === '' && EXP.total != null) b.value = EXP.total; b.focus(); b.select(); }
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
  const date = Core.parseDate(g('f_date')), sub = cbVal('f_sub'), amt = Core.parseNum(g('f_amt')), billOn = $('#f_billon').checked, billRaw = billOn ? g('f_bill') : '', bill = billRaw === '' ? null : Core.parseNum(billRaw);
  if (!date) errs.push('Date'); if (!sub) errs.push('Subcategory (pick one from the list)'); if (isNaN(amt) || amt === 0) errs.push('Amount'); if (!cbVal('f_cur')) errs.push('Currency'); if (billOn && billRaw === '') errs.push('Billed amount (or switch the override off)'); if (billRaw !== '' && isNaN(bill)) errs.push('Billed amount');
  if (errs.length) { $('#f_err').textContent = 'Check: ' + errs.join(', '); return; }
  const m = D.subMap.get(sub.toLowerCase());
  const data = { 'Date': date, 'Category': m ? m.cat : '', 'Subcategory': m ? m.sub : sub, 'Currency': cbVal('f_cur'), 'Amount': String(amt), 'Billed Amount': bill === null ? '' : String(bill), 'Billed Currency': bill === null ? '' : cbVal('f_billcur'), 'Payment Type': cbVal('f_pay'), 'Channel': g('f_ch'), 'Note': g('f_note'), 'Tag': Core.splitTags(g('f_tag')).join('; ') };
  const rows = S.expenses.tbl.rows, ctx = EXP.ctx;
  const full = () => { const o = {}; S.expenses.tbl.cols.forEach(c => o[c] = ''); return Object.assign(o, data, { ID: Core.newId('e') }); };
  if (ctx && ctx.row) {
    let i = rows.indexOf(ctx.row); if (i < 0) i = rows.findIndex(r => sigOf(r) === ctx.sig);
    if (i >= 0) Object.assign(rows[i], data); else { rows.push(full()); toast('The original row changed on Drive - saved as a new entry'); }
  } else rows.push(full());
  commit('expenses');
  if (more) { openExpense(null, { date, cur: data['Currency'] }); toast('Saved ✓'); } else { closeSheet(); toast('Saved ✓'); }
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
    '<label class="f">Categories</label>' + modeSeg('cat') + '<div class="chips">' + D.allCats.filter(c => c.active || catUse(c)).map(c => chip('cat', c.name, c.icon + ' ' + c.name + (c.active ? '' : ' (archived)'))).join('') + '</div>' +
    '<label class="f">Subcategories</label>' + modeSeg('sub') + D.allCats.filter(c => c.active || catUse(c)).map(c => '<div class="mut" style="margin-top:8px;font-size:12px">' + esc(c.icon + ' ' + c.name) + '</div><div class="chips">' + c.allSubs.filter(x => x.active || useOf(x.name)).map(x => chip('sub', x.name, x.name + (x.active ? '' : ' (archived)'))).join('') + '</div>').join('') +
    '<label class="f">Tags</label>' + modeSeg('tag') + '<div class="chips">' + (tags.length ? tags.map(t => chip('tag', t.name)).join('') : '<small>No tags used yet.</small>') + '</div>' +
    '<div class="btnrow"><button class="btn" data-a="clearFilter">Clear all</button><span class="grow"></span><button class="btn pri" data-a="closeSheet">Done</button></div>';
  body.parentNode.scrollTop = sc;
}
function saveFilter() { LS.set('filter', JSON.stringify(UI.filter)); renderPage(); renderFilter(); }

/* ---------------- master data sheets ---------------- */
/* Category editor: one popup for the category name, icon and all its subcategories.
   Subcategories are tracked by ID, so renaming never looks like delete + add. Nothing is written until Save. */
const CE = { id: null, name: '', icon: '', subs: [], pending: null, delCat: false, emoji: false, err: '', newText: '' };
function openCatEditor(id) {
  const c = id ? D.catById.get(id) : null; if (id && !c) return;
  CE.id = id || null; CE.name = c ? c.name : ''; CE.icon = c ? c.icon : '🏷️'; CE.pending = null; CE.delCat = false; CE.emoji = false; CE.err = ''; CE.newText = '';
  CE.subs = c ? c.allSubs.map(x => ({ id: x.id, name: x.name, orig: x.name, active: x.active, isNew: false, use: useOf(x.name), rm: null })) : [];
  renderCatEditor(true);
}
function ceSync() {
  const n = $('#ce_name'); if (!n) return; CE.name = n.value;
  $$('.ce-sub').forEach(el => { const x = CE.subs[Number(el.dataset.i)]; if (x) x.name = el.value; });
  const nn = $('#ce_new'); if (nn) CE.newText = nn.value;
}
function otherSubItems() {
  const mine = new Set(CE.subs.map(x => x.id)); const items = [];
  D.allCats.forEach(c => { c.allSubs.forEach(x => { if (x.active && !mine.has(x.id)) items.push({ v: x.id, l: x.name, g: c.icon + ' ' + c.name }); }); });
  CE.subs.forEach(x => { if (!x.isNew && x.active && !x.rm && !(CE.pending != null && CE.subs[CE.pending] === x) && !CE.delCat) items.push({ v: x.id, l: x.orig, g: (CE.icon || '') + ' ' + (CE.name || 'This category') }); });
  return items;
}
function renderCatEditor(fresh) {
  const live = CE.subs.map((x, i) => ({ x, i })).filter(o => !o.x.rm && o.x.active), arch = CE.subs.map((x, i) => ({ x, i })).filter(o => !o.x.rm && !o.x.active), gone = CE.subs.map((x, i) => ({ x, i })).filter(o => o.x.rm);
  const total = CE.subs.reduce((n, x) => n + (x.isNew ? 0 : x.use), 0);
  let h = '<div class="sheet-h"><b>' + (CE.id ? 'Edit category' : 'New category') + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Category name</label><div class="ce-top"><button type="button" class="ico ce-ico" data-a="ceEmoji" aria-label="Change icon">' + esc(CE.icon) + '</button><input type="text" id="ce_name" value="' + esc(CE.name) + '" placeholder="e.g. Food"></div>';
  if (CE.emoji) h += '<div class="emo">' + EMOJI.map(e => '<button type="button" data-a="ceIcon" data-e="' + e + '">' + e + '</button>').join('') + '</div><div class="two3" style="margin-top:6px"><input type="text" id="ce_emo" maxlength="8" placeholder="or type any emoji"><button type="button" class="btn" data-a="ceIcon" data-e="">Use</button></div>';
  h += '<label class="f">Subcategories <small>(rename in place, ✕ to remove)</small></label>';
  h += live.map(({ x, i }) => CE.pending === i
    ? '<div class="ce-panel"><b>' + esc(x.orig) + '</b> is used by ' + x.use + ' expense' + (x.use === 1 ? '' : 's') + '. What should happen to ' + (x.use === 1 ? 'it' : 'them') + '?<label class="f">Move them to</label>' + combo('ce_move', otherSubItems(), '', { ph: 'Type to find a subcategory' }) + '<div class="btnrow" style="position:static;border:0;padding:0;margin-top:10px"><button type="button" class="btn pri" data-a="ceMoveGo">Move &amp; remove</button><button type="button" class="btn" data-a="ceArchGo">Archive instead</button><button type="button" class="btn" data-a="cePendNo">Cancel</button></div><small>Archive keeps the history but hides it from pickers. You can restore it later.</small></div>'
      : '<div class="ce-row"><input type="text" class="ce-sub" data-i="' + i + '" value="' + esc(x.name) + '" aria-label="Subcategory name">' + (x.use ? '<small class="ce-n">' + x.use + '</small>' : '') + '<button type="button" data-a="ceRm" data-i="' + i + '" aria-label="Remove ' + esc(x.name) + '">✕</button></div>').join('');
  h += '<div class="ce-row"><input type="text" id="ce_new" value="' + esc(CE.newText) + '" placeholder="New subcategory…" data-enter="ceAdd"><button type="button" class="btn" data-a="ceAdd">Add</button></div>';
  if (gone.length) h += '<div class="help"><b>Will be removed on Save</b><br>' + gone.map(({ x, i }) => esc(x.orig) + ' - ' + (x.rm.mode === 'delete' ? 'deleted' : x.rm.mode === 'archive' ? 'archived (history kept)' : 'its ' + x.use + ' expense(s) move to ' + esc((D.subById.get(x.rm.to) || {}).name || '?')) + ' <button type="button" class="chip" data-a="ceUndo" data-i="' + i + '">Undo</button>').join('<br>') + '</div>';
  if (arch.length) h += '<div class="help"><b>Archived</b> (hidden from pickers)<br>' + arch.map(({ x, i }) => esc(x.name) + ' <small>' + x.use + ' expenses</small> <button type="button" class="chip" data-a="ceRestore" data-i="' + i + '">Restore</button>').join('<br>') + '</div>';
  if (CE.delCat) {
    const items = otherSubItems();
    h += '<div class="ce-panel"><b>Delete “' + esc(CE.name) + '”</b><br>' + (total ? total + ' expense' + (total === 1 ? ' uses' : 's use') + ' its subcategories.' : 'No expenses use it.') + (total ? '<label class="f">Move them all to</label>' + combo('ce_move', items, '', { ph: 'Type to find a subcategory' }) : '') + '<div class="btnrow" style="position:static;border:0;padding:0;margin-top:10px">' + (total ? '<button type="button" class="btn dan" data-a="ceDelMove">Move &amp; delete category</button><button type="button" class="btn pri" data-a="ceArchCat">Archive category</button>' : '<button type="button" class="btn dan" data-a="ceDelNow">Delete category</button>') + '<button type="button" class="btn" data-a="ceDelNo">Cancel</button></div></div>';
  }
  h += '<div class="err" id="ce_err">' + esc(CE.err) + '</div>' +
    '<div class="btnrow">' + (CE.id && !CE.delCat ? '<button type="button" class="btn dan" data-a="ceDel">Delete…</button>' : '') + '<span class="grow"></span><button type="button" class="btn" data-a="closeSheet">Cancel</button><button type="button" class="btn pri" data-a="ceSave">Save</button></div>';
  if (fresh || !$('#sheetRoot .sheet')) openSheet(h, true); else $('#sheetRoot .sheet').innerHTML = h;
}
const ceRerender = () => { ceSync(); renderCatEditor(false); };
function ceValidate() {
  const name = CE.name.trim(); if (!name) return 'Give the category a name';
  const clash = D.allCats.find(c => c.name.toLowerCase() === name.toLowerCase() && c.id !== CE.id); if (clash) return 'Another category is already called “' + clash.name + '”';
  const seen = new Set();
  for (const x of CE.subs) {
    if (x.rm) continue; const n = x.name.trim(); if (!n) return 'A subcategory has no name (remove it with ✕)';
    const k = n.toLowerCase(); if (seen.has(k)) return 'Two subcategories are called “' + n + '”'; seen.add(k);
    const o = D.subMap.get(k); if (o && o.id !== x.id) return '“' + n + '” already exists under ' + o.cat + '. Subcategory names must be unique.';
  }
  if (!CE.subs.some(x => !x.rm && x.active)) return 'A category needs at least one active subcategory (or use Delete… to remove the category)';
  return '';
}
function ceApply() {
  const rows = S.categories.tbl.rows, name = CE.name.trim(), icon = CE.icon || '🏷️'; let expN = 0;
  const catId = CE.id || Core.newId('cat');
  rows.forEach(r => { if (r['Category ID'] === catId) { r['Category'] = name; r['Icon'] = icon; } });
  CE.subs.forEach(x => {   // pass 1: renames, archive/restore, additions
    if (x.isNew) { if (!x.rm) rows.push({ 'Category ID': catId, 'Category': name, 'Subcategory ID': x.id, 'Subcategory': x.name.trim(), 'Icon': icon, 'Active': 'Y' }); return; }
    const row = rows.find(r => r['Subcategory ID'] === x.id); if (!row) return;
    if (x.rm && x.rm.mode === 'archive') { row['Active'] = 'N'; return; }
    if (x.rm) return;
    const nn = x.name.trim(); if (nn !== row['Subcategory']) { expN += replaceInExpenses('Subcategory', row['Subcategory'], nn); row['Subcategory'] = nn; }
    row['Active'] = x.active ? 'Y' : 'N';
  });
  CE.subs.forEach(x => {   // pass 2: moves and deletes (target names are final by now)
    if (x.isNew || !x.rm || x.rm.mode === 'archive') return;
    const row = rows.find(r => r['Subcategory ID'] === x.id); if (!row) return;
    if (x.rm.mode === 'move') { const t = rows.find(r => r['Subcategory ID'] === x.rm.to); if (t) expN += replaceInExpenses('Subcategory', row['Subcategory'], t['Subcategory']); }
    rows.splice(rows.indexOf(row), 1);
  });
  if (expN) { S.expenses.dirty = true; S.expenses.rev++; persistNow('expenses'); }
  commit('categories'); closeSheet();
}
function ceFinishAll(mode, toId) {   // archive or delete the whole category from the delete panel
  const rows = S.categories.tbl.rows; let expN = 0;
  const mine = rows.filter(r => r['Category ID'] === CE.id);
  if (mode === 'archive') mine.forEach(r => { r['Active'] = 'N'; });
  else {
    const t = toId && rows.find(r => r['Subcategory ID'] === toId);
    mine.forEach(r => { if (t) expN += replaceInExpenses('Subcategory', r['Subcategory'], t['Subcategory']); rows.splice(rows.indexOf(r), 1); });
  }
  if (expN) { S.expenses.dirty = true; S.expenses.rev++; persistNow('expenses'); }
  commit('categories'); closeSheet();
}
/* ---------------- Phase 2: assets ---------------- */
const blankRow = name => { const o = {}; S[name].tbl.cols.forEach(c => o[c] = ''); return o; };
const ymPrev = () => Core.addMonths(UI.ym, -1);
function barChart(months, vals, sel) {
  const Wd = 360, H = 150, pl = 4, pb = 18, pt = 18, bw = (Wd - pl * 2) / months.length, ph = H - pb - pt, max = Math.max.apply(null, vals.map(v => Math.max(0, v)).concat([1]));
  let g = '';
  months.forEach((m, i) => {
    const x = pl + i * bw, v = Math.max(0, vals[i]), h = ph * v / max, y = H - pb - h, on = m === sel;
    g += '<g data-a="setMonth" data-ym="' + m + '"><rect x="' + x + '" y="0" width="' + bw + '" height="' + H + '" fill="transparent"/><rect class="bar' + (on ? ' sel' : '') + '" x="' + (x + bw * .15) + '" y="' + y + '" width="' + (bw * .7) + '" height="' + Math.max(h, v > 0 ? 1.5 : 0) + '" rx="3"><title>' + Core.monthLabel(m) + ': ' + money(vals[i]) + '</title></rect>' +
      '<text class="cl" x="' + (x + bw / 2) + '" y="' + (H - 5) + '" text-anchor="middle">' + Core.MON[Number(m.slice(5)) - 1] + '</text>' + (on ? '<text class="cv" x="' + (x + bw / 2) + '" y="' + Math.max(y - 4, 10) + '" text-anchor="middle">' + compact(vals[i]) + '</text>' : '') + '</g>';
  });
  return '<svg class="chart" viewBox="0 0 ' + Wd + ' ' + H + '" role="img" aria-label="Monthly totals">' + g + '</svg>';
}
const last12 = () => { const m = []; for (let i = 11; i >= 0; i--) m.push(Core.addMonths(UI.ym, -i)); return m; };
function assetSummary(compactMode) {
  const A = Core.assetsAt(D.acc, D.bal, UI.ym, D.fx, D.report), P = Core.assetsAt(D.acc, D.bal, ymPrev(), D.fx, D.report);
  let delta = '';
  if (P.total > 0) { const d = A.total - P.total; delta = '<div><span class="' + (d >= 0 ? 'ok' : 'bad') + '">' + (d >= 0 ? '▲ ' : '▼ ') + money(Math.abs(d)) + ' (' + Math.abs(d / P.total * 100).toFixed(1) + '%)</span> vs ' + Core.monthLabel(ymPrev()) + '</div>'; }
  let warn = '';
  if (A.est) warn += '<div class="warn">≈ some balances use an estimated FX rate · <a href="#/fx">fix</a></div>';
  if (A.unconv) warn += '<div class="bad">' + A.unconv + ' account(s) not converted (missing FX rate) · <a href="#/fx">fix</a></div>';
  if (A.missing.length) warn += '<div class="warn">' + A.missing.length + ' account(s) have no balance yet · <a href="#/assets">enter</a></div>';
  if (A.carried) warn += '<div><small>' + A.carried + ' account(s) not updated this month use their last balance.</small></div>';
  return '<div class="big">' + money(A.total) + '</div>' + delta + (compactMode ? '' : '<div><small>' + A.items.length + ' account' + (A.items.length === 1 ? '' : 's') + ' counted</small></div>') + warn;
}
function assetBreak() {
  const A = Core.assetsAt(D.acc, D.bal, UI.ym, D.fx, D.report), by = new Map();
  A.items.forEach(it => { if (it.conv == null) return; const k = it.acc.type || 'Other'; by.set(k, (by.get(k) || 0) + it.conv); });
  if (!by.size || A.total <= 0) return '<div class="empty">Enter balances to see the split.</div>';
  const rows = [...by.entries()].sort((a, b) => b[1] - a[1]), top = rows[0][1] || 1;
  return '<div class="bars">' + rows.map(([k, v]) => '<div class="brow"><div class="bline"><span>' + esc(k) + '</span><span><b>' + money(v) + '</b> <small>' + Math.round(v / A.total * 100) + '%</small></span></div><div class="btrack"><i style="width:' + Math.max(2, v / top * 100) + '%"></i></div></div>').join('') + '</div>';
}
function accSub(a) {
  const m = D.bal.get(a.name.toLowerCase()) || new Map(), cur = m.get(UI.ym), pv = m.get(ymPrev());
  let shown = cur, carried = null;
  if (!cur && a.active) { let best = null; for (const k of m.keys()) if (k < UI.ym && (best === null || k > best)) best = k; if (best) { shown = m.get(best); carried = best; } }
  const parts = [];
  if (shown && Math.abs(shown.amt) >= 10000) parts.push('<b>' + esc(fmtNum(shown.amt)) + '</b>');
  if (shown && a.cur !== D.report) { const f = D.fx.factor(a.cur, D.report, UI.ym); parts.push(f ? (f.est ? '≈ ' : '') + money(shown.amt * f.f) : '<span class="bad">no FX rate for ' + esc(a.cur) + '</span>'); }
  if (cur && pv) { const d = cur.amt - pv.amt; if (d !== 0) parts.push('<span class="' + (d > 0 ? 'ok' : 'bad') + '">' + (d > 0 ? '▲ ' : '▼ ') + fmtNum(Math.abs(d)) + '</span> vs ' + Core.MON[Number(ymPrev().slice(5)) - 1]); }
  if (carried) parts.push('<span class="warn">last balance from ' + Core.monthLabel(carried) + '</span>');
  if (!shown) parts.push('no balance yet');
  return parts.join(' · ');
}
function updateAssetsLive() {
  const s = $('#assetSummary'); if (s) s.innerHTML = assetSummary();
  const b = $('#assetBreak'); if (b) b.innerHTML = assetBreak();
  const t = $('#assetTrend'); if (t) t.innerHTML = barChart(last12(), Core.assetTrend(D.acc, D.bal, last12(), D.fx, D.report), UI.ym);
  $$('[data-sub]').forEach(el => { const a = D.accMap.get(el.dataset.sub.toLowerCase()); if (a) el.innerHTML = accSub(a); });
}
function assetsPage() {
  const hasBal = a => (D.bal.get(a.name.toLowerCase()) || new Map()).has(UI.ym);
  const list = D.acc.filter(a => a.active || hasBal(a));
  let h = '<div class="toolbar">' + monthNav() + '<button class="chip" data-a="addAcc">+ Account</button></div>';
  if (!D.acc.length) return h + card('', '<div class="empty">No accounts yet.<br>Add each bank account, e-wallet, cash or investment once, then type its balance every month.</div><div class="btnrow"><span class="grow"></span><button class="btn pri" data-a="addAcc">+ Add your first account</button></div>');
  h += card('Total assets · ' + Core.monthLabel(UI.ym), '<div id="assetSummary">' + assetSummary() + '</div>');
  const groups = new Map(); list.forEach(a => { const k = a.country || 'Other'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(a); });
  let rows = '';
  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([country, accs]) => {
    rows += '<div class="dayh"><span>' + esc(country) + '</span><span></span></div>';
    accs.sort((a, b) => (a.bank + a.name).localeCompare(b.bank + b.name)).forEach(a => {
      const m = D.bal.get(a.name.toLowerCase()) || new Map(), cur = m.get(UI.ym); let hint = '0.00';
      if (!cur) { let best = null; for (const k of m.keys()) if (k < UI.ym && (best === null || k > best)) best = k; if (best && a.active) hint = fmtNum(m.get(best).amt); }
      rows += '<div class="acc"><button class="accname" data-a="editAcc" data-i="' + a.i + '"><b>' + (a.active ? '' : '(closed) ') + esc(a.name) + '</b><small>' + esc([a.bank, a.type].filter(Boolean).join(' · ')) + '</small></button>' +
        '<div class="accin"><input type="text" inputmode="decimal" autocomplete="off" data-change="balIn" data-acc="' + esc(a.name) + '" value="' + (cur ? esc(String(cur.amt)) : '') + '" placeholder="' + esc(hint) + '" aria-label="Balance for ' + esc(a.name) + '"><span class="curtag">' + esc(a.cur) + '</span></div>' +
        '<small class="accsub" data-sub="' + esc(a.name) + '">' + accSub(a) + '</small></div>';
    });
  });
  h += card('Balances · ' + Core.monthLabel(UI.ym), '<small>Type the balance at the end of the month, in each account\'s own currency. It saves as you go. Greyed numbers are last month\'s, used until you enter a new one.</small>' + rows + '<div class="btnrow"><button class="btn" data-a="fillPrev">Fill blanks from last month</button></div>');
  h += card('Trend (12 months)', '<div id="assetTrend">' + barChart(last12(), Core.assetTrend(D.acc, D.bal, last12(), D.fx, D.report), UI.ym) + '</div><small>Converted to ' + D.report + ' at each month\'s own rate. Tap a bar to jump to that month.</small>');
  h += card('By type · ' + Core.monthLabel(UI.ym), '<div id="assetBreak">' + assetBreak() + '</div>');
  return h;
}
function openAccount(i) {
  const a = i == null ? null : D.acc.find(x => x.i === i);
  const uniq = k => [...new Set(D.acc.map(x => x[k]).filter(Boolean))];
  const dl = (id, arr) => '<datalist id="' + id + '">' + arr.map(v => '<option value="' + esc(v) + '"></option>').join('') + '</datalist>';
  const curs = a && !D.currencies.includes(a.cur) ? D.currencies.concat([a.cur]) : D.currencies;
  openSheet('<div class="sheet-h"><b>' + (a ? 'Edit' : 'New') + ' account</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Name <small>(must be unique)</small></label><input type="text" id="a_name" value="' + esc(a ? a.name : '') + '" placeholder="e.g. DBS Savings SGD">' +
    '<div class="two"><div><label class="f">Country</label><input type="text" id="a_country" list="dl_country" value="' + esc(a ? a.country : '') + '"></div><div><label class="f">Bank</label><input type="text" id="a_bank" list="dl_bank" value="' + esc(a ? a.bank : '') + '"></div></div>' +
    '<div class="two"><div><label class="f">Type</label><input type="text" id="a_type" list="dl_type" value="' + esc(a ? a.type : '') + '" placeholder="Savings, Cash…"></div><div><label class="f">Currency</label>' + combo('a_cur', curItems(curs), a ? a.cur : D.defaultCur) + '</div></div>' +
    '<label class="f">Note</label><input type="text" id="a_note" value="' + esc(a ? a.note : '') + '">' +
    '<label class="tick"><input type="checkbox" id="a_active"' + (!a || a.active ? ' checked' : '') + '> Active <small>(untick when closed: keeps history, stops carrying the balance forward)</small></label>' +
    dl('dl_country', [...new Set(['Singapore', 'Indonesia'].concat(uniq('country')))]) + dl('dl_bank', uniq('bank')) + dl('dl_type', [...new Set(['Savings', 'Current', 'Cash', 'E-wallet', 'Investment', 'Fixed deposit'].concat(uniq('type')))]) +
    '<div class="err" id="a_err"></div><div class="btnrow">' + (a ? '<button class="btn dan" data-a="delAcc" data-i="' + a.i + '">Delete</button>' : '') + '<span class="grow"></span><button class="btn pri" data-a="saveAcc" data-i="' + (a ? a.i : '') + '">Save</button></div>', true);
}
function saveAccount(idx) {
  const g = id => $('#' + id).value.trim(), cur = cbVal('a_cur'), bank = g('a_bank'), type = g('a_type');
  const name = g('a_name') || [bank, type, cur].filter(Boolean).join(' ');
  if (!name) { $('#a_err').textContent = 'Enter a name (or a bank and type)'; return; }
  const editing = idx !== '' ? D.acc.find(x => x.i === Number(idx)) : null, clash = D.accMap.get(name.toLowerCase());
  if (clash && clash !== editing) { $('#a_err').textContent = 'Another account already uses that name'; return; }
  const data = { 'Name': name, 'Country': g('a_country'), 'Bank': bank, 'Type': type, 'Currency': cur, 'Note': g('a_note'), 'Active': $('#a_active').checked ? 'Y' : 'N' };
  if (editing) {
    const old = editing.name; Object.assign(editing.row, data);
    if (old !== name) { S.balances.tbl.rows.forEach(r => { if (String(r['Account'] || '').trim().toLowerCase() === old.toLowerCase()) r['Account'] = name; }); S.balances.dirty = true; S.balances.rev++; persistNow('balances'); }
  } else S.accounts.tbl.rows.push(Object.assign(blankRow('accounts'), data));
  commit('accounts'); closeSheet();
}

/* ---------------- Phase 2: packages ---------------- */
const findPkg = id => D.pkgs.find(p => p.id === id);
function pkgStatusLine(p) {
  const i = p.info;
  switch (i.state) {
    case 'completed': return '<span class="ok">✓ All sessions used</span>';
    case 'expired': return '<span class="bad">Marked expired</span>' + (i.left ? ' · ' + i.left + ' unused' : '');
    case 'lapsed': return '<span class="bad">Expired on ' + i.exp + '</span>' + (i.left ? ' · ' + i.left + ' unused' : '');
    default: return i.exp ? (i.days <= 30 ? '<span class="warn">⚠ ' : '<span>') + (i.days === 0 ? 'Expires today' : 'Expires in ' + i.days + ' day' + (i.days === 1 ? '' : 's')) + ' (' + i.exp + ')</span>' : '<span class="mut">No expiry date</span>';
  }
}
function pkgCard(p) {
  const i = p.info, pct = i.total ? Math.min(100, i.used / i.total * 100) : 0, price = String(p.row['Price'] || '').trim();
  const main = i.state === 'active' ? '<button class="btn pri grow" data-a="pkgUse" data-id="' + esc(p.id) + '">✓ Used today</button><button class="btn" data-a="pkgUseOn" data-id="' + esc(p.id) + '">Other date…</button>' : '';
  const sec = (i.state === 'active' ? '<button class="chip" data-a="pkgExpire" data-id="' + esc(p.id) + '">Mark expired</button>' : i.state === 'expired' ? '<button class="chip" data-a="pkgReactivate" data-id="' + esc(p.id) + '">Reactivate</button>' : '') + '<button class="chip" data-a="editPkg" data-i="' + p.i + '">Edit</button>';
  return '<section class="card pkg"><div class="bline"><b>' + esc(p.name) + '</b><span><b>' + i.left + '</b> <small>of ' + i.total + ' left</small></span></div>' +
    '<small>' + esc([p.provider, p.row['Purchase Date'] ? 'bought ' + (Core.parseDate(p.row['Purchase Date']) || p.row['Purchase Date']) : '', price ? money(Core.parseNum(price), String(p.row['Currency'] || D.defaultCur).toUpperCase()) : ''].filter(Boolean).join(' · ')) + '</small>' +
    '<div class="btrack"><i style="width:' + pct + '%"></i></div><div style="margin-top:6px">' + pkgStatusLine(p) + (i.over ? ' <span class="warn">· more sessions logged than bought</span>' : '') + '</div>' +
    (main ? '<div class="btnrow" style="margin-top:10px">' + main + '</div>' : '') + '<div class="chips" style="margin-top:10px">' + sec + '</div>' +
    (p.use.length ? '<details style="margin-top:8px"><summary class="mut">History (' + p.use.length + ')</summary>' + p.use.slice(0, 30).map(u => '<div class="logrow"><span>' + esc(u.date) + (u.note ? ' · ' + esc(u.note) : '') + '</span> <button data-a="pkgUseDel" data-i="' + u.i + '" aria-label="Delete this session" style="float:right">✕</button></div>').join('') + '</details>' : '') + '</section>';
}
function packagesPage() {
  const tab = UI.pkgTab || 'active';
  const act = D.pkgs.filter(p => p.info.state === 'active').sort((a, b) => (a.info.exp ? 0 : 1) - (b.info.exp ? 0 : 1) || String(a.info.exp).localeCompare(String(b.info.exp)));
  const fin = D.pkgs.filter(p => p.info.state !== 'active').sort((a, b) => String(b.row['Purchase Date']).localeCompare(String(a.row['Purchase Date'])));
  const list = tab === 'active' ? act : fin;
  return '<div class="toolbar"><div class="seg"><button class="' + (tab === 'active' ? 'on' : '') + '" data-a="pkgTab" data-v="active">Active (' + act.length + ')</button><button class="' + (tab === 'finished' ? 'on' : '') + '" data-a="pkgTab" data-v="finished">Finished (' + fin.length + ')</button></div><button class="btn pri" data-a="addPkg">+ Package</button></div>' +
    (list.length ? list.map(pkgCard).join('') : card('', '<div class="empty">' + (tab === 'active' ? 'No active packages.<br>Tap <b>+ Package</b> when you buy a facial, beauty or gym package.' : 'Nothing finished yet.') + '</div>'));
}
function logSession(p, date, note) {
  const row = Object.assign(blankRow('package_usage'), { Date: date, Package: p.id, Note: note || '' });
  S.package_usage.tbl.rows.push(row); commit('package_usage');
  toast('Logged ✓ · ' + Math.max(0, p.info.left - 1) + ' left', 'Undo', () => { const k = S.package_usage.tbl.rows.indexOf(row); if (k >= 0) { S.package_usage.tbl.rows.splice(k, 1); commit('package_usage'); } });
}
function openUse(id) {
  const p = findPkg(id); if (!p) return;
  openSheet('<div class="sheet-h"><b>Log a session</b><button data-a="closeSheet" aria-label="Close">✕</button></div><small>' + esc(p.name) + ' · ' + p.info.left + ' left</small>' +
    '<label class="f">Date</label><input type="date" id="u_date" value="' + todayStr() + '"><label class="f">Note</label><input type="text" id="u_note" placeholder="optional">' +
    '<div class="err" id="u_err"></div><div class="btnrow"><span class="grow"></span><button class="btn pri" data-a="saveUse" data-id="' + esc(id) + '">Save</button></div>', true);
}
function openPackage(i) {
  const p = i == null ? null : D.pkgs.find(x => x.i === i), r = p ? p.row : null;
  const curs = D.currencies;
  const cur = r ? String(r['Currency'] || D.defaultCur).toUpperCase() : D.defaultCur;
  openSheet('<div class="sheet-h"><b>' + (p ? 'Edit' : 'New') + ' package</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<label class="f">Name</label><input type="text" id="p_name" value="' + esc(r ? r['Name'] : '') + '" placeholder="e.g. Glow facial 12 sessions">' +
    '<label class="f">Provider</label><input type="text" id="p_prov" value="' + esc(r ? r['Provider'] : '') + '" placeholder="Salon / gym">' +
    '<div class="two"><div><label class="f">Purchase date</label><input type="date" id="p_date" value="' + esc(r ? (Core.parseDate(r['Purchase Date']) || '') : todayStr()) + '"></div><div><label class="f">Sessions</label><input type="text" inputmode="numeric" id="p_sess" value="' + esc(r ? r['Sessions'] : '') + '" placeholder="12"></div></div>' +
    '<label class="f">Expiry date <small>(optional)</small></label><input type="date" id="p_exp" value="' + esc(r ? (Core.parseDate(r['Expiry Date']) || '') : '') + '">' +
    '<div class="chips"><button type="button" class="chip" data-a="expAdd" data-m="3">+3 months</button><button type="button" class="chip" data-a="expAdd" data-m="6">+6 months</button><button type="button" class="chip" data-a="expAdd" data-m="12">+12 months</button><button type="button" class="chip" data-a="expAdd" data-m="0">no expiry</button></div>' +
    '<div class="two3"><div><label class="f">Price paid</label><input type="text" inputmode="decimal" id="p_price" value="' + esc(r ? r['Price'] : '') + '" placeholder="0.00"></div><div><label class="f">Currency</label>' + combo('p_cur', curItems(curs), cur) + '</div></div>' +
    '<label class="f">Note</label><input type="text" id="p_note" value="' + esc(r ? r['Note'] : '') + '">' +
    (p ? '<div class="help">Changing the price here does not change the expense that was recorded when you bought it.</div>'
      : '<label class="tick" style="margin-top:12px"><input type="checkbox" id="p_asexp" checked data-change="pkgAsExp"> Also record the purchase as an expense</label><div id="p_expbox"><div class="two"><div><label class="f">Subcategory</label>' + combo('p_sub', [{ v: '', l: 'Auto (from the name)' }].concat(subItems('')), '') + '</div><div><label class="f">Payment type</label>' + combo('p_pay', [{ v: '', l: '— none —' }].concat(D.pays.map(x => ({ v: x, l: x }))), '') + '</div></div></div>') +
    '<div class="err" id="p_err"></div><div class="btnrow">' + (p ? '<button class="btn dan" data-a="delPkg" data-i="' + p.i + '">Delete</button>' : '') + '<span class="grow"></span><button class="btn pri" data-a="savePkg" data-i="' + (p ? p.i : '') + '">Save</button></div>', true);
}
function savePackage(idx) {
  const g = id => $('#' + id).value.trim(), errs = [];
  const name = g('p_name'), pdate = Core.parseDate(g('p_date')), sess = parseInt(g('p_sess'), 10), expRaw = g('p_exp'), exp = expRaw ? Core.parseDate(expRaw) : '', priceRaw = g('p_price'), price = priceRaw === '' ? null : Core.parseNum(priceRaw), cur = cbVal('p_cur');
  if (!name) errs.push('Name'); if (!pdate) errs.push('Purchase date'); if (!(sess >= 1)) errs.push('Sessions (a whole number, 1 or more)');
  if (expRaw && !exp) errs.push('Expiry date'); else if (exp && pdate && exp < pdate) errs.push('Expiry date (before the purchase date)');
  if (priceRaw !== '' && (isNaN(price) || price < 0)) errs.push('Price');
  const asExp = !idx && $('#p_asexp') && $('#p_asexp').checked;
  if (asExp && !(price > 0)) errs.push('Price (needed to record the expense, or untick the box)');
  if (errs.length) { $('#p_err').textContent = 'Check: ' + errs.join(', '); return; }
  const data = { 'Name': name, 'Provider': g('p_prov'), 'Purchase Date': pdate, 'Sessions': String(sess), 'Expiry Date': exp || '', 'Price': price === null ? '' : String(price), 'Currency': cur, 'Note': g('p_note') };
  if (idx !== '') { const p = D.pkgs.find(x => x.i === Number(idx)); if (!p) return; Object.assign(p.row, data); commit('packages'); closeSheet(); return; }
  const id = Core.makePackageId(name, pdate, S.packages.tbl.rows.map(r => r['ID'] || ''));
  S.packages.tbl.rows.push(Object.assign(blankRow('packages'), data, { 'ID': id, 'Status': '' }));
  commit('packages', { sync: false });
  if (asExp) {
    const sub = cbVal('p_sub') || Core.guessSubcategory(name, D.subMap), m = D.subMap.get(sub.toLowerCase());
    S.expenses.tbl.rows.push(Object.assign(blankRow('expenses'), { 'Date': pdate, 'Category': m ? m.cat : '', 'Subcategory': m ? m.sub : sub, 'Currency': cur, 'Amount': String(price), 'Payment Type': cbVal('p_pay'), 'Channel': data['Provider'], 'Note': 'Package: ' + name + ' (' + sess + ' sessions)', 'Tag': 'package' }));
    commit('expenses', { sync: false });
  }
  scheduleSync(); closeSheet(); toast('Package added' + (asExp ? ' and expense recorded ✓' : ' ✓'));
}

/* ---------------- CSV import ---------------- */
const IMP = { kind: null, prep: null, skipDup: true, file: '', numMode: 'auto', text: null, mode: 'add' };
function openImport(kind) {
  const sp = Core.IMPORT[kind]; IMP.kind = kind; IMP.prep = null; IMP.skipDup = true; IMP.file = ''; IMP.numMode = 'auto'; IMP.text = null; IMP.mode = 'add';
  openSheet('<div class="sheet-h"><b>Import ' + esc(sp.label) + '</b><button data-a="closeSheet" aria-label="Close">✕</button></div>' +
    '<small>You see a preview before anything is saved. Nothing is ever deleted by an import.</small>' +
    (kind === 'fx' ? '<small><br>FX rows always update the rate that already exists for that month / currency.</small>' : '<label class="f">What should the import do?</label><div class="seg" id="impModeSeg"><button class="on" data-a="impMode" data-v="add">Add only</button><button data-a="impMode" data-v="update">Add + update existing</button></div><div class="help" id="impModeHelp"></div>') +
    '<div class="btnrow" style="margin-top:10px"><button class="btn" data-a="dlTpl" data-kind="' + kind + '">⬇ Download template</button>' + (kind === 'expenses' ? '<button class="btn" data-a="dl" data-n="expenses">⬇ Export current (with IDs)</button>' : kind === 'trips' ? '<button class="btn" data-a="dl" data-n="trips">⬇ Export current</button>' : '') + '</div>' +
    '<label class="f">How are numbers written in your file?</label><select id="impNum" data-change="impNum"><option value="auto">Auto-detect (unclear ones are flagged)</option><option value="us">1,234.56 (comma = thousands, dot = decimal)</option><option value="eu">1.234,56 (dot = thousands, comma = decimal, e.g. Indonesian Excel)</option></select>' +
    '<label class="f">Choose your CSV file</label><input type="file" id="impFile" accept=".csv,.txt,text/csv" data-change="impFile">' +
    '<div class="help">Save from Excel as <b>CSV UTF-8</b> so accents (é, ü) survive. Dates can be 2026-12-17 or 17/12/2026 (day first). Numbers like 12.50 or 12,50 both work. Extra columns are ignored.</div>' +
    '<div id="impOut"></div>', true);
  impModeHelp();
}
function impModeHelp() {
  const h = $('#impModeHelp'); if (!h) return;
  $$('#impModeSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === IMP.mode));
  h.innerHTML = IMP.mode === 'add'
    ? 'Adds new rows. Rows that already exist can be skipped (so importing the same file twice is safe).'
    : IMP.kind === 'expenses'
      ? '<b>To change existing expenses:</b> tap <b>Export current (with IDs)</b>, edit the file in Excel, then import it here. Rows are matched by the <b>ID</b> column (do not edit or delete it), and only the columns present in your file are changed. A blank cell clears that field. A row with a blank or unknown ID is added as a new expense only if it has Date, Subcategory and Amount.'
      : 'Trips are matched by <b>Name</b>. If the name exists, the columns in your file replace the saved values; otherwise the trip is added. If two trips share a name, include a Start Date column to say which one.';
}
function readFileText(f) { return f.text ? f.text() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsText(f); }); }
function previewImport(kind, text, fname) {
  IMP.kind = kind; IMP.file = fname || ''; IMP.text = text;
  IMP.prep = Core.prepareImport(kind, text, {
    numMode: IMP.numMode,
    subMap: D.subMap, currencies: D.currencies, pays: D.pays, defaultCur: D.defaultCur, report: D.report,
    mode: IMP.mode, existing: kind === 'expenses' ? S.expenses.tbl.rows : kind === 'trips' ? S.trips.tbl.rows : [], fxCur: D.fx.cur, fxHist: S.fx_history.tbl.rows
  });
  renderImportPreview();
}
function impUsable() { const p = IMP.prep; return p ? p.items.filter(i => !(i.dup && (IMP.skipDup || (IMP.mode === 'update' && IMP.kind !== 'fx')))) : []; }
function renderImportPreview() {
  const box = $('#impOut'); if (!box) return; const p = IMP.prep;
  if (!p) { box.innerHTML = ''; return; }
  if (p.fatal) { box.innerHTML = '<div class="err">' + esc(p.fatal) + '</div>'; return; }
  const use = impUsable(), dups = p.items.filter(i => i.dup).length, warnN = use.filter(i => i.warns.length).length, upd = IMP.kind !== 'fx' && IMP.mode === 'update';
  const nAdd = use.filter(i => i.action === 'add').length, nUpd = use.filter(i => i.action === 'update').length;
  const warnSet = new Map(); use.forEach(i => i.warns.forEach(w => warnSet.set(w, (warnSet.get(w) || 0) + 1)));
  const noun = IMP.kind === 'fx' ? 'rate' : IMP.kind === 'trips' ? 'trip' : 'expense';
  let h = '<div class="card" style="margin:12px 0 0">' + (upd ? '<b class="okc">' + nAdd + '</b> new · <b class="okc">' + nUpd + '</b> to update' : '<b class="okc">' + use.length + '</b> ' + noun + (use.length === 1 ? '' : 's') + ' ready to import') + (IMP.file ? ' <small>from ' + esc(IMP.file) + '</small>' : '') +
    (dups ? '<br><small>' + dups + (upd || IMP.kind === 'fx' ? ' unchanged' : ' already exist') + (upd || IMP.skipDup ? ' (skipped)' : '') + '</small>' : '') +
    (p.errors.length ? '<br><span class="bad">' + p.errors.length + ' row' + (p.errors.length === 1 ? '' : 's') + ' with problems (skipped)</span>' : '') +
    (warnN ? '<br><span class="warn">' + warnN + ' with warnings (still imported)</span>' : '') + '</div>';
  if (dups && !upd && IMP.kind !== 'fx') h += '<label class="tick"><input type="checkbox" data-change="impSkip"' + (IMP.skipDup ? ' checked' : '') + '> Skip rows that already exist</label>';
  if (dups && IMP.kind === 'fx') h += '<label class="tick"><input type="checkbox" data-change="impSkip"' + (IMP.skipDup ? ' checked' : '') + '> Skip rates that are unchanged</label>';
  if (p.ambiguous && p.ambiguous.length) h += '<div class="help"><b class="warn">Check these numbers</b><br>' + p.ambiguous.slice(0, 4).map(x => 'Row ' + x.line + ': "' + esc(x.value) + '" is read as ' + esc(fmtNum(x.read))).join('<br>') + (p.ambiguous.length > 4 ? '<br>…and ' + (p.ambiguous.length - 4) + ' more' : '') + '<br>If that is wrong, pick the right number format above.</div>';
  if (p.errors.length) h += '<div class="help"><b>Skipped rows</b> (row numbers as in your file)<br>' + p.errors.slice(0, 8).map(e => 'Row ' + e.line + ': ' + esc(e.msg)).join('<br>') + (p.errors.length > 8 ? '<br>…and ' + (p.errors.length - 8) + ' more' : '') + '</div>';
  if (warnSet.size) h += '<div class="help"><b>Warnings</b><br>' + [...warnSet.entries()].slice(0, 6).map(([w, n]) => esc(w) + (n > 1 ? ' (×' + n + ')' : '')).join('<br>') + '</div>';
  const ups = use.filter(i => i.action === 'update' && i.changes);
  if (ups.length) h += '<div class="help"><b>Changes to existing rows</b><br>' + ups.slice(0, 6).map(i => 'Row ' + i.line + ': ' + i.changes.slice(0, 4).map(c => esc(c.col) + ' <s>' + esc(c.from || '(blank)') + '</s> → <b>' + esc(c.to || '(blank)') + '</b>').join('; ') + (i.changes.length > 4 ? '; +' + (i.changes.length - 4) + ' more' : '')).join('<br>') + (ups.length > 6 ? '<br>…and ' + (ups.length - 6) + ' more rows' : '') + '</div>';
  if (use.length) {
    const head = IMP.kind === 'expenses' ? '<tr><th>Date</th><th>Subcategory</th><th>Amount</th></tr>' : IMP.kind === 'trips' ? '<tr><th>Trip</th><th>Dates</th></tr>' : '<tr><th>When</th><th>Cur</th><th>Rate</th><th></th></tr>';
    const row = i => IMP.kind === 'expenses' ? '<tr><td>' + esc(i.row.Date) + '</td><td>' + esc(i.row.Subcategory) + '</td><td>' + esc(fmtNum(Number(i.row.Amount))) + ' ' + esc(i.row.Currency) + '</td></tr>'
      : IMP.kind === 'trips' ? '<tr><td>' + esc(i.row.Name) + '</td><td>' + esc(i.row['Start Date']) + ' → ' + esc(i.row['End Date']) + '</td></tr>'
      : '<tr><td>' + (i.row.date ? esc(i.row.date) : 'current') + '</td><td>' + esc(i.row.cur) + '</td><td>' + esc(fmtNum(i.row.rate)) + '</td><td><small>' + i.action + '</small></td></tr>';
    const shown = IMP.kind === 'fx' ? use : use.filter(i => i.action === 'add');
    if (shown.length) h += '<table class="tbl-s" style="margin-top:8px">' + (upd ? '<caption style="text-align:left"><small>New rows</small></caption>' : '') + head + shown.slice(0, 5).map(row).join('') + '</table>' + (shown.length > 5 ? '<small>…and ' + (shown.length - 5) + ' more</small>' : '');
  }
  h += '<div class="btnrow"><span class="grow"></span><button class="btn pri" data-a="impConfirm"' + (use.length ? '' : ' disabled') + '>' + (upd ? 'Apply: ' + nAdd + ' new, ' + nUpd + ' updated' : 'Import ' + use.length + ' ' + noun + (use.length === 1 ? '' : 's')) + '</button></div>';
  box.innerHTML = h;
}
function applyImport() {
  const p = IMP.prep, kind = IMP.kind, use = impUsable(); if (!p || !use.length) return 0;
  const blank = name => { const o = {}; S[name].tbl.cols.forEach(c => o[c] = ''); return o; };
  if (kind === 'expenses') { use.forEach(i => { if (i.target) Object.assign(i.target, i.row); else S.expenses.tbl.rows.push(Object.assign(blank('expenses'), i.row, { ID: Core.newId('e') })); }); commit('expenses', { sync: false }); }
  else if (kind === 'trips') { use.forEach(i => { if (i.target) Object.assign(i.target, i.row); else S.trips.tbl.rows.push(Object.assign(blank('trips'), i.row)); }); commit('trips', { sync: false }); }
  else {
    let h = 0, c = 0;
    use.forEach(i => {
      if (i.type === 'hist') { upsertHist(i.row.date, i.row.cur, i.row.rate); h++; }
      else { const r = S.fx_current.tbl.rows.find(r => r['Currency'].toUpperCase() === i.row.cur); if (r) r['Rate to IDR'] = String(i.row.rate); else S.fx_current.tbl.rows.push({ Currency: i.row.cur, 'Rate to IDR': String(i.row.rate) }); c++; }
    });
    if (h) commit('fx_history', { sync: false });
    if (c) { setSetQuiet('fx_updated', todayStr()); commit('fx_current', { sync: false }); }
  }
  if (p.errors.length) log('warn', 'import', 'Imported ' + use.length + ' row(s) of ' + kind + ' (' + use.filter(i => i.action === 'update').length + ' updates); skipped ' + p.errors.length + ' invalid row(s)', p.errors.slice(0, 5).map(e => 'row ' + e.line + ': ' + e.msg).join(' | '));
  scheduleSync();
  return use.length;
}

/* ---------------- actions ---------------- */
const ACTIONS = {
  closeSheet: () => closeSheet(),
  phase0: () => { location.href = 'phase0.html'; },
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
  pickSub: t => { cbSet('f_sub', t.dataset.sub, true); updateCat(); },
  pickTag: t => { const inp = $('#f_tag'), parts = inp.value.split(/[;,]/); parts.pop(); const keep = parts.map(s => s.trim()).filter(Boolean); keep.push(t.dataset.t); inp.value = keep.join('; ') + '; '; inp.focus(); tagSuggest(); },
  billInfo: () => { const h = $('#billHelp'); h.hidden = !h.hidden; },
  setReport: t => setSet('report_currency', t.dataset.v),
  pieSel: t => { UI.pie = UI.pie === t.dataset.n ? null : t.dataset.n; renderPage(); },
  setTheme: t => setSet('theme', t.dataset.v),
  openImport: t => openImport(t.dataset.kind),
  addAcc: () => openAccount(null), editAcc: t => openAccount(Number(t.dataset.i)), saveAcc: t => saveAccount(t.dataset.i),
  delAcc: t => {
    const x = D.acc.find(y => y.i === Number(t.dataset.i)); if (!x) return;
    const n = S.balances.tbl.rows.filter(r => String(r['Account'] || '').trim().toLowerCase() === x.name.toLowerCase()).length;
    if (!confirm('Delete "' + x.name + '"' + (n ? ' and its ' + n + ' saved balance' + (n === 1 ? '' : 's') : '') + '?' + (n ? '\n\nTip: untick Active instead to keep the history.' : ''))) return;
    S.accounts.tbl.rows.splice(S.accounts.tbl.rows.indexOf(x.row), 1);
    if (n) { S.balances.tbl.rows = S.balances.tbl.rows.filter(r => String(r['Account'] || '').trim().toLowerCase() !== x.name.toLowerCase()); S.balances.dirty = true; S.balances.rev++; persistNow('balances'); }
    commit('accounts'); closeSheet();
  },
  fillPrev: () => {
    let n = 0;
    D.acc.filter(a => a.active).forEach(a => {
      const m = D.bal.get(a.name.toLowerCase()); if (!m || m.has(UI.ym)) return;
      let best = null; for (const k of m.keys()) if (k < UI.ym && (best === null || k > best)) best = k; if (!best) return;
      S.balances.tbl.rows.push(Object.assign(blankRow('balances'), { Month: UI.ym, Account: a.name, Amount: String(m.get(best).amt) })); n++;
    });
    if (!n) { toast('Nothing to fill - every account already has a balance or no earlier balance'); return; }
    commit('balances'); toast('Filled ' + n + ' balance' + (n === 1 ? '' : 's') + ' from earlier months - edit any that changed');
  },
  pkgTab: t => { UI.pkgTab = t.dataset.v; renderPage(); },
  addPkg: () => openPackage(null), editPkg: t => openPackage(Number(t.dataset.i)), savePkg: t => savePackage(t.dataset.i),
  expAdd: t => { const m = Number(t.dataset.m); $('#p_exp').value = m ? Core.addMonthsToDate(Core.parseDate($('#p_date').value) || todayStr(), m) : ''; },
  delPkg: t => {
    const p = D.pkgs.find(x => x.i === Number(t.dataset.i)); if (!p) return;
    if (!confirm('Delete package "' + p.name + '" and its ' + p.use.length + ' logged session(s)? The expense recorded at purchase is not deleted.')) return;
    S.package_usage.tbl.rows = S.package_usage.tbl.rows.filter(r => String(r['Package'] || '').trim().toLowerCase() !== p.id.toLowerCase()); S.package_usage.dirty = true; S.package_usage.rev++; persistNow('package_usage');
    S.packages.tbl.rows.splice(S.packages.tbl.rows.indexOf(p.row), 1); commit('packages'); closeSheet();
  },
  pkgUse: t => { const p = findPkg(t.dataset.id); if (p && p.info.state === 'active') logSession(p, todayStr(), ''); },
  pkgUseOn: t => openUse(t.dataset.id),
  saveUse: t => { const p = findPkg(t.dataset.id), d = Core.parseDate($('#u_date').value); if (!p) return; if (!d) { $('#u_err').textContent = 'Pick a valid date'; return; } const note = $('#u_note').value.trim(); closeSheet(); logSession(p, d, note); },
  pkgUseDel: t => { const k = Number(t.dataset.i); if (!S.package_usage.tbl.rows[k]) return; const [gone] = S.package_usage.tbl.rows.splice(k, 1); commit('package_usage'); toast('Session removed', 'Undo', () => { S.package_usage.tbl.rows.splice(Math.min(k, S.package_usage.tbl.rows.length), 0, gone); commit('package_usage'); }); },
  pkgExpire: t => { const p = findPkg(t.dataset.id); if (!p) return; if (!confirm('Mark "' + p.name + '" as expired?' + (p.info.left ? ' Its ' + p.info.left + ' unused session(s) will be forfeited.' : ''))) return; p.row['Status'] = 'Expired'; commit('packages'); },
  pkgReactivate: t => { const p = findPkg(t.dataset.id); if (!p) return; p.row['Status'] = ''; commit('packages'); },
  dlTpl: t => { const k = t.dataset.kind; download(Core.IMPORT[k].file, Core.templateText(k)); },
  impConfirm: () => { const u = impUsable().filter(i => i.action === 'update').length, n = applyImport(); closeSheet(); if (n) toast(u ? 'Added ' + (n - u) + ', updated ' + u + ' ✓' : 'Imported ' + n + ' row' + (n === 1 ? '' : 's') + ' ✓'); },
  impMode: t => { IMP.mode = t.dataset.v; impModeHelp(); if (IMP.text != null) previewImport(IMP.kind, IMP.text, IMP.file); },
  syncChip: () => { if (SYNC.state === 'local') go('settings'); else syncAll({ interactive: true, force: true }); },
  monthPrev: () => { UI.ym = Core.addMonths(UI.ym, -1); renderPage(); },
  monthNext: () => { UI.ym = Core.addMonths(UI.ym, 1); renderPage(); },
  monthNow: () => { UI.ym = D.nowYM; renderPage(); },
  setMonth: t => { UI.ym = t.dataset.ym; renderPage(); },
  openFilter: () => openFilter(),
  fToggle: t => { const sel = UI.filter[t.dataset.dim].sel, v = t.dataset.v, i = sel.indexOf(v); if (i >= 0) sel.splice(i, 1); else sel.push(v); saveFilter(); },
  fMode: t => { UI.filter[t.dataset.dim].mode = t.dataset.v; saveFilter(); },
  fBasis: t => { UI.filter.basis = t.dataset.v; saveFilter(); },
  clearFilter: () => { UI.filter = defaultFilter(); saveFilter(); },
  addTrip: () => openTrip(null), editTrip: t => openTrip(Number(t.dataset.i)), tripDetail: t => openTripDetail(Number(t.dataset.i)),
  tripView: t => { UI.tripView = t.dataset.v; renderPage(); },
  calPrev: () => { UI.calYM = Core.addMonths(UI.calYM, -1); renderPage(); }, calNext: () => { UI.calYM = Core.addMonths(UI.calYM, 1); renderPage(); }, calNow: () => { UI.calYM = D.nowYM; renderPage(); },
  saveTrip: t => {
    const name = $('#t_name').value.trim(), s = Core.parseDate($('#t_start').value), e = Core.parseDate($('#t_end').value);
    if (!name || !s || !e) { $('#t_err').textContent = 'Name, start and end date are required'; return; }
    if (e < s) { $('#t_err').textContent = 'End date is before the start date'; return; }
    const budRaw = $('#t_bud').value.trim(), bud = budRaw === '' ? null : Core.parseNum(budRaw);
    if (budRaw !== '' && (isNaN(bud) || bud < 0)) { $('#t_err').textContent = 'Budget must be a number (or leave it empty)'; return; }
    const tag = $('#t_tag').value.replace(/[;,|]/g, ' ').trim();
    const data = { 'Name': name, 'Start Date': s, 'End Date': e, 'Note': $('#t_note').value.trim(), 'Budget': bud === null ? '' : String(bud), 'Budget Currency': bud === null ? '' : cbVal('t_budcur'), 'Tag': tag };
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
    const d = Core.parseDate($('#h_date').value), c = cbVal('h_cur'), r = Core.parseNum($('#h_rate').value);
    if (!d || !c || !(r > 0)) { toast('Enter a date, currency and rate'); return; }
    upsertHist(d, c, r); commit('fx_history');
  },
  editCat: (t, e) => { if (e) e.preventDefault(); openCatEditor(t.dataset.id || null); },
  mdAll: t => { const on = t.dataset.v === '1'; D.allCats.filter(c => c.active).forEach(c => { if (on) UI.open.add('mc:' + c.id); else UI.open.delete('mc:' + c.id); }); renderPage(); },
  restoreCat: t => { S.categories.tbl.rows.forEach(r => { if (r['Category ID'] === t.dataset.id) r['Active'] = 'Y'; }); commit('categories'); toast('Category restored ✓'); },
  ceEmoji: () => { ceSync(); CE.emoji = !CE.emoji; renderCatEditor(false); },
  ceIcon: t => { const e = t.dataset.e || ($('#ce_emo') ? $('#ce_emo').value.trim() : ''); if (!e) return; ceSync(); CE.icon = e; CE.emoji = false; renderCatEditor(false); },
  ceAdd: () => {
    ceSync(); const n = CE.newText.trim(); if (!n) return;
    const dupe = CE.subs.find(x => !x.rm && x.name.trim().toLowerCase() === n.toLowerCase()), g = D.subMap.get(n.toLowerCase());
    if (dupe || (g && !CE.subs.some(x => x.id === g.id))) { CE.err = '“' + n + '” already exists' + (g ? ' under ' + g.cat : ''); renderCatEditor(false); return; }
    CE.subs.push({ id: Core.newId('sub'), name: n, orig: n, active: true, isNew: true, use: 0, rm: null }); CE.newText = ''; CE.err = ''; renderCatEditor(false); const f = $('#ce_new'); if (f) f.focus();
  },
  ceRm: t => {
    ceSync(); const i = Number(t.dataset.i), x = CE.subs[i]; if (!x) return;
    if (x.isNew) CE.subs.splice(i, 1); else if (!x.use) x.rm = { mode: 'delete' }; else CE.pending = i;
    CE.err = ''; renderCatEditor(false);
  },
  cePendNo: () => { ceSync(); CE.pending = null; renderCatEditor(false); },
  ceMoveGo: () => { const to = cbVal('ce_move'); if (!to) { ceSync(); CE.err = 'Pick the subcategory to move the expenses to'; renderCatEditor(false); return; } ceSync(); CE.subs[CE.pending].rm = { mode: 'move', to }; CE.pending = null; CE.err = ''; renderCatEditor(false); },
  ceArchGo: () => { ceSync(); CE.subs[CE.pending].rm = { mode: 'archive' }; CE.pending = null; CE.err = ''; renderCatEditor(false); },
  ceUndo: t => { ceRerender(); const x = CE.subs[Number(t.dataset.i)]; if (x) x.rm = null; renderCatEditor(false); },
  ceRestore: t => { ceSync(); const x = CE.subs[Number(t.dataset.i)]; if (x) x.active = true; renderCatEditor(false); },
  ceDel: () => { ceSync(); CE.delCat = true; CE.err = ''; renderCatEditor(false); },
  ceDelNo: () => { ceSync(); CE.delCat = false; renderCatEditor(false); },
  ceDelNow: () => ceFinishAll('delete'),
  ceDelMove: () => { const to = cbVal('ce_move'); if (!to) { ceSync(); CE.err = 'Pick the subcategory to move the expenses to'; renderCatEditor(false); return; } ceFinishAll('move', to); },
  ceArchCat: () => ceFinishAll('archive'),
  ceSave: () => { ceSync(); const er = ceValidate(); if (er) { CE.err = er; renderCatEditor(false); return; } ceApply(); },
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
  connect: () => { const v = $('#cid') ? $('#cid').value.trim() : (LS.get('clientId') || ''); if (v !== (LS.get('clientId') || '')) { if (v) LS.set('clientId', v); else LS.del('clientId'); AUTH.tc = null; } connectDrive(); },
  syncNow: () => syncAll({ interactive: true, force: true }),
  disconnect: () => { if (confirm('Disconnect from Google Drive? Data stays on this device and in Drive.')) disconnectDrive(); },
  dl: t => { const n = t.dataset.n; download(FILES[n].file, textOf(n)); },
  lockNow: () => lockNow(),
  lockChange: () => openPinSheet('change'),
  lockUnlock: async () => {
    const now = Date.now(); if (now < LOCK.until) { lockErr('Too many tries. Wait ' + Math.ceil((LOCK.until - now) / 1000) + ' s.'); return; }
    const inp = $('#lk_pin'), pin = inp ? inp.value : '';
    if (await pinCheck(pin)) { LOCK.fails = 0; hideLock(); render(); return; }
    LOCK.fails++; if (inp) { inp.value = ''; inp.focus(); }
    if (LOCK.fails >= 5) { LOCK.until = Date.now() + Math.min(300, 30 * (LOCK.fails - 4)) * 1000; lockErr('Wrong PIN. Wait ' + Math.ceil((LOCK.until - Date.now()) / 1000) + ' s before trying again.'); }
    else lockErr('Wrong PIN.');
  },
  lockSetupOk: async () => {
    const a = $('#lk_new').value, b = $('#lk_new2').value, p = pinProblem(a, b); if (p) { lockErr(p); return; }
    if (!lockCrypto()) { lockErr('This browser cannot hash PINs securely (it needs HTTPS).'); return; }
    await pinSave(a); hideLock(); render(); toast('PIN saved on this device');
  },
  lockForgot: async () => {
    if (!confirm('Forgot your PIN?\n\nThis clears this device\'s copy of your data and signs it out of Google Drive. Your data in Drive is not touched. Changes from this device that had not synced yet are lost.\n\nAfterwards, connect to Drive again to restore everything. Continue?')) return;
    try { await idb.clear(); } catch (e) {}
    ['lockHash', 'lockSalt', 'signedIn', 'email', 'folderId', 'lastSync'].forEach(k => LS.del(k)); location.reload();
  },
  lockSheetOk: async t => {
    const kind = t.dataset.k, cur = $('#lk_cur') ? $('#lk_cur').value : '', a = $('#lk_new') ? $('#lk_new').value : '', b = $('#lk_new2') ? $('#lk_new2').value : '';
    if (kind !== 'enable' && !(await pinCheck(cur))) { lockErr('The current PIN is wrong.'); return; }
    if (kind !== 'disable') { const p = pinProblem(a, b); if (p) { lockErr(p); return; } if (!lockCrypto()) { lockErr('This browser cannot hash PINs securely (it needs HTTPS).'); return; } await pinSave(a); }
    if (kind === 'enable') { setSet('lock', 'on'); if (!S.settings.tbl.rows.some(r => r['Key'] === 'lock_minutes')) setSet('lock_minutes', '5'); LOCK.last = Date.now(); }
    if (kind === 'disable') { setSet('lock', 'off'); LS.del('lockHash'); LS.del('lockSalt'); }
    closeSheet(); render(); toast(kind === 'enable' ? 'App lock is on' : kind === 'disable' ? 'App lock is off' : 'PIN changed');
  },
  updateApp: async () => {
    try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.unregister())); const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch (e) {}
    toast('Reloading the latest version…'); setTimeout(() => location.reload(), 500);   // your data is not touched
  },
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
  lockToggle: (t) => { const want = t.checked; t.checked = !want; openPinSheet(want ? 'enable' : 'disable'); },
  lockMins: t => setSet('lock_minutes', t.value),

  impFile: async el => {
    const f = el.files && el.files[0]; if (!f) return;
    try { previewImport(IMP.kind, await readFileText(f), f.name); }
    catch (e) { log('error', 'import', 'Could not read the file: ' + e.message, e.stack); const b = $('#impOut'); if (b) b.innerHTML = '<div class="err">Could not read that file: ' + esc(e.message) + '</div>'; }
  },
  impSkip: el => { IMP.skipDup = el.checked; renderImportPreview(); },
  impNum: el => { IMP.numMode = el.value; if (IMP.text != null) previewImport(IMP.kind, IMP.text, IMP.file); },
  pkgAsExp: el => { const b = $('#p_expbox'); if (b) b.hidden = !el.checked; },
  balIn: el => {
    const a = D.accMap.get(String(el.dataset.acc).toLowerCase()); if (!a) return;
    const raw = el.value.trim(), rows = S.balances.tbl.rows;
    const idx = rows.findIndex(r => Core.parseMonth(r['Month']) === UI.ym && String(r['Account'] || '').trim().toLowerCase() === a.name.toLowerCase());
    if (raw === '') { if (idx < 0) return; rows.splice(idx, 1); }
    else {
      const n = Core.parseNum(raw); if (isNaN(n)) { toast('"' + raw + '" is not a number'); el.value = idx >= 0 ? rows[idx]['Amount'] : ''; return; }
      if (Core.isAmbiguousNum(raw, false)) toast('"' + raw + '" read as ' + fmtNum(n) + ' - use a dot for decimals');
      if (idx >= 0) rows[idx]['Amount'] = String(n); else rows.push(Object.assign(blankRow('balances'), { Month: UI.ym, Account: a.name, Amount: String(n) }));
      el.value = String(n);
    }
    commit('balances', { render: false }); updateAssetsLive();
  },
  subChange: () => updateCat(), expPreview: () => updatePreview(), billToggle: () => syncBill(true),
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
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter && ACTIONS[e.target.dataset.enter]) { e.preventDefault(); ACTIONS[e.target.dataset.enter](e.target, e); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && sheetOpen()) closeSheet(); });
document.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS' && d.dataset.k) { if (d.open) UI.open.add(d.dataset.k); else UI.open.delete(d.dataset.k); } }, true);

/* ---------------- app lock ---------------- */
// A screen lock: the on/off choice and timing live in settings.csv (synced); the PIN hash stays on each device.
const LOCK = { locked: false, hiddenAt: 0, last: Date.now(), fails: 0, until: 0, mode: '' };
const lockOn = () => { const r = S.settings.tbl.rows.find(r => r['Key'] === 'lock'); return r ? r['Value'] === 'on' : !!LS.get('lockHash'); };
const lockHasPin = () => !!LS.get('lockHash');
const lockMins = () => { const n = Number(getSet('lock_minutes', '5')); return isNaN(n) || n < 0 ? 5 : n; };
const lockCrypto = () => (window.crypto && window.crypto.subtle && window.crypto.getRandomValues) ? window.crypto : null;
const toB64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
const fromB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function pinHash(pin, salt) {
  const c = lockCrypto(), k = await c.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return toB64(await c.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, k, 256));
}
async function pinSave(pin) { const salt = lockCrypto().getRandomValues(new Uint8Array(16)); LS.set('lockSalt', toB64(salt)); LS.set('lockHash', await pinHash(pin, salt)); }
async function pinCheck(pin) { try { return (await pinHash(pin, fromB64(LS.get('lockSalt')))) === LS.get('lockHash'); } catch (e) { return false; } }
function showLock(mode) {
  if (LOCK.mode === mode && $('#lockRoot')) return;
  LOCK.mode = mode; closeSheet();
  let el = $('#lockRoot'); if (!el) { el = document.createElement('div'); el.id = 'lockRoot'; document.body.appendChild(el); }
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = mode === 'setup'
    ? '<div class="lockbox"><div class="lk-ico">🔒</div><h2>Set a PIN for this device</h2><small>The app lock is on for your account. Choose a PIN or passcode (at least 4 characters) for this device. It is stored only here.</small>' +
      '<input type="password" id="lk_new" autocomplete="new-password" placeholder="New PIN / passcode" aria-label="New PIN"><input type="password" id="lk_new2" autocomplete="new-password" placeholder="Repeat it" aria-label="Repeat PIN"><div class="lockerr" id="lk_err" role="alert"></div><button class="btn pri" data-a="lockSetupOk" data-ok="1">Save and open</button></div>'
    : '<div class="lockbox"><div class="lk-ico">🔒</div><h2>PersonalDash is locked</h2><input type="password" id="lk_pin" autocomplete="current-password" placeholder="PIN / passcode" aria-label="PIN or passcode"><div class="lockerr" id="lk_err" role="alert"></div><button class="btn pri" data-a="lockUnlock" data-ok="1">Unlock</button><p><button class="linkbtn" data-a="lockForgot">Forgot PIN?</button></p></div>';
  document.body.classList.add('locked');
  setTimeout(() => { const i = $('#lk_pin') || $('#lk_new'); if (i) i.focus(); }, 30);
}
function hideLock() { const el = $('#lockRoot'); if (el) el.remove(); document.body.classList.remove('locked'); LOCK.mode = ''; LOCK.locked = false; LOCK.last = Date.now(); }
function lockCheck() {
  if (!lockOn()) {
    if (LOCK.mode || $('#lockRoot')) hideLock();
    if (LS.get('lockHash') && S.settings.tbl.rows.some(r => r['Key'] === 'lock')) { LS.del('lockHash'); LS.del('lockSalt'); }
    return;
  }
  if (!lockHasPin()) { showLock('setup'); return; }
  if (LOCK.locked) showLock('enter');
  else if (LOCK.mode === 'setup') hideLock();
}
function lockNow() { if (!lockOn() || !lockHasPin()) return; LOCK.locked = true; showLock('enter'); }
const lockErr = m => { const e = $('#lk_err'); if (e) e.textContent = m; };
const pinProblem = (a, b) => (!a || a.length < 4) ? 'Use at least 4 characters.' : a.length > 64 ? 'That is too long (64 max).' : a !== b ? 'The two entries do not match.' : '';
function openPinSheet(kind) {
  const f = (id, label, ac) => '<label class="f" for="' + id + '">' + label + '</label><input type="password" id="' + id + '" autocomplete="' + ac + '">';
  openSheet('<h3>' + (kind === 'enable' ? 'Turn on app lock' : kind === 'disable' ? 'Turn off app lock' : 'Change PIN') + '</h3>' +
    (kind === 'enable' ? '' : f('lk_cur', 'Current PIN / passcode', 'current-password')) +
    (kind === 'disable' ? '' : f('lk_new', 'New PIN / passcode (at least 4 characters)', 'new-password') + f('lk_new2', 'Repeat it', 'new-password')) +
    (kind === 'enable' && !lockCrypto() ? '<div class="note">This browser cannot hash PINs securely (it needs HTTPS). The lock cannot be turned on here.</div>' : '') +
    '<div class="lockerr" id="lk_err" role="alert"></div><div class="btnrow"><button class="btn" data-a="closeSheet">Cancel</button><button class="btn pri" data-a="lockSheetOk" data-k="' + kind + '">' + (kind === 'disable' ? 'Turn off' : 'Save') + '</button></div>', true);
}

/* ---------------- routing ---------------- */
function go(p) { location.hash = '#/' + p; }
function route() { const p = (location.hash.replace(/^#\/?/, '') || 'dashboard'); UI.page = PAGES[p] ? p : 'dashboard'; if (sheetOpen()) closeSheet(); render(); window.scrollTo(0, 0); }
window.addEventListener('hashchange', route);

/* ---------------- boot ---------------- */
async function boot() {
  try { await idb.open(); } catch (e) { setTimeout(() => log('error', 'store', 'Local storage (IndexedDB) is unavailable - data will only live in Drive and this session', e.message), 0); }
  for (const n of Object.keys(FILES)) await loadLocal(n);
  derive();
  LOCK.locked = lockOn() && lockHasPin();
  UI.page = PAGES[location.hash.replace(/^#\/?/, '')] ? location.hash.replace(/^#\/?/, '') : 'dashboard';
  const deepAdd = location.hash === '#/add';
  if (deepAdd) { UI.page = 'dashboard'; try { history.replaceState(null, '', location.pathname + location.search + '#/dashboard'); } catch (e) {} }
  render();
  if (deepAdd && ACTIONS.addExp) ACTIONS.addExp();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => { reg.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); }); }).catch(e => log('warn', 'pwa', 'Offline mode (service worker) unavailable: ' + e.message));
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) { let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; reloaded = true; if (!sheetOpen() && !LOCK.locked) { toast('Updated to the latest version'); setTimeout(() => location.reload(), 600); } }); }
  window.addEventListener('online', () => syncAll({ force: true }));
  window.addEventListener('offline', () => setSync('offline'));
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { flushAll(); LOCK.hiddenAt = Date.now(); return; }
    if (lockOn() && lockHasPin() && !LOCK.locked && LOCK.hiddenAt && Date.now() - LOCK.hiddenAt >= lockMins() * 60000) lockNow();
    LOCK.hiddenAt = 0;
    if (D.nowYM !== Core.ymOf(todayStr())) { derive(); render(); }
    if (Date.now() - (SYNC.last || 0) > 30000) syncAll();
  });
  setInterval(() => { if (document.visibilityState === 'visible') { renderTop(); syncAll(); } }, 60000);
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { LOCK.last = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => { if (document.visibilityState === 'visible' && lockOn() && lockHasPin() && !LOCK.locked && lockMins() > 0 && Date.now() - LOCK.last >= lockMins() * 60000) lockNow(); }, 15000);
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest && e.target.closest('#lockRoot')) { e.preventDefault(); const b = $('#lockRoot [data-ok]'); if (b) b.click(); } });
  SYNC.last = Number(LS.get('lastSync')) || null;
  if (!clientId()) setSync('local');
  else if (!LS.get('signedIn')) setSync('local');
  else syncAll();
}
window.PersonalDash = { S, D, UI, SYNC, LOCK, AUTH, syncAll, ACTIONS, log, derive, render, boot, go, previewImport, openImport, applyImport };   // handy for debugging in the browser console
boot().catch(e => { document.body.insertAdjacentHTML('afterbegin', '<pre style="color:#b91c1c;padding:12px">PersonalDash failed to start: ' + esc(e.stack || e.message) + '</pre>'); });
})();
