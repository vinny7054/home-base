// Shared by notify-message and task-reminders: sends notifications to the
// Android app through Firebase Cloud Messaging (HTTP v1).
// Needs the FCM_SERVICE_ACCOUNT secret: the whole service-account JSON from
// Firebase → Project settings → Service accounts → Generate new private key.

import { SignJWT, importPKCS8 } from 'npm:jose@5.9.6';

// Reads the FCM_SERVICE_ACCOUNT secret even when it was pasted in an unusual form:
// wrapped in extra quotes (JSON inside a JSON string), with stray spaces, or with the
// key's line breaks written out as \\n. Returns { sa } or { problem } (never the key itself).
export function readServiceAccount(raw) {
  let v = String(raw ?? '').trim();
  if (!v) return { problem: 'FCM_SERVICE_ACCOUNT is empty' };
  for (let i = 0; i < 3 && typeof v === 'string'; i++) {
    const t = v.trim();
    if (!/^["{]/.test(t)) break;
    try { v = JSON.parse(t); } catch { return { problem: 'FCM_SERVICE_ACCOUNT is not valid JSON' }; }
  }
  if (!v || typeof v !== 'object') return { problem: 'FCM_SERVICE_ACCOUNT is not the Firebase service-account JSON file' };
  const missing = ['private_key', 'client_email', 'project_id'].filter((k) => !v[k]);
  if (missing.length) return { problem: `FCM_SERVICE_ACCOUNT is missing ${missing.join(', ')} (is it the whole service-account file?)` };
  let key = String(v.private_key).trim().replace(/^"+|"+$/g, '').replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\r/g, '');
  if (!key.startsWith('-----BEGIN PRIVATE KEY-----')) {
    const head = key.startsWith('-----BEGIN RSA PRIVATE KEY-----') ? 'an RSA (PKCS#1) key, not PKCS#8' : `text starting with ${key.length ? 'something other than -----BEGIN PRIVATE KEY-----' : 'nothing'}`;
    return { problem: `FCM_SERVICE_ACCOUNT private_key is ${head}` };
  }
  return { sa: { ...v, private_key: key + (key.endsWith('\n') ? '' : '\n') } };
}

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
// sb: a service-role Supabase client (used to forget phones that uninstalled the app).
export async function sendFcm(sb, devices, msg) {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT') ?? '';
  if (!raw || !devices || !devices.length) return 0;
  const { sa, problem } = readServiceAccount(raw);
  if (problem) { console.error(problem); return 0; }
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
