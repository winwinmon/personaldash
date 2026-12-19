# Phase 1: the real PersonalDash inside the Android app

Phase 0 passed (bundled files, offline launch, native Google access, your existing folder visible, read and a byte-identical write). Phase 1 makes the **actual PersonalDash app** run in the Android shell and sync through the native Google access.

## What changed
- **Web app (`app.js`, `sw.js`)**: when it runs inside the Android app it asks Google Play services for a Drive token instead of opening the browser popup. A new token is fetched silently when needed (about hourly, or after a restart), so there are no popups and no hourly "Reconnect" on Android. On the PC and in the phone browser nothing changes.
- **Android package**: the app is now the start page (the old test launcher page is gone). Phase 0 checks are reachable from Settings → Android app.
- The service worker is not used inside the Android app, because the files are already inside it.

## Update steps
1. Upload the new web files (the `PersonalDash-app.zip` contents) to your repo root as usual, **and** the new `mobile/` folder (replace the old one). Commit.
2. Run **Android build** (Actions → *Android Phase 0 test build* → Run workflow). Download both APKs.
3. Install `app-debug.apk` over the old one (same signing key, so it updates in place).

## Please test, in this order
1. Open the app → **Settings → Connect to Drive**. Google's consent screen may appear once. The chip should end on *synced* and your PC data should appear on the phone.
2. Add an expense on the phone, then reload the website on the PC (or tap the chip): it appears there.
3. Add an expense on the PC; on the phone, tap the chip (or reopen the app): it appears.
4. **Airplane mode**: add an expense on the phone, close and reopen the app (offline), then switch airplane mode off. The pending change uploads by itself.
5. Leave the phone alone for 1-2 hours, then open the app and add something: it syncs with **no Google screen**.
6. Then install `app-release.apk` (release build) and repeat steps 1 and 4. Tell me the sizes: the APK sizes are in the workflow run's summary page, and the installed size is under Android Settings → Apps → PersonalDash → Storage.
7. Optional but important for the two-person plan: Settings → Android app → **Phase 0 checks**, tap Run, then check **9 · Conditional write**.

## Honest limits
- Still only tested with a simulated Drive and the Phase 0 checks on your phone; step 1-5 above are the first real end-to-end test of the app on Android.
- Widget: not started. It comes after this passes.
