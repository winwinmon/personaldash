// Builds mobile/www from the web app in the repo root. Nothing in the web app is modified or duplicated in git:
// www/ is generated on every build and is git-ignored.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');      // repo root (where index.html lives)
const MOBILE = path.resolve(__dirname, '..');
const WWW = path.join(MOBILE, 'www');
const need = ['index.html', 'js/app.js', 'js/core.js'];
const missing = need.filter(f => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) { console.error('Cannot find ' + missing.join(', ') + ' in ' + ROOT + '. The mobile/ folder must sit in the same repo folder as the web app.'); process.exit(1); }
fs.rmSync(WWW, { recursive: true, force: true }); fs.mkdirSync(WWW, { recursive: true });
const copy = (from, to) => fs.copyFileSync(path.join(ROOT, from), path.join(WWW, to || from));
copy('index.html');                            // the real app is the start page
fs.mkdirSync(path.join(WWW, 'js')); fs.mkdirSync(path.join(WWW, 'img'));
['js/app.js', 'js/core.js', 'js/config.js'].forEach(f => { if (fs.existsSync(path.join(ROOT, f))) copy(f); else console.warn('warning: ' + f + ' not found'); });
['manifest.webmanifest', 'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png'].forEach(f => { if (fs.existsSync(path.join(ROOT, f))) copy(f); });
// Inside the APK the files are always local, so no service worker caching is wanted. A no-op worker keeps app.js's
// registration call quiet (the app also skips registration when it runs inside Capacitor).
fs.writeFileSync(path.join(WWW, 'sw.js'), "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', e => e.waitUntil(self.clients.claim()));\n");
fs.copyFileSync(path.join(MOBILE, 'phase0', 'phase0.html'), path.join(WWW, 'phase0.html'));
fs.copyFileSync(path.join(MOBILE, 'phase0', 'phase0.js'), path.join(WWW, 'phase0.js'));
let total = 0; (function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : (total += fs.statSync(p).size); }); })(WWW);
console.log('www ready: ' + fs.readdirSync(WWW).join(', ') + ' (' + (total / 1024).toFixed(0) + ' KB)');
