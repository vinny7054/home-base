# Home Base

A private app for the two of us: calendar, shared to-do lists, trip planning and messages.
Works in any browser and installs on phones like an app.

**Built so far (phase 1):** Google sign-in for just our two accounts, the five-tab layout
(bottom tabs on phones, sidebar on desktop), installable on phones, the full database, and
working shared to-do lists with live sync between phones.
Calendar, Trips and Messages show what's coming next.

There is no build step. It's plain HTML, CSS and JavaScript, so any static host works.

---

## Try it in demo mode (2 minutes)

With `config.js` left empty, the app runs in **demo mode**: data is saved only in that browser.

```bash
cd home-base
python3 -m http.server 8080      # or: npx serve .
```

Open http://localhost:8080. (Opening `index.html` directly from disk won't work. Browsers
block JavaScript modules loaded from files.)

---

## Go live (about 30 minutes, free)

### 1. Create the Supabase project
1. Sign up at https://supabase.com and create a new project (any region near you).
2. Open **SQL Editor**, then **New query**.
3. Paste in `supabase/schema.sql`. **Change the two email addresses** in section 6 to your
   Google account and hers. Then click **Run**.
4. Open **Project Settings → API** (in newer dashboards it's called "API Keys"). Copy the
   **Project URL** and the **anon / publishable** key.

### 2. Create Google sign-in credentials
1. Go to https://console.cloud.google.com and create a project (e.g. "Home Base").
2. **APIs & Services → OAuth consent screen**: choose *External*, enter the app name and
   your email, and add both of your emails as test users.
3. **Credentials → Create credentials → OAuth client ID → Web application.**
   Under *Authorized redirect URIs*, add:
   `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
4. Copy the **Client ID** and **Client secret**.
5. In Supabase, open **Authentication → Sign In / Providers → Google**, turn it on, and
   paste in the ID and secret.

### 3. Tell Supabase where the app lives
**Authentication → URL Configuration**:
- **Site URL**: your live address, e.g. `https://home-base.pages.dev`
- **Redirect URLs**: add that same address, plus `http://localhost:8080` for testing.

### 4. Fill in `config.js`
```js
supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
supabaseAnonKey: 'eyJ... or sb_publishable_...',
```
It's safe for this key to be public. The database's security rules only let your two
accounts see anything, and any other Google account is refused at sign-up.

### 5. Deploy (pick one)
- **Cloudflare Pages:** Workers & Pages → Create → Pages → *Upload assets* → drag in the
  `home-base` folder. You get `https://<name>.pages.dev`.
- **Vercel:** `npx vercel` inside the folder, or import it from GitHub.
  Framework: *Other*, no build command.
- **Netlify:** drag the folder onto https://app.netlify.com/drop.

Put the final address back into Supabase's Site URL (step 3) if it changed.

### 6. Install on both phones
- **iPhone:** open the site in Safari → Share → **Add to Home Screen**.
- **Android:** open it in Chrome → ⋮ menu → **Install app**.

---

## Good to know
- **Free Supabase projects pause after a week with no use.** Daily use keeps it awake.
  If it ever pauses, click *Restore* in the Supabase dashboard.
- **To shut out an account:** delete its row from `members` in Supabase's Table Editor.
- **After changing files,** bump `CACHE` in `sw.js` (e.g. `homebase-v2`) so phones pick up the update.

## Files
| File | What it is |
|---|---|
| `index.html` | Page shell |
| `app.js` | The whole app: screens, demo storage, Supabase storage |
| `styles.css` | Look and layout, light and dark mode |
| `config.js` | Your Supabase details (empty = demo mode) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Make it installable and let it open offline |
| `supabase/schema.sql` | Database tables, security rules, and your two accounts |

## Next phases
2. Messages (chat plus a thread per trip, phone notifications)
3. Calendar with Google import
4. Trips
5. Polish: recurring tasks, sharing items into chat, two-way Google sync

## Message notifications (Android)
Push notifications are sent by the `notify-message` Edge Function in `supabase/functions/`,
triggered by the database whenever a message is saved. Setup steps are in the bottom
section of `supabase/schema.sql` plus four function secrets (`VAPID_PRIVATE_KEY`,
`VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`, `WEBHOOK_SECRET`). Never commit the private key or
webhook secret to this repository. Each phone turns notifications on in Settings.

## Calendar (Google import)
Each person taps **Settings → Google Calendar → Connect Google Calendar** and ticks the
calendars to show (the `google-calendar` Edge Function; needs `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` secrets, and `…/home-base/gcal.html` as an authorized redirect URI).
The older way, linking a calendar's *Secret address in iCal format*, still works. The `sync-calendars` Edge Function imports them
every 15 minutes (scheduled by pg_cron) and on **Sync now**. Its source is `ics.js` +
`server.part.js`; run `build.sh` to regenerate the single-file `index.ts` for the Supabase editor.
