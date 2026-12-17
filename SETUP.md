# PersonalDash: setup guide

PersonalDash is a small web app (installable on phone and PC) that keeps your data as CSV files in a folder called **PersonalDashboard** in your own Google Drive. There is no server and no subscription. You host a handful of static files for free and give the app permission to one Drive folder.

Allow about 30 minutes the first time. Google changes its console layout now and then, so if a button is named slightly differently, look for the closest match.

---

## Part 1: Put the app online (GitHub Pages, free)

Google sign-in will not work when you open `index.html` from your disk, so the app needs an https address.

1. Create a free account at github.com.
2. Click **New repository**. Name it `personaldash`. Choose **Public** (free Pages needs a public repo). The repo holds only app code. Your data never goes there.
3. Click **uploading an existing file**. Drag in every file from the `personaldash` folder: `index.html`, `home.html`, `privacy.html`, `app.js`, `core.js`, `config.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `icon-192.png`, `icon-512.png`. Click **Commit changes**.
4. Open **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
5. After about a minute your address appears: `https://YOURNAME.github.io/personaldash/`

**Before you move on:** open `privacy.html` in the repo (pencil icon) and replace `YOUR-EMAIL@example.com` with your real email address. Commit.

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
6. **Audience**: add your own Gmail address under **Test users**. Leave the app in **Testing** for now. Part 2b explains when you would publish it and what Google asks for.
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

**Where do I find my Client ID?** It is called a *Client ID*, not a key. You do not need an API key or a Client *secret*, so ignore those.
1. Go to console.cloud.google.com and make sure the `PersonalDash` project is selected in the top bar.
2. Open the menu (☰) → **Google Auth Platform → Clients**. Direct link: `https://console.cloud.google.com/auth/clients`.
   (Older layout: **APIs & Services → Credentials**, under *OAuth 2.0 Client IDs*. Direct link: `https://console.cloud.google.com/apis/credentials`.)
3. Click the client named `PersonalDash web`. The **Client ID** is shown at the top or in the side panel, with a copy icon. It looks like `123456789-abcdefg.apps.googleusercontent.com`.
4. If the list is empty, you have not created the client yet. Do step 7 above first.

(These console paths are from my knowledge of Google's current layout. If a menu is named differently, look for "Clients" or "Credentials".)

Skipping step 8 is fine. You can paste the Client ID into **Settings** inside the app, but then you must do it on each device.

---

## Part 2b: Homepage URL, privacy policy URL, and "Publish app"

Google's **Branding** page asks for an *App home page*, an *App privacy policy link* and *Authorized domains*. Your upload already contains both pages:

- App home page: `https://YOURNAME.github.io/personaldash/home.html`
- Privacy policy: `https://YOURNAME.github.io/personaldash/privacy.html`

The privacy policy describes what the app really does (one narrow Drive permission, no server, no tracking). It is a plain-language draft, not legal advice. Read it once and change anything that is not true for you.

**You do not have to publish the app to use it yourself.** There are two ways to run it:

**Option A, stay in "Testing" (start here).** You are the only user, and you are listed as a test user. Cost: Google expires a testing-mode consent after about 7 days. The status chip then shows **🔑 Reconnect**. Tap it and sign in again, which takes a few seconds. Your data is not affected. I believe the home page and privacy fields are optional in this mode (needs verification in your console).

**Option B, publish to production (no weekly reconnect).** Click **Publish app** on the Audience page and fill in the two URLs above on the Branding page.

- **Problem to expect:** Google wants *Authorized domains* to be a domain you own. `github.io` is a shared domain, and I believe Google rejects it. [Low confidence. Try it first, since it may work.]
- **If it is rejected:** buy a cheap custom domain (about US$10-15 per year), point it at GitHub Pages (repo **Settings → Pages → Custom domain**), add that domain under *Authorized domains*, use its URLs for the home page and privacy policy, and add `https://yourdomain.com` as another *Authorized JavaScript origin* on your OAuth client.
- Because the only permission is `drive.file`, I believe no Google verification review is needed. [Medium confidence. If the console demands verification, go back to Option A.]

My suggestion is to run on Option A for a few weeks and only do Option B if the weekly reconnect bothers you.

---

## Part 3: First run and install on your phone

**PC:** open your Pages address → **Settings** → **Connect to Drive** → choose your account → tick the Drive permission box if one is shown → Allow. Within a few seconds the status chip (top right) shows **✓ Synced** and the `PersonalDashboard` folder appears in Drive with 13 CSV files. In Chrome or Edge you can click the install icon in the address bar to make it an app.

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
| `accounts.csv` | Your accounts: Name, Country, Bank, Type, Currency, Note, Active (`Y`/`N`) |
| `balances.csv` | One balance per account per month: Month (`2026-12`), Account (the exact account Name), Amount (in the account's own currency) |
| `packages.csv` | Facial, beauty or gym packages: ID, Name, Provider, Purchase Date, Sessions, Expiry Date, Price, Currency, Status (blank or `Expired`), Note |
| `package_usage.csv` | One row per session used: Date, Package (the package ID), Note |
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
- **Numbers: the app always WRITES a dot** for decimals and no thousands separator (`12.5`, `1234.5`, `13.562`). You never have to worry about the files the app makes.
  When you type numbers by hand, `12.50`, `1,234.50` and `Rp14.088,12` are read correctly. The one risky shape is a single comma followed by exactly three digits, such as `13,562`. It could mean thirteen thousand or 13.562. In a hand-edited file the app reads it as 13562 and **writes a warning to the Error log** so you notice. **Use a dot for decimals when you type in the CSV.**
  When you *import* a file you choose how its numbers are written (Auto, `1,234.56`, or `1.234,56`). The strict choices refuse anything that does not fit, so a wrong guess shows up as an error instead of a silent 1000x mistake.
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

- **Theme:** Settings → Theme. Pink is the default. Lavender, Sky, Mint, Peach and Night (dark) are also there. Your choice is saved in `settings.csv` and follows you to other devices.
- **Import from CSV:** Settings → *Import from CSV*, or the **⬆ Import CSV** button on the Expenses, Trips and FX pages. For each one:
  1. Tap **⬇ Template**, open it in Excel or Sheets, and fill in your rows below the header.
  2. Tap **⬆ Import**, choose your file, and read the preview.
  3. Tap **Import**. Rows are **added**, nothing is replaced. Rows that already exist are skipped (you can untick that).
  - Rows whose first cell starts with `#` are comments and are ignored. The template's example rows start with `#`. Delete the `#` to use one.
  - Rows with problems are skipped and listed with their row number. The reasons are also written to the Error log.
  - Unknown subcategories, currencies or payment types are still imported but flagged with a warning.
  - **FX rates:** a row with a Date sets that month's month-end rate. A row with the Date blank updates the current rate.
  - Save from Excel as **CSV UTF-8** so accents stay correct.
- **Assets** (bottom bar): add each account once (**+ Account**), then each month type the balance in the account's own currency. It saves as you type, and the total converts to SGD or IDR at that month's rate (the current rate for this month, your logged month-end rate for past months). Open the page, pick the month, and fill in the balances. Notes:
  - One balance per account per month. If you skip an account, its last balance is carried forward and marked, so the total does not drop by mistake. **Fill blanks from last month** turns the carried balances into real ones.
  - Untick **Active** when you close an account. Its history stays, and it stops being carried forward.
  - The page shows movement against last month for each account, a 12-month trend, and a split by account type. The Home page has a Total assets widget.
- **Packages** (bottom bar): **+ Package** to log a facial, beauty or gym package with sessions, expiry date and price.
  - **✓ Used today** logs a session in one tap (with Undo). **Other date…** logs a past date and a note.
  - It shows sessions left, a progress bar and days to expiry (orange when 30 days or fewer). **Mark expired** means it is totally expired: it moves to Finished, and **Reactivate** brings it back. A package also moves to Finished by itself when all sessions are used or the expiry date has passed.
  - When you add a package, **Also record the purchase as an expense** is ticked by default. It creates one expense dated the purchase day, with the price, the subcategory (guessed from the name, such as Facial or Exercise, or pick your own), your payment type and the tag `package`. Editing the price later does not change that expense.
- **+** button (bottom right) adds an expense. Date is today and currency is your default. Pick the subcategory and the category fills itself. **Save + another** keeps the sheet open for batches.
- **ⓘ next to Billed amount** explains the field. Leave it blank unless your statement differs.
- The **SGD | IDR** toggle at the top switches every report.
- **Dashboard → Filters** lets you exclude (or include only) categories, subcategories and tags. The filter is remembered. Tip: exclude *Saving* to see pure spending. You can also switch the amounts to *Billed*.
- **FX rates:** update the current rates when you like. At the start of each month, use **Log month-end rates**, pick last month, and save. That freezes last month's numbers.
- **Error log:** the red dot on the log icon means a new error. Warnings and errors from all devices end up in `error_log.csv` in Drive. If something looks wrong, open **Error log → Copy** and paste it to me.

## Updating the app later
Upload the new files to GitHub. Open the app **twice** to pick up the new version (it opens the cached copy first, then refreshes in the background).

## What is not built yet
The trip calendar with per-trip budgets and expense totals is Phase 3. The Trips page is a list with a countdown for now. Accounts that count as debt (credit cards, loans) are not supported yet, so every account adds to your total.

## Known limits
- The Drive sync was tested against a simulated Drive, not your real account. Your first real connect is the first real test. If it fails, the status chip turns red and the reason is in the Error log.
- While the Google app is in Testing mode you will need to tap **Reconnect** about once a week. Publishing avoids that (see Part 2b).
- Reporting currency is SGD or IDR only, as you asked.
- Phase 2 (Assets, Packages) has only been tested on made-up data and a simulated Drive, the same as Phase 1.
- If your browser clears site data, the local copy is lost. Drive keeps the master copy, so nothing is lost once synced. Check that the chip says ✓ Synced before clearing anything.
