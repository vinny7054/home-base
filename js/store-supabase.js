'use strict';

// ---------- data layer: Supabase (live, shared between both phones) ----------
async function makeSupabaseStore() {
  // Pinned to an exact version so a new release can't change the app overnight.
  // To upgrade: change the number, test, then push.
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.120.0');
  const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, NATIVE ? { auth: { flowType: 'pkce' } } : undefined);
  const listeners = new Set();
  const emit = (table) => listeners.forEach((f) => f(table));
  const must = ({ data, error }) => { if (error) throw error; return data; };
  let me = null;
  let channel = null;
  return {
    demo: false,
    async init() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return null;
      const members = must(await sb.from('members').select('id, name, color, user_id, household_id').order('created_at'));
      me = members.find((m) => m.user_id === session.user.id);
      if (!me) {
        await sb.auth.signOut();
        throw new Error('That Google account isn’t on the household list.');
      }
      if (!channel) {
        channel = sb.channel('household');
        for (const table of REALTIME_TABLES) {
          channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => emit(table));
        }
        channel
          .subscribe();
      }
      return { me, members };
    },
    async signIn() {
      if (!NATIVE) {
        await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
        return;
      }
      const data = must(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: APP_SCHEME + '://auth', skipBrowserRedirect: true } }));
      await window.Capacitor.Plugins.Browser.open({ url: data.url });
    },
    async signOut() { await sb.auth.signOut(); },
    async members() { return must(await sb.from('members').select('id, name, color, user_id, household_id').order('created_at')); },
    async updateMe(patch) { must(await sb.from('members').update(patch).eq('id', me.id)); },
    async lists() { return must(await sb.from('lists').select('*').order('sort')); },
    async createList(name) { return must(await sb.from('lists').insert({ name, sort: Date.now() }).select().single()); },
    async deleteList(id) { must(await sb.from('lists').delete().eq('id', id)); },
    async tasks() { return must(await sb.from('tasks').select('*').order('created_at')); },
    async createTask(t) { must(await sb.from('tasks').insert({ ...t, created_by: me.id })); },
    async updateTask(id, patch) { must(await sb.from('tasks').update(patch).eq('id', id)); },
    async deleteTask(id) { must(await sb.from('tasks').delete().eq('id', id)); },
    async threads() {
      let rows = must(await sb.from('threads').select('*').is('trip_id', null).order('created_at'));
      if (!rows.length) rows = [must(await sb.from('threads').insert({ title: 'Us' }).select().single())];
      return rows;
    },
    async messages(threadId) {
      const rows = must(await sb.from('messages').select('*').eq('thread_id', threadId).order('created_at', { ascending: false }).limit(200));
      return rows.reverse();
    },
    async sendMessage(m) { must(await sb.from('messages').insert(m)); },
    async markRead(threadId) {
      must(await sb.from('messages').update({ read_at: new Date().toISOString() })
        .eq('thread_id', threadId).is('read_at', null).neq('sender_id', me.id));
    },
    async uploadPhoto(blob) {
      const path = `${me.household_id}/${uid()}.jpg`;
      const { error } = await sb.storage.from('chat').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw new Error('Photo upload failed: ' + error.message);
      return path;
    },
    async events(from, to) {
      const cols = 'id, owner_id, source, feed_id, google_calendar_id, title, starts_at, ends_at, all_day, location, notes';
      const out = [];
      for (let i = 0; i < 20000; i += 1000) {
        const rows = must(await sb.from('events').select(cols).lte('starts_at', to).gte('ends_at', from).order('starts_at').order('id').range(i, i + 999));
        out.push(...rows);
        if (rows.length < 1000) break;
      }
      return out;
    },
    async createEvent(e) { must(await sb.from('events').insert({ ...e, source: 'app' })); },
    async updateEvent(id, patch) { must(await sb.from('events').update(patch).eq('id', id)); },
    async deleteEvent(id) { must(await sb.from('events').delete().eq('id', id)); },
    async feeds() {
      return must(await sb.from('calendar_feeds').select('id, member_id, name, last_synced_at, last_error, event_count, created_at').order('created_at'));
    },
    async addFeed(name, url) {
      return must(await sb.from('calendar_feeds').insert({ name, ics_url: url }).select('id, member_id, name').single());
    },
    async removeFeed(id) { must(await sb.from('calendar_feeds').delete().eq('id', id)); },
    async searchEvents(q) {
      const pat = '%' + q.replace(/[%_,()]/g, ' ').trim() + '%';
      return must(await sb.from('events').select('id, owner_id, source, feed_id, title, starts_at, ends_at, all_day, location, notes')
        .or(`title.ilike.${pat},location.ilike.${pat}`).order('starts_at').limit(300));
    },
    async trips() { return must(await sb.from('trips').select('*').order('starts_on', { nullsFirst: false })); },
    async createTrip(t) { return must(await sb.from('trips').insert(t).select().single()); },
    async updateTrip(id, patch) { must(await sb.from('trips').update(patch).eq('id', id)); },
    async deleteTrip(id) { must(await sb.from('trips').delete().eq('id', id)); },
    async tripItems() { return must(await sb.from('trip_items').select('*').order('created_at')); },
    async createTripItem(i) { must(await sb.from('trip_items').insert(i)); },
    async updateTripItem(id, patch) { must(await sb.from('trip_items').update(patch).eq('id', id)); },
    async deleteTripItem(id) { must(await sb.from('trip_items').delete().eq('id', id)); },
    async packing() { return must(await sb.from('packing_items').select('*').order('created_at')); },
    async createPacking(p) { must(await sb.from('packing_items').insert(p)); },
    async updatePacking(id, patch) { must(await sb.from('packing_items').update(patch).eq('id', id)); },
    async deletePacking(id) { must(await sb.from('packing_items').delete().eq('id', id)); },
    async uploadTripFile(tripId, file) {
      const safe = file.name.replace(/[^\w.-]+/g, '_').slice(-60);
      const path = `${me.household_id}/trips/${tripId}/${uid()}-${safe}`;
      const { error } = await sb.storage.from('chat').upload(path, file, { contentType: file.type || 'application/octet-stream' });
      if (error) throw new Error('Upload failed: ' + error.message);
      return path;
    },
    async fileUrl(path) {
      const { data, error } = await sb.storage.from('chat').createSignedUrl(path, 3600);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    async weekNote(week) {
      const row = must(await sb.from('week_notes').select('body').eq('week_start', week).maybeSingle());
      return { week, body: row ? row.body : '' };
    },
    async retirePlan() {
      const row = must(await sb.from('retirement_plans').select('inputs').eq('member_id', me.id).maybeSingle());
      return row ? row.inputs : null;
    },
    async saveRetirePlan(inputs, projection) {
      must(await sb.from('retirement_plans').upsert({ member_id: me.id, inputs, projection, updated_at: new Date().toISOString() }, { onConflict: 'member_id' }));
    },
    async retireHousehold() {
      const row = must(await sb.from('retirement_household').select('settings').maybeSingle());
      return row ? row.settings : null;
    },
    async saveRetireHousehold(settings) {
      must(await sb.from('retirement_household').upsert({ settings, updated_at: new Date().toISOString() }, { onConflict: 'household_id' }));
    },
    async retireCombined() { return must(await sb.rpc('retirement_combined')); },
    async saveWeekNote(week, body) {
      must(await sb.from('week_notes').upsert({ week_start: week, body, updated_at: new Date().toISOString() }, { onConflict: 'household_id,week_start' }));
    },
    async googleCalendars() {
      const base = 'id, member_id, name, as_ours, last_synced_at, last_error, event_count';
      const r = await sb.from('google_calendars').select(base + ', can_write').not('account_id', 'is', null).order('name');
      if (!r.error) return r.data;
      return must(await sb.from('google_calendars').select(base).not('account_id', 'is', null).order('name'));
    },
    async reminderSettings() {
      return must(await sb.from('members').select('task_reminders, reminder_hour, timezone').eq('id', me.id).single());
    },
    async saveReminderSettings(patch) { must(await sb.from('members').update(patch).eq('id', me.id)); },
    async testTaskReminder() {
      const { data, error } = await sb.functions.invoke('task-reminders', { body: { action: 'test' } });
      if (error) {
        let msg = error.message || 'Test failed';
        try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
        throw new Error(msg);
      }
      return data;
    },
    async googleAction(action, body = {}) {
      const { data, error } = await sb.functions.invoke('google-calendar', { body: { action, ...body } });
      if (error) {
        let msg = error.message || 'Google Calendar request failed';
        try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch {}
        throw new Error(msg);
      }
      if (data && data.error) throw new Error(data.error);
      return data;
    },
    async syncCalendars(feedId) {
      const { data, error } = await sb.functions.invoke('sync-calendars', { body: feedId ? { feed_id: feedId } : {} });
      if (error) throw new Error(error.message || 'sync failed');
      return data;
    },
    async savePushSubscription(sub) {
      must(await sb.from('push_subscriptions').upsert(
        { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        { onConflict: 'endpoint' }));
    },
    async deletePushSubscription(endpoint) {
      must(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint));
    },
    async registerDeviceToken(token) {
      must(await sb.rpc('register_device_token', { p_token: token, p_platform: 'android' }));
    },
    async unregisterDeviceToken(token) {
      must(await sb.rpc('unregister_device_token', { p_token: token }));
    },
    async photoUrls(paths) {
      const { data, error } = await sb.storage.from('chat').createSignedUrls(paths, 60 * 60 * 24);
      if (error || !data) return {};
      return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
    },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
  };
}
