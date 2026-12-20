# Couple version: plan

## Built now (works on one shared file or later across two)
- **Settings → Couple:** your name and your partner's name. Both are saved in `settings.csv`. Each of you enters your own name as "My name" on your own device. Leave the partner empty to switch everything below off.
- **Expenses** get *Paid by* and *Split* (`Paid By`, `Split` columns): just the payer / Shared 50-50 / only mine / only the partner's.
- **Settle up** card on the dashboard, per month: who owes whom, from the split expenses (not carried between months).
- **Accounts** get an *Owner* (Mine / Shared / partner's). The Assets page has a "By owner" card.
- **Categories** have a Kind: credit (spending) or debit (money in). The seeded *Income* category (Salary, Pocket money, Sales, Bonus, Interest and dividends, Refund, Gift received, Other income) is debit. Income never counts as spending; it shows as money in and net.

## Not built yet (needs the access test result)
How the two of you actually share data. The plan if Drive passes the test (docs/COUPLE_TEST.md):
- One shared Drive folder. **Each person writes only their own files** (`expenses_alice.csv`, `expenses_bob.csv`, balances likewise) so two phones never edit the same file at once. Drive has no safe concurrent write.
- Shared items (shared accounts, shared budget) live in a file that either person edits rarely; the existing three-way merge handles small clashes.
- Each app reads both people's files and merges them in memory, so both see everything.

If the test fails, the plan is Supabase (a database with per-user and shared tables), keeping this same screen and logic and replacing only the sync layer.

## Known limits of what is built now
- Settle-up works on whatever expenses the app can see. Until the two-file layout exists, both of you would have to enter expenses into the same data to get a real settlement.
- Names are matched as text (case-insensitive). If you rename someone, old rows keep the old name.
- "By owner" totals do not split installment debts by owner.
