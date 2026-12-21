# Couple version: plan

## Built now (works on one shared file or later across two)
- **Settings → Couple:** your name and your partner's name. Both are saved in `settings.csv`. Each of you enters your own name as "My name" on your own device. Leave the partner empty to switch everything below off.
- **Expenses** get *Paid by* and *Split* (`Paid By`, `Split` columns): just the payer / Shared 50-50 / only mine / only the partner's.
- **Settle up** card on the dashboard, per month: who owes whom, from the split expenses (not carried between months).
- **Accounts** get an *Owner* (Mine / Shared / partner's). The Assets page has a "By owner" card.
- **Categories** have a Kind: credit (spending) or debit (money in). The seeded *Income* category (Salary, Pocket money, Sales, Bonus, Interest and dividends, Refund, Gift received, Other income) is debit. Income never counts as spending; it shows as money in and net.

## Shared folder (built, based on your access test)
How it works:
- Your own PersonalDashboard folder stays the source of truth. Nothing about it changes.
- One shared folder, **PersonalDash-shared**, holds a **published copy** of each person's expenses, accounts and balances (`alice__expenses.csv`, `bob__accounts.csv` ...). Trips, installments, settings and categories are not shared.
- Each app writes only its own copy and reads the partner's copy read-only. Nobody edits the other person's files, so there are no overwrite conflicts.
- A **Mine / Partner / Both** switch on the Dashboard and Expenses pages chooses whose spending the totals and lists show. Partner rows have no edit button. Settle-up always uses both. The Assets page lists the partner's accounts under "By owner", read-only, and they are not added to your net worth.

Setting it up (once):
1. Settings → Couple shows your own Google account (detected automatically). Type your partner's **Google email** (exact match). It is saved in settings.csv and locked; tap **Change** to edit it. Names are just nicknames shown on your own screen - call them anything.
2. Person A: tap **Create shared folder**. Google emails the partner an invitation. Folder id is saved in settings.csv.
3. Person B: tap **Connect to partner's folder**. The app first looks for a folder named `PersonalDash-shared`, then (web, only if `pickerKey` is set) opens Google's picker, else asks for the folder id once; it is then stored. Sharing can take 5-10 min to appear on first setup.
4. Expect 5 to 10 minutes before each of you sees the other's files the first time (Google's sharing delay, which you measured).

How fresh the data is: the partner's copy updates whenever either app syncs. You see changes after both sides have synced, so a few minutes at best.

## Limits
- Both people need the app open (or synced) for data to move; there is no live update.
- If a name is changed, rows keep the old name. Settle-up compares names as text, case-insensitive.
- Partner rows whose subcategory is not in your Master data keep their own category text and are not flagged.
- Currency conversion of the partner's expenses uses your FX table.
- The folder picker does not work inside the Android app (a web-origin restriction on the API key), so Android uses the folder id. It saves to settings.csv, so connecting once on any device is enough.
- Settle-up balances are per month and not carried forward.
- If the shared folder contains files from more than one other person, the app uses the one matching the partner name and logs a warning.
