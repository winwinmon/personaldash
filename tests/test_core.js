const Core = require('../js/core.js');
const assert = require('assert');
let n = 0; const t = (name, fn) => { try { fn(); n++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };

t('parseNum formats', () => {
  assert.strictEqual(Core.parseNum('Rp14,088.12'), 14088.12);
  assert.strictEqual(Core.parseNum('14.088,12'), 14088.12);
  assert.strictEqual(Core.parseNum('1,234'), 1234);
  assert.strictEqual(Core.parseNum('12,5'), 12.5);
  assert.strictEqual(Core.parseNum('-5.20'), -5.2);
  assert.strictEqual(Core.parseNum('(12)'), -12);
  assert.strictEqual(Core.parseNum('1.234.567'), 1234567);
  assert.ok(isNaN(Core.parseNum('')));
  assert.ok(isNaN(Core.parseNum('abc')));
});
t('parseDate formats', () => {
  assert.strictEqual(Core.parseDate('2026-12-17'), '2026-12-17');
  assert.strictEqual(Core.parseDate('30/05/2025'), '2025-05-30');
  assert.strictEqual(Core.parseDate('5 Jan 2026'), '2026-01-05');
  assert.strictEqual(Core.parseDate('31/02/2026'), null);
  assert.strictEqual(Core.parseDate('garbage'), null);
  assert.strictEqual(Core.parseDate('2026-1-5'), '2026-01-05');
});
t('month math', () => {
  assert.strictEqual(Core.addMonths('2026-01', -1), '2025-12');
  assert.strictEqual(Core.addMonths('2026-12', 1), '2027-01');
  assert.strictEqual(Core.addMonths('2026-03', -14), '2025-01');
  assert.strictEqual(Core.eom('2026-02'), '2026-02-28');
  assert.strictEqual(Core.dayDiff('2026-12-17', '2027-01-01'), 15);
});
t('csv roundtrip with quotes, commas, newlines, BOM, unicode', () => {
  const cols = ['A', 'B', 'C'];
  const rows = [{ A: 'x,y', B: 'He said "hi"', C: 'line1\nline2' }, { A: ' lead', B: 'Café', C: '' }];
  const txt = Core.toText(cols, rows);
  assert.ok(txt.charCodeAt(0) === 0xFEFF);
  const back = Core.tableFromText(txt, cols);
  assert.deepStrictEqual(back.rows.map(r => ({ ...r })), rows.map(r => ({ ...r, A: r.A.trim() === r.A ? r.A : r.A.trim() })));
});
t('semicolon-delimited (Indonesian Excel) + reordered columns + extra column preserved', () => {
  const txt = 'Amount;Date;Subcategory;Total Amount;Currency\r\n12,50;17/12/2026;Café;99;SGD\r\n';
  const tb = Core.tableFromText(txt, Core.FILES.expenses.cols);
  assert.strictEqual(tb.rows.length, 1);
  assert.strictEqual(tb.rows[0]['Amount'], '12,50');
  assert.strictEqual(Core.parseNum(tb.rows[0]['Amount']), 12.5);
  assert.ok(tb.cols.includes('Total Amount'));
  assert.strictEqual(tb.rows[0]['Total Amount'], '99');
  assert.strictEqual(tb.rows[0]['Note'], '');
});
t('unrecognised header throws', () => {
  assert.throws(() => Core.tableFromText('foo,bar\n1,2', Core.FILES.expenses.cols));
});

/* FX */
const fxFor = nowYM => Core.buildFx(Core.seedRows('fx_current'), Core.seedRows('fx_history'), nowYM);
t('fx current month uses current table', () => {
  const fx = fxFor('2026-12');
  const f = fx.factor('THB', 'SGD', '2026-12');
  assert.ok(Math.abs(f.f - 540.10 / 14088.12) < 1e-12); assert.strictEqual(f.est, false);
  assert.strictEqual(fx.factor('SGD', 'IDR', '2026-12').f, 14088.12);
  assert.strictEqual(fx.factor('IDR', 'IDR', '2026-12').f, 1);
});
t('fx history month exact', () => {
  const fx = fxFor('2026-12');
  const f = fx.factor('SGD', 'IDR', '2025-06'); assert.strictEqual(f.f, 12760.44); assert.strictEqual(f.est, false);
});
t('fx missing history -> nearest earlier, flagged est', () => {
  const fx = fxFor('2026-12');
  const f = fx.factor('THB', 'IDR', '2025-10'); assert.strictEqual(f.f, 501.83); assert.strictEqual(f.est, true);
});
t('fx KRW/HKD absent from history -> falls back to current, flagged est (NOT zero)', () => {
  const fx = fxFor('2026-12');
  const f = fx.factor('KRW', 'IDR', '2025-06'); assert.strictEqual(f.f, 13.562); assert.strictEqual(f.est, true);
});
t('fx CNY May 2025 missing -> nearest later (Jun)', () => {
  const fx = fxFor('2026-12');
  const f = fx.factor('CNY', 'IDR', '2025-05'); assert.strictEqual(f.f, 2265.46); assert.strictEqual(f.est, true);
});
t('fx unknown currency -> null', () => {
  assert.strictEqual(fxFor('2026-12').factor('XYZ', 'SGD', '2026-12'), null);
});

/* expenses */
t('expense conversion + billed override', () => {
  const fx = fxFor('2026-12');
  const e = Core.normExpense({ Date: '2026-12-10', Subcategory: 'Hotel', Currency: 'THB', Amount: '1000', 'Billed Amount': '', 'Billed Currency': '' });
  Core.convertExpense(e, fx, 'SGD');
  assert.ok(Math.abs(e.tot - 1000 * 540.10 / 14088.12) < 1e-9);
  assert.strictEqual(e.bil, e.tot);
  const e2 = Core.normExpense({ Date: '2026-12-10', Currency: 'THB', Amount: '1000', 'Billed Amount': '40', 'Billed Currency': 'SGD' });
  Core.convertExpense(e2, fx, 'SGD'); assert.strictEqual(e2.bil, 40);
  Core.convertExpense(e2, fx, 'IDR'); assert.ok(Math.abs(e2.bil - 40 * 14088.12) < 1e-6);
  const e3 = Core.normExpense({ Date: '31/02/2026', Currency: 'SGD', Amount: '1' }); assert.strictEqual(e3.issue, 'invalid date');
  const e4 = Core.normExpense({ Date: '2026-12-10', Currency: 'SGD', Amount: 'x' }); assert.strictEqual(e4.issue, 'invalid amount');
});

/* merge3 */
const T = (cols, rows) => ({ cols, rows });
const C = ['A', 'B'];
const R = (a, b) => ({ A: a, B: b });
t('merge3: local add + remote add both survive', () => {
  const base = T(C, [R('1', 'x')]);
  const local = T(C, [R('1', 'x'), R('2', 'local')]);
  const remote = T(C, [R('1', 'x'), R('3', 'remote')]);
  const m = Core.merge3(base, local, remote, null);
  assert.deepStrictEqual(m.rows.map(r => r.A), ['1', '3', '2']);
});
t('merge3: local edit vs remote untouched row', () => {
  const base = T(C, [R('1', 'x'), R('2', 'y')]);
  const local = T(C, [R('1', 'EDITED'), R('2', 'y')]);
  const remote = T(C, [R('1', 'x'), R('2', 'y'), R('3', 'z')]);
  const m = Core.merge3(base, local, remote, null);
  assert.deepStrictEqual(m.rows.map(r => r.A + r.B), ['2y', '3z', '1EDITED']);
});
t('merge3: remote delete + local add', () => {
  const base = T(C, [R('1', 'x'), R('2', 'y')]);
  const local = T(C, [R('1', 'x'), R('2', 'y'), R('9', 'n')]);
  const remote = T(C, [R('2', 'y')]);
  const m = Core.merge3(base, local, remote, null);
  assert.deepStrictEqual(m.rows.map(r => r.A), ['2', '9']);
});
t('merge3: local delete propagates', () => {
  const base = T(C, [R('1', 'x'), R('2', 'y')]);
  const local = T(C, [R('2', 'y')]);
  const remote = T(C, [R('1', 'x'), R('2', 'y'), R('3', 'z')]);
  assert.deepStrictEqual(Core.merge3(base, local, remote, null).rows.map(r => r.A), ['2', '3']);
});
t('merge3: duplicate identical rows are counted, not collapsed', () => {
  const base = T(C, [R('1', 'x'), R('1', 'x')]);
  const local = T(C, [R('1', 'x'), R('1', 'x'), R('1', 'x')]);
  const remote = T(C, [R('1', 'x'), R('1', 'x')]);
  assert.strictEqual(Core.merge3(base, local, remote, null).rows.length, 3);
});
t('merge3: keyed table, both edit same key -> local wins, no duplicate', () => {
  const key = r => r.A;
  const base = T(C, [R('SGD', '1')]);
  const local = T(C, [R('SGD', '2')]);
  const remote = T(C, [R('SGD', '3')]);
  const m = Core.merge3(base, local, remote, key);
  assert.strictEqual(m.rows.length, 1); assert.strictEqual(m.rows[0].B, '2');
});
t('merge3: first connect (empty base) = union', () => {
  const m = Core.merge3(T(C, []), T(C, [R('1', 'a')]), T(C, [R('2', 'b')]), null);
  assert.strictEqual(m.rows.length, 2);
});
t('seed data sanity', () => {
  assert.strictEqual(Core.seedRows('categories').length, 14 > 0 ? Core.seedRows('categories').length : 0);
  const subs = Core.seedRows('categories').map(r => r.Subcategory.toLowerCase());
  assert.strictEqual(new Set(subs).size, subs.length, 'subcategory names must be unique');
  assert.strictEqual(Core.seedRows('categories').length, 4 + 9 + 2 + 11 + 4 + 6 + 2 + 7 + 5 + 6 + 4 + 6 + 3 + 5 + 8);   // 74 spending + 8 income
  assert.strictEqual(Core.seedRows('payment_types').length, 16);
  assert.strictEqual(Core.seedRows('fx_history').length, 11);
});

/* ---- import ---- */
const mkCtx = (over) => Object.assign({
  subMap: new Map(Core.seedRows('categories').map(r => [r.Subcategory.toLowerCase(), { cat: r.Category, sub: r.Subcategory }])),
  currencies: Core.DEFAULTS.currencies, pays: Core.DEFAULTS.payments, defaultCur: 'SGD', report: 'SGD', existing: [], fxCur: { ...Core.DEFAULTS.fxCurrent }, fxHist: Core.seedRows('fx_history')
}, over || {});
t('templates parse back with zero importable rows (all examples are comments)', () => {
  for (const k of ['expenses', 'trips', 'fx']) {
    const p = Core.prepareImport(k, Core.templateText(k), mkCtx());
    assert.strictEqual(p.fatal, null, k); assert.strictEqual(p.items.length, 0, k); assert.strictEqual(p.errors.length, 0, k);
  }
});
t('template with # removed imports the examples', () => {
  const txt = Core.templateText('expenses').replace(/#2026/, '2026').replace(/#17\//, '17/');
  const p = Core.prepareImport('expenses', txt, mkCtx());
  assert.strictEqual(p.items.length, 2); assert.strictEqual(p.items[0].row.Category, 'Food'); assert.strictEqual(p.items[1].row['Billed Currency'], 'SGD');
  assert.strictEqual(p.items[1].row.Date, '2025-12-17'.replace('2025', '2026'));
});
t('expenses import: day-first dates, comma decimals, semicolon delimiter, category derived, tags normalised', () => {
  const txt = 'Date;Subcategory;Currency;Amount;Payment Type;Tag\r\n05/12/2026;cafÉ;sgd;12,50;dbs cc;a, b\r\n';
  const p = Core.prepareImport('expenses', txt.replace('cafÉ', 'café'), mkCtx());
  assert.strictEqual(p.items.length, 1); const r = p.items[0].row;
  assert.deepStrictEqual([r.Date, r.Category, r.Subcategory, r.Currency, r.Amount, r['Payment Type'], r.Tag], ['2026-12-05', 'Food', 'Café', 'SGD', '12.5', 'DBS CC', 'a; b']);
  assert.strictEqual(p.items[0].warns.length, 0);
});
t('expenses import: errors are reported per line and do not stop the rest', () => {
  const txt = 'Date,Subcategory,Currency,Amount\n2026-12-01,Café,SGD,5\nnot-a-date,Café,SGD,5\n2026-12-02,,SGD,5\n2026-12-03,Café,SGD,abc\n2026-12-04,Café,SGD,0\n2026-12-05,Café,SG,5\n';
  const p = Core.prepareImport('expenses', txt, mkCtx());
  assert.strictEqual(p.items.length, 1); assert.deepStrictEqual(p.errors.map(e => e.line), [3, 4, 5, 6, 7]);
});
t('expenses import: unknown subcategory/currency/payment imported with warnings; blank currency uses default', () => {
  const p = Core.prepareImport('expenses', 'Date,Subcategory,Currency,Amount,Payment Type\n2026-12-01,Mystery,JPY,100,Bitcoin\n2026-12-01,Café,,3,\n', mkCtx());
  assert.strictEqual(p.items.length, 2); assert.strictEqual(p.items[0].warns.length, 3); assert.strictEqual(p.items[1].row.Currency, 'SGD');
});
t('expenses import: billed amount without currency gets reporting currency; ignored without amount', () => {
  const p = Core.prepareImport('expenses', 'Date,Subcategory,Currency,Amount,Billed Amount,Billed Currency\n2026-12-01,Hotel,THB,3500,135.2,\n2026-12-01,Hotel,THB,3500,,IDR\n', mkCtx({ report: 'IDR' }));
  assert.strictEqual(p.items[0].row['Billed Currency'], 'IDR'); assert.strictEqual(p.items[1].row['Billed Currency'], '');
});
t('expenses import: duplicates vs existing are flagged, counted once each; identical rows inside the file are both kept', () => {
  const existing = [{ Date: '2026-12-01', Subcategory: 'Café', Currency: 'SGD', Amount: '5', 'Payment Type': '', Channel: '', Note: '', Tag: '' }];
  const txt = 'Date,Subcategory,Currency,Amount\n01/12/2026,Café,SGD,5.00\n2026-12-01,Café,SGD,5\n';
  const p = Core.prepareImport('expenses', txt, mkCtx({ existing }));
  assert.deepStrictEqual(p.items.map(i => i.dup), [true, false]);
  const q = Core.prepareImport('expenses', txt, mkCtx());
  assert.deepStrictEqual(q.items.map(i => i.dup), [false, false]);
});
t('expenses import: wrong file / missing columns -> fatal with a clear message', () => {
  assert.ok(Core.prepareImport('expenses', 'foo,bar\n1,2\n', mkCtx()).fatal);
  assert.ok(/Missing required/.test(Core.prepareImport('expenses', 'Date,Currency\n2026-12-01,SGD\n', mkCtx()).fatal));
});
t('trips import', () => {
  const existing = [{ Name: 'Tokyo', 'Start Date': '2027-01-09', 'End Date': '2027-01-14', Note: '' }];
  const p = Core.prepareImport('trips', 'Name,Start Date,End Date,Note\nTokyo,9/1/2027,14/01/2027,\nBali,2027-03-01,,solo\nBad,2027-03-05,2027-03-01,\n,2027-01-01,,\n', mkCtx({ existing }));
  assert.deepStrictEqual(p.items.map(i => [i.row.Name, i.dup, i.row['End Date']]), [['Tokyo', true, '2027-01-14'], ['Bali', false, '2027-03-01']]);
  assert.strictEqual(p.errors.length, 2);
});
t('fx import: dated rows = history, blank date = current; add/update/same classified', () => {
  const txt = 'Date,Currency,Rate to IDR\n2025-06-30,SGD,12760.44\n2025-06-30,THB,510\n2026-11-30,KRW,13.2\n,KRW,14\n,THB,540.10\n,IDR,1\n2026-11-30,XXX,abc\n2026-02-30,THB,500\n';
  const p = Core.prepareImport('fx', txt, mkCtx());
  assert.deepStrictEqual(p.items.map(i => [i.type, i.row.cur, i.action]), [['hist', 'SGD', 'same'], ['hist', 'THB', 'update'], ['hist', 'KRW', 'add'], ['cur', 'KRW', 'update'], ['cur', 'THB', 'same']]);
  assert.strictEqual(p.errors.length, 3);
  assert.ok(p.items[1].warns[0].includes('replaces'));
});
t('fx import: month-end date inside same month as existing row is matched by month', () => {
  const p = Core.prepareImport('fx', 'Date,Currency,Rate to IDR\n2025-06-15,SGD,12760.44\n', mkCtx());
  assert.strictEqual(p.items[0].action, 'same');
});

/* ---- number formats ---- */
t('parseNum strict modes never silently misread', () => {
  assert.strictEqual(Core.parseNum('13,562', 'eu'), 13.562);
  assert.strictEqual(Core.parseNum('13,562', 'us'), 13562);
  assert.ok(isNaN(Core.parseNum('12,5', 'us')));      // comma decimal is invalid in US mode -> visible error
  assert.ok(isNaN(Core.parseNum('12.5', 'eu')));      // dot decimal is invalid in EU mode
  assert.strictEqual(Core.parseNum('1.234,56', 'eu'), 1234.56);
  assert.strictEqual(Core.parseNum('Rp 1.234.567', 'eu'), 1234567);
  assert.strictEqual(Core.parseNum('1,234,567.5', 'us'), 1234567.5);
  assert.strictEqual(Core.parseNum('0,001', 'eu'), 0.001);
  assert.strictEqual(Core.parseNum('-5,5', 'eu'), -5.5);
  assert.ok(isNaN(Core.parseNum('1,2,3', 'eu')) && isNaN(Core.parseNum('1.2.3', 'us')));
  assert.strictEqual(Core.parseNum('1234.5', 'us'), 1234.5);
  assert.strictEqual(Core.parseNum('1234,5', 'eu'), 1234.5);
});
t('isAmbiguousNum', () => {
  assert.ok(Core.isAmbiguousNum('13,562') && Core.isAmbiguousNum('Rp1,234') && Core.isAmbiguousNum('1.234', true) && Core.isAmbiguousNum('13.562', true));
  assert.ok(!Core.isAmbiguousNum('13.562') && !Core.isAmbiguousNum('1,234.56', true) && !Core.isAmbiguousNum('12,5') && !Core.isAmbiguousNum('0,123') && !Core.isAmbiguousNum('1234'));
});
t('import: ambiguous numbers are reported in auto mode, resolved by the chosen format', () => {
  const txt = 'Date,Currency,Rate to IDR\n2026-11-30,KRW,"13,562"\n2026-11-30,THB,540.10\n';
  const a = Core.prepareImport('fx', txt, mkCtx());
  assert.strictEqual(a.ambiguous.length, 1); assert.strictEqual(a.ambiguous[0].read, 13562);
  const eu = Core.prepareImport('fx', txt, mkCtx({ numMode: 'eu' }));
  assert.strictEqual(eu.items[0].row.rate, 13.562); assert.strictEqual(eu.errors.length, 1); // 540.10 is not valid EU -> flagged, not misread
  const us = Core.prepareImport('fx', txt, mkCtx({ numMode: 'us' }));
  assert.strictEqual(us.items[0].row.rate, 13562); assert.strictEqual(us.items[1].row.rate, 540.1);
});

/* ---- phase 2 ---- */
t('parseMonth formats incl. Excel mangling', () => {
  assert.strictEqual(Core.parseMonth('2026-12'), '2026-12'); assert.strictEqual(Core.parseMonth('12/2026'), '2026-12');
  assert.strictEqual(Core.parseMonth('Dec-26'), '2026-12'); assert.strictEqual(Core.parseMonth('December 2026'), '2026-12');
  assert.strictEqual(Core.parseMonth('2026-12-31'), '2026-12'); assert.strictEqual(Core.parseMonth('31/12/2026'), '2026-12');
  assert.strictEqual(Core.parseMonth('2026-13'), null); assert.strictEqual(Core.parseMonth('x'), null); assert.strictEqual(Core.parseMonth(''), null);
});
const FXA = Core.buildFx(Core.seedRows('fx_current'), Core.seedRows('fx_history'), '2026-12');
const accs = [{ name: 'DBS SGD', cur: 'SGD', active: true }, { name: 'BCA IDR', cur: 'IDR', active: true }, { name: 'Old THB', cur: 'THB', active: false }, { name: 'New', cur: 'SGD', active: true }];
const B = (o) => new Map(Object.entries(o).map(([k, v]) => [k.toLowerCase(), new Map(Object.entries(v).map(([m, a]) => [m, { amt: a }]))]));
t('assets: explicit balance converts at that month rate; current month uses current table', () => {
  const bal = B({ 'DBS SGD': { '2025-06': 1000, '2026-12': 2000 } });
  const jun = Core.assetsAt(accs, bal, '2025-06', FXA, 'IDR'); assert.strictEqual(jun.total, 1000 * 12760.44);
  const dec = Core.assetsAt(accs, bal, '2026-12', FXA, 'IDR'); assert.strictEqual(dec.total, 2000 * 14088.12);
  assert.strictEqual(Core.assetsAt(accs, bal, '2026-12', FXA, 'SGD').total, 2000);
});
t('assets: carry-forward for active accounts only, flagged; missing listed; inactive excluded unless explicit', () => {
  const bal = B({ 'DBS SGD': { '2026-10': 500 }, 'Old THB': { '2026-10': 10000 }, 'BCA IDR': { '2026-12': 5000000 } });
  const r = Core.assetsAt(accs, bal, '2026-12', FXA, 'SGD');
  assert.strictEqual(r.carried, 1); assert.deepStrictEqual(r.missing.map(a => a.name), ['New']);
  assert.ok(!r.items.some(i => i.acc.name === 'Old THB'));
  assert.ok(Math.abs(r.total - (500 + 5000000 / 14088.12)) < 1e-6);
  const oct = Core.assetsAt(accs, bal, '2026-10', FXA, 'SGD'); assert.ok(oct.items.some(i => i.acc.name === 'Old THB'));
});
t('assets: past month with no logged rate is flagged estimated, unknown currency is counted unconverted', () => {
  const bal = B({ 'DBS SGD': { '2025-09': 1 } }); const a2 = accs.concat([{ name: 'Yen', cur: 'JPY', active: true }]); bal.set('yen', new Map([['2025-09', { amt: 100 }]]));
  const r = Core.assetsAt(a2, bal, '2025-09', FXA, 'SGD'); assert.strictEqual(r.est, true); assert.strictEqual(r.unconv, 1);
});
t('assetTrend', () => {
  const bal = B({ 'DBS SGD': { '2026-10': 100, '2026-12': 300 } });
  assert.deepStrictEqual(Core.assetTrend([accs[0]], bal, ['2026-09', '2026-10', '2026-11', '2026-12'], FXA, 'SGD'), [0, 100, 100, 300]);
});
t('package state machine', () => {
  const p = { Sessions: '12', 'Expiry Date': '2027-01-01', Status: '' };
  assert.strictEqual(Core.packageInfo(p, 3, '2026-12-17').state, 'active'); assert.strictEqual(Core.packageInfo(p, 3, '2026-12-17').left, 9);
  assert.strictEqual(Core.packageInfo(p, 3, '2026-12-17').days, 15);
  assert.strictEqual(Core.packageInfo(p, 12, '2026-12-17').state, 'completed');
  assert.strictEqual(Core.packageInfo(p, 3, '2027-01-02').state, 'lapsed');
  assert.strictEqual(Core.packageInfo({ ...p, Status: 'Expired' }, 3, '2026-12-17').state, 'expired');
  assert.strictEqual(Core.packageInfo({ ...p, Status: 'Expired' }, 12, '2026-12-17').state, 'completed');
  assert.strictEqual(Core.packageInfo({ Sessions: '5', 'Expiry Date': '' }, 0, '2030-01-01').state, 'active');
  assert.strictEqual(Core.packageInfo(p, 13, '2026-12-17').over, true);
});
t('package id, subcategory guess, add months', () => {
  assert.strictEqual(Core.makePackageId('Facial 12x!', '2026-01-01', []), 'facial-12x-2026-01-01');
  assert.strictEqual(Core.makePackageId('Facial 12x', '2026-01-01', ['Facial-12x-2026-01-01']), 'facial-12x-2026-01-01-2');
  const sm = new Map(Core.seedRows('categories').map(r => [r.Subcategory.toLowerCase(), { cat: r.Category, sub: r.Subcategory }]));
  assert.strictEqual(Core.guessSubcategory('Glow Facial 12 sessions', sm), 'Facial'); assert.strictEqual(Core.guessSubcategory('Gym membership', sm), 'Exercise');
  assert.strictEqual(Core.guessSubcategory('Something', sm), 'Beauty Products');
  assert.strictEqual(Core.addMonthsToDate('2026-01-31', 1), '2026-02-28'); assert.strictEqual(Core.addMonthsToDate('2026-01-01', 12), '2027-01-01');
});

t('category IDs: deterministic, collision-safe, shared per category, old files migrated', () => {
  const mk = () => Core.tableFromText('Category,Subcategory,Icon\r\nFood,Café,🍜\r\nFood,Cafe,🍜\r\nHome,Rent,🏠\r\n', Core.FILES.categories.cols).rows;
  const a = mk(), b = mk(); assert.ok(Core.assignCategoryIds(a)); Core.assignCategoryIds(b);
  assert.deepStrictEqual(a.map(r => r['Subcategory ID']), b.map(r => r['Subcategory ID']));   // two devices agree
  assert.strictEqual(new Set(a.map(r => r['Subcategory ID'])).size, 3);                        // Café / Cafe do not collide
  assert.strictEqual(a[0]['Category ID'], a[1]['Category ID']); assert.notStrictEqual(a[0]['Category ID'], a[2]['Category ID']);
  assert.ok(a.every(r => r.Active === 'Y'));
  const ids = a.map(r => r['Subcategory ID']); a[0].Subcategory = 'Coffee'; assert.strictEqual(Core.assignCategoryIds(a), false); assert.deepStrictEqual(a.map(r => r['Subcategory ID']), ids); // rename keeps ID
  assert.strictEqual(Core.isActiveFlag(''), true); assert.strictEqual(Core.isActiveFlag('N'), false);
});
t('expense IDs: stable, unique, duplicates re-issued', () => {
  const rows = [{ Date: '2026-01-01', Subcategory: 'a', Amount: '1' }, { Date: '2026-01-01', Subcategory: 'a', Amount: '1' }, { Date: '2026-01-02', Subcategory: 'a', Amount: '1', ID: 'keep-me' }, { Date: '2026-01-03', Subcategory: 'b', Amount: '2', ID: 'keep-me' }];
  assert.ok(Core.assignExpenseIds(rows)); const ids = rows.map(r => r.ID);
  assert.strictEqual(new Set(ids).size, 4); assert.strictEqual(ids[2], 'keep-me');
  assert.strictEqual(Core.assignExpenseIds(rows), false); assert.deepStrictEqual(rows.map(r => r.ID), ids);
});
t('import update mode: match by ID, only present columns, same = unchanged, blank clears', () => {
  const ex = [{ ID: 'e1', Date: '2026-12-01', Category: 'Food', Subcategory: 'Snacks', Currency: 'SGD', Amount: '4', 'Billed Amount': '', 'Billed Currency': '', 'Payment Type': 'Cash', Channel: 'Shop', Note: 'old', Tag: 'x' }];
  const sm = new Map([['snacks', { cat: 'Food', sub: 'Snacks' }], ['taxi', { cat: 'Transportation', sub: 'Taxi' }]]);
  const ctx = { mode: 'update', subMap: sm, currencies: ['SGD', 'IDR'], pays: ['Cash'], defaultCur: 'SGD', report: 'SGD', existing: ex };
  let p = Core.prepareImport('expenses', 'ID,Note,Amount\ne1,new note,"5,00"\n', ctx);
  assert.strictEqual(p.fatal, null); assert.strictEqual(p.items.length, 1); assert.strictEqual(p.items[0].action, 'update'); assert.deepStrictEqual(Object.keys(p.items[0].row).sort(), ['Amount', 'Note']);
  assert.deepStrictEqual(p.items[0].changes.map(c => c.col).sort(), ['Amount', 'Note']);
  p = Core.prepareImport('expenses', 'ID,Note,Tag\ne1,old,x\n', ctx); assert.strictEqual(p.items[0].action, 'same'); assert.ok(p.items[0].dup);
  p = Core.prepareImport('expenses', 'ID,Subcategory\ne1,Taxi\n', ctx); assert.strictEqual(p.items[0].row.Category, 'Transportation'); assert.strictEqual(p.items[0].row.Subcategory, 'Taxi');
  p = Core.prepareImport('expenses', 'ID,Note\ne1,\n', ctx); assert.strictEqual(p.items[0].row.Note, ''); assert.strictEqual(p.items[0].action, 'update');
  p = Core.prepareImport('expenses', 'ID,Amount\ne1,abc\n', ctx); assert.strictEqual(p.items.length, 0); assert.strictEqual(p.errors.length, 1);
  p = Core.prepareImport('expenses', 'ID,Note\nnope,hi\n', ctx); assert.strictEqual(p.errors.length, 1); assert.ok(/not found/.test(p.errors[0].msg));
  p = Core.prepareImport('expenses', 'ID,Date,Subcategory,Amount\nnope,2026-12-05,Taxi,9\n', ctx); assert.strictEqual(p.items[0].action, 'add');
  p = Core.prepareImport('expenses', 'ID,Note\ne1,x\n', Object.assign({}, ctx, { mode: 'add' })); assert.ok(p.fatal && /Missing required/.test(p.fatal));
});
t('import update mode: trips matched by name', () => {
  const ex = [{ Name: 'Tokyo', 'Start Date': '2027-01-09', 'End Date': '2027-01-14', Note: '' }, { Name: 'Bali', 'Start Date': '2027-03-01', 'End Date': '2027-03-05', Note: '' }, { Name: 'Bali', 'Start Date': '2028-03-01', 'End Date': '2028-03-05', Note: '' }];
  const ctx = { mode: 'update', existing: ex, currencies: [], subMap: new Map(), pays: [] };
  let p = Core.prepareImport('trips', 'Name,Note\nTokyo,sakura\n', ctx); assert.strictEqual(p.items[0].action, 'update'); assert.strictEqual(p.items[0].target, ex[0]); assert.deepStrictEqual(Object.keys(p.items[0].row), ['Name', 'Note']);
  p = Core.prepareImport('trips', 'Name,Note\nBali,x\n', ctx); assert.strictEqual(p.errors.length, 1);                     // ambiguous
  p = Core.prepareImport('trips', 'Name,Start Date,Note\nBali,2028-03-01,y\n', ctx); assert.strictEqual(p.items[0].target, ex[2]);
  p = Core.prepareImport('trips', 'Name,Start Date,End Date\nTokyo,2027-01-10,2027-01-14\n', ctx); assert.strictEqual(p.items[0].changes.length, 1);
  p = Core.prepareImport('trips', 'Name,Start Date\nNew place,2027-05-01\n', ctx); assert.strictEqual(p.items[0].action, 'add'); assert.strictEqual(p.items[0].row['End Date'], '2027-05-01');
});

t('trip attribution: tag first, then dates; stats', () => {
  const trips = [{ i: 0, start: '2027-01-09', end: '2027-01-14', tag: 'tokyo' }, { i: 1, start: '2027-01-12', end: '2027-01-20', tag: '' }, { i: 2, start: '2027-03-01', end: '2027-03-05', tag: 'bali' }];
  const E = (date, tags, tot, cat) => ({ date, tags, tot, cat: cat || 'Food', issue: null });
  const ex = [E('2026-11-01', ['Tokyo'], 300, 'Travel'), E('2027-01-10', [], 50), E('2027-01-13', [], 40), E('2027-01-13', ['bali'], 10), E('2027-02-01', [], 99), { date: '2027-01-10', tags: [], tot: 5, issue: 'bad date' }];
  const m = Core.attributeToTrips(trips, ex);
  assert.strictEqual(m.get(0).length, 2);          // tagged flight booked months earlier + 10 Jan
  assert.strictEqual(m.get(1).length, 1);          // 13 Jan: both trips contain it, later start wins
  assert.strictEqual(m.get(2).length, 1);          // tag beats date: bali tag on 13 Jan -> Bali
  const st = Core.tripStats(trips[0], m.get(0));
  assert.strictEqual(st.spent, 350); assert.strictEqual(st.outside, 300); assert.strictEqual(st.inside, 50); assert.strictEqual(st.days.get('2027-01-10'), 50);
  const st2 = Core.tripStats(trips[0], [E('2027-01-10', [], 5), { date: '2027-01-10', tags: [], cat: 'Food' }]);
  assert.strictEqual(st2.miss, 1); assert.strictEqual(st2.spent, 5);
});
t('trip import: budget, budget currency, tag, update by name', () => {
  const ctx = { mode: 'add', existing: [], currencies: ['SGD', 'JPY'], subMap: new Map(), pays: [], report: 'SGD' };
  let p = Core.prepareImport('trips', 'Name,Start Date,Budget,Budget Currency,Tag\nTokyo,2027-01-09,"1,500.50",JPY,tokyo27; extra\nKyoto,2027-02-01,200,,\nNoBud,2027-03-01,,JPY,\n', ctx);
  assert.strictEqual(p.items.length, 3); assert.strictEqual(p.items[0].row.Budget, '1500.5'); assert.strictEqual(p.items[0].row['Budget Currency'], 'JPY'); assert.strictEqual(p.items[0].row.Tag, 'tokyo27');
  assert.strictEqual(p.items[1].row['Budget Currency'], 'SGD'); assert.strictEqual(p.items[2].row['Budget Currency'], '');
  p = Core.prepareImport('trips', 'Name,Start Date,Budget\nX,2027-01-01,abc\nY,2027-01-01,-5\n', ctx); assert.strictEqual(p.errors.length, 2);
  const ex = [{ Name: 'Tokyo', 'Start Date': '2027-01-09', 'End Date': '2027-01-14', Note: '', Budget: '1500', 'Budget Currency': 'SGD', Tag: '' }];
  p = Core.prepareImport('trips', 'Name,Budget\nTokyo,2000\n', Object.assign({}, ctx, { mode: 'update', existing: ex }));
  assert.strictEqual(p.items[0].action, 'update'); assert.deepStrictEqual(p.items[0].changes.map(c => c.col), ['Budget']);
  p = Core.prepareImport('trips', 'Name,Budget\nTokyo,1500\n', Object.assign({}, ctx, { mode: 'update', existing: ex })); assert.strictEqual(p.items[0].action, 'same');
  p = Core.prepareImport('trips', 'Name,Tag\nTokyo,jp\n', Object.assign({}, ctx, { mode: 'update', existing: ex })); assert.strictEqual(p.items[0].row.Tag, 'jp'); assert.ok(!('Budget Currency' in p.items[0].row));
  assert.ok(Core.templateText('trips').includes('Budget Currency'));
  const old = Core.tableFromText('Name,Start Date,End Date,Note\r\nT,2027-01-01,2027-01-02,hi\r\n', Core.FILES.trips.cols); assert.strictEqual(old.rows[0].Budget, '');
});

t('installments: split, dates, owed, forecast, debt net worth', () => {
  assert.deepStrictEqual(Core.splitParts(100, 3, 'SGD'), [33.33, 33.33, 33.34]);
  assert.deepStrictEqual(Core.splitParts(1000, 3, 'IDR'), [333, 333, 334]);
  assert.deepStrictEqual(Core.monthlyDates('2027-01-31', 31, 4), ['2027-02-28', '2027-03-31', '2027-04-30']);
  assert.strictEqual(Core.addMonthsOn('2027-01-15', 1, 31), '2027-02-28');
  const plan = { start: '2027-01-10', cur: 'SGD', items: [{ status: 'paid', amt: 100, paid: '2027-01-10' }, { status: 'pending', amt: 100 }, { status: 'skipped', amt: 100 }, { status: 'paid', amt: 50, paid: '2027-03-05' }] };
  assert.strictEqual(Core.installmentsOwed([plan], '2027-01')[0].amt, 150);   // pending 100 + part paid after month end 50
  assert.strictEqual(Core.installmentsOwed([plan], '2027-03')[0].amt, 100);
  assert.strictEqual(Core.installmentsOwed([plan], '2026-12').length, 0);
  assert.deepStrictEqual(Core.FILES.installments.cols.slice(0, 3), ['ID', 'Name', 'Total']);
  assert.ok(Core.FILES.accounts.cols.includes('Kind') && Core.FILES.accounts.cols.includes('Monthly In') && Core.FILES.payment_types.cols.includes('Account'));
  const bal = new Map([['bank', new Map([['2027-01', { amt: 1000 }]])], ['card', new Map([['2027-01', { amt: 300 }]])]]);
  const spend = new Map([['2027-02', 100]]), due = new Map([['2027-02', 50]]);
  const pa = Core.projectAccount({ name: 'Bank', monthlyIn: 500 }, bal, '2027-02', spend, due); assert.strictEqual(pa.end, 1350);
  const pd = Core.projectAccount({ name: 'Card', debt: true, monthlyIn: 100 }, bal, '2027-02', spend, due); assert.strictEqual(pd.end, 350);
  assert.strictEqual(Core.projectAccount({ name: 'Bank' }, bal, '2027-01', spend, due).recorded, true);
  assert.strictEqual(Core.projectAccount({ name: 'Bank' }, bal, '2026-12', spend, due), null);
});

t('payment type kinds', () => {
  const g = Core.guessPayType;
  assert.strictEqual(g('DBS CC'), 'Credit card'); assert.strictEqual(g('Cash'), 'Cash'); assert.strictEqual(g('BCA Account'), 'Debit card');
  assert.strictEqual(g('GrabPay'), 'E-wallet'); assert.strictEqual(g('Google Pay'), 'E-wallet'); assert.strictEqual(g('Food App'), 'E-wallet'); assert.strictEqual(g('ShopeePay'), 'E-wallet');
  assert.strictEqual(g('Something odd'), 'Other');
  assert.ok(Core.isDebtType('Credit card') && Core.isDebtType('Loan') && !Core.isDebtType('Savings'));
  assert.ok(Core.FILES.payment_types.cols.includes('Type'));
  assert.ok(Core.seedRows('payment_types').every(r => Core.PAY_TYPES.includes(r['Type'])));
});

t('income categories', () => {
  const rows = Core.seedRows('categories'), inc = rows.filter(r => r.Flow === 'Debit');
  assert.strictEqual(inc.length, 8); assert.ok(['Salary', 'Pocket money', 'Sales'].every(x => inc.some(r => r.Subcategory === x)));
  assert.ok(rows.filter(r => r.Flow !== 'Debit').every(r => r.Flow === 'Credit') && rows.length - inc.length === 74);
  const old = rows.filter(r => r.Flow !== 'Debit').map(r => ({ 'Subcategory': r.Subcategory }));
  assert.strictEqual(Core.incomeRows(old).length, 8);
  assert.strictEqual(Core.incomeRows(old.concat([{ Subcategory: 'salary' }])).length, 7);
  assert.strictEqual(Core.incomeRows(old)[0]['Subcategory ID'], 'sub-salary');
  assert.ok(Core.isDebitFlow('Debit') && Core.isDebitFlow('debit') && !Core.isDebitFlow('') && !Core.isDebitFlow('Credit'));
  const bal = new Map([['bank', new Map([['2027-01', { amt: 1000 }]])]]);
  const p = Core.projectAccount({ name: 'Bank', monthlyIn: 0 }, bal, '2027-02', new Map([['2027-02', 100]]), new Map(), new Map([['2027-02', 500]]));
  assert.strictEqual(p.end, 1400); assert.strictEqual(p.income, 500);
});

t('couple settle-up', () => {
  const e = (tot, payer, split, extra) => Object.assign({ tot, payer, split }, extra || {});
  // Alice (me) paid 100 shared: Bob owes 50. Bob paid 30 shared: Alice owes 15. Net +35.
  let r = Core.settleUp([e(100, 'Alice', 'Shared'), e(30, 'Bob', 'Shared')], 'Alice', 'Bob'); assert.strictEqual(r.net, 35); assert.strictEqual(r.n, 2); assert.strictEqual(r.shared, 130);
  assert.strictEqual(Core.settleUp([e(40, '', 'Shared')], 'Alice', 'Bob').net, 20);                    // blank payer = me
  assert.strictEqual(Core.settleUp([e(60, 'Alice', 'Bob')], 'Alice', 'Bob').net, 60);                  // I paid for Bob alone
  assert.strictEqual(Core.settleUp([e(60, 'Bob', 'Alice')], 'Alice', 'Bob').net, -60);                 // Bob paid for me alone
  assert.strictEqual(Core.settleUp([e(60, 'Alice', 'Alice'), e(50, 'Alice', '')], 'Alice', 'Bob').net, 0);   // own spending: no debt
  assert.strictEqual(Core.settleUp([e(100, 'Alice', 'Shared', { inc: true }), e(100, 'Alice', 'Shared', { issue: 'x' }), e(null, 'Alice', 'Shared')], 'Alice', 'Bob').n, 0);
  assert.strictEqual(Core.settleUp([e(100, 'alice', 'shared')], 'ALICE', 'bob').net, 50);              // case-insensitive
  assert.ok(Core.FILES.expenses.cols.includes('Paid By') && Core.FILES.expenses.cols.includes('Split') && Core.FILES.accounts.cols.includes('Owner'));
});

t('fx: both directions typed by hand', () => {
  const cur = [{ Currency: 'IDR', 'Rate to IDR': '1', 'Rate to SGD': '0.00007' }, { Currency: 'SGD', 'Rate to IDR': '14000', 'Rate to SGD': '' }, { Currency: 'THB', 'Rate to IDR': '540', 'Rate to SGD': '0.0385' }, { Currency: 'KRW', 'Rate to IDR': '13', 'Rate to SGD': '' }];
  const hist = [{ Date: '2026-03-31', Currency: 'THB', 'Rate to IDR': '500', 'Rate to SGD': '0.036' }, { Date: '2026-03-31', Currency: 'SGD', 'Rate to IDR': '13000', 'Rate to SGD': '' }, { Date: '2026-03-31', Currency: 'IDR', 'Rate to IDR': '', 'Rate to SGD': '0.00008' }];
  const fx = Core.buildFx(cur, hist, '2026-12');
  assert.strictEqual(fx.factor('IDR', 'SGD', '2026-12').f, 0.00007);          // typed, not 1/14000
  assert.strictEqual(fx.factor('SGD', 'IDR', '2026-12').f, 14000);
  assert.strictEqual(fx.factor('THB', 'SGD', '2026-12').f, 0.0385);
  assert.strictEqual(fx.factor('THB', 'IDR', '2026-12').f, 540);
  assert.ok(Math.abs(fx.factor('KRW', 'SGD', '2026-12').f - 13 / 14000) < 1e-12);  // blank SGD rate falls back to the IDR rates
  assert.ok(Math.abs(fx.factor('THB', 'KRW', '2026-12').f - 540 / 13) < 1e-12);
  assert.strictEqual(fx.factor('THB', 'SGD', '2026-03').f, 0.036);              // month-end history
  assert.strictEqual(fx.factor('IDR', 'SGD', '2026-03').f, 0.00008);
  assert.strictEqual(fx.factor('THB', 'IDR', '2026-03').f, 500);
  assert.strictEqual(fx.factor('THB', 'THB', '2026-12').f, 1);
  assert.strictEqual(fx.bad.length, 0);
  const old = Core.buildFx([{ Currency: 'SGD', 'Rate to IDR': '14000' }, { Currency: 'THB', 'Rate to IDR': '540' }], [], '2026-12');   // files from before the SGD column
  assert.ok(Math.abs(old.factor('THB', 'SGD', '2026-12').f - 540 / 14000) < 1e-12 && old.bad.length === 0);
  const imp = Core.prepareImport('fx', 'Date,Currency,Rate to IDR,Rate to SGD\n,THB,,0.04\n,IDR,,0.00007\n,IDR,1,\n,SGD,,1\n,KRW,,\n', { currencies: ['IDR', 'SGD', 'THB', 'KRW'], fxCur: { THB: 540 }, fxCurS: {}, fxHist: [] });
  assert.strictEqual(imp.items.length, 2);
  assert.deepStrictEqual(imp.items.map(i => i.row.rateS), [0.04, 0.00007]);
  assert.strictEqual(imp.errors.length, 3);
});

console.log(n + ' passed');
