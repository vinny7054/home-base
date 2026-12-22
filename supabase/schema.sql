-- =====================================================================
-- Home Base database setup
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- BEFORE RUNNING: change the two email addresses in section 6.
-- Creates every table the app needs (including later phases), locks
-- each one to your household, and blocks any other Google account.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 1. Household and the two of you ----------
create table public.households (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default 'Home',
  created_at timestamptz not null default now()
);

create table public.members (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  email        text not null unique,           -- the Google account allowed in
  user_id      uuid unique references auth.users(id) on delete set null,  -- filled on first sign-in
  name         text not null,
  color        text not null default '#2563eb',
  created_at   timestamptz not null default now()
);

-- The household of whoever is signed in (used by every security rule).
create or replace function public.my_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from public.members where user_id = auth.uid() limit 1
$$;

create or replace function public.my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.members where user_id = auth.uid() limit 1
$$;

-- Only emails listed in members can create an account; links the account on first sign-in.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.members where lower(email) = lower(new.email)) then
    raise exception 'Email % is not allowed to use this app', new.email;
  end if;
  update public.members set user_id = new.id where lower(email) = lower(new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 2. To-do (phase 1–2) ----------
create table public.lists (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  name         text not null,
  icon         text,
  sort         bigint not null default 0,
  created_at   timestamptz not null default now()
);

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  list_id      uuid not null references public.lists(id) on delete cascade,
  title        text not null,
  notes        text not null default '',
  due          date,
  assignee     uuid references public.members(id) on delete set null,  -- null = either of us
  done         boolean not null default false,
  done_at      timestamptz,
  repeat_rule  text,                        -- iCal RRULE, used in a later phase
  created_by   uuid references public.members(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index on public.tasks (list_id);

-- ---------- 3. Trips (phase 4) ----------
create table public.trips (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  name         text not null,
  destination  text,
  starts_on    date,
  ends_on      date,
  status       text not null default 'idea' check (status in ('idea','planned','booked','done')),
  cover_url    text,
  budget       numeric(10,2),
  notes        text not null default '',
  created_at   timestamptz not null default now()
);

create table public.trip_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  trip_id      uuid not null references public.trips(id) on delete cascade,
  kind         text not null check (kind in ('stop','booking','idea','expense')),
  day          date,
  at_time      time,
  title        text not null,
  details      jsonb not null default '{}',   -- address, confirmation number, link, category...
  cost         numeric(10,2),
  sort         bigint not null default 0,
  created_at   timestamptz not null default now()
);
create index on public.trip_items (trip_id);

create table public.packing_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  trip_id      uuid not null references public.trips(id) on delete cascade,
  member_id    uuid references public.members(id) on delete cascade,  -- null = shared list
  text         text not null,
  packed       boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------- 4. Calendar (phase 3) ----------
create table public.google_calendars (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null default public.my_household() references public.households(id) on delete cascade,
  member_id      uuid not null references public.members(id) on delete cascade,
  google_cal_id  text not null,
  name           text not null,
  color          text,
  visible        boolean not null default true,
  busy_only      boolean not null default false,  -- partner sees "busy" instead of details
  sync_token     text,
  last_synced_at timestamptz,
  unique (member_id, google_cal_id)
);

-- Google refresh tokens: no access from the app at all, only the server-side sync job.
create table public.google_tokens (
  member_id     uuid primary key references public.members(id) on delete cascade,
  refresh_token text not null,
  updated_at    timestamptz not null default now()
);
alter table public.google_tokens enable row level security;  -- no policies = locked

create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null default public.my_household() references public.households(id) on delete cascade,
  owner_id           uuid references public.members(id) on delete cascade,  -- null = "Ours"
  source             text not null default 'app' check (source in ('app','google')),
  google_calendar_id uuid references public.google_calendars(id) on delete cascade,
  google_event_id    text,
  title              text not null,
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  all_day            boolean not null default false,
  location           text,
  notes              text not null default '',
  trip_id            uuid references public.trips(id) on delete set null,
  created_at         timestamptz not null default now(),
  unique (google_calendar_id, google_event_id)
);
create index on public.events (household_id, starts_at);

-- ---------- 5. Messages (phase 2) ----------
create table public.threads (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  trip_id      uuid references public.trips(id) on delete cascade,  -- null = main chat
  title        text not null,
  created_at   timestamptz not null default now()
);

create table public.messages (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null default public.my_household() references public.households(id) on delete cascade,
  thread_id      uuid not null references public.threads(id) on delete cascade,
  sender_id      uuid not null default public.my_member_id() references public.members(id) on delete cascade,
  body           text not null default '',
  attachment_url text,
  ref_type       text check (ref_type in ('task','event','trip')),
  ref_id         uuid,
  read_at        timestamptz,
  created_at     timestamptz not null default now()
);
create index on public.messages (thread_id, created_at);

-- ---------- Permissions (newer Supabase projects don't grant these automatically) ----------
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.my_household(), public.my_member_id() to authenticated;
revoke all on public.google_tokens from authenticated, anon;

-- ---------- Security: each table only visible to your household ----------
alter table public.households enable row level security;
create policy "see own household" on public.households
  for select to authenticated using (id = public.my_household());

alter table public.members enable row level security;
create policy "see household members" on public.members
  for select to authenticated using (household_id = public.my_household());
create policy "edit own profile" on public.members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.members from authenticated;
grant update (name, color) on public.members to authenticated;  -- can't change email or household

do $$
declare t text;
begin
  foreach t in array array['lists','tasks','trips','trip_items','packing_items','google_calendars','events','threads','messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "household access" on public.%I for all to authenticated
         using (household_id = public.my_household())
         with check (household_id = public.my_household())', t);
  end loop;
end $$;

-- Live updates (the other phone sees changes instantly).
alter publication supabase_realtime add table public.lists, public.tasks, public.members, public.messages;

-- ---------- Photo storage for chat (private, household-only) ----------
insert into storage.buckets (id, name, public) values ('chat', 'chat', false)
on conflict (id) do nothing;

create policy "household can view chat photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat' and (storage.foldername(name))[1] = public.my_household()::text);

create policy "household can add chat photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[1] = public.my_household()::text);

-- ---------- 6. Your household — EDIT THE EMAILS AND NAMES ----------
with h as (
  insert into public.households (name) values ('Our home') returning id
)
insert into public.members (household_id, email, name, color)
select h.id, v.email, v.name, v.color
from h, (values
  ('your.email@gmail.com', 'Me',  '#2563eb'),   -- ← your Google account
  ('wife.email@gmail.com', 'Her', '#16a34a')    -- ← her Google account
) as v(email, name, color);

insert into public.lists (household_id, name, sort)
select h.id, v.name, v.sort
from public.households h, (values ('Groceries', 1), ('House', 2), ('Errands', 3)) as v(name, sort);

insert into public.threads (household_id, title)
select id, 'Us' from public.households;

-- =====================================================================
-- Push notifications (phase 2b)
-- Replace PASTE-WEBHOOK-SECRET and YOUR-PROJECT-REF before running.
-- =====================================================================
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  member_id    uuid not null default public.my_member_id() references public.members(id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  created_at   timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using (member_id = public.my_member_id())
  with check (member_id = public.my_member_id() and household_id = public.my_household());
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on all tables in schema public to service_role;  -- used by the notify-message function

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_new_message() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify-message',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', 'PASTE-WEBHOOK-SECRET'),
    body    := jsonb_build_object('record', to_jsonb(new))
  );
  return new;
end $$;

create trigger on_message_insert
  after insert on public.messages
  for each row execute function public.notify_new_message();

-- =====================================================================
-- ---------- Calendar: linked Google calendars (phase 3) ----------
create table public.calendar_feeds (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null default public.my_household() references public.households(id) on delete cascade,
  member_id      uuid not null default public.my_member_id() references public.members(id) on delete cascade,
  name           text not null,
  ics_url        text not null,           -- secret address; only the server can read it back
  visible        boolean not null default true,
  last_synced_at timestamptz,
  last_error     text,
  event_count    int,
  created_at     timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
create policy "household sees calendar names" on public.calendar_feeds
  for select to authenticated using (household_id = public.my_household());
create policy "add own calendars" on public.calendar_feeds
  for insert to authenticated with check (member_id = public.my_member_id() and household_id = public.my_household());
create policy "edit own calendars" on public.calendar_feeds
  for update to authenticated using (member_id = public.my_member_id()) with check (member_id = public.my_member_id());
create policy "remove own calendars" on public.calendar_feeds
  for delete to authenticated using (member_id = public.my_member_id());
revoke all on public.calendar_feeds from authenticated, anon;
grant select (id, household_id, member_id, name, visible, last_synced_at, last_error, event_count, created_at) on public.calendar_feeds to authenticated;
grant insert (name, ics_url) on public.calendar_feeds to authenticated;
grant update (name, ics_url, visible) on public.calendar_feeds to authenticated;
grant delete on public.calendar_feeds to authenticated;
grant all on public.calendar_feeds to service_role;

alter table public.events add column if not exists feed_id uuid references public.calendar_feeds(id) on delete cascade;
alter table public.events add column if not exists source_uid text;
create index if not exists events_feed_idx on public.events (feed_id);
alter publication supabase_realtime add table public.events;

-- Re-import every 15 minutes.
create extension if not exists pg_cron;
select cron.schedule(
  'sync-calendars',
  '*/15 * * * *',
  $cron$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/sync-calendars',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', 'PASTE-WEBHOOK-SECRET'),
    body    := '{}'::jsonb
  );
  $cron$
);

-- ---------- Connect Google Calendar ----------
create table public.google_accounts (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  member_id     uuid not null references public.members(id) on delete cascade,
  email         text not null,
  refresh_token text not null,          -- only the server can read this
  created_at    timestamptz not null default now(),
  unique (member_id, email)
);
alter table public.google_accounts enable row level security;
create policy "household sees connected accounts" on public.google_accounts
  for select to authenticated using (household_id = public.my_household());
revoke all on public.google_accounts from authenticated, anon;
grant select (id, household_id, member_id, email, created_at) on public.google_accounts to authenticated;
grant all on public.google_accounts to service_role;

alter table public.google_calendars add column if not exists account_id uuid references public.google_accounts(id) on delete cascade;
alter table public.google_calendars add column if not exists as_ours boolean not null default false;
alter table public.google_calendars add column if not exists last_error text;
alter table public.google_calendars add column if not exists event_count int;
grant all on public.google_calendars to service_role;
grant all on public.events to service_role;

select cron.schedule(
  'google-calendar-sync',
  '*/15 * * * *',
  $cron$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/google-calendar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', 'PASTE-WEBHOOK-SECRET'),
    body    := '{"action":"sync"}'::jsonb
  );
  $cron$
);

-- ---------- Week notes (planner week view) ----------
create table public.week_notes (
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  week_start   date not null,                 -- the Sunday of that week
  body         text not null default '',
  updated_by   uuid default public.my_member_id() references public.members(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (household_id, week_start)
);
alter table public.week_notes enable row level security;
create policy "household access" on public.week_notes
  for all to authenticated
  using (household_id = public.my_household())
  with check (household_id = public.my_household());
grant select, insert, update, delete on public.week_notes to authenticated;
alter publication supabase_realtime add table public.week_notes;

-- ---------- Trips (phase 4): live updates between phones ----------
alter publication supabase_realtime add table public.trips, public.trip_items, public.packing_items;

-- ---------- Task reminders (daily "due today" notification) ----------
alter table public.members add column if not exists task_reminders boolean not null default true;
alter table public.members add column if not exists reminder_hour int not null default 8 check (reminder_hour between 0 and 23);
alter table public.members add column if not exists timezone text not null default 'America/New_York';
alter table public.members add column if not exists last_task_reminder date;
grant update (name, color, task_reminders, reminder_hour, timezone) on public.members to authenticated;

select cron.schedule(
  'task-reminders',
  '0 * * * *',
  $cron$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/task-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', 'PASTE-WEBHOOK-SECRET'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cron$
);

-- ---------- Add and edit Google Calendar events from Home Base ----------
alter table public.google_accounts add column if not exists scope text;
alter table public.google_calendars add column if not exists can_write boolean not null default false;

-- ---------- Android app notifications (Firebase Cloud Messaging) ----------
-- One row per phone running the Android app. The app registers its token through
-- register_device_token(), which also moves a token to whoever signed in on that phone.
create table if not exists public.device_tokens (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_id    uuid not null references public.members(id) on delete cascade,
  token        text not null unique,
  platform     text not null default 'android',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.device_tokens enable row level security;
drop policy if exists "own device tokens" on public.device_tokens;
create policy "own device tokens" on public.device_tokens
  for select to authenticated using (member_id = public.my_member_id());
grant select on public.device_tokens to authenticated;
grant all on public.device_tokens to service_role;

create or replace function public.register_device_token(p_token text, p_platform text default 'android')
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_member_id() is null then raise exception 'not a household member'; end if;
  if coalesce(length(p_token), 0) < 20 then raise exception 'invalid token'; end if;
  insert into public.device_tokens (household_id, member_id, token, platform)
  values (public.my_household(), public.my_member_id(), p_token, coalesce(p_platform, 'android'))
  on conflict (token) do update
    set household_id = excluded.household_id, member_id = excluded.member_id,
        platform = excluded.platform, updated_at = now();
end $$;

create or replace function public.unregister_device_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.device_tokens where token = p_token and member_id = public.my_member_id();
$$;

revoke all on function public.register_device_token(text, text) from public, anon;
revoke all on function public.unregister_device_token(text) from public, anon;
grant execute on function public.register_device_token(text, text) to authenticated;
grant execute on function public.unregister_device_token(text) to authenticated;

-- ---------- Retirement planner ----------
-- No longer used by Home Base (moving to its own app). Kept so the saved plans stay in place.
create table if not exists public.retirement_plans (
  member_id    uuid primary key default public.my_member_id() references public.members(id) on delete cascade,
  household_id uuid not null default public.my_household() references public.households(id) on delete cascade,
  inputs       jsonb not null default '{}'::jsonb,
  projection   jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);
alter table public.retirement_plans enable row level security;
drop policy if exists "own plan only" on public.retirement_plans;
create policy "own plan only" on public.retirement_plans
  for all to authenticated
  using (member_id = public.my_member_id())
  with check (member_id = public.my_member_id() and household_id = public.my_household());
grant select, insert, update, delete on public.retirement_plans to authenticated;

create table if not exists public.retirement_household (
  household_id uuid primary key default public.my_household() references public.households(id) on delete cascade,
  settings     jsonb not null default '{}'::jsonb,
  updated_by   uuid default public.my_member_id() references public.members(id) on delete set null,
  updated_at   timestamptz not null default now()
);
alter table public.retirement_household enable row level security;
drop policy if exists "household access" on public.retirement_household;
create policy "household access" on public.retirement_household
  for all to authenticated
  using (household_id = public.my_household())
  with check (household_id = public.my_household());
grant select, insert, update, delete on public.retirement_household to authenticated;

create or replace function public.retirement_combined() returns jsonb
language sql stable security definer set search_path = public as $$
  with p as (
    select projection from public.retirement_plans where household_id = public.my_household()
  ), yr as (
    select (e->>'y')::int as y, count(*) as n,
           sum((e->>'w')::numeric) as w, sum((e->>'o65')::numeric) as o65,
           sum((e->>'c403')::numeric) as c403, sum((e->>'cR')::numeric) as "cR",
           sum((e->>'pen')::numeric) as pen, sum((e->>'ss')::numeric) as ss
    from p, jsonb_array_elements(p.projection->'years') e
    group by 1
  )
  select jsonb_build_object(
    'plans', (select count(*) from p),
    'b403',  coalesce((select sum((projection->>'b403')::numeric) from p), 0),
    'roth',  coalesce((select sum((projection->>'roth')::numeric) from p), 0),
    'years', coalesce((select jsonb_agg(to_jsonb(yr) order by yr.y) from yr), '[]'::jsonb))
$$;
revoke all on function public.retirement_combined() from public, anon;
grant execute on function public.retirement_combined() to authenticated;

-- =====================================================================
-- Security: internal functions are not part of the public API
-- Postgres lets everyone call a new function unless that is taken away,
-- and Supabase also grants it to anon and authenticated by default.
-- Safe to run again.
-- =====================================================================
-- Used inside security rules, so signed-in users still need them.
revoke all on function public.my_household(), public.my_member_id() from public, anon;
grant execute on function public.my_household(), public.my_member_id() to authenticated;
-- Trigger functions: only the database runs these, never the app.
revoke all on function public.handle_new_user(), public.notify_new_message() from public, anon, authenticated;
