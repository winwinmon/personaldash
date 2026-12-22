# Home-screen widget (Android)

## What it does
- **Widget:** this month's spending, today's spending, your top category this month, a countdown to your next trip (or "day 3 of 7" while you are on it), and how many installments are due. Lines with nothing to show are hidden. Tap the widget to open the app.
- **"+ Add" button:** opens a small Add expense screen (amount, currency, subcategory, optional payment type and note). It works without internet and without Google sign-in.
- Entries typed there wait on the phone. **They are added to your expenses (and synced to Drive) the next time you open the app.** The widget footer shows "N waiting to sync" until then.

## Install it
1. Upload this repo to GitHub (see README), then **Actions → Android build → Run workflow**, and install the new `app-debug.apk` over the old one.
2. Open the app once (this writes the widget's numbers and category lists).
3. Long-press an empty spot on the home screen → **Widgets** → **PersonalDash** → drag it out. Resize it if you like.

## Test checklist (about 3 minutes)
1. Widget shows this month's spend and your trip countdown after opening the app once.
2. Tap "+", enter 5, pick a subcategory, Save. The widget footer says "1 waiting to sync".
3. Turn on airplane mode and repeat once, to confirm it works offline.
4. Open the app. You should see "2 expenses added from the widget" and both expenses in the list. The widget footer goes back to "Updated …".
5. Add or delete an expense in the app. The widget number changes within a few seconds.

## Limits (please read)
- The widget cannot reach Drive by itself. Its numbers are only as fresh as the last time the app was open. The trip countdown is calculated on the phone, so it stays correct. At the start of a new month the widget shows "Open the app to refresh" until you do.
- Android skins such as OnePlus's can stop apps from refreshing in the background. The widget never needs background work for its numbers, but if it ever looks blank after a restart, open the app once.
- The widget follows the phone's light/dark mode (sky blue); it does not follow your in-app theme.
- "Today" is only shown while the last snapshot is from today, so the widget never shows yesterday's number as today's.
- The numbers are stored in the app's private storage on the phone, unencrypted. If you use the app lock, note that the widget shows the month's total even while the app is locked. Tell me if you want an option to hide amounts on the widget.
- Installments are not confirmed from the widget yet; it only shows how many are due.
