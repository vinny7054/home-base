// Supabase Edge Function: imports each person's Google Calendar (secret iCal link).
// Called every 15 minutes by the database (pg_cron) and by the app's "Sync now" button.
// Deploy with "Verify JWT" OFF. Uses secrets WEBHOOK_SECRET (+ built-in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).
// GENERATED from ics.js + server.part.js by build.sh — edit those, then rebuild.

import { createClient } from 'npm:@supabase/supabase-js@2';

// ---------- Minimal iCalendar (.ics) reader with repeat-rule support ----------
// Handles what Google Calendar exports: time zones (by IANA name), all-day events,
// RRULE (DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY,
// BYMONTH, BYSETPOS, WKST), EXDATE, RDATE, moved/cancelled single occurrences
// (RECURRENCE-ID) and cancelled events.

const DAY_MS = 86400000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function unfold(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line) {
  // NAME;PARAM=VAL;PARAM="V:AL":VALUE   (colon inside quotes is not the separator)
  let i = 0, inQ = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) break;
  }
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts = head.split(';');
  const params = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: parts[0].toUpperCase(), params, value };
}

const unescapeText = (v) =>
  v.replace(/\\\\/g, '\u0000').replace(/\\n/gi, '\n').replace(/\\([,;])/g, '$1').replace(/\u0000/g, '\\');

// ---- time zones ----
const fmtCache = new Map();
function tzOffsetMs(utcMs, tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  const p = {};
  for (const x of f.formatToParts(new Date(utcMs))) p[x.type] = x.value;
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}
function validTz(tz) {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
// Wall-clock time (as a "naive" UTC number) in zone tz -> real UTC ms.
function wallToUtc(naiveMs, tz) {
  if (!tz) return naiveMs;
  let guess = naiveMs - tzOffsetMs(naiveMs, tz);
  const off2 = tzOffsetMs(guess, tz);
  guess = naiveMs - off2;
  return guess;
}

// ---- date values ----
// Returns { naive, allDay, tz, utc } where naive = wall time as Date.UTC number.
function parseDate(prop, defaultTz) {
  if (!prop) return null;
  const v = prop.value.trim().split(',')[0];
  const isDate = prop.params.VALUE === 'DATE' || /^\d{8}$/.test(v);
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v);
  if (!m) return null;
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (isDate) return { naive, allDay: true, tz: null, utc: naive };
  if (m[7]) return { naive, allDay: false, tz: 'UTC', utc: naive };
  const tz = validTz(prop.params.TZID) ? prop.params.TZID : validTz(defaultTz) ? defaultTz : null;
  return { naive, allDay: false, tz, utc: wallToUtc(naive, tz) };
}
function parseDateList(props, defaultTz) {
  const out = [];
  for (const p of props || []) {
    for (const v of p.value.split(',')) {
      const d = parseDate({ params: p.params, value: v }, defaultTz);
      if (d) out.push(d);
    }
  }
  return out;
}
function parseDuration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec((v || '').trim());
  if (!m) return null;
  const ms = ((+m[2] || 0) * 7 * DAY_MS) + ((+m[3] || 0) * DAY_MS) + ((+m[4] || 0) * 3600000) + ((+m[5] || 0) * 60000) + ((+m[6] || 0) * 1000);
  return m[1] === '-' ? -ms : ms;
}

// ---- recurrence ----
function parseRRule(v) {
  const r = {};
  for (const part of v.split(';')) {
    const [k, val] = part.split('=');
    if (k && val != null) r[k.toUpperCase()] = val;
  }
  return {
    freq: r.FREQ,
    interval: Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1),
    count: r.COUNT ? parseInt(r.COUNT, 10) : null,
    until: r.UNTIL || null,
    byday: r.BYDAY ? r.BYDAY.split(',').map((d) => {
      const mm = /^([+-]?\d+)?([A-Z]{2})$/.exec(d.trim());
      return mm ? { n: mm[1] ? parseInt(mm[1], 10) : 0, wd: WEEKDAYS.indexOf(mm[2]) } : null;
    }).filter((x) => x && x.wd >= 0) : null,
    bymonthday: r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : null,
    bymonth: r.BYMONTH ? r.BYMONTH.split(',').map(Number) : null,
    bysetpos: r.BYSETPOS ? r.BYSETPOS.split(',').map(Number) : null,
    wkst: WEEKDAYS.indexOf(r.WKST || 'MO'),
  };
}

const ymd = (ms) => { const d = new Date(ms); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; };
const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

function monthCandidates(y, m, rule, startDay, timeMs) {
  const dim = daysInMonth(y, m);
  let days = [];
  if (rule.bymonthday) {
    for (const d of rule.bymonthday) {
      const day = d > 0 ? d : dim + d + 1;
      if (day >= 1 && day <= dim) days.push(day);
    }
  } else if (rule.byday) {
    for (const { n, wd } of rule.byday) {
      const all = [];
      for (let d = 1; d <= dim; d++) if (new Date(Date.UTC(y, m, d)).getUTCDay() === wd) all.push(d);
      if (n === 0) days.push(...all);
      else { const pick = n > 0 ? all[n - 1] : all[all.length + n]; if (pick) days.push(pick); }
    }
  } else if (startDay <= dim) {
    days.push(startDay);
  }
  if (rule.byday && rule.bymonthday) {
    days = days.filter((d) => rule.byday.some((b) => b.wd === new Date(Date.UTC(y, m, d)).getUTCDay()));
  }
  days = [...new Set(days)].sort((a, b) => a - b);
  let out = days.map((d) => Date.UTC(y, m, d) + timeMs);
  if (rule.bysetpos) out = rule.bysetpos.map((p) => (p > 0 ? out[p - 1] : out[out.length + p])).filter((x) => x != null);
  return out;
}

// Expand occurrence start times (naive wall ms) from dtstart up to limitUtc.
function expandNaive(dt, rule, toUtc, limitUtc) {
  const start = dt.naive;
  const timeMs = start - Date.UTC(...ymd(start));
  const [sy, sm, sd] = ymd(start);
  const untilUtc = rule.until ? (() => {
    const u = parseDate({ params: {}, value: rule.until }, null);
    if (!u) return null;
    return dt.allDay ? u.naive : (/Z$/.test(rule.until) ? u.utc : toUtc(u.naive));
  })() : null;
  const out = [];
  let produced = 0;
  const accept = (ms) => {
    if (ms < start) return true;
    const u = toUtc(ms);
    if (untilUtc != null && u > untilUtc) return false;
    if (rule.count != null && produced >= rule.count) return false;
    produced++;
    out.push(ms);
    return true;
  };
  const beyond = (ms) => toUtc(ms) > limitUtc;
  let guard = 0;

  if (rule.freq === 'DAILY') {
    for (let k = 0; guard++ < 20000; k += rule.interval) {
      const ms = start + k * DAY_MS;
      if (beyond(ms)) break;
      const d = new Date(ms);
      if (rule.bymonth && !rule.bymonth.includes(d.getUTCMonth() + 1)) continue;
      if (rule.byday && !rule.byday.some((b) => b.wd === d.getUTCDay())) continue;
      if (rule.bymonthday && !rule.bymonthday.includes(d.getUTCDate())) continue;
      if (!accept(ms)) break;
    }
  } else if (rule.freq === 'WEEKLY') {
    const wds = rule.byday ? rule.byday.map((b) => b.wd) : [new Date(start).getUTCDay()];
    const startDow = new Date(start).getUTCDay();
    const weekStart = Date.UTC(sy, sm, sd) - (((startDow - rule.wkst) + 7) % 7) * DAY_MS;
    outer: for (let w = 0; guard++ < 5000; w += rule.interval) {
      const ws = weekStart + w * 7 * DAY_MS;
      if (beyond(ws)) break;
      const cands = wds.map((wd) => ws + (((wd - rule.wkst) + 7) % 7) * DAY_MS + timeMs).sort((a, b) => a - b);
      for (const ms of cands) {
        if (rule.bymonth && !rule.bymonth.includes(new Date(ms).getUTCMonth() + 1)) continue;
        if (beyond(ms)) break outer;
        if (!accept(ms)) break outer;
      }
    }
  } else if (rule.freq === 'MONTHLY') {
    outer: for (let k = 0; guard++ < 3000; k += rule.interval) {
      const y = sy + Math.floor((sm + k) / 12), m = (sm + k) % 12;
      if (beyond(Date.UTC(y, m, 1))) break;
      if (rule.bymonth && !rule.bymonth.includes(m + 1)) continue;
      for (const ms of monthCandidates(y, m, rule, sd, timeMs)) {
        if (beyond(ms)) break outer;
        if (!accept(ms)) break outer;
      }
    }
  } else if (rule.freq === 'YEARLY') {
    const months = rule.bymonth ? rule.bymonth.map((x) => x - 1) : [sm];
    outer: for (let k = 0; guard++ < 300; k += rule.interval) {
      const y = sy + k;
      if (beyond(Date.UTC(y, 0, 1))) break;
      let cands = [];
      for (const m of months) {
        const r2 = { ...rule, bysetpos: null };
        if (!rule.bymonthday && !rule.byday) r2.bymonthday = [sd];
        cands.push(...monthCandidates(y, m, r2, sd, timeMs));
      }
      cands.sort((a, b) => a - b);
      if (rule.bysetpos) cands = rule.bysetpos.map((p) => (p > 0 ? cands[p - 1] : cands[cands.length + p])).filter((x) => x != null);
      for (const ms of cands) {
        if (beyond(ms)) break outer;
        if (!accept(ms)) break outer;
      }
    }
  } else {
    accept(start);
  }
  if (!out.length || out[0] !== start) {
    // RFC 5545: DTSTART is always the first occurrence.
    if (untilUtc == null || toUtc(start) <= untilUtc) out.unshift(start);
  }
  return [...new Set(out)];
}

// ---- main ----
// Returns events overlapping [fromMs, toMs]:
// { uid, key, title, location, allDay, start: ISO, end: ISO }
function parseICS(text, fromMs, toMs) {
  const lines = unfold(text);
  let calTz = null;
  const events = [];
  let cur = null, depth = 0;
  for (const raw of lines) {
    if (!raw) continue;
    const line = parseLine(raw);
    if (line.name === 'BEGIN') {
      depth++;
      if (line.value === 'VEVENT') cur = { props: {} };
      continue;
    }
    if (line.name === 'END') {
      depth--;
      if (line.value === 'VEVENT' && cur) { events.push(cur); cur = null; }
      continue;
    }
    if (cur) (cur.props[line.name] ||= []).push(line);
    else if (line.name === 'X-WR-TIMEZONE') calTz = line.value.trim();
  }

  const get = (ev, k) => (ev.props[k] ? ev.props[k][0] : null);
  const text1 = (ev, k) => { const p = get(ev, k); return p ? unescapeText(p.value).trim() : ''; };

  const masters = new Map();
  const overrides = [];
  for (const ev of events) {
    const uid = text1(ev, 'UID') || Math.random().toString(36).slice(2);
    if (get(ev, 'RECURRENCE-ID')) overrides.push({ uid, ev });
    else masters.set(uid, ev);
  }

  const out = [];
  const emit = (uid, key, ev, startUtc, endUtc, allDay) => {
    if (endUtc < fromMs || startUtc > toMs) return;
    out.push({
      uid, key,
      title: text1(ev, 'SUMMARY') || '(No title)',
      location: text1(ev, 'LOCATION') || null,
      allDay,
      start: new Date(startUtc).toISOString(),
      end: new Date(endUtc).toISOString(),
    });
  };

  const timing = (ev) => {
    const dt = parseDate(get(ev, 'DTSTART'), calTz);
    if (!dt) return null;
    const de = parseDate(get(ev, 'DTEND'), calTz);
    let durNaive;
    if (de) durNaive = (de.allDay ? de.naive : de.naive) - dt.naive;
    else if (get(ev, 'DURATION')) durNaive = parseDuration(get(ev, 'DURATION').value) ?? 0;
    else durNaive = dt.allDay ? DAY_MS : 0;
    // A DTEND in another zone than DTSTART: fall back to real elapsed time.
    const durReal = de && !dt.allDay && de.tz !== dt.tz ? de.utc - dt.utc : null;
    if (durNaive < 0) durNaive = 0;
    return { dt, durNaive, durReal };
  };
  const toUtcFor = (dt) => (ms) => (dt.allDay ? ms : dt.tz === 'UTC' ? ms : wallToUtc(ms, dt.tz));

  for (const [uid, ev] of masters) {
    if ((text1(ev, 'STATUS') || '').toUpperCase() === 'CANCELLED') continue;
    const t = timing(ev);
    if (!t) continue;
    const toUtc = toUtcFor(t.dt);
    const endOf = (naive) => (t.durReal != null ? toUtc(naive) + t.durReal : toUtc(naive + t.durNaive));
    const rr = get(ev, 'RRULE');
    let starts = rr ? expandNaive(t.dt, parseRRule(rr.value), toUtc, toMs) : [t.dt.naive];
    for (const r of parseDateList(ev.props.RDATE, calTz)) starts.push(t.dt.allDay ? r.naive : r.tz === t.dt.tz || r.tz === null ? r.naive : r.utc);
    const ex = new Set(parseDateList(ev.props.EXDATE, calTz).map((d) => (t.dt.allDay ? d.naive : d.utc)));
    const moved = new Set();
    for (const o of overrides) {
      if (o.uid !== uid) continue;
      const rid = parseDate(get(o.ev, 'RECURRENCE-ID'), calTz);
      if (rid) moved.add(t.dt.allDay ? rid.naive : rid.utc);
    }
    starts = [...new Set(starts)].sort((a, b) => a - b);
    for (const s of starts) {
      const su = toUtc(s);
      if (ex.has(su) || moved.has(su)) continue;
      emit(uid, uid + '@' + new Date(su).toISOString(), ev, su, endOf(s), t.dt.allDay);
    }
  }
  for (const o of overrides) {
    if ((text1(o.ev, 'STATUS') || '').toUpperCase() === 'CANCELLED') continue;
    const t = timing(o.ev);
    if (!t) continue;
    const toUtc = toUtcFor(t.dt);
    const su = toUtc(t.dt.naive);
    const eu = t.durReal != null ? su + t.durReal : toUtc(t.dt.naive + t.durNaive);
    const rid = parseDate(get(o.ev, 'RECURRENCE-ID'), calTz);
    emit(o.uid, o.uid + '@' + new Date(rid ? rid.utc : su).toISOString(), o.ev, su, eu, t.dt.allDay);
  }
  out.sort((a, b) => a.start.localeCompare(b.start));
  return out;
}

// ---------- Sync server ----------
const env = (k) => Deno.env.get(k) ?? '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

const PAST_DAYS = 60, FUTURE_DAYS = 400;

async function syncFeed(feed) {
  const now = Date.now();
  const from = now - PAST_DAYS * 86400000, to = now + FUTURE_DAYS * 86400000;
  try {
    const url = feed.ics_url.trim().replace(/^webcal:\/\//i, 'https://');
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'HomeBase/1.0' } });
    if (!res.ok) throw new Error(`Google returned ${res.status}. Check the calendar link.`);
    const text = await res.text();
    if (!/BEGIN:VCALENDAR/.test(text)) throw new Error('That link is not a calendar file. Use the “Secret address in iCal format”.');
    const items = parseICS(text, from, to);
    const rows = items.map((e) => ({
      household_id: feed.household_id,
      owner_id: feed.member_id,
      source: 'google',
      feed_id: feed.id,
      source_uid: e.key,
      title: e.title.slice(0, 500),
      starts_at: e.start,
      ends_at: e.end,
      all_day: e.allDay,
      location: e.location ? e.location.slice(0, 500) : null,
    }));
    const del = await sb.from('events').delete().eq('feed_id', feed.id);
    if (del.error) throw new Error('database: ' + del.error.message);
    for (let i = 0; i < rows.length; i += 500) {
      const ins = await sb.from('events').insert(rows.slice(i, i + 500));
      if (ins.error) throw new Error('database: ' + ins.error.message);
    }
    await sb.from('calendar_feeds').update({ last_synced_at: new Date().toISOString(), last_error: null, event_count: rows.length }).eq('id', feed.id);
    return { id: feed.id, events: rows.length };
  } catch (err) {
    const msg = String(err && err.message ? err.message : err).slice(0, 300);
    await sb.from('calendar_feeds').update({ last_error: msg }).eq('id', feed.id);
    return { id: feed.id, error: msg };
  }
}

Deno.serve(async (req) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  let body = {};
  try { body = await req.json(); } catch {}

  let query = sb.from('calendar_feeds').select('id, household_id, member_id, ics_url');
  const fromCron = env('WEBHOOK_SECRET') && req.headers.get('x-webhook-secret') === env('WEBHOOK_SECRET');
  if (!fromCron) {
    // Called from the app: only sync the signed-in person's household.
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u || !u.user) return new Response('unauthorized', { status: 401, headers: cors });
    const { data: me } = await sb.from('members').select('household_id').eq('user_id', u.user.id).maybeSingle();
    if (!me) return new Response('forbidden', { status: 403, headers: cors });
    query = query.eq('household_id', me.household_id);
    if (body.feed_id) query = query.eq('id', body.feed_id);
  }
  const { data: feeds, error } = await query;
  if (error) return new Response(error.message, { status: 500, headers: cors });

  const results = [];
  for (const f of feeds) results.push(await syncFeed(f));
  return new Response(JSON.stringify({ results }), { headers: { ...cors, 'Content-Type': 'application/json' } });
});
