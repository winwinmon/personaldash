# PersonalDash: setup guide

PersonalDash is a small web app (installable on phone and PC) that keeps your data as CSV files in a folder called **PersonalDashboard** in your own Google Drive. There is no server and no subscription. You host four static files for free and give the app permission to one Drive folder.

Allow about 30 minutes the first time. Google changes its console layout now and then, so if a button is named slightly differently, look for the closest match.

---

## Part 1: Put the app online (GitHub Pages, free)

Google sign-in will not work when you open `index.html` from your disk, so the app needs an https address.

1. Create a free account at github.com.
2. Click **New repository**. Name it `personaldash`. Choose **Public** (free Pages needs a public repo). The repo holds only app code. Your data never goes there.
3. Click **uploading an existing file**. Drag in every file from the `personaldash` folder: `index.html`, `app.js`, `core.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`. Click **Commit changes**.
4. Open **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
5. After about a minute your address appears: `https://YOURNAME.github.io/personaldash/`

Write down the **origin**, which is the part up to `.github.io` with no path: `https://YOURNAME.github.io`. You need it in Part 2.

Netlify or Cloudflare Pages work too. Drag the folder in and you get an https address.

---

## Part 2: Let the app use your Drive (Google Cloud, free)

1. Go to console.cloud.google.com and sign in with the Google account whose Drive will hold the data.
2. Top bar → project picker → **New project**. Name it `PersonalDash` and click Create. Make sure it is selected afterwards.
3. Menu → **APIs & Services → Library**. Search **Google Drive API** and click **Enable**.
4. Menu → **Google Auth Platform** (older UI: *APIs & Services → OAuth consent screen*). Click **Get started** and fill in:
   - App name: `PersonalDash`. User support email and developer email: yours.
   - Audience: **External**.
   - Accept the policy and Create.
5. **Data Access** (older UI: *Scopes*): click **Add or remove scopes**. Add `.../auth/drive.file` ("See, edit, create, and delete only the specific Google Drive files you use with this app"). Save. Use this scope only. It limits the app to files it created itself.
6. **Audience**:
   - Add your own Gmail address under **Test users**.
   - Then click **Publish app** (move to production). If you skip this, Google signs you out about every 7 days while the app is in "Testing" and you will need to reconnect each week. With only the `drive.file` scope, Google should not require verification. You may see an "unverified app" screen at first sign-in. Click *Advanced → Go to PersonalDash* (this is your own app).
7. **Clients** (older UI: *Credentials → Create credentials → OAuth client ID*): click **Create client**.
   - Application type: **Web application**. Name: `PersonalDash web`.
   - **Authorized JavaScript origins** → Add URI → `https://YOURNAME.github.io` (origin only: no `/personaldash`, no trailing slash).
   - Leave redirect URIs empty.
   - Create. Copy the **Client ID**, which ends in `.apps.googleusercontent.com`. The Client ID is not a secret.
8. Open `config.js` and paste the Client ID between the quotes:
   ```js
   window.PERSONALDASH_CONFIG = { clientId: '1234-abcd.apps.googleusercontent.com' };
   ```
   Upload the edited `config.js` to GitHub (open the file in the repo, click the pencil, paste, commit). Wait about a minute.

Skipping step 8 is fine. You can paste the Client ID into **Settings** inside the app, but then you must do it on each device.

---

## Part 3: First run and install on your phone

**PC:** open your Pages address → **Settings** → **Connect to Drive** → choose your account → tick the Drive permission box if one is shown → Allow. Within a few seconds the status chip (top right) shows **✓ Synced** and the `PersonalDashboard` folder appears in Drive with 9 CSV files. In Chrome or Edge you can click the install icon in the address bar to make it an app.

**Android (Chrome):** open the address → menu → **Install app** (or *Add to Home screen*). Open **Settings → Connect to Drive**.

**iPhone (Safari):** open the address → Share → **Add to Home Screen**. Then open the app from the home screen and connect. Google sign-in inside a home-screen app on iOS is sometimes flaky. If connecting fails there, connect once in a normal Safari tab and then use the home-screen icon. I could not test this, so treat it as something to check.

Open the app once while online before a trip. After that it opens offline and keeps everything on the device. Changes you make offline upload on their own when you are back online (the chip shows ⚡ Offline · N pending).

---

## Part 4: How the data is stored

Files in `PersonalDashboard`, all plain CSV you can open in Excel or Sheets:

| File | What it holds |
|---|---|
| `expenses.csv` | Every expense |
| `categories.csv` | Category, Subcategory, Icon. Edit in the app (Master data) or here |
| `currencies.csv`, `payment_types.csv` | Master lists. `Default = Y` marks the default currency |
| `fx_current.csv` | One row per currency: **IDR per 1 unit** |
| `fx_history.csv` | Month-end rates: Date, Currency, IDR per 1 unit |
| `trips.csv` | Trips for the countdown |
| `settings.csv` | Reporting currency (SGD/IDR), dashboard widget order |
| `error_log.csv` | Warnings and errors from every device |

**Columns in `expenses.csv`:** Date, Category, Subcategory, Currency, Amount, Billed Amount, Billed Currency, Payment Type, Channel, Note, Tag.

### Differences from your spreadsheet (and why)
- **Total Amount is not in the file.** It depends on the SGD/IDR toggle and on the FX table, so a stored number would go stale. The app computes it on screen. A formula in a CSV would not work anyway.
- **FX is stored as IDR per 1 unit of each currency.** Any pair is derived from that (THB→SGD = THB rate ÷ SGD rate), so you keep one number per currency instead of a pair table. Your SGD/IDR rate of 14,088.12 is entered as SGD = 14088.12. For KRW, use 13.562.
- **Missing history no longer gives 0.** Your Excel formula returned 0 for a past month with no logged rate (KRW and HKD are not in your history). The app uses the nearest logged month and marks the entry **≈**. The FX page lists every month that needs a real rate, so you can type it in.
- **Billed Currency** is a new column. Billed Amount is in the reporting currency by default. If a card statement billed a different currency, the app records that currency.
- **Category** is re-derived from Subcategory every time the app loads. Renaming a subcategory in the app updates all past expenses.
- Subcategory names must be unique across all categories.

### Editing the CSV by hand
- Keep the **header row**. Column order does not matter, and extra columns you add are preserved.
- **Dates:** `2026-12-17`, `17/12/2026` (day first) or `17 Dec 2026` all work.
- **Numbers:** `12.50`, `12,50`, `1,234.50` and `Rp14.088,12` are all read correctly.
- **Tags:** separate with `;`.
- A row with a bad date or amount is not lost. It shows under **⚠ Needs fixing** in Expenses and is left out of reports until you fix it.
- If you leave Category blank or wrong, the app fixes it from the Subcategory.

### Important: how to replace a file in Drive
The app can only see files **it created** (that is what the safe `drive.file` permission means). If you upload a new file named `expenses.csv` to the folder, Drive makes a second file, and the app will not see it.
- **Best on PC:** install *Google Drive for desktop*. Edit the CSV in your synced local folder with Excel. Saving updates the same Drive file.
- **Otherwise:** download the CSV, edit it, then in Drive right-click the original → **Manage versions → Upload new version**.
- Do not use *Open with → Google Sheets* to edit in place. It makes a separate converted copy.

If the app and your edit collide, rows are merged. The app keeps your hand-added rows and your unsynced phone rows. Two edits to the **same row** at the same moment is the one case that can produce a duplicate. The duplicate is easy to spot and delete.

---

## Part 5: Day-to-day

- **+** button (bottom right) adds an expense. Date is today and currency is your default. Pick the subcategory and the category fills itself. **Save + another** keeps the sheet open for batches.
- **ⓘ next to Billed amount** explains the field. Leave it blank unless your statement differs.
- The **SGD | IDR** toggle at the top switches every report.
- **Dashboard → Filters** lets you exclude (or include only) categories, subcategories and tags. The filter is remembered. Tip: exclude *Saving* to see pure spending. You can also switch the amounts to *Billed*.
- **FX rates:** update the current rates when you like. At the start of each month, use **Log month-end rates**, pick last month, and save. That freezes last month's numbers.
- **Error log:** the red dot on the log icon means a new error. Warnings and errors from all devices end up in `error_log.csv` in Drive. If something looks wrong, open **Error log → Copy** and paste it to me.

## Updating the app later
Upload the new files to GitHub. Open the app **twice** to pick up the new version (it opens the cached copy first, then refreshes in the background).

## What is not built yet
Accounts and assets with monthly balances, the facial/beauty/gym package tracker, and the trip calendar with per-trip budgets are phases 2 and 3. The Trips page is only a list with a countdown for now. The CSV layout is ready for the additions, so they will not break your existing files.

## Known limits
- The Drive sync was tested against a simulated Drive, not your real account. Your first real connect is the first real test. If it fails, the status chip turns red and the reason is in the Error log.
- The 7-day sign-out is avoided only if you publish the app (Part 2, step 6).
- Reporting currency is SGD or IDR only, as you asked.
- If your browser clears site data, the local copy is lost. Drive keeps the master copy, so nothing is lost once synced. Check that the chip says ✓ Synced before clearing anything.
