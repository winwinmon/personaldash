# PersonalDash: setup guide

PersonalDash is a small web app (installable on phone and PC) that keeps your data as CSV files in a folder called **PersonalDashboard** in your own Google Drive. There is no server and no subscription. You host a handful of static files for free and give the app permission to one Drive folder.

Allow about 30 minutes the first time. Google changes its console layout now and then, so if a button is named slightly differently, look for the closest match.

---

## Part 1: Put the app online (GitHub Pages, free)

Google sign-in will not work when you open `index.html` from your disk, so the app needs an https address.

1. Create a free account at github.com.
2. Click **New repository**. Name it `personaldash`. Choose **Public** (free Pages needs a public repo). The repo holds only app code. Your data never goes there.
3. Click **uploading an existing file**. Drag in everything from the unzipped folder (the files `index.html`, `home.html`, `privacy.html`, `sw.js`, `manifest.webmanifest` and the folders `js`, `img`, `docs`, `tests`, `mobile`, `.github`). Click **Commit changes**. See `README.md` for what each folder holds.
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
8. **Your `config.js` already contains your Client ID in this download**, so you can skip the editing. (If you ever make a new client, put its ID between the quotes in `config.js` and upload that file again.) The format is:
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

Because the ID is in `config.js`, the app does not show a Client ID box in Settings. If `config.js` is left empty, the box appears and you can paste the ID there instead (per device).

**About privacy of the Client ID:** a Client ID is public by design. It is visible in the page source and in Google's sign-in URL to anyone who opens the app. What actually protects your data is the **Authorized JavaScript origins** list (only your GitHub Pages address can use it) and your Google sign-in. If you put the files in a *public* GitHub repository, `config.js` is public too. As far as I know, GitHub Pages from a *private* repo needs a paid GitHub plan, so if that matters to you, keep `config.js` out of the repo and paste the ID in Settings on each device instead (empty `config.js`).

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
| `expenses.csv` | Every expense. The last column, **ID**, is added automatically so that an import can update an existing row. Do not edit or delete it |
| `categories.csv` | Category ID, Category, Subcategory ID, Subcategory, Icon, Active (`Y`/`N`). The **IDs are how the app tells a rename from a delete + add: do not edit them**. Edit names in the app (Master data) rather than here. Older files without IDs get them automatically the first time the new version opens |
| `currencies.csv`, `payment_types.csv` | Master lists. `Default = Y` marks the default currency |
| `fx_current.csv` | One row per currency: **IDR per 1 unit** |
| `fx_history.csv` | Month-end rates: Date, Currency, IDR per 1 unit |
| `trips.csv` | Trips: Name, Start Date, End Date, Note, Budget, Budget Currency, Tag |
| `accounts.csv` | Your accounts: Name, Country, Bank, Type, Currency, Note, Active (`Y`/`N`) |
| `balances.csv` | One balance per account per month: Month (`2026-12`), Account (the exact account Name), Amount (in the account's own currency) |
| `packages.csv` | Facial, beauty or gym packages: ID, Name, Provider, Purchase Date, Sessions, Expiry Date, Price, Currency, Status (blank or `Expired`), Note |
| `package_usage.csv` | One row per session used: Date, Package (the package ID), Note |
| `settings.csv` | Reporting currency (SGD/IDR), dashboard widget order |
| `error_log.csv` | Warnings and errors from every device |

**Columns in `expenses.csv`:** Date, Category, Subcategory, Currency, Amount, Billed Amount, Billed Currency, Payment Type, Channel, Note, Tag.

### Differences from your spreadsheet (and why)
- **Total Amount is not in the file.** It depends on the SGD/IDR toggle and on the FX table, so a stored number would go stale. The app computes it on screen. A formula in a CSV would not work anyway.
- **FX rates are typed in both directions.** Each currency has a *Rate to IDR* and a *Rate to SGD* that you enter yourself (banks round differently, so the two are not forced to be inverses). Converting into IDR or SGD uses the number you typed for that currency; any other pair is worked out through IDR; a blank SGD rate falls back to the IDR rates. Month-end history is a grid: pick IDR or SGD and a year, rows are currencies, columns are months.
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

- **Master data** (More → Master data): every card folds open and closed. Tap **Edit** on a category to get one popup with the category name, its icon, and all its subcategories. Rename in place, **✕** to remove, type a new one and **Add**. Nothing is saved until **Save**.
  - Renaming keeps the same internal ID, so past expenses follow the new name (they are updated in `expenses.csv` too).
  - Removing a subcategory that has expenses asks you: **move** them to another subcategory (typeable), or **archive** it. Archived items disappear from the pickers but their history stays and they can be restored from the same popup. Unused ones are simply deleted.
  - **Delete…** on a category works the same way: move its expenses elsewhere and delete, or archive the whole category (restore from *Archived categories* on the page).
  - There is deliberately no hidden "orphan" bucket: expenses never lose their category silently.
- **Home → Where it went** is a donut chart (top 7 categories plus Other). Tap a slice or a row to see its subcategories.

- **Theme:** Settings → Theme. Pink is the default. Lavender, Sky, Mint, Peach and Night (dark) are also there. Your choice is saved in `settings.csv` and follows you to other devices.
- **Import / Export (PC only):** More → *Import / Export*. One page for every dataset (expenses, trips, FX, accounts, balances, packages, installments, categories, currencies, payment types). Each row has **Export all**, **Export period** (uses the From/To dates at the top), **Template** and **Import**. Expenses, trips and FX rates use the importers described below; the other datasets use a simple importer: *Add new rows* (rows whose identity already exists are skipped) or *Replace everything* (asks first). It is hidden on phones and in the Android app. For each one:
  1. Tap **⬇ Template**, open it in Excel or Sheets, and fill in your rows below the header.
  2. Tap **⬆ Import**, choose your file, and read the preview.
  3. Tap **Import**. By default rows are **added** and rows that already exist are skipped (you can untick that). Nothing is ever deleted.
  - **Updating existing rows:** choose **Add + update existing** at the top of the import sheet. For expenses: use **Export all** on the Import / Export page, then (with IDs)**, change the cells you want in Excel, and import that file. Rows are matched by the **ID** column, and only the columns present in the file are changed (a blank cell clears the field). You can also keep just `ID` plus the one column you want to change. For trips, rows are matched by **Name** (add a Start Date column if two trips share a name). FX rates always update the month/currency they name. The preview shows old → new before anything is saved.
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
- **+** button (bottom right) adds an expense. Date is today and currency is your default. **Every dropdown is typeable**: tap it and start typing ("tax" lists Tax and Taxi). Subcategory matches the start of any word and shows the parent category above each group; Enter or Tab picks the highlighted one, Esc closes. Picking a subcategory fills the category. **Save + another** keeps the sheet open and keeps the currency you just used.
- **Billed amount** follows the total and is locked. Switch on **Replace billed amount** only when your statement charged something different, then type the real figure and its currency. With the switch off, the billed columns are saved blank. **ⓘ** explains it.
- The **SGD | IDR** toggle at the top switches every report.
- **Dashboard → Filters** lets you exclude (or include only) categories, subcategories and tags. The filter is remembered. Tip: exclude *Saving* to see pure spending. You can also switch the amounts to *Billed*.
- **FX rates:** update the current rates when you like. At the start of each month, use **Log month-end rates**, pick last month, and save. That freezes last month's numbers.
- **Error log:** the red dot on the log icon means a new error. Warnings and errors from all devices end up in `error_log.csv` in Drive. If something looks wrong, open **Error log → Copy** and paste it to me.

## Updating the app later
Upload the new files to GitHub (wait a minute for GitHub Pages to publish). From this version on, the app checks for a new version every time it opens or comes back to the foreground, and reloads itself with a short "Updated to the latest version" message. You no longer clear the cache.

**Getting unstuck once (older versions only):** if your phone still shows an old version after uploading, the old version cannot update itself. Open the app, wait about 10 seconds, fully close it and open it again. If it is still old, do this once: Chrome → ⋮ → Settings → Site settings → All sites → your site → *Clear & reset*, then open the site again (your data is safe in Drive; anything not yet synced from that phone would be lost, so check the sync chip first). Remove and re-install the home-screen app afterwards if it still looks old.

**Sign-in popups:** Google opens a popup for every sign-in, and phones block popups that no tap caused. So the app now asks only when you tap: Connect, Reconnect, Sync now, or the status chip. Google's sign-in lasts about an hour. After that the chip shows 🔑 Reconnect and your changes wait safely on the device; tap the chip to sync again.

## Trips, budgets and the calendar (Phase 3)
- **Trips** page: switch between **List** and **Calendar**. Tap a trip (or its bar in the calendar, or the Home countdown card) to open its detail: budget progress, spent, by category, per day, and the latest expenses.
- **Budget** is optional. Set an amount and currency when adding/editing a trip. It is converted to your reporting currency (SGD/IDR toggle) using the rate for the month the trip starts, and compared with spending in that currency. Close to or over budget is flagged with a warning icon and text, not colour alone.
- **Which expenses count toward a trip:** an expense counts if it is tagged with the trip's **Tag**, or, with no matching tag, if its date falls within the trip dates. The tag wins: a tagged expense counts even if dated outside the trip (for flights booked early). If two trips share a tag, the one containing the date is used. If trip dates overlap, the later-starting trip gets untagged expenses. This is a rule I chose; tell me if you want a different one.
- Existing 4-column trips.csv files still open fine; the new columns are added on the next save. Import template and update mode (matched by Name) include Budget, Budget Currency and Tag.

## Everyday improvements (this version)
- **Default colour is now Sky** for new setups. Your existing choice is saved in settings.csv, so if yours still shows Pink, tap **Sky** once in Settings → Theme and it follows you to every device.
- **Back button closes popups.** On the phone (and the browser Back button on PC), Back closes the open window, such as *Add expense*, instead of leaving the page or the app. If you typed something, it asks "Discard what you entered?" first. The same question appears if you tap Cancel or outside the window after typing.
- **Swipe an expense to the left to delete it** (touch screens; on PC use Delete in the edit window). A short swipe does nothing, a long swipe asks "Delete this expense?" There is a tick box *Don't ask again for 1 hour* (per device). After a delete there is an Undo for a few seconds.
- **Filter expenses** (Expenses page → ⚙ Filter): category, subcategory, payment type, currency and tag. All filled-in boxes must match. Active filters show as chips you can tap to remove. With a filter or a search on, tick *all months* to look across every month.

## Phone: install, offline, shortcuts
- **Install on Android:** open the site in Chrome, menu (⋮) → *Install app* (or *Add to Home screen*). It then opens full screen like an app.
- **Offline:** open the app once while online. After that it starts without internet, keeps a copy of your data on the phone, and uploads changes by itself when you are back online. The app also asks the browser to keep that copy from being cleared when storage runs low (the browser may decline).
- **Home-screen widgets are not possible** for a web app. Instead, long-press the app icon for shortcuts: *Add expense*, *Trips*, *Expenses*. On most Android launchers you can drag a shortcut onto the home screen. If the shortcuts are missing after an update, remove and re-install the app once.

## App lock (optional)
Settings → **App lock** → switch on and choose a PIN or passcode (at least 4 characters).
- **On/off and the timing** (as soon as you leave, or after 1/5/15/30 minutes) are saved in settings.csv, so they follow you to your other devices.
- **The PIN is per device** and is stored on that device only (as a salted hash), never uploaded. The first time you open the app on another device after turning the lock on, it asks you to set that device's PIN.
- It also locks when the app is opened fresh, after the idle time, or when you tap **Lock now**. After 5 wrong tries it makes you wait (30 s, growing to 5 min).
- **Forgot PIN?** clears that device's local copy and signs it out of Drive; your Drive data is untouched, and you reconnect to restore it. Changes from that device not yet synced are lost.
- **Limits, please read:** this is a screen lock against casual snooping, not encryption. Someone with technical access to the unlocked device or its browser data can still read the data, a short PIN can be guessed offline by someone who copies the device's stored hash, and the CSV files in Drive stay plain on purpose. If your Google account is signed in on that browser, "Forgot PIN?" followed by reconnecting to Drive gets back in, so protect the device with its own screen lock and your Google account with 2-step verification.

## What is not built yet
Accounts that count as debt (credit cards, loans) are not supported yet, so every account adds to your total.

## Installments, debts and account forecasts (this version)

**Installments.** More → Installments → "+ Plan" (or tick "Pay in installments" when adding a package).
- Enter total, number of payments, first payment date and amount. The first payment is recorded as an expense immediately.
- The rest are debts. Choose "Same day every month" (equal parts; the last part absorbs rounding; days past month end clamp, e.g. 31st becomes 28th) or "I enter each one" (your own date and amount per part).
- When a part's due date arrives it appears under "Due now" (and as a card on the dashboard). **Confirm** records it as an expense (dated the due date, or today if confirmed early). **Skip** means you no longer owe it (Undo available). Nothing is recorded automatically without your confirmation.
- Open a plan to change the date or amount of parts that are not paid yet. Deleting a plan keeps expenses already recorded.
- Unpaid parts count as a debt in your net worth (Assets page), converted at that month's FX rate.

**Debt accounts.** In an account, set Kind = Debt (credit card, loan). Store the amount owed as a positive number. Net worth = assets − debts − unpaid installments. "Monthly In" means expected money in per month for an asset account, or expected repayment per month for a debt account.

**Payment types → accounts.** Master data → Payment types: pick the account each payment type draws on (many payment types can point to one account).

**Forecast.** On the Assets page each account with a linked payment type or Monthly In shows a projected ending balance for a month with no recorded balance:
last recorded balance + expected monthly in − spending already logged on linked payment types − installments due (debt accounts: the reverse).
It does **not** predict future spending you have not logged yet, so it is optimistic for the current and future months. It needs an earlier recorded balance to start from.

**CSV changes.** New files `installments.csv` and `installment_items.csv`; new columns `Kind`, `Monthly In` (accounts.csv) and `Account` (payment_types.csv). Older files are read fine (missing columns treated as blank, added on next save).

**Android:** upload the repo again and re-run the *Android build* workflow to rebuild the APK.

## Account types, payment-type kinds and monthly in/out (this version)
- **Account Type** now suggests: Cash, Savings, Current / Debit, E-wallet, Fixed deposit, Investment, Credit card, Loan, Other. Choosing *Credit card* or *Loan* switches Kind to Debt (you can switch it back). Existing free-text types keep working.
- **Payment types** have a Kind (Cash, Debit card, Credit card, E-wallet, Bank transfer, Other), shown next to each one in Master data. It is guessed from the name (for example "DBS CC" is a credit card) and you can change it. It is stored in a new `Type` column of `payment_types.csv`. Next to it you choose the account that payment type draws on.
- **Money in and out** card on the Assets page, per month: spending on the linked payment types plus installments due (out), and the expected monthly amount you set on the account (in). For a debt account these read as "charged to it" and "repaid".

## Money in, and couple basics (this version)
- **Categories have a Kind.** Credit = money out (all your current categories). Debit = money in. Edit a category to change it. A new **Income** category with Salary, Pocket money, Sales, Bonus, Interest and dividends, Refund, Gift received and Other income is added once to your existing data (and seeded for new users). Delete or rename them freely.
- Income entries use the normal Add form. They show as green +amounts, never count as spending (totals, pie, trips, widget), and appear in a "Money in" card with the month's net. If a payment type is linked to an account, logged income counts as money in for that account's forecast.
- **Couple** (Settings): names, Paid by / Split on expenses, a Settle up card, and an Owner on accounts. New columns: `Paid By`, `Split` (expenses.csv), `Owner` (accounts.csv), `Flow` (categories.csv). Older files still load. Plan and limits: docs/COUPLE.md.


## Payment term, amounts and exports (this version)
- **Payment term** on the Add expense form: *Direct* (default) or *Installment*. With Installment the Amount is the total price and Save becomes *Next: set payments*; the first payment is recorded as an expense and the rest are tracked as debts. The package form has the same control (*Direct*, *Installment*, *Don't record*).
- **Amount boxes** group thousands while you type (1,234,567.89). Dot is the decimal mark.
- **Expenses page:** the Filter button sits to the left of the search box.
- **Settings → Couple:** read-only fields (your Google account, the locked partner email) share one greyed style.
