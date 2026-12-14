// Supabase Edge Function: daily "tasks due" reminders.
// Called every hour by the database (x-webhook-secret). For each person whose chosen
// reminder hour it is (in their own time zone), sends one notification listing the
// to-dos due today or overdue that are assigned to them or to "either".
// The app can also call it with { action: "test" } to send a reminder right away.
//
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, WEBHOOK_SECRET,
// FCM_SERVICE_ACCOUNT (for the Android app; optional, used by ../_shared/fcm.ts)
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are built in). Deploy with "Verify JWT" OFF.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { sendFcm } from '../_shared/fcm.ts';

const env = (k) => Deno.env.get(k) ?? '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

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
    : dueToday ? `${dueToday} to-do${s(dueToday)} due today`
    : `${overdue} overdue to-do${s(overdue)}`;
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
  let sent = await sendFcm(sb, devices, { ...msg, url: './#todo', tag: 'tasks', channel: 'tasks', ttlSeconds: 60 * 60 * 6 });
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
