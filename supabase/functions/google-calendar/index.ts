// Supabase Edge Function: "Connect Google Calendar".
// Actions (from the app, signed-in user): connect, list, select, set-ours, disconnect, sync,
// create-event, update-event, delete-event (writes to Google Calendar).
// Action "sync" from the database every 15 minutes (x-webhook-secret header).
//
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, WEBHOOK_SECRET
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in). Deploy with "Verify JWT" OFF.

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k) => Deno.env.get(k) ?? '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const PAST_DAYS = 60, FUTURE_DAYS = 400;
const CAL_API = 'https://www.googleapis.com/calendar/v3';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class UserError extends Error {}

// ---------- Google helpers ----------
async function tokenRequest(params) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), ...params }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (data.error === 'invalid_grant') throw new UserError('Google disconnected this account. Connect it again in Settings.');
    throw new UserError(`Google sign-in failed (${data.error || res.status}${data.error_description ? ': ' + data.error_description : ''})`);
  }
  return data;
}

const accessCache = new Map();
async function accessToken(account) {
  const hit = accessCache.get(account.id);
  if (hit && hit.exp > Date.now() + 60000) return hit.token;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: account.refresh_token });
  accessCache.set(account.id, { token: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 });
  return t.access_token;
}

async function gget(account, path, params = {}) {
  const url = new URL(CAL_API + path);
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + (await accessToken(account)) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error && data.error.message ? data.error.message : 'HTTP ' + res.status;
    if (res.status === 403 && /has not been used|disabled/i.test(msg)) throw new UserError('The Google Calendar API is not turned on in Google Cloud.');
    if (res.status === 404) throw new UserError('Google says this calendar no longer exists or is no longer shared with you.');
    throw new UserError('Google Calendar error: ' + msg);
  }
  return data;
}

async function gsend(account, method, path, body) {
  const res = await fetch(CAL_API + path, {
    method,
    headers: { Authorization: 'Bearer ' + (await accessToken(account)), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error && data.error.message ? data.error.message : 'HTTP ' + res.status;
    if (res.status === 403 && /insufficient|scope|permission/i.test(msg)) throw new UserError('Home Base can only read this Google account. Tap Reconnect in Settings → Google Calendar to allow adding events.');
    if (res.status === 403) throw new UserError('Google says you can’t change events in this calendar.');
    if (res.status === 404 || res.status === 410) throw new UserError('That event no longer exists in Google Calendar.');
    throw new UserError('Google Calendar error: ' + msg);
  }
  return data;
}

const writesEvents = (scope) => /calendar\.events|auth\/calendar(\s|$)/.test(scope || '');

function googleEventBody(e, tz, forPatch) {
  const b = { summary: e.title || 'Untitled', location: e.location || '', description: e.notes || '' };
  if (e.all_day) {
    b.start = { date: e.starts_at.slice(0, 10) };
    b.end = { date: e.ends_at.slice(0, 10) };
    if (forPatch) { b.start.dateTime = null; b.start.timeZone = null; b.end.dateTime = null; b.end.timeZone = null; }
  } else {
    b.start = { dateTime: e.starts_at, timeZone: tz || 'UTC' };
    b.end = { dateTime: e.ends_at, timeZone: tz || 'UTC' };
    if (forPatch) { b.start.date = null; b.end.date = null; }
  }
  return b;
}

// May this person write to this connected calendar? Their own, or one shared as "Ours".
async function writableCalendar(me, gcId) {
  const { data: gc } = await sb.from('google_calendars')
    .select('id, household_id, member_id, account_id, google_cal_id, name, as_ours, can_write')
    .eq('id', gcId).eq('household_id', me.household_id).maybeSingle();
  if (!gc) throw new UserError('That Google calendar isn’t connected.');
  if (gc.member_id !== me.id && !gc.as_ours) throw new UserError('Only the person who connected this calendar can change it.');
  const { data: acc } = await sb.from('google_accounts').select('id, refresh_token, scope').eq('id', gc.account_id).maybeSingle();
  if (!acc) throw new UserError('That Google account isn’t connected any more.');
  if (!writesEvents(acc.scope)) throw new UserError('Home Base can only read this Google account. Tap Reconnect in Settings → Google Calendar to allow adding events.');
  return { gc, acc };
}

function emailFromIdToken(idToken) {
  try {
    const part = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4))).email || null;
  } catch { return null; }
}

// ---------- sync ----------
function toRow(gc, ev) {
  if (ev.status === 'cancelled' || !ev.start) return null;
  const allDay = !!ev.start.date;
  const starts = allDay ? `${ev.start.date}T00:00:00.000Z` : new Date(ev.start.dateTime).toISOString();
  const endRaw = ev.end || ev.start;
  const ends = allDay ? `${(endRaw.date || ev.start.date)}T00:00:00.000Z` : new Date(endRaw.dateTime || ev.start.dateTime).toISOString();
  return {
    household_id: gc.household_id,
    owner_id: gc.as_ours ? null : gc.member_id,
    source: 'google',
    google_calendar_id: gc.id,
    google_event_id: ev.id,
    source_uid: ev.id,
    title: (ev.summary || '(No title)').slice(0, 500),
    starts_at: starts,
    ends_at: ends < starts ? starts : ends,
    all_day: allDay,
    location: ev.location ? String(ev.location).slice(0, 500) : null,
    notes: ev.description ? String(ev.description).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').slice(0, 2000) : '',
  };
}

async function syncCalendar(gc, account) {
  try {
    const now = Date.now();
    const rows = [];
    let pageToken = null, pages = 0;
    do {
      const data = await gget(account, `/calendars/${encodeURIComponent(gc.google_cal_id)}/events`, {
        singleEvents: 'true', showDeleted: 'false', maxResults: 2500,
        timeMin: new Date(now - PAST_DAYS * 86400000).toISOString(),
        timeMax: new Date(now + FUTURE_DAYS * 86400000).toISOString(),
        pageToken,
      });
      for (const ev of data.items || []) { const r = toRow(gc, ev); if (r) rows.push(r); }
      pageToken = data.nextPageToken || null;
    } while (pageToken && ++pages < 20);

    const del = await sb.from('events').delete().eq('google_calendar_id', gc.id);
    if (del.error) throw new Error('database: ' + del.error.message);
    for (let i = 0; i < rows.length; i += 500) {
      const ins = await sb.from('events').upsert(rows.slice(i, i + 500), { onConflict: 'google_calendar_id,google_event_id' });
      if (ins.error) throw new Error('database: ' + ins.error.message);
    }
    await sb.from('google_calendars').update({ last_synced_at: new Date().toISOString(), last_error: null, event_count: rows.length }).eq('id', gc.id);
    return { id: gc.id, name: gc.name, events: rows.length };
  } catch (err) {
    const msg = String(err && err.message ? err.message : err).slice(0, 300);
    await sb.from('google_calendars').update({ last_error: msg }).eq('id', gc.id);
    return { id: gc.id, name: gc.name, error: msg };
  }
}

async function syncWhere(filter) {
  let q = sb.from('google_calendars').select('id, household_id, member_id, account_id, google_cal_id, name, as_ours').not('account_id', 'is', null);
  q = filter(q);
  const { data: cals, error } = await q;
  if (error) throw new Error(error.message);
  const ids = [...new Set(cals.map((c) => c.account_id))];
  const { data: accounts } = ids.length
    ? await sb.from('google_accounts').select('id, refresh_token').in('id', ids)
    : { data: [] };
  const byId = new Map((accounts || []).map((a) => [a.id, a]));
  const results = [];
  for (const gc of cals) {
    const acc = byId.get(gc.account_id);
    if (acc) results.push(await syncCalendar(gc, acc));
  }
  return results;
}

// ---------- actions ----------
async function listCalendars(me) {
  const { data: accounts } = await sb.from('google_accounts').select('id, email, refresh_token, scope').eq('member_id', me.id).order('created_at');
  const { data: chosen } = await sb.from('google_calendars')
    .select('id, member_id, account_id, google_cal_id, name, as_ours, can_write, last_synced_at, last_error, event_count')
    .eq('household_id', me.household_id);
  const out = [];
  for (const acc of accounts || []) {
    const entry = { id: acc.id, email: acc.email, can_write_events: writesEvents(acc.scope), calendars: [], error: null };
    try {
      const data = await gget(acc, '/users/me/calendarList', { maxResults: 250, minAccessRole: 'reader' });
      for (const c of data.items || []) {
        const mine = (chosen || []).find((x) => x.member_id === me.id && x.google_cal_id === c.id);
        const theirs = (chosen || []).find((x) => x.member_id !== me.id && x.google_cal_id === c.id);
        const canWrite = entry.can_write_events && (c.accessRole === 'owner' || c.accessRole === 'writer');
        if (mine && !!mine.can_write !== canWrite) {
          await sb.from('google_calendars').update({ can_write: canWrite }).eq('id', mine.id);
          mine.can_write = canWrite;
        }
        entry.calendars.push({
          google_cal_id: c.id,
          name: c.summaryOverride || c.summary || c.id,
          primary: !!c.primary,
          color: c.backgroundColor || null,
          selected: !!mine,
          selected_row: mine || null,
          shown_by_other: !!theirs,
          can_write: canWrite,
        });
      }
      entry.calendars.sort((a, b) => (b.primary - a.primary) || a.name.localeCompare(b.name));
    } catch (err) {
      entry.error = err.message;
    }
    out.push(entry);
  }
  return { accounts: out };
}

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body = {};
  try { body = await req.json(); } catch {}

  if (env('WEBHOOK_SECRET') && req.headers.get('x-webhook-secret') === env('WEBHOOK_SECRET')) {
    return json({ results: await syncWhere((q) => q) });
  }

  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u || !u.user) return json({ error: 'Not signed in' }, 401);
  const { data: me } = await sb.from('members').select('id, household_id').eq('user_id', u.user.id).maybeSingle();
  if (!me) return json({ error: 'Not a household member' }, 403);
  if (!env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET')) return json({ error: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set in Supabase.' }, 500);

  try {
    switch (body.action) {
      case 'connect': {
        if (!body.code || !body.redirect_uri) throw new UserError('Missing Google code.');
        let t;
        try {
          t = await tokenRequest({ grant_type: 'authorization_code', code: body.code, redirect_uri: body.redirect_uri });
        } catch (err) {
          throw new UserError('Google didn’t accept that sign-in (it may have expired). Please tap Connect again. ' + (/redirect_uri/i.test(err.message) ? 'Also check the redirect address in Google Cloud.' : ''));
        }
        if (!t.refresh_token) throw new UserError('Google didn’t grant offline access. Please try connecting again.');
        if (!String(t.scope || '').includes('calendar')) throw new UserError('Please tick the box allowing Home Base to see your calendars, then try again.');
        const email = emailFromIdToken(t.id_token || '') || 'Google account';
        const { data: acc, error } = await sb.from('google_accounts').upsert(
          { household_id: me.household_id, member_id: me.id, email, refresh_token: t.refresh_token, scope: t.scope || '' },
          { onConflict: 'member_id,email' }).select('id, email').single();
        if (error) throw new Error(error.message);
        accessCache.set(acc.id, { token: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 });
        return json({ connected: acc.email, ...(await listCalendars(me)) });
      }
      case 'list':
        return json(await listCalendars(me));
      case 'select': {
        const { data: acc } = await sb.from('google_accounts').select('id, refresh_token').eq('id', body.account_id).eq('member_id', me.id).maybeSingle();
        if (!acc) throw new UserError('That Google account isn’t connected.');
        if (body.on) {
          const { data: other } = await sb.from('google_calendars').select('member_id')
            .eq('household_id', me.household_id).eq('google_cal_id', body.google_cal_id).neq('member_id', me.id).maybeSingle();
          if (other) throw new UserError('This calendar is already shown by the other person, so it would appear twice.');
          const { data: gc, error } = await sb.from('google_calendars').upsert({
            household_id: me.household_id, member_id: me.id, account_id: acc.id,
            google_cal_id: body.google_cal_id, name: String(body.name || 'Calendar').slice(0, 80),
            as_ours: !!body.as_ours, visible: true, can_write: !!body.can_write,
          }, { onConflict: 'member_id,google_cal_id' }).select('id, household_id, member_id, account_id, google_cal_id, name, as_ours').single();
          if (error) throw new Error(error.message);
          return json({ result: await syncCalendar(gc, acc) });
        }
        await sb.from('google_calendars').delete().eq('member_id', me.id).eq('google_cal_id', body.google_cal_id);
        return json({ ok: true });
      }
      case 'set-ours': {
        const { data: gc, error } = await sb.from('google_calendars').update({ as_ours: !!body.as_ours })
          .eq('id', body.id).eq('member_id', me.id).select('id, household_id, member_id, account_id, google_cal_id, name, as_ours').single();
        if (error || !gc) throw new UserError('Calendar not found.');
        const { data: acc } = await sb.from('google_accounts').select('id, refresh_token').eq('id', gc.account_id).single();
        return json({ result: await syncCalendar(gc, acc) });
      }
      case 'disconnect': {
        const { data: acc } = await sb.from('google_accounts').select('id, refresh_token').eq('id', body.account_id).eq('member_id', me.id).maybeSingle();
        if (acc) {
          try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(acc.refresh_token), { method: 'POST' }); } catch {}
          await sb.from('google_accounts').delete().eq('id', acc.id); // its calendars and events go with it
        }
        return json({ ok: true });
      }
      case 'sync':
        return json({ results: await syncWhere((q) => q.eq('household_id', me.household_id)) });
      case 'create-event': {
        const { gc, acc } = await writableCalendar(me, body.calendar_id);
        const created = await gsend(acc, 'POST', `/calendars/${encodeURIComponent(gc.google_cal_id)}/events`, googleEventBody(body.event || {}, body.time_zone));
        const row = toRow(gc, created);
        if (row) {
          const { error } = await sb.from('events').upsert(row, { onConflict: 'google_calendar_id,google_event_id' });
          if (error) throw new Error(error.message);
        }
        return json({ ok: true, google_event_id: created.id });
      }
      case 'update-event':
      case 'delete-event': {
        const { data: ev } = await sb.from('events').select('id, google_calendar_id, google_event_id').eq('id', body.event_id).eq('household_id', me.household_id).maybeSingle();
        if (!ev || !ev.google_calendar_id) throw new UserError('That event isn’t from a connected Google calendar.');
        const { gc, acc } = await writableCalendar(me, ev.google_calendar_id);
        const path = `/calendars/${encodeURIComponent(gc.google_cal_id)}/events/${encodeURIComponent(ev.google_event_id)}`;
        if (body.action === 'delete-event') {
          try { await gsend(acc, 'DELETE', path); } catch (err) { if (!/no longer exists/.test(err.message)) throw err; }
          await sb.from('events').delete().eq('id', ev.id);
          return json({ ok: true });
        }
        const updated = await gsend(acc, 'PATCH', path, googleEventBody(body.event || {}, body.time_zone, true));
        const row = toRow(gc, updated);
        if (row) await sb.from('events').update(row).eq('id', ev.id);
        return json({ ok: true });
      }
      default:
        throw new UserError('Unknown action');
    }
  } catch (err) {
    return json({ error: err.message || String(err) }, err instanceof UserError ? 400 : 500);
  }
}

Deno.serve(handle);
