# Android app: build and install

The Android app is the same PersonalDash web app inside a small native shell (Capacitor). It signs in through Google Play services (no browser popup), works offline, and has a home-screen widget with a quick-add button. Your data is the same CSV files in your Drive folder.

## One-time setup
1. **Repo:** the `mobile/` and `.github/` folders must sit in the same repo folder as `index.html` (folders starting with a dot can be hidden on your computer).
2. **Secrets (the signing key):** GitHub repo → Settings → Secrets and variables → Actions → New repository secret. Create `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD` with the values from the private secrets file you were given. Never put them in a file in the repo. Keep a private backup: if the key is lost you must redo step 3 with a new key.
3. **Tell Google about the app:** Google Cloud Console, the same project as your web sign-in → APIs & Services → Credentials → Create credentials → OAuth client ID → *Android*. Package name `com.personaldash.app`, plus the SHA-1 fingerprint that came with the secrets. Also check the Drive API is enabled and your account is a test user on the consent screen. A new Android client can take a few minutes to start working.

## Every update
1. Upload the new repo files (web files and `mobile/`) and commit.
2. GitHub → Actions → **Android build** → Run workflow (5-10 minutes). Download the artifact: `app-debug.apk` and `app-release.apk`.
3. Install the APK over the old one (same signing key, so it updates in place; your data stays in Drive).

## First use
Settings → **Connect to Drive**. Google's consent screen may appear once. After that, tokens refresh silently.

## What is native and what is web
- **Native (Java):** `DriveAuthPlugin` (Google token), `WidgetBridgePlugin` and the widget classes (see `WIDGET.md`).
- **Web:** everything else. `mobile/scripts/prepare-www.js` copies the web app into the app on every build.

## If the build fails
Open the failed run and send the first "What went wrong" block.
