# Phase 0: can an Android app use your existing Drive folder?

This is a **test build**, not the finished Android app. It answers one question before any more work: *can a native Android app sign in to Google and see, read and write your existing `PersonalDashboard` folder, without creating anything new?*

It contains the bundled PersonalDash web app plus a "Phase 0 checks" screen. Nothing in your web app, GitHub Pages site or Drive data is changed.

## 1. Add the files to your GitHub repo
Copy these two things into the **same folder as your `index.html`** (the repo root; the web code now lives in `js/`) and commit:
- the `mobile` folder
- the `.github` folder (it holds `workflows/android.yml`; if you already have a `.github` folder, just add the file). Folders starting with a dot can be hidden on your computer: turn on "show hidden files", or upload through GitHub's web page by dragging the folder in.

## 2. Add two secrets (the signing key)
GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**. Create two secrets with the exact names and the values from `PHASE0-secrets-PRIVATE.txt`:
- `ANDROID_KEYSTORE_B64`
- `ANDROID_KEYSTORE_PASSWORD`

Do not put these in a file in the repo. Delete the secrets file from your devices afterwards, and keep a private backup: if the key is lost, a replacement key means redoing step 3.
This key is for testing only. Before a real long-term install I would replace it with a freshly generated one.

## 3. Tell Google about the Android app
Google Cloud Console, **the same project as your web sign-in** (this matters, see the checks below):
**APIs & Services → Credentials → Create credentials → OAuth client ID → Application type: Android**
- Name: `PersonalDash Android`
- Package name: `com.personaldash.app`
- SHA-1 certificate fingerprint: the value given with the secrets
- Create. Nothing needs to be copied into the app. Google matches the app by package name and fingerprint.

Also check: the Drive API is enabled, and on the OAuth consent screen your account is listed as a test user. It can take a few minutes for a new Android client to start working.

## 4. Build the APK
GitHub → **Actions → Android build → Run workflow**. It takes roughly 5-10 minutes. When it is green, open the run and download the **personaldash-phase0-apks** artifact (a zip containing `app-debug.apk` and `app-release.apk`). The run summary also lists the real APK sizes.

## 5. Install and test on your phone
Install **`app-debug.apk` first**. Your phone will ask to allow installing apps from the browser or file manager you used; allow it, and ignore any "unknown developer" or scan warnings that your phone's own security app shows for a test build you made yourself.

Open the app → **Phase 0 checks** → **Run checks 1-7**. A Google screen may appear once: choose your account and allow it.

| Check | What a pass means |
|---|---|
| 1-2 | Your existing JavaScript runs from files inside the APK. Then repeat with **airplane mode on** (close the app fully first): if it opens, offline launch works. |
| 3 | Package and signing fingerprint match step 3, and Google Play services exist on your phone. |
| 4-5 | Native Google authorization works, and a fresh token can be obtained again without any screen. That is the basis for later background sync. |
| 6 | **The key test:** the app can see your existing `PersonalDashboard` folder. If it cannot, the screen says STOP with the alternatives, and nothing has been created or changed. |
| 7 | It lists your CSV files and reads one. |
| 8 | It uploads a file's identical contents and Drive reports the same checksum. Pick `error_log.csv` or another low-value file. |
| 9 | Finds out whether Drive can refuse an overwrite when someone else changed the file (important for the two-person version). Changes nothing. |

Tap **Copy report** and paste it to me. It contains no access token.

If the **release** build matters later, install `app-release.apk` over the debug one (uninstall first) and repeat. The release build is the one whose size is worth measuring.

## What is JavaScript and what is native
- **Native Android (Java):** `DriveAuthPlugin.java` only. It asks Google Play services for a Drive access token. Written in Java for now; Kotlin arrives with the widget.
- **JavaScript:** everything else, including the Drive calls in the test screen (the same REST calls the web app makes).

## Known limits of this build
- The first build was prepared without being able to compile it here (the Android build servers are not reachable from my workspace), so the first run may need a fix. If the workflow fails, send me the red error lines.
- The bundled web app is the current one, unchanged. On Android it still uses the browser sign-in code, so **use it only for looking around** until Phase 1 switches it to the native sign-in. Do not connect it to Drive from the app page.
