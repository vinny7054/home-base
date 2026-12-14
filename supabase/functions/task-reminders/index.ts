// Supabase Edge Function: daily "tasks due" reminders.
// Called every hour by the database (x-webhook-secret). For each person whose chosen
// reminder hour it is (in their own time zone), sends one notification listing the
// to-dos due today or overdue that are assigned to them or to "either".
// The app can also call it with { action: "test" } to send a reminder right away.
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, WEBHOOK_SECRET,
// FCM_SERVICE_ACCOUNT (for the Android app; optional)
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in). Deploy with "Verify JWT" OFF.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { SignJWT, importPKCS8 } from 'npm:jose@5.9.6';

const env = (k) => Deno.env.get(k) ?? '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ---- Android app: Firebase Cloud Messaging (HTTP v1) ----
// Needs the FCM_SERVICE_ACCOUNT secret: the whole service-account JSON from
// Firebase → Project settings → Service accounts → Generate new private key.
let fcmAuth = null;
async function fcmAccessToken(sa) {
  if (fcmAuth && fcmAuth.exp > Date.now() + 60_000) return fcmAuth.token;
  const key = await importPKCS8(sa.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email).setSubject(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt().setExpirationTime('1h')
    .sign(key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('FCM sign-in failed: ' + (j.error_description || j.error || r.status));
  fcmAuth = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return fcmAuth.token;
}

// msg: { title, body, url, tag, channel, ttlSeconds, count? }
async function sendFcm(devices, msg) {
  const raw = env('FCM_SERVICE_ACCOUNT');
  if (!raw || !devices || !devices.length) return 0;
  let sa;
  try { sa = JSON.parse(raw); } catch { console.error('FCM_SERVICE_ACCOUNT is not valid JSON'); return 0; }
  let access;
  try { access = await fcmAccessToken(sa); } catch (e) { console.error(String(e)); return 0; }
  let sent = 0;
  for (const d of devices) {
    const notification = { channel_id: msg.channel, tag: msg.tag };
    if (msg.count) notification.notification_count = msg.count;
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: {
        token: d.token,
        notification: { title: msg.title, body: msg.body },
        data: { url: msg.url || './#home', tag: msg.tag || '' },
        android: { priority: msg.channel === 'messages' ? 'high' : 'normal', ttl: `${msg.ttlSeconds || 86400}s`, notification },
      } }),
    });
    if (r.ok) { sent++; continue; }
    const text = await r.text();
    // The app was uninstalled or the token expired: forget this phone.
    if (r.status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)) {
      await sb.from('device_tokens').delete().eq('id', d.id);
    } else {
      console.error('FCM send failed', r.status, text);
    }
  }
  return sent;
}

function localNow(tz) {
  let zone = tz;
  try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); } catch { zone = 'America/New_York'; }
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}

function message(tasks, today) {
  const dueToday = tasks.filter((t) => t.due === today).length;
  const overdue = tasks.length - dueToday;
  const s = (n) => (n === 1 ? '' : 's');
  const title = dueToday && overdue ? `${dueToday} due today, ${overdue} overdue`
    : dueToday ? `${dueToday} task${s(dueToday)} due today`
    : `${overdue} overdue task${s(overdue)}`;
  const names = tasks.slice(0, 4).map((t) => t.title);
  const body = names.join(', ') + (tasks.length > 4 ? ` and ${tasks.length - 4} more` : '');
  return { title, body };
}

async function remind(member, today, test = false) {
  const { data: tasks, error } = await sb.from('tasks')
    .select('title, due, assignee')
    .eq('household_id', member.household_id).eq('done', false).lte('due', today)
    .or(`assignee.is.null,assignee.eq.${member.id}`)
    .order('due');
  if (error) return { member: member.id, error: error.message };
  if (!tasks.length && !test) return { member: member.id, sent: 0, reason: 'nothing due' };
  const msg = tasks.length ? message(tasks, today) : { title: 'All caught up', body: 'Nothing is due today. (This is a test reminder.)' };
  const { data: subs } = await sb.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('member_id', member.id);
  const { data: devices } = await sb.from('device_tokens').select('id, token').eq('member_id', member.id);
  if (!(subs && subs.length) && !(devices && devices.length)) return { member: member.id, sent: 0, reason: 'notifications are not turned on for any device' };
  const payload = JSON.stringify({ ...msg, url: './#todo', tag: 'tasks' });
  let sent = await sendFcm(devices, { ...msg, url: './#todo', tag: 'tasks', channel: 'tasks', ttlSeconds: 60 * 60 * 6 });
  for (const s of subs || []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, urgency: 'normal' });
      sent++;
    } catch (err) {
      if (err && (err.statusCode === 404 || err.statusCode === 410)) await sb.from('push_subscriptions').delete().eq('id', s.id);
      else console.error('push failed', err && err.statusCode, err && err.body);
    }
  }
  return { member: member.id, sent, tasks: tasks.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body = {};
  try { body = await req.json(); } catch {}

  // Hourly run from the database
  if (env('WEBHOOK_SECRET') && req.headers.get('x-webhook-secret') === env('WEBHOOK_SECRET')) {
    const { data: members, error } = await sb.from('members')
      .select('id, household_id, task_reminders, reminder_hour, timezone, last_task_reminder')
      .eq('task_reminders', true);
    if (error) return json({ error: error.message }, 500);
    const results = [];
    for (const m of members) {
      const now = localNow(m.timezone);
      if (now.hour !== m.reminder_hour || m.last_task_reminder === now.date) continue;
      await sb.from('members').update({ last_task_reminder: now.date }).eq('id', m.id);
      results.push(await remind(m, now.date));
    }
    return json({ results });
  }

  // From the app: send a test reminder now
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u || !u.user) return json({ error: 'Not signed in' }, 401);
  const { data: me } = await sb.from('members').select('id, household_id, timezone').eq('user_id', u.user.id).maybeSingle();
  if (!me) return json({ error: 'Not a household member' }, 403);
  if (body.action !== 'test') return json({ error: 'Unknown action' }, 400);
  return json({ result: await remind(me, localNow(me.timezone).date, true) });
});
