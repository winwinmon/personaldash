# Couple access test (about 15 minutes, needs two Google accounts)

Question answered: can your partner's PersonalDash read and write files that you created in your Drive, while keeping the narrow `drive.file` permission? The answer decides whether the couple version can stay on Google Drive or needs Supabase or Firebase.

## One-time setup (person A, in the same Google Cloud project as the app)
1. **Google Cloud Console → APIs & Services → Library**: enable **Google Picker API**.
2. **Credentials → Create credentials → API key**. Restrict it to the Picker API and to your site address (`https://YOURNAME.github.io/*`). Copy the key.
3. **OAuth consent screen**: make sure your partner's Google address is listed under **Test users**.
4. Your **project number** is on the Cloud Console home page (the number, not the project name).
5. Upload this repo, then open `https://YOURNAME.github.io/personaldash/tools/couple-test.html`.

## Run it
- **A:** Sign in, type your partner's email, press **1**. It creates a folder and a CSV in your Drive and shares both with your partner as editor.
- **B (own phone or PC, own account):** open the same page, sign in, enter the API key and project number, press **2** (expect: the folder is *not* visible), **3** (pick the shared folder and the file), **4**.
- Send me the Results box from B, and from A if anything failed.

## What the results mean
- Step 4 says children of the picked folder are visible, and read and write succeed: Drive is enough. Each of you picks the shared folder once.
- Only the file is accessible after picking it, not the others in the folder: still workable, but every shared file has to be picked once, which is clumsy. I would then compare against Supabase.
- Reads or writes fail with 403 or 404: the narrow permission is not enough. Options: the full Drive permission (works for two test users, but the app could then see your whole Drive) or Supabase.

I could not run this against Google from my side, so the page is untested. If it errors on something obvious, send me the error text.

## Round 2 (after the first run showed the folder can be picked but its files are not visible)
Run in two passes. In both, A presses **1** once (new folder), B presses **2, 3** (try picking the file too, from the tab that lists files inside the folder), then **5**, and A presses **6**.
- **Pass 1, narrow permission (default):** does A see B's file in step 6? And can the picker select the CSV itself?
- **Pass 2, full permission:** both tick "Use the FULL Drive permission", sign in again, and repeat steps 2, 4, 5, 6. The expected result is that B sees the folder's files without picking anything.
The full permission lets the app read and change everything in that Google Drive, not just its own files. For a private app with only the two of you as test users that is a defensible trade-off, but it is a real one.
