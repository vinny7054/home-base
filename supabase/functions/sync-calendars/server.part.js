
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
