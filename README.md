# Home Base

**A private app for two people who share a home:** a shared calendar, to-do lists, trip
planning and messages, all in one place. It runs in any browser and installs on Android,
iPhone and computers like a regular app.

Only the two accounts you list can sign in, and everything stays private to your household.

| Home | Calendar (week) | Trip | Messages |
|---|---|---|---|
| ![Home screen](docs/screenshots/home.png) | ![Calendar week view](docs/screenshots/calendar-week.png) | ![A trip's plan](docs/screenshots/trip.png) | ![Messages](docs/screenshots/messages.png) |

*Screenshots are from demo mode with sample data.*

---

## What it does

### Home
Your day at a glance as soon as you open the app.
- To-dos due today or overdue, and how many open tasks each of you has
- The latest message, today's plans for both of you, and a countdown to your next trip
- This week at a glance: each day's events and tasks due
- Current weather, with a buddy dressed for the conditions (mouse, monkey, piglet or puppy), and a 12-hour and 7-day forecast (from [Open-Meteo](https://open-meteo.com/), no account needed)
- Rearrange or hide sections with **Edit Home**, with a live preview for phone or computer

### Calendar
Both of your schedules in one place, plus a shared "Ours" calendar.
- **Agenda**, **Week** (a paper-planner layout with shared weekly notes) and **Month** views
- Your events, your partner's, and shared "Ours" events in their own colours; show or hide each layer
- **Connect Google Calendar** and tick the calendars to show; a shared Family calendar can show as "Ours"
- **Add, edit and delete Google events** from Home Base (choose "Save to" when adding); changes go straight to Google
- Add events for either of you or both, including all-day and multi-day events
- **Free time** finds when you're both free; **search** finds any event, past or upcoming
- Jump to any month or year in a tap; trips appear on the calendar automatically

### To-do
Shared lists that stay in sync on both phones.
- As many lists as you like (Groceries, House, Errands…)
- Due dates, notes, and who it's for: you, your partner, or either
- **Repeating tasks** (daily, weekdays, weekly, every 2 weeks, monthly, every 3 months, yearly) that
  move to their next date when ticked, with Undo
- Filter by Mine / Theirs / Either; send any task into the chat
- **Daily reminder** notification listing what's due today or overdue, at a time each person picks

### Trips
Everything for a trip in one place, from idea to unpacking.
- **Plan:** a day-by-day itinerary with times and map links
- **Bookings:** flights, hotels, cars and tickets with confirmation numbers and attached PDF or photo tickets
- **Packing:** shared and personal checklists with progress and a one-tap starter list
- **Budget:** planned vs spent, by category; booking prices count automatically
- **Ideas:** places and links you can move into the plan
- Countdown on Home, trip dates on the calendar, and heads-ups for dates in the past or trips marked Done too early

### Messages
A private chat just for the two of you.
- Text, links and photos, with "Seen" read receipts and an unread badge
- Share tasks, trips and calendar events as tappable cards
- **Notifications** when a message arrives, even with the app closed (Android, and iPhone when installed to the Home Screen)

### Make it yours
Each device can be set up its own way.
- **Look:** pick a genre for the dashboard (a cover image, three columns, a mini calendar, a clock, quick links and a task table), or switch on Classic for the original simple look. Change the cover or upload your own photo
- **Genres**, each with its own light and dark themes:
  - **Hub**: Notion-style serif type and soft colour bands (Sage, Paper, Linen, Blush, Clay, Matcha, Coastal, Slate, Lavender, Mocha, Academia, Charcoal, Nightfall)
  - **Glass**: frosted panels over soft colour (Aurora, Lagoon, Peach, Mint, Midnight, Graphite)
  - **Journal**: dotted paper, handwriting and washi tape (Cream, Kraft, Blossom, Mint, Blueprint, Chalkboard)
  - **Minimal**: light type and hairlines (Snow, Stone, Oat, Fog, Moss, Ink)
  - **Cyberpunk**: neon edges and a glowing grid (Daylight, Neon, Synthwave, Matrix, Ice, Crimson)
  - **Whimsical**: storybook skies and rounded cards (Meadow, Mossy Wood, Seaside, Bakery, Sky Castle, Starry Night)
- **Classic themes:** System, Light, Dark, Ocean, Forest, Rose, Midnight, plus Fantasy, Cyberpunk, Cozy and Meadow
- Your name and colour, used across the app
- Your own Home layout

### Private by design
- Only the two Google accounts you list can sign in; anyone else is turned away
- Row-level security in the database means each household only ever sees its own data
- Photos and tickets are stored in a private bucket; Google Calendar access only covers your calendars and their events
- Google sign-in tokens and calendar links are readable only by the server, never by the app
- Opens on Home, works offline for what's already loaded, and updates itself when a new version is published

---

## How it's built

- **Front end:** plain HTML, CSS and JavaScript (no build step), hosted on **GitHub Pages**.
  It's a Progressive Web App, so it installs on phones and computers.
- **Back end:** **Supabase** (Postgres database, Google sign-in, live updates, file storage,
  Edge Functions and scheduled jobs). The free plan is plenty for two people.
- **Edge Functions** (in `supabase/functions/`):
  - `notify-message`: sends a push notification when a new message is saved
  - `google-calendar`: Connect Google Calendar, sync the chosen calendars every 15 minutes, and add/edit/delete events
  - `sync-calendars`: the older way of linking a calendar by its secret iCal address
  - `task-reminders`: the daily "tasks due" notification, at each person's chosen time

---

## Try it in demo mode

With `supabaseUrl` and `supabaseAnonKey` left empty in `config.js`, the app runs in **demo mode**
with sample data, saved only in that browser.

```bash
cd home-base
python3 -m http.server 8080      # or: npx serve .
```

Open http://localhost:8080. (Opening `index.html` straight from disk won't work. Browsers block
JavaScript modules loaded from files.)

---

## Set it up for your household

Each step below is a one-time setup. It takes about an hour in total, and all of it fits on free plans.

### 1. Supabase project and database
1. Create a project at https://supabase.com.
2. In **SQL Editor**, paste `supabase/schema.sql`, change the two email addresses in section 6
   (and replace `YOUR-PROJECT-REF` / `PASTE-WEBHOOK-SECRET` in the later sections), then **Run**.
3. From **Project Settings → API Keys**, copy the **Project URL** and the **publishable / anon** key
   into `config.js`. This key is meant to be public; the database's security rules protect the data.

### 2. Google sign-in
1. At https://console.cloud.google.com create a project, set up the **OAuth consent screen**
   (Branding: app name, emails, home page, `privacy.html` link, authorized domains) and
   **publish** it to production. An unverified app is fine for two people.
2. Create an **OAuth client ID** (Web application). Add these authorized redirect URIs:
   - `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback` (sign-in)
   - `https://YOUR-SITE/home-base/gcal.html` (Connect Google Calendar)
3. In Supabase **Authentication → Sign In / Providers → Google**, paste the client ID and secret.
4. In **Authentication → URL Configuration**, set the Site URL and a Redirect URL to your site's address.

### 3. Host the app
Push this folder to GitHub and turn on **Settings → Pages** (branch `main`, folder `/`), or upload it
to Cloudflare Pages or Netlify. There's no build step.

### 4. Photos and tickets
`schema.sql` creates the private `chat` storage bucket and its rules. Chat photos and trip tickets
are stored in a folder named after your household.

### 5. Message notifications
1. Generate a VAPID key pair (any web-push key generator) and put the public key in `config.js`
   (`vapidPublicKey`).
2. In **Edge Functions → Secrets**, add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
   `VAPID_SUBJECT` (`mailto:you@example.com`) and `WEBHOOK_SECRET` (any long random string).
3. Deploy `supabase/functions/notify-message/index.ts` as `notify-message` with **Verify JWT** off.
   It imports `supabase/functions/_shared/fcm.ts` (Android notifications, shared with `task-reminders`),
   so deploy with the Supabase CLI (`supabase functions deploy notify-message --no-verify-jwt`), which
   bundles it automatically. Pasting `index.ts` alone into the dashboard editor won't work.
4. Run the "Push notifications" part of `schema.sql` (it sets up the trigger).
5. On each phone, install the app, then go to **Settings → Notifications → Turn on**.
6. For daily task reminders, deploy `supabase/functions/task-reminders/index.ts` as `task-reminders`
   the same way (Verify JWT off) and run the "Task reminders" part of `schema.sql`.

### 6. Google Calendar
1. In Google Cloud, enable the **Google Calendar API** and add the `calendar.readonly` and
   `calendar.events` scopes to the consent screen.
2. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to Edge Function secrets, and put the client ID in
   `config.js` (`googleClientId`).
3. Deploy `supabase/functions/google-calendar/index.ts` as `google-calendar` with **Verify JWT** off.
4. Run the "Connect Google Calendar" and "Calendar" parts of `schema.sql` (they schedule the sync every
   15 minutes).
5. Each person goes to **Settings → Google Calendar → Connect Google Calendar** and ticks their calendars.

### 7. Install on your phones
- **Android:** open the site in Chrome → ⋮ → **Install app**.
- **iPhone:** open it in Safari → Share → **Add to Home Screen**.
- **Android app (APK):** every push builds one in GitHub → **Actions → Android app**. Open the latest run,
  download `home-base-apk-N`, unzip it and open `app-debug.apk` on the phone (allow installs from your browser or
  Files app when asked). Installing a newer one updates the app in place. Sign-in needs
  `com.vinny7054.homebase://auth` in Supabase **Authentication → URL Configuration → Redirect URLs**.
  The app can't show notifications yet, so keep the web app's notifications on.

---

## Android app

An optional Android app (built with [Capacitor](https://capacitorjs.com/)) lives in `android/`. It opens the website, so changes to the site show up in the app the next time it starts; a new APK is only needed for native changes. On top of the web app it adds Android notifications through Firebase Cloud Messaging and the hardware Back button.

- **Build:** the "Android app" GitHub Action builds an APK on every push. Run it by hand (Actions → Android app → Run workflow) to also publish it as a GitHub Release.
- **Notifications:** create a Firebase project with an Android app for your package name, add its `google-services.json` as the `GOOGLE_SERVICES_JSON` Actions secret, and a service-account key as the `FCM_SERVICE_ACCOUNT` Supabase secret. The `device_tokens` table and functions are in `supabase/schema.sql`.

## Good to know
- **Free Supabase projects pause after a week with no use.** Daily use keeps it awake; if it pauses,
  click **Restore** in the dashboard.
- **To remove an account,** delete its row from `members` in Supabase's Table Editor.
- **Publishing updates:** bump `CACHE` in `sw.js` (e.g. `homebase-v23`) with each release. Phones pick up
  the new version the next time the app is opened.
- **Google Calendar range:** imported events cover about 2 months back to 13 months ahead.
  Events added in Home Base itself have no limit.

## Files
| File | What it is |
|---|---|
| `index.html` | Page shell; applies the saved theme before the page draws |
| `js/` | The app, one file per area (to-do, calendar, trips, messages…). `index.html` loads them in order as plain scripts sharing one scope; `js/main.js` starts the app |
| `styles.css` | Layout and themes |
| `config.js` | Your Supabase URL and key, Google client ID and push key (empty = demo mode) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app, offline support, notifications |
| `gcal.html` | Where Google returns after Connect Google Calendar |
| `privacy.html` | Privacy page (linked from Google's consent screen) |
| `supabase/schema.sql` | Tables, security rules, storage, triggers and scheduled jobs |
| `supabase/functions/` | Edge Functions: notifications and calendar sync |
| `docs/screenshots/` | Images used in this README |
| `package.json`, `capacitor.config.json`, `android/` | Android app (Capacitor); `npm run sync` copies the web files into it |
| `.github/workflows/android.yml` | Builds the Android app file on every push |
