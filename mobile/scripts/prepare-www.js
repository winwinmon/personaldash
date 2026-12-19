// Builds mobile/www from the web app in the repo root. Nothing in the web app is modified or duplicated in git:
// www/ is generated on every build and is git-ignored.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');      // repo root (where index.html lives)
const MOBILE = path.resolve(__dirname, '..');
const WWW = path.join(MOBILE, 'www');
const need = ['index.html', 'app.js', 'core.js'];
const missing = need.filter(f => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) { console.error('Cannot find ' + missing.join(', ') + ' in ' + ROOT + '. The mobile/ folder must sit in the same repo folder as the web app.'); process.exit(1); }
fs.rmSync(WWW, { recursive: true, force: true }); fs.mkdirSync(WWW, { recursive: true });
const copy = (from, to) => fs.copyFileSync(path.join(ROOT, from), path.join(WWW, to || from));
copy('index.html', 'app.html');                 // the real app, opened from the launcher page
['app.js', 'core.js', 'config.js'].forEach(f => { if (fs.existsSync(path.join(ROOT, f))) copy(f); else console.warn('warning: ' + f + ' not found'); });
['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'].forEach(f => { if (fs.existsSync(path.join(ROOT, f))) copy(f); });
// Inside the APK the files are always local, so no service worker caching is wanted. A no-op worker keeps app.js's
// registration call quiet (Phase 1 will switch registration off on native instead).
fs.writeFileSync(path.join(WWW, 'sw.js'), "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', e => e.waitUntil(self.clients.claim()));\n");
fs.copyFileSync(path.join(MOBILE, 'phase0', 'phase0.html'), path.join(WWW, 'phase0.html'));
fs.copyFileSync(path.join(MOBILE, 'phase0', 'phase0.js'), path.join(WWW, 'phase0.js'));
fs.writeFileSync(path.join(WWW, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>PersonalDash Android</title>
<style>body{font-family:system-ui,sans-serif;background:#fff3ff;color:#2b1630;margin:0;padding:24px;max-width:480px;margin:auto}h1{font-size:22px}a{display:block;background:#b0179e;color:#fff;text-decoration:none;padding:16px;border-radius:12px;margin:14px 0;font-weight:600;text-align:center}a.s{background:#fff;color:#b0179e;border:1px solid #f1d2f0}small{color:#86708b}</style></head><body>
<h1>PersonalDash (Android test build)</h1><a href="phase0.html">Phase 0 checks</a><a class="s" href="app.html">Open the PersonalDash app (bundled copy)</a>
<small>Build ${new Date().toISOString()}. Both pages are loaded from files inside this app, not from the internet.</small></body></html>`);
let total = 0; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : (total += fs.statSync(p).size); }); })(WWW);
console.log('www ready: ' + fs.readdirSync(WWW).join(', ') + ' (' + (total / 1024).toFixed(0) + ' KB)');
