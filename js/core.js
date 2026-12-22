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

/* ---------------- IDs (so renames are not confused with delete + add) ---------------- */
Core.slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x';
Core.newId = prefix => prefix + '-' + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
Core.isActiveFlag = v => !/^(n|no|0|false|inactive|archived)/i.test(String(v || '').trim());
/* Gives every categories.csv row a Category ID and Subcategory ID (old 3-column files get them on first load).
   IDs are derived from the names, so two devices migrating the same file produce identical IDs. Returns true if anything changed. */
Core.assignCategoryIds = function (rows) {
  let changed = false; const catId = new Map(), used = new Set();
  rows.forEach(r => { const c = (r['Category'] || '').trim().toLowerCase(); if (r['Category ID'] && c && !catId.has(c)) catId.set(c, r['Category ID']); if (r['Subcategory ID']) used.add(r['Subcategory ID']); });
  const usedCat = new Set(catId.values());
  rows.forEach(r => {
    const c = (r['Category'] || '').trim(), sName = (r['Subcategory'] || '').trim(); if (!c || !sName) return;
    const ck = c.toLowerCase();
    if (!catId.has(ck)) { let id = 'cat-' + Core.slug(c), n = 2; while (usedCat.has(id)) id = 'cat-' + Core.slug(c) + '-' + n++; usedCat.add(id); catId.set(ck, id); }
    if (r['Category ID'] !== catId.get(ck)) { r['Category ID'] = catId.get(ck); changed = true; }
    if (!r['Subcategory ID']) { let id = 'sub-' + Core.slug(sName), n = 2; while (used.has(id)) id = 'sub-' + Core.slug(sName) + '-' + n++; used.add(id); r['Subcategory ID'] = id; changed = true; }
    if (r['Active'] !== 'N' && r['Active'] !== 'Y') { const v = Core.isActiveFlag(r['Active']) ? 'Y' : 'N'; r['Active'] = v; changed = true; }
  });
  return changed;
};
Core.hash36 = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
/* Gives every expense row an ID. Old rows get a content-based ID (+ occurrence number), so devices agree; duplicates of an ID are re-issued. */
Core.assignExpenseIds = function (rows) {
  let changed = false; const seen = new Set(), occ = new Map();
  rows.forEach(r => { const id = (r['ID'] || '').trim(); if (id && !seen.has(id)) seen.add(id); });
  const first = new Set();
  rows.forEach(r => {
    let id = (r['ID'] || '').trim();
    if (id && !first.has(id)) { first.add(id); if (r['ID'] !== id) { r['ID'] = id; } return; }
    const base = Core.hash36(['Date', 'Subcategory', 'Currency', 'Amount', 'Payment Type', 'Channel', 'Note', 'Tag'].map(c => String(r[c] || '').trim()).join('|'));
    let n = (occ.get(base) || 0) + 1, nid;
    do { nid = 'e' + base + (n > 1 ? '-' + n : ''); n++; } while (seen.has(nid));
    occ.set(base, n - 1); seen.add(nid); first.add(nid); r['ID'] = nid; changed = true;
  });
  return changed;
};

/* ---------------- FX ----------------
   Rates are stored as "IDR per 1 unit" (IDR = 1). Any pair is derived: A->B = rate[A] / rate[B].
   Current month (and future) uses the current table; past months use the month-end history for
   that month. If a past month has no history for a currency: nearest earlier month, else nearest
   later, else current rate. Those cases are flagged est=true so the UI can warn. */
Core.buildFx = function (curRows, histRows, nowYM) {
  const cur = { IDR: 1 }, curS = {}, hist = {}, bad = [];
  const num = v => { const n = Core.parseNum(v); return n > 0 ? n : 0; };
  for (const r of curRows) {
    const c = String(r['Currency'] || '').trim().toUpperCase(); if (!c) continue;
    const v = num(r['Rate to IDR']), s = num(r['Rate to SGD']);
    if (!v && !s) { bad.push('fx_current: bad rate for ' + c); continue; }
    if (c !== 'IDR' && v) cur[c] = v;
    if (c !== 'SGD' && s) curS[c] = s;
  }
  for (const r of histRows) {
    const c = String(r['Currency'] || '').trim().toUpperCase(), d = Core.parseDate(r['Date']), v = num(r['Rate to IDR']), s = num(r['Rate to SGD']);
    if (!c || !d || (!v && !s)) { bad.push('fx_history: bad row ' + [r['Date'], r['Currency'], r['Rate to IDR'], r['Rate to SGD']].join(' / ')); continue; }
    const ym = d.slice(0, 7), h = hist[c] || (hist[c] = {});
    if (!h[ym] || h[ym].date <= d) h[ym] = { date: d, rate: c === 'IDR' ? 1 : v, rateS: c === 'SGD' ? 0 : s };
  }
  const yms = {}; Object.keys(hist).forEach(c => yms[c] = Object.keys(hist[c]).sort());
  function rateAt(c, ym) {
    if (ym >= nowYM || c === 'IDR') {
      if (c === 'IDR') { const h = hist.IDR && hist.IDR[ym]; return { rate: 1, rateS: ym >= nowYM ? (curS.IDR || 0) : (h ? h.rateS : 0), est: false }; }
      return (cur[c] || curS[c]) ? { rate: cur[c] || 0, rateS: curS[c] || 0, est: false } : null;
    }
    const h = hist[c];
    if (h && h[ym]) return { rate: h[ym].rate, rateS: h[ym].rateS, est: false };
    if (h) {
      let best = null; for (const k of yms[c]) { if (k < ym) best = k; else break; }
      const k = best || yms[c][0];
      return { rate: h[k].rate, rateS: h[k].rateS, est: true };
    }
    return (cur[c] || curS[c]) ? { rate: cur[c] || 0, rateS: curS[c] || 0, est: true } : null;
  }
  const cache = new Map();
  /* A -> IDR uses A's own "to IDR" rate and A -> SGD uses A's own "to SGD" rate, both typed by you (no forced inverse).
     Any other pair is derived through IDR. */
  function factor(from, to, ym) {
    const key = from + '>' + to + '@' + ym;
    if (cache.has(key)) return cache.get(key);
    const a = rateAt(from, ym), b = rateAt(to, ym);
    let out = null;
    if (a && b) {
      if (from === to) out = { f: 1, est: a.est || b.est };
      else if (to === 'IDR') out = a.rate ? { f: a.rate, est: a.est } : null;
      else if (to === 'SGD' && a.rateS) out = { f: a.rateS, est: a.est };
      else if (a.rate && b.rate) out = { f: a.rate / b.rate, est: a.est || b.est };
    }
    cache.set(key, out); return out;
  }
  return { factor, rateAt, cur, curS, hist, bad };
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

/* ---------------- trips: which expenses belong to which trip ----------------
   1) an expense carrying a trip's Tag belongs to that trip (even outside its dates; if several trips share the tag, the one
      containing the date, else the nearest);  2) otherwise an expense dated inside a trip belongs to it (if trips overlap, the later start wins).
   trips: [{i, start, end, tag}], exps: normalised expenses. Returns Map(trip.i -> [expense]). */
Core.attributeToTrips = function (trips, exps) {
  const by = new Map(trips.map(t => [t.i, []])), tagMap = new Map();
  trips.forEach(t => { if (t.tag) { const k = t.tag.toLowerCase(); if (!tagMap.has(k)) tagMap.set(k, []); tagMap.get(k).push(t); } });
  exps.forEach(e => {
    if (e.issue || !e.date) return;
    let hit = null;
    for (const tg of e.tags || []) {
      const c = tagMap.get(String(tg).toLowerCase()); if (!c) continue;
      hit = c.find(x => e.date >= x.start && e.date <= x.end) || c.slice().sort((a, b) => Math.min(Math.abs(Core.dayDiff(e.date, a.start)), Math.abs(Core.dayDiff(e.date, a.end))) - Math.min(Math.abs(Core.dayDiff(e.date, b.start)), Math.abs(Core.dayDiff(e.date, b.end))))[0]; break;
    }
    if (!hit) { const c = trips.filter(x => e.date >= x.start && e.date <= x.end); if (c.length) hit = c.reduce((a, b) => (b.start > a.start ? b : a)); }
    if (hit) by.get(hit.i).push(e);
  });
  return by;
};
/* totals for one trip (report currency). items: attributed expenses. */
Core.tripStats = function (t, items) {
  let spent = 0, miss = 0, est = false, inside = 0, outside = 0; const cats = new Map(), days = new Map();
  items.forEach(e => {
    if (typeof e.tot !== 'number') { miss++; return; }
    spent += e.tot; if (e.est) est = true;
    const c = cats.get(e.cat) || 0; cats.set(e.cat, c + e.tot);
    if (e.date >= t.start && e.date <= t.end) { inside += e.tot; days.set(e.date, (days.get(e.date) || 0) + e.tot); } else outside += e.tot;
  });
  return { spent, miss, est, inside, outside, cats: [...cats.entries()].sort((a, b) => b[1] - a[1]), days, n: items.length };
};

/* ---------------- files + seed data ---------------- */
Core.FILES = {
  settings:      { file: 'settings.csv',      cols: ['Key', 'Value'],                    key: r => r['Key'] },
  categories:    { file: 'categories.csv',    cols: ['Category ID', 'Category', 'Subcategory ID', 'Subcategory', 'Icon', 'Active', 'Flow'], key: r => r['Subcategory ID'] || (r['Subcategory'] || '').toLowerCase() },
  currencies:    { file: 'currencies.csv',    cols: ['Currency', 'Default'],             key: r => (r['Currency'] || '').toUpperCase() },
  payment_types: { file: 'payment_types.csv', cols: ['Payment Type', 'Account', 'Type'],                    key: r => (r['Payment Type'] || '').toLowerCase() },
  fx_current:    { file: 'fx_current.csv',    cols: ['Currency', 'Rate to IDR', 'Rate to SGD'], key: r => (r['Currency'] || '').toUpperCase() },
  fx_history:    { file: 'fx_history.csv',    cols: ['Date', 'Currency', 'Rate to IDR', 'Rate to SGD'], key: r => (r['Date'] || '') + '|' + (r['Currency'] || '').toUpperCase() },
  accounts:      { file: 'accounts.csv',      cols: ['Name', 'Country', 'Bank', 'Type', 'Currency', 'Note', 'Active', 'Kind', 'Monthly In', 'Owner'], key: r => (r['Name'] || '').toLowerCase() },
  balances:      { file: 'balances.csv',      cols: ['Month', 'Account', 'Amount'],      key: r => (Core.parseMonth(r['Month']) || r['Month'] || '') + '|' + (r['Account'] || '').toLowerCase() },
  packages:      { file: 'packages.csv',      cols: ['ID', 'Name', 'Provider', 'Purchase Date', 'Sessions', 'Expiry Date', 'Price', 'Currency', 'Status', 'Note'], key: r => r['ID'] },
  installments:  { file: 'installments.csv',  cols: ['ID', 'Name', 'Total', 'Currency', 'Parts', 'Mode', 'Day', 'Start Date', 'Subcategory', 'Payment Type', 'Package ID', 'Note'], key: r => r['ID'] },
  installment_items: { file: 'installment_items.csv', cols: ['Plan ID', 'Part', 'Due Date', 'Amount', 'Status', 'Paid Date', 'Expense ID'], key: r => (r['Plan ID'] || '') + '|' + (r['Part'] || '') },
  package_usage: { file: 'package_usage.csv', cols: ['Date', 'Package', 'Note'],         key: null },
  trips:         { file: 'trips.csv',         cols: ['Name', 'Start Date', 'End Date', 'Note', 'Budget', 'Budget Currency', 'Tag'], key: null },
  expenses:      { file: 'expenses.csv',      cols: ['Date', 'Category', 'Subcategory', 'Currency', 'Amount', 'Billed Amount', 'Billed Currency', 'Payment Type', 'Channel', 'Note', 'Tag', 'ID', 'Paid By', 'Split'], key: null },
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
    ['Travel', '✈️', ['Flight', 'Cruise', 'Hotel', 'Travel Expenses', 'Ferry']],
    ['Income', '💰', ['Salary', 'Pocket money', 'Sales', 'Bonus', 'Interest and dividends', 'Refund', 'Gift received', 'Other income'], 'Debit'],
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
/* Kinds of payment type and account, used for suggestions and grouping. Names are free text in the CSV; these are only defaults. */
Core.PAY_TYPES = ['Cash', 'Debit card', 'Credit card', 'E-wallet', 'Bank transfer', 'Other'];
Core.ACCOUNT_TYPES = ['Cash', 'Savings', 'Current / Debit', 'E-wallet', 'Fixed deposit', 'Investment', 'Credit card', 'Loan', 'Other'];
Core.isDebtType = t => /credit|loan|mortgage|debt|paylater/i.test(String(t || ''));
Core.guessPayType = function (name) {
  const n = String(name || '').toLowerCase();
  if (/\bcc\b|credit/.test(n)) return 'Credit card';
  if (/^cash\b|\bcash$/.test(n)) return 'Cash';
  if (/pay\b|wallet|grab|shopee|gopay|ovo|dana|food app|linkaja|paylah/.test(n)) return 'E-wallet';
  if (/account|debit|atm|bank/.test(n)) return 'Debit card';
  if (/transfer|paynow|fast/.test(n)) return 'Bank transfer';
  return 'Other';
};
/* Credit = money out (spending, the default). Debit = money in (income). Rows added to existing files once, with fixed ids so two devices do not duplicate them. */
Core.incomeRows = function (existing) {
  const have = new Set((existing || []).map(r => String(r['Subcategory'] || '').trim().toLowerCase())), out = [];
  Core.DEFAULTS.categories.filter(x => x[3] === 'Debit').forEach(([cat, ic, subs]) => subs.forEach(s => {
    if (have.has(s.toLowerCase())) return;
    out.push({ 'Category ID': 'cat-' + Core.slug(cat), Category: cat, 'Subcategory ID': 'sub-' + Core.slug(s), Subcategory: s, Icon: ic, Active: 'Y', Flow: 'Debit' });
  }));
  return out;
};
Core.isDebitFlow = v => /^d/i.test(String(v || '').trim());
/* Couple: who owes whom. Each expense has a payer ('Paid By', a person's name; blank = me) and an optional 'Split':
   blank = the payer's own spending, 'Shared' = 50/50, or a person's name = that person's alone (paid by the other).
   Returns net > 0 when the partner owes me, < 0 when I owe the partner. Income rows and unconverted rows are ignored. */
Core.settleUp = function (list, me, partner) {
  const lo = x => String(x || '').trim().toLowerCase(), M = lo(me), P = lo(partner);
  let net = 0, shared = 0, paidMe = 0, paidPartner = 0, n = 0;
  list.forEach(e => {
    if (e.inc || e.issue || e.tot == null) return;
    const split = String(e.split || '').trim(), sl = lo(split); if (!split) return;
    const payerMe = !lo(e.payer) || lo(e.payer) === M, a = e.tot;
    if (sl === 'shared') { n++; shared += a; if (payerMe) { paidMe += a; net += a / 2; } else { paidPartner += a; net -= a / 2; } }
    else if ((sl === P && payerMe) || (sl === M && !payerMe)) { n++; if (payerMe) net += a; else net -= a; }
  });
  return { net, shared, paidMe, paidPartner, n };
};
Core.seedRows = function (name) {
  const D = Core.DEFAULTS;
  switch (name) {
    case 'settings': return [{ Key: 'report_currency', Value: 'SGD' }, { Key: 'widgets', Value: 'trip,summary,assets,packages,trend,categories' }, { Key: 'theme', Value: 'sky' }];
    case 'categories': { const o = []; D.categories.forEach(([c, ic, subs, flow]) => subs.forEach(s => o.push({ 'Category ID': '', Category: c, 'Subcategory ID': '', Subcategory: s, Icon: ic, Active: 'Y', Flow: flow || 'Credit' }))); Core.assignCategoryIds(o); return o; }
    case 'currencies': return D.currencies.map(c => ({ Currency: c, Default: c === D.defaultCurrency ? 'Y' : '' }));
    case 'payment_types': return D.payments.map(p => ({ 'Payment Type': p, 'Type': Core.guessPayType(p) }));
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
/* accounts: [{name,cur,active,debt,...}], bal: Map(lowercase account name -> Map(ym -> {amt})).
   An active account with no balance for the month carries its latest earlier balance forward (flagged carried).
   Closed (inactive) accounts count only in months where they have an explicit balance.
   Debt accounts (credit cards, loans) hold the amount OWED as a positive number and subtract from the total.
   extraDebt(ym) may return more debt, already converted to the report currency (e.g. unpaid installments). */
Core.assetsAt = function (accounts, bal, ym, fx, report, extraDebt) {
  const items = [], missing = []; let assets = 0, debts = 0, est = false, unconv = 0, carried = 0;
  for (const a of accounts) {
    const m = bal.get(a.name.toLowerCase()); let ent = m && m.get(ym), from = ym, isCarried = false;
    if (!ent && a.active && m) {
      let best = null; for (const k of m.keys()) if (k < ym && (best === null || k > best)) best = k;
      if (best) { ent = m.get(best); from = best; isCarried = true; }
    }
    if (!ent) { if (a.active) missing.push(a); continue; }
    const f = fx.factor(a.cur, report, ym); let conv = null, e = false;
    if (f) { conv = ent.amt * f.f; e = f.est; if (a.debt) debts += conv; else assets += conv; if (e) est = true; } else unconv++;
    if (isCarried) carried++;
    items.push({ acc: a, amt: ent.amt, conv, carried: isCarried, from, est: e, debt: !!a.debt });
  }
  const extra = extraDebt ? (extraDebt(ym) || 0) : 0; debts += extra;
  return { items, total: assets - debts, assets, debts, extraDebt: extra, est, unconv, carried, missing };
};
Core.assetTrend = (accounts, bal, months, fx, report, extraDebt) => months.map(ym => Core.assetsAt(accounts, bal, ym, fx, report, extraDebt).total);

/* ---------------- installments ---------------- */
Core.curDecimals = cur => (/^(IDR|KRW|JPY|VND)$/i.test(String(cur || '')) ? 0 : 2);
Core.roundCur = (x, cur) => { const d = Core.curDecimals(cur), k = Math.pow(10, d); return Math.round((x + Number.EPSILON) * k) / k; };
/* n amounts that add up to total exactly: equal parts, the last one takes the rounding difference */
Core.splitParts = function (total, n, cur) {
  n = Math.max(1, Math.floor(n)); const each = Core.roundCur(total / n, cur), out = [];
  let used = 0; for (let i = 0; i < n - 1; i++) { out.push(each); used += each; }
  out.push(Core.roundCur(total - used, cur)); return out;
};
/* date k months after `start` on day-of-month `day` (clamped to the month's last day) */
Core.addMonthsOn = function (start, k, day) {
  const [y, m] = start.split('-').map(Number); const t = (m - 1) + k, yy = y + Math.floor(t / 12), mm = ((t % 12) + 12) % 12 + 1;
  const ym = yy + '-' + pad(mm); return ym + '-' + pad(Math.min(Math.max(1, day || Number(start.slice(8, 10))), Core.daysInMonth(ym)));
};
/* parts 2..n of a plan: monthly on `day` starting the month after `start` */
Core.monthlyDates = (start, day, n) => { const o = []; for (let k = 1; k < n; k++) o.push(Core.addMonthsOn(start, k, day)); return o; };
/* what is still owed on installment plans at the end of month ym, as [{cur, amt}] (pending parts, or parts settled after ym) */
Core.installmentsOwed = function (plans, ym) {
  const end = Core.eom(ym), out = [];
  for (const p of plans) {
    if (!p.start || p.start > end) continue;
    let amt = 0;
    for (const it of p.items) { if (it.status === 'skipped' || isNaN(it.amt)) continue; if (it.status === 'pending' || (it.paid && it.paid > end)) amt += it.amt; }
    if (amt > 0) out.push({ cur: p.cur, amt, plan: p });
  }
  return out;
};
/* Forecast an account's balance for month ym from its last recorded balance:
   asset: base + expected monthly money in - spending on linked payment types - installments due
   debt : base + spending + installments due - expected monthly repayment
   spend / due: Map ym -> amount in the account's currency. Returns null when there is no earlier balance to start from. */
Core.projectAccount = function (a, bal, ym, spend, due, inc) {
  inc = inc || new Map();
  const m = bal.get(a.name.toLowerCase()); if (!m) return null;
  const rec = m.get(ym); if (rec) return { recorded: true, amt: rec.amt };
  let base = null; for (const k of m.keys()) if (k < ym && (base === null || k > base)) base = k;
  if (base === null) return null;
  const months = []; for (let c = base; c < ym;) { const [y, mo] = c.split('-').map(Number); c = mo === 12 ? (y + 1) + '-01' : y + '-' + pad(mo + 1); months.push(c); }
  let sp = 0, du = 0, ic = 0; months.forEach(k => { sp += (spend.get(k) || 0); du += (due.get(k) || 0); ic += (inc.get(k) || 0); });
  const inflow = (a.monthlyIn || 0) * months.length, start = m.get(base).amt;
  const end = a.debt ? start + sp + du - inflow - ic : start + inflow + ic - sp - du;
  return { recorded: false, from: base, start, inflow, income: ic, spent: sp, due: du, end, months: months.length };
};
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
    tpl: ['Name', 'Start Date', 'End Date', 'Note', 'Budget', 'Budget Currency', 'Tag'],
    example: [['#Tokyo', '2027-01-09', '2027-01-14', 'Cherry blossom', '1500', 'SGD', 'tokyo27'], ['# Delete the leading # to use a row. End Date, Budget, Budget Currency and Tag are optional. Tag: expenses carrying this tag count toward the trip even outside its dates.']]
  },
  fx: {
    label: 'FX rates', file: 'personaldash_template_fx_rates.csv', read: Core.FILES.fx_history.cols, required: ['Currency'],
    tpl: ['Date', 'Currency', 'Rate to IDR', 'Rate to SGD'],
    example: [['#2026-11-30', 'THB', '540.10', '0.0383'], ['#', 'KRW', '13.562', ''], ['#', 'IDR', '', '0.0000710'],
      ['# Rate to IDR = how many IDR for 1 unit of the currency; Rate to SGD = how many SGD for 1 unit. Fill one or both. A row WITH a date sets that month-end rate in the history. A row with the Date BLANK updates the CURRENT rate. Delete the leading # to use a row.']]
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
  const update = ctx.mode === 'update', present = c => !tb.missingCols.includes(c);
  const need = update && kind === 'expenses' && present('ID') ? ['ID'] : update && kind === 'trips' ? ['Name'] : spec.required;
  const miss = need.filter(c => tb.missingCols.includes(c));
  if (miss.length) { out.fatal = 'Missing required column(s): ' + miss.join(', ') + '. Download the template to see the expected layout.'; return out; }
  const isComment = r => { const f = spec.read.map(c => r[c]).find(v => v !== ''); return f !== undefined && f.charAt(0) === '#'; };
  const upper = s => String(s || '').trim().toUpperCase();
  let cnt = new Map(), line = 1;
  if (kind === 'expenses') (ctx.existing || []).forEach(r => { const k = Core.expenseSig(r); cnt.set(k, (cnt.get(k) || 0) + 1); });
  if (kind === 'trips') (ctx.existing || []).forEach(r => { const k = Core.tripSig(r); cnt.set(k, (cnt.get(k) || 0) + 1); });
  const byId = new Map(); if (kind === 'expenses') (ctx.existing || []).forEach(r => { const id = String(r['ID'] || '').trim(); if (id && !byId.has(id)) byId.set(id, r); });
  const histMap = new Map();
  if (kind === 'fx') (ctx.fxHist || []).forEach(r => { const d = Core.parseDate(r['Date']), c = upper(r['Currency']), v = Core.parseNum(r['Rate to IDR']), s = Core.parseNum(r['Rate to SGD']); if (d && c) histMap.set(d.slice(0, 7) + '|' + c, { r: v > 0 ? v : undefined, s: s > 0 ? s : undefined }); });
  const sameRate = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

  for (const r of tb.rows) {
    line++;
    if (isComment(r)) continue;
    if (kind === 'expenses') {
      const idRaw = String(r['ID'] || '').trim(), target = (update && idRaw) ? byId.get(idRaw) || null : null;
      const cols = (target ? spec.read.filter(c => c !== 'Category' && present(c)) : spec.read).filter(c => c !== 'ID');
      const has = c => cols.includes(c), patch = {}, errs = [], warns = [];
      if (has('Date')) { const d = Core.parseDate(r['Date']); if (!d) errs.push('invalid date "' + r['Date'] + '"'); patch['Date'] = d || ''; }
      if (has('Amount')) { const a = pn(r['Amount'], line); if (isNaN(a)) errs.push('invalid amount "' + r['Amount'] + '"'); else if (a === 0) errs.push('amount is zero'); patch['Amount'] = isNaN(a) ? '' : String(a); }
      if (has('Subcategory')) {
        const sub = String(r['Subcategory'] || '').trim(); if (!sub) errs.push('missing subcategory');
        const m = ctx.subMap.get(sub.toLowerCase()); if (!m && sub) warns.push('subcategory "' + sub + '" is not in Master data');
        patch['Subcategory'] = m ? m.sub : sub; patch['Category'] = m ? m.cat : String(r['Category'] || '').trim();
      }
      if (has('Currency')) { const cur = upper(r['Currency']) || ctx.defaultCur; if (!/^[A-Z]{3}$/.test(cur)) errs.push('invalid currency "' + r['Currency'] + '"'); else if (!ctx.currencies.includes(cur)) warns.push('currency ' + cur + ' is not in Master data'); patch['Currency'] = cur; }
      if (has('Billed Amount')) { const raw = String(r['Billed Amount'] == null ? '' : r['Billed Amount']).trim(); let b = ''; if (raw !== '') { const n = pn(raw, line); if (isNaN(n)) errs.push('invalid billed amount "' + raw + '"'); else b = String(n); } patch['Billed Amount'] = b; }
      if (has('Billed Amount') || has('Billed Currency')) {
        const hasBill = patch['Billed Amount'] !== undefined ? patch['Billed Amount'] !== '' : String(target ? target['Billed Amount'] || '' : '').trim() !== '';
        let bc = upper(r['Billed Currency']); if (!hasBill) bc = ''; else if (!bc) bc = ctx.report; patch['Billed Currency'] = bc;
      }
      if (has('Payment Type')) { const pay = String(r['Payment Type'] || '').trim(), pm = ctx.pays.find(p => p.toLowerCase() === pay.toLowerCase()); if (pay && !pm) warns.push('payment type "' + pay + '" is not in Master data'); patch['Payment Type'] = pm || pay; }
      if (has('Channel')) patch['Channel'] = r['Channel'] || '';
      if (has('Note')) patch['Note'] = r['Note'] || '';
      if (has('Tag')) patch['Tag'] = Core.splitTags(r['Tag']).join('; ');
      if (!target && update && idRaw && errs.length) errs.unshift('ID "' + idRaw + '" was not found (and the row cannot be added as new)');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      if (target) {
        const same = (k, a, b) => k === 'Amount' || k === 'Billed Amount' ? (String(a || '').trim() === '' ? '' : String(Core.parseNum(a))) === b : k === 'Date' ? (Core.parseDate(a) || String(a || '')) === b : k === 'Tag' ? Core.splitTags(a).join('; ') === b : String(a || '').trim() === b;
        const changes = Object.keys(patch).filter(k => !same(k, target[k], patch[k])).map(k => ({ col: k, from: String(target[k] || ''), to: patch[k] }));
        out.items.push({ line, row: patch, target, action: changes.length ? 'update' : 'same', dup: !changes.length, changes, warns: changes.length ? warns : [] });
      } else {
        if (update && idRaw) warns.push('ID "' + idRaw + '" was not found - added as a new expense');
        const k = Core.expenseSig(patch), dup = (cnt.get(k) || 0) > 0; if (dup) cnt.set(k, cnt.get(k) - 1);
        out.items.push({ line, row: patch, action: 'add', dup, warns });
      }
    } else if (kind === 'trips') {
      const name = String(r['Name'] || '').trim(), errs = [];
      let target = null;
      if (update && name) {
        const cands = (ctx.existing || []).filter(x => String(x['Name'] || '').trim().toLowerCase() === name.toLowerCase());
        if (cands.length === 1) target = cands[0];
        else if (cands.length > 1) {
          const sd = present('Start Date') ? Core.parseDate(r['Start Date']) : null; target = sd ? cands.find(x => Core.parseDate(x['Start Date']) === sd) || null : null;
          if (!target && !sd) { out.errors.push({ line, msg: cands.length + ' trips are named "' + name + '" - add a Start Date column to say which one' }); continue; }
        }
      }
      const cols = (target ? spec.read.filter(c => present(c)) : spec.read), has = c => cols.includes(c), patch = {};
      if (!name) errs.push('missing name'); else patch['Name'] = name;
      let s = null, e = null;
      if (has('Start Date')) { s = Core.parseDate(r['Start Date']); if (!s) errs.push('invalid start date "' + r['Start Date'] + '"'); else patch['Start Date'] = s; } else if (target) s = Core.parseDate(target['Start Date']);
      if (has('End Date')) { const eRaw = String(r['End Date'] || '').trim(); e = eRaw ? Core.parseDate(eRaw) : s; if (eRaw && !e) errs.push('invalid end date "' + eRaw + '"'); else if (e) patch['End Date'] = e; } else if (target) e = Core.parseDate(target['End Date']) || s;
      if (has('Note')) patch['Note'] = r['Note'] || '';
      if (has('Budget')) { const raw = String(r['Budget'] == null ? '' : r['Budget']).trim(); if (raw === '') patch['Budget'] = ''; else { const n = pn(raw, line); if (isNaN(n) || n < 0) errs.push('invalid budget "' + raw + '"'); else patch['Budget'] = String(n); } }
      if (has('Budget') || has('Budget Currency')) {
        const hasB = patch['Budget'] !== undefined ? patch['Budget'] !== '' : String(target ? target['Budget'] || '' : '').trim() !== '';
        let bc = upper(r['Budget Currency']); if (!hasB) bc = ''; else if (!bc) bc = ctx.report || '';
        if (bc && !/^[A-Z]{3}$/.test(bc)) errs.push('invalid budget currency "' + r['Budget Currency'] + '"'); else patch['Budget Currency'] = bc;
      }
      if (has('Tag')) patch['Tag'] = Core.splitTags(r['Tag'])[0] || '';
      if (s && e && e < s) errs.push('end date is before the start date');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      if (target) {
        const changes = Object.keys(patch).filter(k => (k === 'Start Date' || k === 'End Date' ? (Core.parseDate(target[k]) || String(target[k] || '')) : k === 'Budget' ? (String(target[k] || '').trim() === '' ? '' : String(Core.parseNum(target[k]))) : String(target[k] || '').trim()) !== patch[k]).map(k => ({ col: k, from: String(target[k] || ''), to: patch[k] }));
        out.items.push({ line, row: patch, target, action: changes.length ? 'update' : 'same', dup: !changes.length, changes, warns: [] });
      } else {
        const row = Object.assign({ 'Name': '', 'Start Date': '', 'End Date': '', 'Note': '', 'Budget': '', 'Budget Currency': '', 'Tag': '' }, patch);
        const k = Core.tripSig(row), dup = (cnt.get(k) || 0) > 0; if (dup) cnt.set(k, cnt.get(k) - 1);
        out.items.push({ line, row, action: 'add', dup, warns: [] });
      }
    } else {
      const c = upper(r['Currency']), rawV = String(r['Rate to IDR'] || '').trim(), rawS = String(r['Rate to SGD'] || '').trim();
      const v = rawV === '' ? null : pn(rawV, line), vs = rawS === '' ? null : pn(rawS, line), dRaw = String(r['Date'] || '').trim(), d = dRaw ? Core.parseDate(dRaw) : null, errs = [], warns = [];
      const okV = v > 0, okS = vs > 0;
      if (!/^[A-Z]{3}$/.test(c)) errs.push('invalid currency "' + r['Currency'] + '"');
      if (v !== null && !okV) errs.push('invalid rate "' + rawV + '"'); if (vs !== null && !okS) errs.push('invalid SGD rate "' + rawS + '"');
      if (!okV && !okS && !errs.length) errs.push('no rate given');
      if (c === 'IDR' && okV) errs.push('IDR to IDR is always 1 - only a Rate to SGD can be imported for IDR');
      if (c === 'SGD' && okS) errs.push('SGD to SGD is always 1 - only a Rate to IDR can be imported for SGD');
      if (dRaw && !d) errs.push('invalid date "' + dRaw + '"');
      if (errs.length) { out.errors.push({ line, msg: errs.join('; ') }); continue; }
      if (!ctx.currencies.includes(c)) warns.push('currency ' + c + ' is not in Master data yet (rate is stored; add the currency to use it)');
      let old, action;
      if (d) { old = histMap.get(d.slice(0, 7) + '|' + c); const nw = Object.assign({}, old || {}); if (okV) nw.r = v; if (okS) nw.s = vs; histMap.set(d.slice(0, 7) + '|' + c, nw); }
      else { const cr = (ctx.fxCur || {})[c], cs = (ctx.fxCurS || {})[c]; old = (cr === undefined && cs === undefined) ? undefined : { r: cr, s: cs }; }
      const same = old && (!okV || (old.r !== undefined && sameRate(v, old.r))) && (!okS || (old.s !== undefined && sameRate(vs, old.s)));
      action = old === undefined ? 'add' : (same ? 'same' : 'update');
      if (action === 'update') warns.push('replaces existing rate ' + [okV && old.r !== undefined ? old.r : '', okS && old.s !== undefined ? old.s + ' SGD' : ''].filter(Boolean).join(' / '));
      out.items.push({ line, type: d ? 'hist' : 'cur', row: { date: d, cur: c, rate: okV ? v : null, rateS: okS ? vs : null }, dup: action === 'same', action, warns });
    }
  }
  return out;
};

if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
