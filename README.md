# PersonalDash

Personal expense / asset tracker. Web app (installable PWA) plus an Android app (Capacitor). Data lives as CSV files in your own Google Drive folder `PersonalDashboard`.

```
index.html, home.html, privacy.html   pages (must stay in the repo root: GitHub Pages serves from here)
manifest.webmanifest, sw.js           PWA manifest and service worker (must stay in the root so they cover the whole site)
js/        core.js (logic, no UI)  app.js (UI + Drive sync)  config.js (your Google Client ID goes here)
img/       app icons
docs/      SETUP.md (setup and features), WIDGET.md (home-screen widget), COUPLE.md and COUPLE_TEST.md (two-person plan and access test), PHASE0.md, PHASE1.md (Android build and test steps)
mobile/    Android app: Capacitor shell, native Google sign-in plugin, build script
tools/     couple-test.html (Drive sharing test page)
tests/     automated tests (npm install, then: node test_core.js, node smoke.js, node native.js)
.github/workflows/android.yml   builds the APKs (Actions -> Android build -> Run workflow)
```

The Android build copies `index.html`, `js/`, `img/` and `manifest.webmanifest` into the app, so web and Android always run the same code.

Android home-screen widget: see docs/WIDGET.md. Two-person version: partly built, see docs/COUPLE.md.
