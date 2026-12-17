/* core.js - pure logic, no DOM. Browser: window.Core. Node: module.exports. */
(function (root) {
'use strict';
const Core = {};
const pad = n => String(n).padStart(2, '0');
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
Core.MON = MON;

/* ---------------- dates ---------------- */
Core.today = d => { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
Core.ymOf = s => String(s).slice(0, 7);
Core.daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
Core.eom = ym => ym + '-' + pad(Core.daysInMonth(ym));
Core.addMonths = (ym, k) => {
  let [y, m] = ym.split('-').map(Number);
  m += k; y += Math.floor((m - 1) / 12); m = (((m - 1) % 12) + 12) % 12 + 1;
  return y + '-' + pad(m);
};
Core.monthLabel = ym => { const [y, m] = ym.split('-'); return MON[+m - 1] + ' ' + y; };
Core.dayDiff = (a, b) => {
  const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((f(b) - f(a)) / 86400000);
};
/* Accepts yyyy-mm-dd, dd/mm/yyyy (day first!), dd-mm-yy, "5 Jan 2026". Returns ISO or null. */
Core.parseDate = function (s) {
  s = String(s == null ? '' : s).trim();
  if (!s) return null;
  let y, m, d, mt;
  if ((mt = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T\s].*)?$/))) { y = +mt[1]; m = +mt[2]; d = +mt[3]; }
  else if ((mt = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/))) { d = +mt[1]; m = +mt[2]; y = +mt[3]; if (y < 100) y += 2000; }
  else if ((mt = s.match(/^(\d{1,2})[\s,-]+([A-Za-z]{3,9})[\s,-]+(\d{2}|\d{4})$/))) {
    d = +mt[1]; y = +mt[3]; if (y < 100) y += 2000;
    m = MON.findIndex(x => x.toLowerCase() === mt[2].slice(0, 3).toLowerCase()) + 1;
    if (!m) return null;
  } else return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return y + '-' + pad(m) + '-' + pad(d);
};

/* ---------------- numbers ---------------- */
/* mode 'auto' (default): best guess. 'us': 1,234.56 (comma = thousands only). 'eu': 1.234,56 (dot = thousands only).
   Strict modes return NaN for anything that does not fit, so a wrong guess becomes a visible error, never a silent 1000x. */
Core.parseNum = function (v, mode) {
  if (typeof v === 'number') return v;
  mode = mode || 'auto';
  let s = String(v == null ? '' : v).trim();
  if (s === '') return NaN;
  const neg = s.indexOf('-') >= 0 || /^\(.*\)$/.test(s);
  s = s.replace(/[^\d.,]/g, '');
  if (!s || !/\d/.test(s)) return NaN;
  if (mode === 'us') {
    if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d+)?$/.test(s)) return NaN;
    s = s.replace(/,/g, '');
  } else if (mode === 'eu') {
    if (!/^(\d+|\d{1,3}(\.\d{3})+)?(,\d+)?$/.test(s)) return NaN;
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    const hasC = s.indexOf(',') >= 0, hasD = s.indexOf('.') >= 0;
    if (hasC && hasD) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');   // 14.088,12
      else s = s.replace(/,/g, '');                                                              // 14,088.12
    } else if (hasC) {
      const p = s.split(',');
      if (p.length > 2 || p[1].length === 3) s = s.replace(/,/g, '');   // 1,234 / 1,234,567
      else s = s.replace(',', '.');                                      // 12,5
    } else if (hasD) {
      if (s.split('.').length > 2) s = s.replace(/\./g, '');             // 1.234.567
    }
  }
  const n = Number(s);
  return isNaN(n) ? NaN : (neg ? -n : n);
};
/* A single separator followed by exactly 3 digits (1,234 / 13.562) can be read two ways. includeDot=false checks only
   the comma form, because stored files always use a dot for decimals. */
Core.isAmbiguousNum = function (v, includeDot) {
  const s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
  return (includeDot ? /^-?[1-9]\d{0,2}[.,]\d{3}$/ : /^-?[1-9]\d{0,2},\d{3}$/).test(s);
};

/* ---------------- CSV ---------------- */
function detectDelim(text) {
  const line = text.split(/\r?\n/)[0] || '';
  const c = { ',': 0, ';': 0, '\t': 0 }; let q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (!q && c[ch] !== undefined) c[ch]++; }
  return c[';'] > c[','] && c[';'] >= c['\t'] ? ';' : (c['\t'] > c[','] ? '\t' : ',');
}
Core.parseCSV = function (text, delim) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  delim = delim || detectDelim(text);
  const rows = []; let row = [], cell = '', inQ = false, i = 0; const n = text.length;
  while (i < n) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i += 2; continue; } inQ = false; i++; continue; }
      cell += c; i++; continue;
    }
    if (c === '"') { inQ = true; i++; continue; }
    if (c === delim) { row.push(cell); cell = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
    cell += c; i++;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0].trim() === ''));
};
const q = v => { v = String(v == null ? '' : v); return /[",\r\n]|^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
/* Always writes comma-separated, UTF-8 with BOM (so Excel shows accents correctly), CRLF. */
Core.toText = (cols, rows) => '\uFEFF' + [cols.map(q).join(',')].concat(rows.map(r => cols.map(c => q(r[c])).join(','))).join('\r\n') + '\r\n';

/* Table = {cols:[...], rows:[{col:value}]}. Columns matched by header name (case-insensitive),
   so reordering columns in Excel is fine. Unknown extra columns are preserved. */
Core.tableFromText = function (text, expected) {
  text = String(text || '');
  const rows = Core.parseCSV(text);
  if (!rows.length) return { cols: expected.slice(), rows: [], missingCols: [] };
  const header = rows[0].map(h => h.trim());
  const norm = h => h.toLowerCase().replace(/\s+/g, ' ');
  const idx = {};
  expected.forEach(c => { const i = header.findIndex(h => norm(h) === norm(c)); if (i >= 0) idx[c] = i; });
  if (!Object.keys(idx).length) throw new Error('Header row not recognised (expected columns: ' + expected.join(', ') + ')');
  const used = new Set(Object.values(idx));
  const extras = header.map((h, i) => ({ h, i })).filter(x => !used.has(x.i) && x.h !== '');
  const cols = expected.concat(extras.map(x => x.h));
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const src = rows[r], o = {};
    expected.forEach(c => { o[c] = idx[c] !== undefined ? String(src[idx[c]] == null ? '' : src[idx[c]]).trim() : ''; });
    extras.forEach(x => { o[x.h] = String(src[x.i] == null ? '' : src[x.i]).trim(); });
    if (cols.every(c => o[c] === '')) continue;
    out.push(o);
  }
  return { cols, rows: out, missingCols: expected.filter(c => !(c in idx)) };
};

/* 3-way row merge. base = last synced, local = this device, remote = Drive now.
   Edits count as remove+add, so edit/add/delete on different rows merge cleanly. */
Core.merge3 = function (base, local, remote, keyFn) {
  const cols = remote.cols.slice();
  [local.cols, base.cols].forEach(cs => cs.forEach(c => { if (!cols.includes(c)) cols.push(c); }));
  const s = r => cols.map(c => (r[c] == null ? '' : r[c])).join('\u0001');
  const count = rows => { const m = new Map(); rows.forEach(r => { const k = s(r); m.set(k, (m.get(k) || 0) + 1); }); return m; };
  const B = count(base.rows), L = count(local.rows);
  const removedLocal = new Map();
  B.forEach((n, k) => { const d = n - (L.get(k) || 0); if (d > 0) removedLocal.set(k, d); });
  const Bc = new Map(B), added = [];
  local.rows.forEach(r => { const k = s(r); if ((Bc.get(k) || 0) > 0) Bc.set(k, Bc.get(k) - 1); else added.push(r); });
  let out = []; const rem = new Map(removedLocal);
  remote.rows.forEach(r => { const k = s(r); if ((rem.get(k) || 0) > 0) { rem.set(k, rem.get(k) - 1); return; } out.push(r); });
  out = out.concat(added);
  if (keyFn) { // keyed tables: last one wins, keep first position
    const pos = new Map(), res = [];
    out.forEach(r => { const k = keyFn(r); if (pos.has(k)) res[pos.get(k)] = r; else { pos.set(k, res.length); res.push(r); } });
    out = res;
  }
  let removedN = 0; removedLocal.forEach(n => removedN += n);
  return { cols, rows: out, stats: { addedLocal: added.length, removedLocal: removedN } };
};

/* ---------------- FX ----------------
   Rates are stored as "IDR per 1 unit" (IDR = 1). Any pair is derived: A->B = rate[A] / rate[B].
   Current month (and future) uses the current table; past months use the month-end history for
   that month. If a past month has no history for a currency: nearest earlier month, else nearest
   later, else current rate. Those cases are flagged est=true so the UI can warn. */
Core.buildFx = function (curRows, histRows, nowYM) {
  const cur = { IDR: 1 }, hist = {}, bad = [];
  for (const r of curRows) {
    const c = String(r['Currency'] || '').trim().toUpperCase(); if (!c) continue;
    const v = Core.parseNum(r['Rate to IDR']);
    if (!(v > 0)) { bad.push('fx_current: bad rate for ' + c); continue; }
    if (c !== 'IDR') cur[c] = v;
  }
  for (const r of histRows) {
    const c = String(r['Currency'] || '').trim().toUpperCase(), d = Core.parseDate(r['Date']), v = Core.parseNum(r['Rate to IDR']);
    if (!c || !d || !(v > 0)) { bad.push('fx_history: bad row ' + [r['Date'], r['Currency'], r['Rate to IDR']].join(' / ')); continue; }
    if (c === 'IDR') continue;
    const ym = d.slice(0, 7), h = hist[c] || (hist[c] = {});
    if (!h[ym] || h[ym].date <= d) h[ym] = { date: d, rate: v };
  }
  const yms = {}; Object.keys(hist).forEach(c => yms[c] = Object.keys(hist[c]).sort());
  function rateAt(c, ym) {
    if (c === 'IDR') return { rate: 1, est: false };
    if (ym >= nowYM) return cur[c] ? { rate: cur[c], est: false } : null;
    const h = hist[c];
    if (h && h[ym]) return { rate: h[ym].rate, est: false };
    if (h) {
      let best = null; for (const k of yms[c]) { if (k < ym) best = k; else break; }
      if (best) return { rate: h[best].rate, est: true };
      return { rate: h[yms[c][0]].rate, est: true };
    }
    return cur[c] ? { rate: cur[c], est: true } : null;
  }
  const cache = new Map();
  function factor(from, to, ym) {
    const key = from + '>' + to + '@' + ym;
    if (cache.has(key)) return cache.get(key);
    const a = rateAt(from, ym), b = rateAt(to, ym);
    const out = a && b ? { f: a.rate / b.rate, est: a.est || b.est } : null;
    cache.set(key, out); return out;
  }
  return { factor, rateAt, cur, hist, bad };
};

/* ---------------- expenses ---------------- */
Core.splitTags = s => String(s || '').split(/[;|,]/).map(t => t.trim()).filter(Boolean);
Core.normExpense = function (r) {
  const date = Core.parseDate(r['Date']), amt = Core.parseNum(r['Amount']);
  const braw = String(r['Billed Amount'] || '').trim(), bn = braw === '' ? null : Core.parseNum(braw);
  const e = {
    row: r, date, ym: date ? date.slice(0, 7) : null, cat: r['Category'] || '', sub: r['Subcategory'] || '',
    cur: String(r['Currency'] || '').trim().toUpperCase(), amt,
    bill: (bn !== null && !isNaN(bn)) ? bn : null, billCur: String(r['Billed Currency'] || '').trim().toUpperCase(),
    pay: r['Payment Type'] || '', channel: r['Channel'] || '', note: r['Note'] || '', tags: Core.splitTags(r['Tag']),
    issue: null, tot: null, bil: null, est: false, missingRate: null
  };
  if (!date) e.issue = 'invalid date'; else if (isNaN(amt)) e.issue = 'invalid amount'; else if (!e.cur) e.issue = 'missing currency';
  return e;
};
Core.convertExpense = function (e, fx, target) {
  if (e.issue) return e;
  const f = fx.factor(e.cur, target, e.ym);
  if (!f) { e.missingRate = e.cur; return e; }
  e.tot = e.amt * f.f; e.est = f.est;
  if (e.bill !== null) {
    const bc = e.billCur || target, fb = fx.factor(bc, target, e.ym);
    if (fb) { e.bil = e.bill * fb.f; if (fb.est) e.est = true; } else e.missingRate = bc;
  } else e.bil = e.tot;
  return e;
};

/* ---------------- files + seed data ---------------- */
Core.FILES = {
  settings:      { file: 'settings.csv',      cols: ['Key', 'Value'],                    key: r => r['Key'] },
  categories:    { file: 'categories.csv',    cols: ['Category', 'Subcategory', 'Icon'], key: r => (r['Subcategory'] || '').toLowerCase() },
  currencies:    { file: 'currencies.csv',    cols: ['Currency', 'Default'],             key: r => (r['Currency'] || '').toUpperCase() },
  payment_types: { file: 'payment_types.csv', cols: ['Payment Type'],                    key: r => (r['Payment Type'] || '').toLowerCase() },
  fx_current:    { file: 'fx_current.csv',    cols: ['Currency', 'Rate to IDR'],         key: r => (r['Currency'] || '').toUpperCase() },
  fx_history:    { file: 'fx_history.csv',    cols: ['Date', 'Currency', 'Rate to IDR'], key: r => (r['Date'] || '') + '|' + (r['Currency'] || '').toUpperCase() },
  accounts:      { file: 'accounts.csv',      cols: ['Name', 'Country', 'Bank', 'Type', 'Currency', 'Note', 'Active'], key: r => (r['Name'] || '').toLowerCase() },
  balances:      { file: 'balances.csv',      cols: ['Month', 'Account', 'Amount'],      key: r => (Core.parseMonth(r['Month']) || r['Month'] || '') + '|' + (r['Account'] || '').toLowerCase() },
  packages:      { file: 'packages.csv',      cols: ['ID', 'Name', 'Provider', 'Purchase Date', 'Sessions', 'Expiry Date', 'Price', 'Currency', 'Status', 'Note'], key: r => r['ID'] },
  package_usage: { file: 'package_usage.csv', cols: ['Date', 'Package', 'Note'],         key: null },
  trips:         { file: 'trips.csv',         cols: ['Name', 'Start Date', 'End Date', 'Note'], key: null },
  expenses:      { file: 'expenses.csv',      cols: ['Date', 'Category', 'Subcategory', 'Currency', 'Amount', 'Billed Amount', 'Billed Currency', 'Payment Type', 'Channel', 'Note', 'Tag'], key: null },
  error_log:     { file: 'error_log.csv',     cols: ['Timestamp', 'Device', 'Level', 'Area', 'Message', 'Detail'], key: null }
};

Core.DEFAULTS = {
  categories: [
    ['Beauty', '💄', ['Beauty Products', 'Hair Care', 'Facial', 'Nail Art']],
    ['Bills and Utilities', '🧾', ['Phone Bill', 'Rental', 'Internet', 'Insurance', 'Tax', 'Gas', 'Electricity', 'Apartment Maintenance', 'Important Documents']],
    ['Donation', '🤝', ['Tips', 'Charity']],
    ['Entertainment', '🎮', ['Game', 'Board Game', 'Concert', 'Event/Show', 'Misc Entertainment', 'Book', 'Subscription-Book', 'Subscription-Music', 'Subscription-Movie', 'Attraction', 'Figura']],
    ['Family', '👨‍👩‍👧', ["Family's Gift", 'Fam - Treat Food', 'Fam - Treat Transport', 'Mama Papa Health']],
    ['Food', '🍜', ['Restaurant', 'Hawker/Kopitiam', 'Café', 'Snacks', 'Alcohol', 'Groceries']],
    ['Friends', '🧑‍🤝‍🧑', ["Friend's Gift", 'Friend - Treat Food']],
    ['Health', '🏥', ['Doctor', 'Dental', 'Medicine', 'Exercise', 'Spa', 'Supplement', 'Personal Care']],
    ['Home', '🏠', ['Home Improvement', 'Furniture', 'Home Appliance', 'Cleaning Supplies', 'Home Accessories']],
    ['Love', '❤️', ['Mwa Mwa Gift', 'Eat with Ebi', 'Travel with Ebi', 'Exercise with Ebi', 'Event with Ebi', 'Misc with Ebi']],
    ['Saving', '🏦', ['Endowment', 'Wedding', 'Emergency Fund', 'Investment']],
    ['Shopping', '🛍️', ['Clothing', 'Electronics', 'Household', 'Misc Shopping', 'Accessory', 'Shoes']],
    ['Transportation', '🚇', ['Bus/MRT', 'Taxi', 'Motorbike']],
    ['Travel', '✈️', ['Flight', 'Cruise', 'Hotel', 'Travel Expenses', 'Ferry']]
  ],
  currencies: ['IDR', 'SGD', 'MYR', 'THB', 'CNY', 'KRW', 'HKD'],
  defaultCurrency: 'SGD',
  payments: ['BCA Account', 'BCA CC', 'Cash', 'DBS Account', 'DBS CC', 'Food App', 'Google Pay', 'GrabPay', 'Maribank Account', 'Maribank CC', 'OCBC CC', 'SC CC', 'Seabank Account', 'ShopeePay', 'UOB Account', 'UOB CC'],
  fxCurrent: { IDR: 1, SGD: 14088.12, THB: 540.10, MYR: 4393.60, CNY: 2738.92, KRW: 13.562, HKD: 2346.46 },
  fxHistory: [
    ['2025-05-30', 'SGD', 12608.39], ['2025-05-30', 'THB', 495.29], ['2025-05-30', 'MYR', 3822.77],
    ['2025-06-30', 'SGD', 12760.44], ['2025-06-30', 'THB', 500.15], ['2025-06-30', 'MYR', 3851.45], ['2025-06-30', 'CNY', 2265.46],
    ['2025-07-31', 'SGD', 12669.44], ['2025-07-31', 'THB', 501.83], ['2025-07-31', 'MYR', 3852.46], ['2025-07-31', 'CNY', 2284.50]
  ]
};
Core.seedRows = function (name) {
  const D = Core.DEFAULTS;
  switch (name) {
    case 'settings': return [{ Key: 'report_currency', Value: 'SGD' }, { Key: 'widgets', Value: 'trip,summary,assets,packages,trend,categories' }, { Key: 'theme', Value: 'pink' }];
    case 'categories': { const o = []; D.categories.forEach(([c, ic, subs]) => subs.forEach(s => o.push({ Category: c, Subcategory: s, Icon: ic }))); return o; }
    case 'currencies': return D.currencies.map(c => ({ Currency: c, Default: c === D.defaultCurrency ? 'Y' : '' }));
    case 'payment_types': return D.payments.map(p => ({ 'Payment Type': p }));
    case 'fx_current': return Object.keys(D.fxCurrent).map(c => ({ Currency: c, 'Rate to IDR': String(D.fxCurrent[c]) }));
    case 'fx_history': return D.fxHistory.map(([d, c, r]) => ({ Date: d, Currency: c, 'Rate to IDR': String(r) }));
    default: return [];
  }
};

/* ---------------- Phase 2: months, assets, packages ---------------- */
/* Accepts 2026-12, 12/2026, Dec-26 (what Excel turns "2026-12" into), December 2026, or any full date. Returns "yyyy-mm" or null. */
Core.parseMonth = function (s) {
  s = String(s == null ? '' : s).trim(); if (!s) return null;
  const ok = (y, m) => (m >= 1 && m <= 12 && y >= 1900 && y < 2200) ? y + '-' + pad(m) : null;
  let m;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})$/))) return ok(+m[1], +m[2]);
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{4})$/))) return ok(+m[2], +m[1]);
  if ((m = s.match(/^([A-Za-z]{3,9})[\s.,-]+(\d{2}|\d{4})$/))) {
    const mo = MON.findIndex(x => x.toLowerCase() === m[1].slice(0, 3).toLowerCase()) + 1; let y = +m[2]; if (y < 100) y += 2000;
    return mo ? ok(y, mo) : null;
  }
  const d = Core.parseDate(s); return d ? d.slice(0, 7) : null;
};
/* accounts: [{name,cur,active,...}], bal: Map(lowercase account name -> Map(ym -> {amt})).
   An active account with no balance for the month carries its latest earlier balance forward (flagged carried).
   Closed (inactive) accounts count only in months where they have an explicit balance. */
Core.assetsAt = function (accounts, bal, ym, fx, report) {
  const items = [], missing = []; let total = 0, est = false, unconv = 0, carried = 0;
  for (const a of accounts) {
    const m = bal.get(a.name.toLowerCase()); let ent = m && m.get(ym), from = ym, isCarried = false;
    if (!ent && a.active && m) {
      let best = null; for (const k of m.keys()) if (k < ym && (best === null || k > best)) best = k;
      if (best) { ent = m.get(best); from = best; isCarried = true; }
    }
    if (!ent) { if (a.active) missing.push(a); continue; }
    const f = fx.factor(a.cur, report, ym); let conv = null, e = false;
    if (f) { conv = ent.amt * f.f; e = f.est; total += conv; if (e) est = true; } else unconv++;
    if (isCarried) carried++;
    items.push({ acc: a, amt: ent.amt, conv, carried: isCarried, from, est: e });
  }
  return { items, total, est, unconv, carried, missing };
};
Core.assetTrend = (accounts, bal, months, fx, report) => months.map(ym => Core.assetsAt(accounts, bal, ym, fx, report).total);

/* package state: active | completed (all sessions used) | expired (marked by you) | lapsed (expiry date passed) */
Core.packageInfo = function (p, used, today) {
  const total = parseInt(p['Sessions'], 10) || 0, exp = Core.parseDate(p['Expiry Date']);
  const manual = /^expired/i.test(String(p['Status'] || '').trim());
  let state = 'active';
  if (total > 0 && used >= total) state = 'completed'; else if (manual) state = 'expired'; else if (exp && today > exp) state = 'lapsed';
  return { total, used, left: Math.max(0, total - used), exp, days: exp ? Core.dayDiff(today, exp) : null, state, over: total > 0 && used > total };
};
Core.makePackageId = function (name, date, existing) {
  const slug = String(name || 'package').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'package';
  const base = slug + '-' + (date || ''); let id = base, k = 2; const set = new Set(existing.map(x => String(x).toLowerCase()));
  while (set.has(id.toLowerCase())) id = base + '-' + (k++); return id;
};
Core.guessSubcategory = function (name, subMap) {
  const n = String(name || '').toLowerCase(); const pick = s => subMap.has(s.toLowerCase()) ? subMap.get(s.toLowerCase()).sub : null;
  return (/facial/.test(n) && pick('Facial')) || (/nail/.test(n) && pick('Nail Art')) || (/hair/.test(n) && pick('Hair Care')) ||
    (/gym|fitness|yoga|pilates|swim|exercise|trainer|class/.test(n) && pick('Exercise')) || (/spa|massage/.test(n) && pick('Spa')) || pick('Beauty Products') || '';
};
Core.addMonthsToDate = function (date, k) {
  const [y, m, d] = date.split('-').map(Number); const t = new Date(y, m - 1 + k, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(Math.min(d, last));
};

/* ---------------- CSV import (adds rows, never replaces) ----------------
   Lines whose first filled cell starts with "#" are comments and are skipped, so the
   template can carry examples: delete the "#" to turn an example into a real row. */
Core.IMPORT = {
  expenses: {
    label: 'Expenses', file: 'personaldash_template_expenses.csv', read: Core.FILES.expenses.cols, required: ['Date', 'Subcategory', 'Amount'],
    tpl: ['Date', 'Subcategory', 'Currency', 'Amount', 'Billed Amount', 'Billed Currency', 'Payment Type', 'Channel', 'Note', 'Tag'],
    example: [
      ['#2026-12-17', 'Café', 'SGD', '6.80', '', '', 'DBS CC', 'Starbucks', 'flat white', 'work'],
      ['#17/12/2026', 'Hotel', 'THB', '3500', '135.20', 'SGD', 'OCBC CC', 'Agoda', '2 nights', 'Bangkok; trip'],
      ['# Delete the leading # to turn an example into a real row. Category is filled in automatically. Dates: 2026-12-17 or 17/12/2026 (day first). Billed Amount/Currency only if your statement differs.']
    ]
  },
  trips: {
    label: 'Trips', file: 'personaldash_template_trips.csv', read: Core.FILES.trips.cols, required: ['Name', 'Start Date'],
    tpl: ['Name', 'Start Date', 'End Date', 'Note'],
    example: [['#Tokyo', '2027-01-09', '2027-01-14', 'Cherry blossom'], ['# Delete the leading # to use a row. End Date is optional (defaults to the start date).']]
  },
  fx: {
    label: 'FX rates', file: 'personaldash_template_fx_rates.csv', read: Core.FILES.fx_history.cols, required: ['Currency', 'Rate to IDR'],
    tpl: ['Date', 'Currency', 'Rate to IDR'],
    example: [['#2026-11-30', 'THB', '540.10'], ['#', 'KRW', '13.562'],
      ['# Rate = how many IDR for 1 unit of the currency. A row WITH a date sets that month-end rate in the history. A row with the Date BLANK updates the CURRENT rate. Delete the leading # to use a row.']]
  }
};
Core.templateText = function (kind) {
  const s = Core.IMPORT[kind];
  return Core.toText(s.tpl, s.example.map(a => { const o = {}; s.tpl.forEach((c, i) => o[c] = a[i] == null ? '' : a[i]); return o; }));
};
Core.expenseSig = function (r) {
  const a = Core.parseNum(r['Amount']);
  return [Core.parseDate(r['Date']) || String(r['Date'] || '').trim(), String(r['Subcategory'] || '').trim().toLowerCase(), String(r['Currency'] || '').trim().toUpperCase(),
    isNaN(a) ? String(r['Amount'] || '').trim() : String(a), String(r['Payment Type'] || '').trim().toLowerCase(), String(r['Channel'] || '').trim().toLowerCase(),
    String(r['Note'] || '').trim().toLowerCase(), Core.splitTags(r['Tag']).map(t => t.toLowerCase()).join(';')].join('|');
};
Core.tripSig = r => String(r['Name'] || '').trim().toLowerCase() + '|' + (Core.parseDate(r['Start Date']) || '') + '|' + (Core.parseDate(r['End Date']) || Core.parseDate(r['Start Date']) || '');
/* ctx: {subMap: Map(lower sub -> {cat,sub}), currencies:[], pays:[], defaultCur, report, existing:[raw rows] (expenses/trips),
         fxCur:{CUR:rate}, fxHist:[raw rows]}  ->  {fatal, items:[{line,row,dup,warns,...}], errors:[{line,msg}]} */
Core.prepareImport = function (kind, text, ctx) {
  const out = { kind, items: [], errors: [], fatal: null, ambiguous: [] }, spec = Core.IMPORT[kind], mode = ctx.numMode || 'auto';
  const pn = (v, line) => { if (mode === 'auto' && Core.isAmbiguousNum(v, true)) out.ambiguous.push({ line, value: String(v).trim(), read: Core.parseNum(v, 'auto') }); return Core.parseNum(v, mode); };
  let tb;
  try { tb = Core.tableFromText(text, spec.read); } catch (e) { out.fatal = 'This file does not look like the ' + spec.label + ' template. ' + e.message; return out; }
  const miss = spec.required.filter(c => tb.missingCols.includes(c));
  if (miss.length) { out.fatal = 'Missing required column(s): ' + miss.join(', ') + '. Download the template to see the expected layout.'; return out; }
  const isComment = r => { const f = spec.read.map(c => r[c]).find(v => v !== ''); return f !== undefined && f.charAt(0) === '#'; };
  const upper = s => String(s || '').trim().toUpperCase();
  let cnt = new Map(), line = 1;
  if (kind === 'expenses') (ctx.existing || []).forEach(r => { const k = Core.expenseSig(r); cnt.set(k, (cnt.get(k) || 0) + 1); });
  if (kind === 'trips') (ctx.existing || []).forEach(r => { const k = Core.tripSig(r); cnt.set(k, (cnt.get(k) || 0) + 1); });
  const histMap = new Map();
  if (kind === 'fx') (ctx.fxHist || []).forEach(r => { const d = Core.parseDate(r['Date']), c = upper(r['Currency']), v = Core.parseNum(r['Rate to IDR']); if (d && c && v > 0) histMap.set(d.slice(0, 7) + '|' + c, v); });
  const sameRate = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

  for (const r of tb.rows) {
    line++;
    if (isComment(r)) continue;
    if (kind === 'expenses') {
      const date = Core.parseDate(r['Date']), amt = pn(r['Amount'], line), sub = String(r['Subcategory'] || '').trim(), errs = [], warns = [];
      if (!date) errs.push('invalid date "' + r['Date'] + '"');
      if (isNaN(amt)) errs.push('invalid amount "' + r['Amount'] + '"'); else if (amt === 0) errs.push('amount is zero');
      if (!sub) errs.push('missing subcategory');
      let bill = null; if (String(r['Billed Amount']).trim() !== '') { bill = pn(r['Billed Amount'], line); if (isNaN(bill)) errs.push('invalid billed amount "' + r['Billed Amount'] + '"'); }
      const cur = upper(r['Currency']) || ctx.defaultCur;
      if (!/^[A-Z]{3}$/.test(cur)) errs.push('invalid currency "' + r['Currency'] + '"');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      if (!ctx.currencies.includes(cur)) warns.push('currency ' + cur + ' is not in Master data');
      const m = ctx.subMap.get(sub.toLowerCase()); if (!m) warns.push('subcategory "' + sub + '" is not in Master data');
      const pay = String(r['Payment Type'] || '').trim(), pm = ctx.pays.find(p => p.toLowerCase() === pay.toLowerCase());
      if (pay && !pm) warns.push('payment type "' + pay + '" is not in Master data');
      let bcur = upper(r['Billed Currency']); if (bill === null) bcur = ''; else if (!bcur) bcur = ctx.report;
      const row = { 'Date': date, 'Category': m ? m.cat : String(r['Category'] || '').trim(), 'Subcategory': m ? m.sub : sub, 'Currency': cur, 'Amount': String(amt), 'Billed Amount': bill === null ? '' : String(bill), 'Billed Currency': bcur, 'Payment Type': pm || pay, 'Channel': r['Channel'] || '', 'Note': r['Note'] || '', 'Tag': Core.splitTags(r['Tag']).join('; ') };
      const k = Core.expenseSig(row), dup = (cnt.get(k) || 0) > 0; if (dup) cnt.set(k, cnt.get(k) - 1);
      out.items.push({ line, row, dup, warns });
    } else if (kind === 'trips') {
      const name = String(r['Name'] || '').trim(), s = Core.parseDate(r['Start Date']), eRaw = String(r['End Date'] || '').trim(), e = eRaw ? Core.parseDate(eRaw) : s, errs = [];
      if (!name) errs.push('missing name'); if (!s) errs.push('invalid start date "' + r['Start Date'] + '"'); if (eRaw && !e) errs.push('invalid end date "' + eRaw + '"');
      if (s && e && e < s) errs.push('end date is before the start date');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      const row = { 'Name': name, 'Start Date': s, 'End Date': e, 'Note': r['Note'] || '' };
      const k = Core.tripSig(row), dup = (cnt.get(k) || 0) > 0; if (dup) cnt.set(k, cnt.get(k) - 1);
      out.items.push({ line, row, dup, warns: [] });
    } else {
      const c = upper(r['Currency']), v = pn(r['Rate to IDR'], line), dRaw = String(r['Date'] || '').trim(), d = dRaw ? Core.parseDate(dRaw) : null, errs = [], warns = [];
      if (!/^[A-Z]{3}$/.test(c)) errs.push('invalid currency "' + r['Currency'] + '"'); else if (c === 'IDR') errs.push('IDR is always 1 - nothing to import');
      if (!(v > 0)) errs.push('invalid rate "' + r['Rate to IDR'] + '"');
      if (dRaw && !d) errs.push('invalid date "' + dRaw + '"');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      if (!ctx.currencies.includes(c)) warns.push('currency ' + c + ' is not in Master data yet (rate is stored; add the currency to use it)');
      let old, action;
      if (d) { old = histMap.get(d.slice(0, 7) + '|' + c); histMap.set(d.slice(0, 7) + '|' + c, v); } else { old = (ctx.fxCur || {})[c]; }
      action = old === undefined ? 'add' : (sameRate(v, old) ? 'same' : 'update');
      if (action === 'update') warns.push('replaces existing rate ' + old);
      out.items.push({ line, type: d ? 'hist' : 'cur', row: { date: d, cur: c, rate: v }, dup: action === 'same', action, warns });
    }
  }
  return out;
};

if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
