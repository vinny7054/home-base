# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(The Android app is a Capacitor shell that loads the same website, so it stays `web`.)

## Users

Two people who share a home: the owner and their partner. The app calls them "Me" and "Her", and each has their own name and colour. Nobody else can sign in.

They use it **as much on phones as on a computer**: phones for quick checks and replies on the go, a computer as the at-home dashboard. Both sizes are first-class.

## Product Purpose

A private household hub: a shared calendar, task lists, trip planning and messages in one place.

**Success means one shared glance at the day.** Either person opens the app and instantly sees what's happening and what's due for both of them, without having to ask the other.

## Positioning

Built for exactly one household of two, not the public. It merges both people's schedules (including their own Google calendars and a shared "Ours" calendar), shared tasks and a private chat into one view of "us". General calendar or list apps are built for one person or for teams.

## Operating Context

- Opened many times a day on phones, often for a few seconds: what's due, what's on today, any new message.
- On a computer, Home works as a three-column dashboard.
- Notifications pull people back in: new messages, and a daily task reminder at a time each person picks.
- Hosted on GitHub Pages; installs like an app on Android, iPhone and computers; has a demo mode with sample data.

## Capabilities and Constraints

- **Sections:** Home (customisable cards), Calendar (Agenda, Week planner with shared notes, Month; Free time; search), Tasks (lists, due dates, assignee, repeating tasks with Undo), Trips (Plan, Bookings, Packing, Budget, Ideas), Messages (text, photos, shared cards, "Seen" receipts), Settings, About.
- **Terminology:** always "task" in anything people see, never "to-do" (switched back from "to-do" in Dec 2026 because "task" sounds better to them). The tabs are named Home, Calendar, Tasks, Trips, Messages, Settings, About.
- **Home tasks** show only what's due today or overdue.
- **Stack (existing):** plain HTML, CSS and JavaScript with no build step; Supabase backend. Keep it simple: no frameworks or new dependencies without a good reason.
- **Looks:** each device picks its own look in Settings (genre dashboards such as Hub, Glass, Journal, Minimal, Cyberpunk, Whimsical, or Classic themes). These are not a binding commitment and may be revisited.
- Retirement planning was taken out on purpose (Dec 2026) and will become a separate app. Don't add it back.

## Brand Commitments

- **Name:** Home Base.
- **Voice:** warm, plain and personal ("Good afternoon, Him", "Nothing due today.").
- **The weather buddy stays:** a mouse, monkey, piglet or puppy dressed for the weather.

## Evidence on Hand

- Demo-mode screenshots in `docs/screenshots/` (home, calendar-week, trip, messages).
- Demo mode seeds sample data (`js/store-demo.js`). Use it for reviews; the live site needs Google sign-in.
- There are no users beyond the two of them. Don't invent testimonials, metrics or audiences.

## Product Principles

1. **The glance comes first.** Today's plans and what's due for both people should read in seconds.
2. **Two people, one picture.** Always make clear whose something is: mine, hers, or ours.
3. **Equal on phone and computer.** Neither size is an afterthought.
4. **Calm and personal over clever.** It's a home, not a work tool.

## Accessibility & Inclusion

Must be easy to read for anyone: large, clear text and good contrast across every look and theme.
