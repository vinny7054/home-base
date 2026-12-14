// Supabase Edge Function: sends a push notification to the other person
// whenever a new chat message is saved. Called by a database trigger.
//
// Secrets it needs (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, WEBHOOK_SECRET
//   FCM_SERVICE_ACCOUNT (for the Android app; optional)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// Deploy with "Verify JWT" turned OFF (the trigger uses WEBHOOK_SECRET instead).

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { SignJWT, importPKCS8 } from 'npm:jose@5.9.6';

const env = (k) => Deno.env.get(k) ?? '';

const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

webpush.setVapidDetails(
  env('VAPID_SUBJECT') || 'mailto:admin@example.com',
  env('VAPID_PUBLIC_KEY'),
  env('VAPID_PRIVATE_KEY'),
);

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

function previewText(m) {
  if (m.body) return m.body.length > 140 ? m.body.slice(0, 137) + '…' : m.body;
  if (m.attachment_url) return 'Sent a photo';
  if (m.ref_type === 'task') return 'Shared a task';
  return 'New message';
}

Deno.serve(async (req) => {
  if (!env('WEBHOOK_SECRET') || req.headers.get('x-webhook-secret') !== env('WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }

  let m;
  try {
    m = (await req.json()).record;
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (!m || !m.sender_id || !m.household_id) return new Response('ignored');

  const { data: members, error: memErr } = await sb
    .from('members').select('id, name').eq('household_id', m.household_id);
  if (memErr) return new Response('members: ' + memErr.message, { status: 500 });

  const sender = members.find((x) => x.id === m.sender_id);
  const recipients = members.filter((x) => x.id !== m.sender_id);
  let sent = 0;

  for (const r of recipients) {
    const { data: subs } = await sb
      .from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('member_id', r.id);
    const { data: devices } = await sb.from('device_tokens').select('id, token').eq('member_id', r.id);
    if (!(subs && subs.length) && !(devices && devices.length)) continue;

    const { count } = await sb
      .from('messages').select('id', { count: 'exact', head: true })
      .eq('household_id', m.household_id).neq('sender_id', r.id).is('read_at', null);

    const payload = JSON.stringify({
      title: sender ? sender.name : 'Home Base',
      body: previewText(m),
      url: './#messages',
      unread: count ?? 1,
    });

    sent += await sendFcm(devices, {
      title: sender ? sender.name : 'Home Base', body: previewText(m), url: './#messages',
      tag: 'chat', channel: 'messages', ttlSeconds: 60 * 60 * 24, count: count ?? 1,
    });

    for (const s of subs || []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60 * 24, urgency: 'high' },
        );
        sent++;
      } catch (err) {
        // 404/410 = that phone unsubscribed or the app was removed: forget it.
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await sb.from('push_subscriptions').delete().eq('id', s.id);
        } else {
          console.error('push failed', err && err.statusCode, err && err.body);
        }
      }
    }
  }

  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
});
