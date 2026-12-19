/* Phase 0 checks. Plain JS, no libraries. Runs inside the Capacitor WebView; talks to the native DriveAuth plugin
   for a Drive access token and to the Drive REST API for everything else (same calls the web app already makes).
   It never creates or deletes anything. The only write (check 8/9) uploads a file's own, byte-identical contents. */
(function () {
  'use strict';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER_NAME = 'PersonalDashboard';
  const $ = s => document.querySelector(s);
  // A page without a bundler may not have Capacitor.registerPlugin, so try the three ways the bridge exposes plugins.
  function getPlugin() {
    const C = window.Capacitor; if (!C) return null;
    try { if (typeof C.registerPlugin === 'function') { const p = C.registerPlugin('DriveAuth'); if (p) return p; } } catch (e) {}
    if (C.Plugins && C.Plugins.DriveAuth) return C.Plugins.DriveAuth;
    if (typeof C.nativePromise === 'function') return { authorize: o => C.nativePromise('DriveAuth', 'authorize', o || {}), info: () => C.nativePromise('DriveAuth', 'info', {}) };
    return null;
  }
  let DA = null;
  function diag() {
    const C = window.Capacitor; if (!C) return 'window.Capacitor does not exist: this page is not running inside the app (or the app bridge did not load).';
    let names = ''; try { names = (C.PluginHeaders || []).map(h => h.name).join(', '); } catch (e) {}
    return 'platform=' + (C.getPlatform ? C.getPlatform() : '?') + ', native=' + (C.isNativePlatform ? C.isNativePlatform() : '?') + '\nregisterPlugin=' + typeof C.registerPlugin + ', Plugins=' + typeof C.Plugins + ', nativePromise=' + typeof C.nativePromise + '\nnative plugins the app reports: ' + (names || '(none listed)') + '\norigin=' + location.origin;
  }
  const TITLES = {
    1: 'Existing JavaScript app is packaged in the APK', 2: 'Runs from local files', 3: 'Native identity (package, signing key, Google Play services)',
    4: 'Native Google authorization (Drive access)', 5: 'Silent re-authorization (no screen) for later background use',
    6: 'Existing PersonalDashboard folder is visible', 7: 'List and read an existing CSV', 8: 'Write round-trip (identical bytes)', 9: 'Conditional write (If-Match)'
  };
  const res = {}; let TOKEN = null, FOLDER = null, FILES = [], STOP = '';
  const ICON = { ok: '✅', fail: '❌', warn: '⚠️', info: 'ℹ️', run: '⏳', todo: '▫️' };
  const set = (id, status, detail) => { res[id] = { status, detail: detail || '' }; render(); };
  const log = m => { $('#log').textContent += m + '\n'; };
  function render() {
    let h = '';
    if (STOP) h += '<div class="card stop"><div class="t">❌ STOP</div><div class="d">' + esc(STOP) + '</div></div>';
    for (let i = 1; i <= 9; i++) { const r = res[i] || { status: 'todo', detail: '' };
      h += '<div class="card"><div class="row"><div class="ic">' + ICON[r.status] + '</div><div><div class="t">' + i + ' · ' + esc(TITLES[i]) + '</div><div class="d">' + esc(r.detail) + '</div></div></div></div>'; }
    $('#list').innerHTML = h;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const errMsg = e => (e && e.message) ? e.message : String(e);

  async function token(force) {
    if (TOKEN && !force) return TOKEN;
    const quiet = await DA.authorize({ interactive: false });
    if (quiet.status === 'ok') { TOKEN = quiet.accessToken; return TOKEN; }
    const loud = await DA.authorize({ interactive: true }); TOKEN = loud.accessToken; return TOKEN;
  }
  async function dfetch(url, opts, retried) {
    const t = await token();
    const r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({}, opts && opts.headers, { Authorization: 'Bearer ' + t }) }));
    if (r.status === 401 && !retried) { TOKEN = null; await token(true); return dfetch(url, opts, true); }
    return r;
  }
  const q = s => encodeURIComponent(s);

  async function c1() {
    set(1, 'run');
    try {
      const a = await fetch('app.js'), b = await fetch('core.js'), h = await fetch('app.html');
      if (!a.ok || !b.ok || !h.ok) throw new Error('app files missing from the package');
      const sa = (await a.text()).length, sb = (await b.text()).length;
      set(1, 'ok', 'app.js ' + Math.round(sa / 1024) + ' KB, core.js ' + Math.round(sb / 1024) + ' KB and app.html were read from inside the APK. Open the app from the first page to confirm it starts.');
    } catch (e) { set(1, 'fail', errMsg(e)); }
  }
  function c2() {
    const native = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
    set(2, native ? 'ok' : 'fail', 'Platform: ' + (window.Capacitor ? Capacitor.getPlatform() : 'none') + ' · origin: ' + location.origin + ' · internet right now: ' + (navigator.onLine ? 'yes' : 'NO (and this page still loaded)') + '\nFor the full proof, repeat with airplane mode on (see the card below).');
  }
  async function c3() {
    set(3, 'run');
    try {
      const i = await DA.info();
      const gms = /^available/.test(i.playServices);
      set(3, gms ? 'ok' : 'fail', 'Package: ' + i.package + '\nSigning SHA-1: ' + i.sha1 + '\nGoogle Play services: ' + i.playServices + '\nDevice: ' + i.device + ' (Android API ' + i.sdk + ')' + (gms ? '' : '\nWithout Google Play services the native sign-in cannot work on this phone.'));
    } catch (e) { set(3, 'fail', errMsg(e) + '\n' + diag()); }
  }
  async function c4() {
    set(4, 'run', 'A Google screen may open. Choose your account and allow access to files this app creates or opens.');
    const t0 = Date.now();
    try { const r = await DA.authorize({ interactive: true }); TOKEN = r.accessToken;
      const hasScope = (r.scopes || []).some(s => /drive\.file$/.test(s));
      set(4, hasScope ? 'ok' : 'warn', 'Got an access token (' + TOKEN.length + ' characters, not shown) in ' + Math.round((Date.now() - t0) / 100) / 10 + ' s.\nGranted: ' + (r.scopes || []).join(', '));
    } catch (e) { set(4, 'fail', errMsg(e)); throw e; }
  }
  async function c5() {
    set(5, 'run');
    try { const r = await DA.authorize({ interactive: false });
      if (r.status === 'ok') { TOKEN = r.accessToken; set(5, 'ok', 'A fresh token was issued with no screen. A background job (WorkManager) can do the same later, so sync without opening the app looks feasible. Test again after a few hours and after a phone restart to be sure.'); }
      else set(5, 'fail', 'Google asked for a screen again. Background sync would need the app open. (' + r.status + ')');
    } catch (e) { set(5, 'fail', errMsg(e)); }
  }
  async function c6() {
    set(6, 'run');
    try {
      const url = API + '/files?q=' + q("name='" + FOLDER_NAME + "' and mimeType='application/vnd.google-apps.folder' and trashed=false") + '&fields=files(id,name,createdTime,ownedByMe)&pageSize=10';
      const r = await dfetch(url); if (!r.ok) throw new Error('Drive ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json(); const fs = j.files || [];
      if (fs.length === 0) {
        STOP = 'The Android sign-in cannot see your existing "' + FOLDER_NAME + '" folder. Nothing was created or changed. This is what the drive.file permission does: an app only sees files it created or that you opened with it, and the Android app is treated as a different app from the website version.\n\nOptions (decide before any further work):\nA) Keep drive.file and add a one-time "pick the folder" step using Google\'s file picker for the Android app.\nB) Use the broader Drive permission. Simpler, but a more sensitive permission that Google reviews for public apps (fine for personal use in testing mode, but it needs a fresh consent).\nC) Check that the Android OAuth client is in the SAME Google Cloud project as the web client. If not, move it and retest. Try this first.';
        set(6, 'fail', '0 folders named ' + FOLDER_NAME + ' visible to this app.'); throw new Error('stop');
      }
      FOLDER = fs[0].id;
      set(6, fs.length === 1 ? 'ok' : 'warn', fs.length + ' folder(s) named ' + FOLDER_NAME + ' visible' + (fs.length > 1 ? ' (using the oldest listed; two folders with this name exist in your Drive: check which one the web app uses)' : '') + '.\nOwned by you: ' + (fs[0].ownedByMe ? 'yes' : 'no') + ' · created ' + (fs[0].createdTime || '').slice(0, 10));
    } catch (e) { if (e.message !== 'stop') set(6, 'fail', errMsg(e)); throw e; }
  }
  async function c7() {
    set(7, 'run');
    try {
      const url = API + '/files?q=' + q("'" + FOLDER + "' in parents and trashed=false") + '&fields=files(id,name,size,md5Checksum,modifiedTime)&pageSize=100&orderBy=name';
      const r = await dfetch(url); if (!r.ok) throw new Error('Drive ' + r.status + ': ' + (await r.text()).slice(0, 200));
      FILES = (await r.json()).files || [];
      const csv = FILES.filter(f => /\.csv$/i.test(f.name));
      $('#wfile').innerHTML = csv.map(f => '<option value="' + esc(f.id) + '">' + esc(f.name) + ' (' + f.size + ' bytes)</option>').join('');
      const pref = ['error_log.csv', 'fx_history.csv']; const w = csv.find(f => f.name === pref[0]) || csv.find(f => f.name === pref[1]); if (w) $('#wfile').value = w.id;
      if (!csv.length) { set(7, 'fail', 'The folder is visible but holds no CSV files this app can see.'); return; }
      const f = csv.find(x => x.name === 'expenses.csv') || csv[0];
      const g = await dfetch(API + '/files/' + f.id + '?alt=media'); if (!g.ok) throw new Error('read ' + g.status);
      const buf = await g.arrayBuffer(); const u = new Uint8Array(buf);
      const bom = u.length > 2 && u[0] === 0xEF && u[1] === 0xBB && u[2] === 0xBF; const txt = new TextDecoder().decode(buf);
      const lines = txt.split(/\r?\n/).filter(Boolean);
      const same = String(buf.byteLength) === String(f.size);
      set(7, same ? 'ok' : 'warn', csv.length + ' CSV file(s): ' + csv.map(x => x.name).join(', ') + '\nRead ' + f.name + ': ' + buf.byteLength + ' bytes (Drive says ' + f.size + '), ' + (lines.length - 1) + ' data row(s), UTF-8 BOM ' + (bom ? 'yes' : 'no') + '.\nHeader: ' + (lines[0] || '').replace(/^\uFEFF/, '').slice(0, 160));
    } catch (e) { set(7, 'fail', errMsg(e)); }
  }
  async function writeTest(id, headers) {
    const fid = $('#wfile').value; const meta = FILES.find(f => f.id === fid);
    if (!meta) { set(id, 'fail', 'Run checks 1–7 first, then pick a file.'); return; }
    if (!confirm('Upload ' + meta.name + ' back to Drive with exactly the same contents?')) return;
    set(id, 'run');
    try {
      const g = await dfetch(API + '/files/' + fid + '?alt=media'); if (!g.ok) throw new Error('read ' + g.status);
      const bytes = await g.arrayBuffer();
      let r;
      try { r = await dfetch(UP + '/files/' + fid + '?uploadType=media&fields=id,md5Checksum,size', { method: 'PATCH', headers: Object.assign({ 'Content-Type': 'text/csv' }, headers), body: bytes }); }
      catch (e) { if (id === 9) { set(9, 'info', 'Inconclusive: the request was blocked before reaching Drive (' + errMsg(e) + '). This is probably a browser-security rule for the If-Match header, not a Drive answer.'); return; } throw e; }
      if (id === 9 && r.status === 412) { set(9, 'ok', 'Drive refused the write with the wrong version tag (HTTP 412). Conditional writes are supported, so a safe "only if nobody changed it" upload is possible.'); return; }
      if (!r.ok) throw new Error('write ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json(); const intact = j.md5Checksum === meta.md5Checksum && String(j.size) === String(meta.size);
      if (id === 9) set(9, intact ? 'info' : 'fail', intact ? 'Drive ACCEPTED the write despite a wrong version tag (HTTP ' + r.status + '), so it ignored If-Match. Two people editing one file could overwrite each other. For a couple version each person should write only their own file.\n' + meta.name + ' is unchanged.' : 'Write accepted and the checksum changed: ' + meta.md5Checksum + ' -> ' + j.md5Checksum);
      else set(8, intact ? 'ok' : 'fail', (intact ? meta.name + ' was uploaded and its checksum is identical afterwards (' + j.md5Checksum + '). Writing works and the bytes are preserved.' : 'Upload worked but the checksum changed: ' + meta.md5Checksum + ' -> ' + j.md5Checksum + '. Tell me before using the app on this phone.'));
    } catch (e) { set(id, 'fail', errMsg(e)); }
  }
  async function runAll() {
    $('#runAll').disabled = true; STOP = ''; $('#log').textContent = '';
    try {
      DA = getPlugin(); await c1(); c2();
      if (!DA) { set(3, 'fail', 'The native DriveAuth plugin is not reachable.\n' + diag()); return; }
      await c3(); await c4(); await c5(); await c6(); await c7();
      $('#note').textContent = 'Done. Now try 8 and 9 below, then copy the report.';
    } catch (e) { log('stopped: ' + errMsg(e)); $('#note').textContent = 'Stopped early. See the failed card.'; }
    $('#runAll').disabled = false;
  }
  function report() {
    return ['PersonalDash Phase 0 report ' + new Date().toISOString()].concat(Object.keys(TITLES).map(i => { const r = res[i] || { status: 'todo', detail: '' }; return ICON[r.status] + ' ' + i + ' ' + TITLES[i] + ': ' + r.detail.replace(/\n/g, ' | '); })).concat(STOP ? ['STOP: ' + STOP.split('\n')[0]] : []).join('\n');
  }
  $('#runAll').onclick = runAll;
  $('#w8').onclick = () => writeTest(8, {});
  $('#w9').onclick = () => writeTest(9, { 'If-Match': '"phase0-not-a-real-etag"' });
  $('#copy').onclick = async () => { const t = report(); try { await navigator.clipboard.writeText(t); $('#note').textContent = 'Report copied. It contains no access token.'; } catch (e) { $('#log').textContent = t; $('#note').textContent = 'Could not copy automatically: the report is at the bottom, select and copy it.'; } };
  render();
})();
