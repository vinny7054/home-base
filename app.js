// Home Base — phase 1: sign-in, app shell, shared to-do lists.
// No build step: plain JavaScript modules, served as static files.
import { CONFIG } from './config.js';

const APP = CONFIG.appName || 'Home Base';
const DEMO = !CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey;
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const APP_SCHEME = 'com.vinny7054.homebase';

// ---------- small helpers ----------
const uid = () =>
  globalThis.crypto && crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(16) + Math.random().toString(16).slice(2);

function isoDate(d) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}
const todayISO = () => isoDate(new Date());
const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
};
function fmtDue(iso) {
  const t = todayISO();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso === addDays(t, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const opts = { weekday: 'short', month: 'short', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#6d28d9');

// Build DOM elements. User text always goes in as text nodes (never HTML).
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // only used for the fixed icon SVGs below
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

const ICONS = {
  logo: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/><path d="M12 17.5s-3.5-2.1-3.5-4.3a1.8 1.8 0 0 1 3.5-.6 1.8 1.8 0 0 1 3.5.6c0 2.2-3.5 4.3-3.5 4.3z"/>',
  home: '<path d="M3 11 12 3.5 21 11"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  todo: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.5 1.5L8 4.5M3.5 12l1.5 1.5L8 10.5M3.5 18l1.5 1.5 3-3"/>',
  retire: '<path d="M3 20h18"/><path d="m4 16 5-5 4 3 7-7"/><path d="M15 7h5v5"/>',
  trips: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  messages: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>',
  settings: '<path d="M10.30 4.90 L10.35 2.54 L13.65 2.54 L13.70 4.90 L15.81 5.78 L17.52 4.15 L19.85 6.48 L18.22 8.19 L19.10 10.30 L21.46 10.35 L21.46 13.65 L19.10 13.70 L18.22 15.81 L19.85 17.52 L17.52 19.85 L15.81 18.22 L13.70 19.10 L13.65 21.46 L10.35 21.46 L10.30 19.10 L8.19 18.22 L6.48 19.85 L4.15 17.52 L5.78 15.81 L4.90 13.70 L2.54 13.65 L2.54 10.35 L4.90 10.30 L5.78 8.19 L4.15 6.48 L6.48 4.15 L8.19 5.78Z"/><circle cx="12" cy="12" r="3.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 8.5"/>',
  send: '<path d="M4.5 12 20 4.5 14 20l-3-6.5z"/><path d="m11 13.5 9-9"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5a3.5 3.5 0 0 1-3.5 3.5H3.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  info: '<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v6M12 7.5v.5\"/>',
  note: '<path d="M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h4"/>',
};
const icon = (name, cls = 'icon') =>
  h('span', {
    class: cls,
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`,
  });

// ---------- data layer: demo (this browser only) ----------
function makeDemoStore() {
  const KEY = 'homebase-demo-v1';
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f());
  function seed() {
    const t = todayISO();
    const now = Date.now();
    const task = (list_id, title, extra = {}) => ({
      id: uid(), list_id, title, notes: '', due: null, assignee: null, done: false, done_at: null, created_at: now, ...extra,
    });
    return {
      meId: null,
      members: [
        { id: 'm1', name: 'Him', color: '#2563eb' },
        { id: 'm2', name: 'Her', color: '#16a34a' },
      ],
      lists: [
        { id: 'l1', name: 'Groceries', sort: 1 },
        { id: 'l2', name: 'House', sort: 2 },
        { id: 'l3', name: 'Errands', sort: 3 },
      ],
      tasks: [
        task('l1', 'Coffee beans'),
        task('l1', 'Eggs'),
        task('l1', 'Lemons', { done: true, done_at: new Date().toISOString() }),
        task('l2', 'Replace furnace filter', { due: t, assignee: 'm1' }),
        task('l2', 'Take out recycling', { due: addDays(t, 2), repeat_rule: 'FREQ=WEEKLY' }),
        task('l2', 'Book chimney sweep', { due: addDays(t, 5), notes: 'Ask about the cap too.' }),
        task('l3', 'Pick up dry cleaning', { due: t, assignee: 'm2' }),
        task('l3', 'Return library books', { due: addDays(t, -1) }),
      ],
    };
  }
  const withChat = (d) => {
    if (!d.threads) d.threads = [{ id: 't1', title: 'Us', trip_id: null }];
    if (!d.messages) {
      const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
      const filter = d.tasks.find((t) => /furnace/i.test(t.title));
      d.messages = [
        { id: uid(), thread_id: 't1', sender_id: 'm2', body: 'Can you grab coffee on the way home?', created_at: ago(95), read_at: ago(90) },
        { id: uid(), thread_id: 't1', sender_id: 'm1', body: 'Sure. Anything else?', created_at: ago(88), read_at: ago(80) },
        filter ? { id: uid(), thread_id: 't1', sender_id: 'm2', body: '', ref_type: 'task', ref_id: filter.id, created_at: ago(30), read_at: null } : null,
        { id: uid(), thread_id: 't1', sender_id: 'm2', body: 'And this one, if you get a minute this weekend', created_at: ago(29), read_at: null },
      ].filter(Boolean);
    }
    return d;
  };
  const withCal = (d) => {
    if (!d.events) {
      const at = (dayOffset, h, m = 0) => { const x = new Date(); x.setHours(h, m, 0, 0); x.setDate(x.getDate() + dayOffset); return x.toISOString(); };
      const allDay = (from, days) => [`${addDays(todayISO(), from)}T00:00:00.000Z`, `${addDays(todayISO(), from + days)}T00:00:00.000Z`];
      const ev = (owner_id, title, s, e, extra = {}) => ({ id: uid(), owner_id, source: 'app', title, starts_at: s, ends_at: e, all_day: false, location: null, notes: '', ...extra });
      const trip = allDay(10, 3);
      d.events = [
        ev(null, 'Date night', at(2, 19), at(2, 21), { location: 'Luigi’s' }),
        ev(null, 'Dinner with the Parkers', at(6, 18, 30), at(6, 21)),
        ev(null, 'Visit Mom', trip[0], trip[1], { all_day: true }),
        ev('m1', 'Dentist', at(0, 15), at(0, 16), { source: 'google' }),
        ev('m1', 'Team meeting', at(1, 9), at(1, 10), { source: 'google' }),
        ev('m1', 'Oil change', at(4, 8), at(4, 9, 30), { source: 'google' }),
        ev('m2', 'Yoga', at(0, 18), at(0, 19), { source: 'google' }),
        ev('m2', 'Yoga', at(7, 18), at(7, 19), { source: 'google' }),
        ev('m2', 'Book club', at(3, 19), at(3, 20, 30), { source: 'google', location: 'Library' }),
      ];
    }
    return d;
  };
  const withTrips = (d) => {
    if (!d.trips) {
      const s = addDays(todayISO(), 20), e = addDays(todayISO(), 22);
      const beach = { id: uid(), name: 'Beach weekend', destination: 'Outer Banks, NC', starts_on: s, ends_on: e, status: 'booked', budget: 900, notes: 'Bring the bikes if there’s room.', created_at: new Date().toISOString() };
      const ice = { id: uid(), name: 'Iceland someday', destination: 'Reykjavík, Iceland', starts_on: null, ends_on: null, status: 'idea', budget: null, notes: '', created_at: new Date().toISOString() };
      d.trips = [beach, ice];
      const item = (x) => ({ id: uid(), trip_id: beach.id, day: null, at_time: null, cost: null, details: {}, created_at: new Date().toISOString(), ...x });
      d.tripItems = [
        item({ kind: 'booking', title: 'Sea Breeze Inn', day: s, at_time: '15:00:00', cost: 420, details: { type: 'hotel', confirmation: 'SB-48213', notes: 'Ocean-view room, 2 nights' } }),
        item({ kind: 'stop', title: 'Drive down, lunch on the way', day: s, at_time: '09:00:00', details: { address: '', notes: '' } }),
        item({ kind: 'stop', title: 'Sunset at the lighthouse', day: s, at_time: '19:00:00', details: { address: 'Bodie Island Lighthouse, NC', notes: '' } }),
        item({ kind: 'stop', title: 'Breakfast at the pier', day: addDays(s, 1), at_time: '08:30:00', details: { address: 'Avon Fishing Pier, NC', notes: '' } }),
        item({ kind: 'expense', title: 'Gas', day: s, cost: 64.5, details: { category: 'Travel', paid_by: 'm1' } }),
        item({ kind: 'idea', title: 'Kayak tour in the sound', details: { url: 'https://www.example.com/kayak-tours', notes: 'Morning is calmer' } }),
      ];
      const pk = (member_id, text, packed = false) => ({ id: uid(), trip_id: beach.id, member_id, text, packed, created_at: new Date().toISOString() });
      d.packing = [pk(null, 'Beach towels', true), pk(null, 'Sunscreen'), pk(null, 'Cooler'), pk('m1', 'Swim trunks', true), pk('m1', 'Phone charger'), pk('m2', 'Sun hat')];
    }
    return d;
  };
  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return withTrips(withCal(withChat(JSON.parse(raw))));
    } catch {}
    return withTrips(withCal(withChat(seed())));
  };
  let db = load();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {}
    emit();
  };
  try {
    addEventListener('storage', (e) => {
      if (e.key === KEY) { db = load(); emit(); } // keeps two tabs in sync, like realtime
    });
  } catch {}
  const me = () => db.members.find((m) => m.id === db.meId);
  return {
    demo: true,
    async init() { return db.meId ? { me: me(), members: db.members } : null; },
    async signIn(memberId) { db.meId = memberId; save(); },
    async signOut() { db.meId = null; save(); },
    async members() { return db.members.map((m) => ({ ...m })); },
    async updateMe(patch) { Object.assign(me(), patch); save(); },
    async lists() { return [...db.lists].sort((a, b) => a.sort - b.sort).map((l) => ({ ...l })); },
    async createList(name) { const l = { id: uid(), name, sort: Date.now() }; db.lists.push(l); save(); return l; },
    async deleteList(id) {
      db.lists = db.lists.filter((l) => l.id !== id);
      db.tasks = db.tasks.filter((t) => t.list_id !== id);
      save();
    },
    async tasks() { return db.tasks.map((t) => ({ ...t })); },
    async createTask(t) {
      db.tasks.push({ id: uid(), notes: '', due: null, assignee: null, done: false, done_at: null, created_at: Date.now(), ...t });
      save();
    },
    async updateTask(id, patch) { const t = db.tasks.find((x) => x.id === id); if (t) Object.assign(t, patch); save(); },
    async deleteTask(id) { db.tasks = db.tasks.filter((t) => t.id !== id); save(); },
    async threads() { return db.threads.map((t) => ({ ...t })); },
    async messages(threadId) { return db.messages.filter((m) => m.thread_id === threadId).map((m) => ({ ...m })); },
    async sendMessage(m) {
      db.messages.push({ id: uid(), sender_id: db.meId, body: '', attachment_url: null, ref_type: null, ref_id: null, read_at: null, created_at: new Date().toISOString(), ...m });
      if (db.messages.length > 300) db.messages = db.messages.slice(-300); // keep demo storage small
      save();
    },
    async markRead(threadId) {
      let changed = false;
      for (const m of db.messages) {
        if (m.thread_id === threadId && m.sender_id !== db.meId && !m.read_at) { m.read_at = new Date().toISOString(); changed = true; }
      }
      if (changed) save();
    },
    async uploadPhoto(blob) { return await blobToDataURL(blob); },
    async events(from, to) {
      return db.events.filter((e) => e.starts_at <= to && e.ends_at >= from).map((e) => ({ ...e }));
    },
    async createEvent(e) { db.events.push({ id: uid(), source: 'app', ...e }); save(); },
    async updateEvent(id, patch) { const e = db.events.find((x) => x.id === id); if (e) Object.assign(e, patch); save(); },
    async deleteEvent(id) { db.events = db.events.filter((x) => x.id !== id); save(); },
    async feeds() { return []; },
    async addFeed() { throw new Error('Google calendars can only be linked in the live app.'); },
    async removeFeed() {},
    async syncCalendars() { return { results: [] }; },
    async googleCalendars() { return []; },
    async weekNote(week) { return { week, body: (db.weekNotes || {})[week] || '' }; },
    async searchEvents(q) {
      const n = q.toLowerCase();
      return db.events.filter((e) => e.title.toLowerCase().includes(n) || (e.location || '').toLowerCase().includes(n)).map((e) => ({ ...e }));
    },
    async trips() { return (db.trips || []).map((x) => ({ ...x })); },
    async createTrip(t) { const row = { id: uid(), created_at: new Date().toISOString(), ...t }; db.trips = [...(db.trips || []), row]; save(); return { ...row }; },
    async updateTrip(id, patch) { const t = (db.trips || []).find((x) => x.id === id); if (t) Object.assign(t, patch); save(); },
    async deleteTrip(id) {
      db.trips = (db.trips || []).filter((x) => x.id !== id);
      db.tripItems = (db.tripItems || []).filter((x) => x.trip_id !== id);
      db.packing = (db.packing || []).filter((x) => x.trip_id !== id);
      save();
    },
    async tripItems() { return (db.tripItems || []).map((x) => ({ ...x, details: { ...(x.details || {}) } })); },
    async createTripItem(i) { db.tripItems = [...(db.tripItems || []), { id: uid(), created_at: new Date().toISOString(), cost: null, ...i }]; save(); },
    async updateTripItem(id, patch) { const i = (db.tripItems || []).find((x) => x.id === id); if (i) Object.assign(i, patch); save(); },
    async deleteTripItem(id) { db.tripItems = (db.tripItems || []).filter((x) => x.id !== id); save(); },
    async packing() { return (db.packing || []).map((x) => ({ ...x })); },
    async createPacking(p) { db.packing = [...(db.packing || []), { id: uid(), created_at: new Date().toISOString(), ...p }]; save(); },
    async updatePacking(id, patch) { const x = (db.packing || []).find((y) => y.id === id); if (x) Object.assign(x, patch); save(); },
    async deletePacking(id) { db.packing = (db.packing || []).filter((x) => x.id !== id); save(); },
    async uploadTripFile(tripId, file) {
      if (file.size > 2 * 1024 * 1024) throw new Error('In demo mode, files must be under 2 MB.');
      return await blobToDataURL(file);
    },
    async fileUrl(path) { return path; },
    async saveWeekNote(week, body) { db.weekNotes = { ...(db.weekNotes || {}), [week]: body }; save(); },
    async googleAction() { throw new Error('Google Calendar can only be connected in the live app.'); },
    async reminderSettings() { return { task_reminders: true, reminder_hour: 8, ...(db.reminders || {}) }; },
    async saveReminderSettings(patch) { db.reminders = { ...(db.reminders || {}), ...patch }; save(); },
    async testTaskReminder() { throw new Error('Reminders are sent in the live app, not in demo mode.'); },
    async photoUrls(paths) { return Object.fromEntries(paths.map((x) => [x, x])); },
    async retirePlan() { return ((db.retire || {})[db.meId] || {}).inputs || null; },
    async saveRetirePlan(inputs, projection) { db.retire = { ...(db.retire || {}), [db.meId]: { inputs, projection } }; save(); },
    async retireHousehold() { return db.retireHH || null; },
    async saveRetireHousehold(settings) { db.retireHH = settings; save(); },
    async retireCombined() { return rtCombine(Object.values(db.retire || {}).map((r) => r.projection)); },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    async reset() { db = withTrips(withCal(withChat(seed()))); save(); },
  };
}

// ---------- data layer: Supabase (live, shared between both phones) ----------
async function makeSupabaseStore() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, NATIVE ? { auth: { flowType: 'pkce' } } : undefined);
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => f());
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
        channel = sb
          .channel('household')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'lists' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'week_notes' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_items' }, emit)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items' }, emit)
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

// ---------- app state ----------
const state = {
  loading: true,
  route: 'home',
  me: null,
  members: [],
  demoMembers: [],
  lists: [],
  tasks: [],
  activeList: null,
  filter: 'all',
  showDone: false,
  editing: null,
  addingList: false,
  confirmDeleteList: null,
  error: '',
  toast: '',
  threadId: null,
  messages: [],
  photoUrls: {},
  sending: false,
  stickBottom: false,
  pushOn: false,
  events: [],
  feeds: [],
  layers: { mine: true, theirs: true, ours: true, tasks: true },
  calView: 'agenda',
  calMonth: todayISO().slice(0, 7),
  calSelected: todayISO(),
  calWeek: null,
  weekNote: null,
  weekNotesMissing: false,
  trips: [],
  tripItems: [],
  packing: [],
  openTrip: null,
  tripTab: 'plan',
  editingTrip: null,
  confirmDeleteTrip: false,
  editingItem: null,
  agendaFrom: null,
  homeEditing: false,
  draftTask: null,
  coverOpen: false,
  weatherOpen: false,
  weather: null,
  miniWeek: null,
  prevRoute: null,
  signingIn: false,
  jumpOpen: false,
  jumpYear: null,
  searchOpen: false,
  searchQ: '',
  searchResults: null,
  searching: false,
  agendaDays: 60,
  editingEvent: null,
  draftEvent: null,
  viewingEvent: null,
  freeOpen: false,
  freeDays: 14,
  freeHours: 2,
  syncing: false,
  confirmRemoveFeed: null,
  gcal: { loaded: false, loading: false, accounts: [] },
  gcalBusy: null,
  confirmDisconnect: null,
  googleCals: [],
  pushBusy: false,
  reminders: null,
  remindersMissing: false,
};
let store;

const other = () => state.members.find((m) => m.id !== state.me?.id);
const memberName = (m) => (m.id === state.me?.id ? 'Me' : m.name);

async function loadData() {
  const [lists, tasks, members] = await Promise.all([store.lists(), store.tasks(), store.members()]);
  state.lists = lists;
  state.tasks = tasks;
  state.members = members;
  state.me = members.find((m) => m.id === state.me?.id) || state.me;
  const range = calRange();
  const optional = (p, fallback) => p.catch(() => fallback);
  const week = state.calWeek || weekStartOf(todayISO());
  const [events, feeds, googleCals, note] = await Promise.all([
    optional(store.events(range.from, range.to), state.events),
    optional(store.feeds(), []),
    optional(store.googleCalendars(), []),
    store.weekNote(week).then((n) => { state.weekNotesMissing = false; return n; }, () => { state.weekNotesMissing = true; return null; }),
  ]);
  if (note) state.weekNote = note;
  const [trips, tripItems, packing] = await Promise.all([optional(store.trips(), state.trips), optional(store.tripItems(), state.tripItems), optional(store.packing(), state.packing)]);
  state.trips = trips;
  state.tripItems = tripItems.map((i) => ({ ...i, details: i.details || {} }));
  state.packing = packing;
  state.events = events;
  state.feeds = feeds;
  state.googleCals = googleCals;
  const threads = await store.threads();
  state.threadId = threads[0]?.id || null;
  state.messages = state.threadId ? await store.messages(state.threadId) : [];
  const need = [...new Set(state.messages.map((m) => m.attachment_url).filter((x) => x && !state.photoUrls[x]))];
  if (need.length) Object.assign(state.photoUrls, await store.photoUrls(need));
  maybeMarkRead();
  updateAppBadge();
}

let refreshTimer;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    if (!state.me) return;
    try { await loadData(); } catch (e) { showToast(e.message); }
    render();
  }, 60);
}

async function save(fn) {
  try { await fn(); } catch (e) { showToast(e.message || 'Something went wrong'); }
  scheduleRefresh();
}

function showToast(msg, action = null) {
  state.toast = msg;
  state.toastAction = action;
  render();
  setTimeout(() => { if (state.toast === msg) { state.toast = ''; state.toastAction = null; render(); } }, action ? 6000 : 3500);
}

// ---------- rendering ----------
function render() {
  const root = document.getElementById('app');
  const keep = snapshotInputs(root);
  const oldChat = root.querySelector('.chat-scroll');
  const nearBottom = !oldChat || oldChat.scrollHeight - oldChat.scrollTop - oldChat.clientHeight < 80;
  const oldTop = oldChat ? oldChat.scrollTop : 0;
  root.replaceChildren(...[state.loading ? h('div', { class: 'splash' }, APP) : state.me ? Shell() : SignIn()].flat(Infinity).filter((x) => x != null && x !== false));
  restoreInputs(root, keep);
  const chat = root.querySelector('.chat-scroll');
  if (chat) chat.scrollTop = nearBottom || state.stickBottom ? chat.scrollHeight : oldTop;
  state.stickBottom = false;
}

// Keep typed text and focus when the screen redraws (e.g. a live update arrives mid-typing).
function snapshotInputs(root) {
  const vals = {};
  const a = document.activeElement;
  root.querySelectorAll('[data-keep]').forEach((el) => {
    // "live" fields (shared notes) are only protected while you're typing in them
    if (el.dataset.keepLive && el !== a) return;
    vals[el.dataset.keep] = el.value;
  });
  const focus = a && a.dataset ? a.dataset.keep : null;
  let start = null, end = null;
  try { start = a.selectionStart; end = a.selectionEnd; } catch {}
  return { vals, focus, start, end };
}
function restoreInputs(root, { vals, focus, start, end }) {
  root.querySelectorAll('[data-keep]').forEach((el) => { if (el.dataset.keep in vals) el.value = vals[el.dataset.keep]; });
  if (focus) {
    const el = root.querySelector(`[data-keep="${focus}"]`);
    if (el) { el.focus(); try { if (start != null) el.setSelectionRange(start, end); } catch {} }
  }
}

const TABS = [
  ['home', 'Home'],
  ['calendar', 'Calendar'],
  ['todo', 'To-do'],
  ['trips', 'Trips'],
  ['messages', 'Messages'],
  ['retire', 'Retire'],
];

function Shell() {
  const views = { home: HomeView, calendar: CalendarView, todo: TodoView, trips: TripsView, messages: MessagesView, retire: RetireView, account: SettingsView, about: AboutView };
  const view = views[state.route] || HomeView;
  return [
    h('div', { class: 'shell route-' + state.route },
      h('nav', { class: 'nav', 'aria-label': 'Main' },
        h('div', { class: 'brand' }, icon('logo', 'icon brand-icon'), h('span', {}, APP)),
        TABS.map(([id, label]) =>
          h('a', { href: '#' + id, class: 'nav-item' + (state.route === id ? ' active' : ''), 'aria-current': state.route === id ? 'page' : null },
            icon(id), h('span', {}, label),
            id === 'messages' && unreadCount() ? h('span', { class: 'badge', 'aria-label': `${unreadCount()} unread` }, String(unreadCount())) : null)),
        h('a', { href: '#account', class: 'nav-item nav-settings' + (state.route === 'account' ? ' active' : '') },
          icon('settings'), h('span', {}, 'Settings')),
        h('a', { href: '#about', class: 'nav-item nav-settings nav-about' + (state.route === 'about' ? ' active' : '') },
          icon('info'), h('span', {}, 'About')),
        h('div', { class: 'nav-me' }, h('i', { class: 'dot', style: `background:${safeColor(state.me.color)}` }), state.me.name),
      ),
      h('main', { class: 'main' }, isHub() ? HubTopbar() : null, h('div', { class: 'page' + (isHub() ? ' hub-page' : '') }, view())),
    ),
    state.editing ? TaskEditor() : null,
    state.editingEvent ? EventEditor() : null,
    state.viewingEvent ? EventDetail() : null,
    state.freeOpen ? FreeTimeSheet() : null,
    state.editingTrip ? TripEditor() : null,
    state.editingItem ? ItemEditor() : null,
    state.jumpOpen ? JumpSheet() : null,
    state.searchOpen ? SearchSheet() : null,
    state.coverOpen ? CoverSheet() : null,
    state.updateBanner ? h('div', { class: 'update-banner', role: 'status' },
      h('span', {}, 'A new version of Home Base is ready.'),
      h('button', { class: 'btn small-btn primary', onclick: () => location.reload() }, 'Reload'),
      h('button', { class: 'icon-btn', 'aria-label': 'Later', onclick: () => { state.updateBanner = false; render(); } }, icon('x'))) : null,
    state.weatherOpen ? WeatherSheet() : null,
    DEMO ? h('div', { class: 'demo-badge' }, 'Demo mode') : null,
    state.toast ? h('div', { class: 'toast' + (state.toastAction ? ' has-action' : ''), role: 'status' },
      h('span', {}, state.toast),
      state.toastAction ? h('button', { class: 'toast-btn', onclick: () => { const a = state.toastAction; state.toast = ''; state.toastAction = null; a.run(); render(); } }, state.toastAction.label) : null) : null,
  ];
}

function Header(title, sub) {
  return h('header', { class: 'top' },
    h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'sub' }, sub) : null),
    h('a', { href: '#account', class: 'icon-btn mobile-only', 'aria-label': 'Settings' }, icon('settings')));
}
const Card = (title, ...body) => h('section', { class: 'card' }, h('h2', {}, title), body);
const Empty = (text) => h('p', { class: 'empty' }, text);
const Soon = (title, lines) =>
  h('section', { class: 'card soon' },
    h('h2', {}, title),
    h('ul', { class: 'soon-list' }, lines.map((l) => h('li', {}, l))));

// ----- sign-in -----
function SignIn() {
  return h('div', { class: 'signin' },
    h('div', { class: 'signin-card' },
      icon('logo', 'icon logo-lg'),
      h('h1', {}, APP),
      h('p', { class: 'muted' }, 'Our calendar, lists, trips and messages in one place.'),
      state.error ? h('p', { class: 'error' }, state.error) : null,
      DEMO
        ? [
            h('p', { class: 'demo-note' }, 'Demo mode: everything stays in this browser. Who are you?'),
            h('div', { class: 'who-pick' },
              state.demoMembers.map((m) =>
                h('button', { class: 'btn big', onclick: () => signIn(m.id) },
                  h('i', { class: 'dot', style: `background:${safeColor(m.color)}` }), m.name))),
          ]
        : h('button', { class: 'btn primary big', onclick: () => signIn() }, 'Sign in with Google'),
    ));
}

async function signIn(memberId) {
  state.error = '';
  state.signingIn = true;
  try {
    await store.signIn(memberId);
    if (store.demo) await startSession();
  } catch (e) { state.error = e.message; render(); }
}
function goHome() {
  history.replaceState(null, '', location.pathname + location.search + '#home');
  state.route = 'home';
  state.openTrip = null;
}
async function signOut() {
  if (NATIVE && state.pushOn) {
    // Stop this phone getting the signed-out person's notifications.
    try { const t = localStorage.getItem(FCM_KEY); if (t) await store.unregisterDeviceToken(t); } catch {}
    state.pushOn = false;
  }
  await store.signOut();
  state.me = null;
  state.retire = null;
  state.editing = null;
  state.homeEditing = false;
  goHome();
  render();
}

// ----- home -----
function HomeView() {
  if (isHub()) return HubHome();
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const layout = homeLayout();
  const editing = state.homeEditing;
  const ids = layout.order.filter((id) => HOME_CARDS[id] && (editing || !layout.hidden.includes(id)));
  return [
    Header(`${greet}, ${state.me.name}`,
      new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
    editing ? h('p', { class: 'muted small edit-hint' }, `Use the arrows to move sections, and Hide for ones you don’t need. Only changes this ${isDesktopLayout() ? 'computer' : 'phone'}.`) : null,
    editing
      ? h('div', { class: 'home-edit-layout' },
          h('div', { class: 'home-edit-controls' },
            h('div', { class: 'grid home-grid editing' },
              ids.map((id, i) => {
                const hidden = layout.hidden.includes(id);
                return h('div', { class: 'home-item' + (hidden ? ' is-hidden' : '') },
                  h('div', { class: 'home-tools' },
                    h('b', {}, HOME_CARDS[id].name),
                    h('button', { class: 'icon-btn', 'aria-label': `Move ${HOME_CARDS[id].name} up`, disabled: i === 0, onclick: () => moveHomeCard(id, -1) }, '↑'),
                    h('button', { class: 'icon-btn', 'aria-label': `Move ${HOME_CARDS[id].name} down`, disabled: i === ids.length - 1, onclick: () => moveHomeCard(id, 1) }, '↓'),
                    h('button', { class: 'btn small-btn', onclick: () => toggleHomeCard(id) }, hidden ? 'Show' : 'Hide')));
              })),
            h('div', { class: 'btn-row home-edit-actions' },
              h('button', { class: 'btn primary', onclick: () => { state.homeEditing = false; render(); } }, 'Done'),
              h('button', { class: 'btn', onclick: () => { saveHomeLayout(null); render(); } }, 'Reset'))),
          HomePreview(layout, greet))
      : h('div', { class: 'grid home-grid' }, ids.map((id) => HOME_CARDS[id].render())),
    editing
      ? null
      : h('button', { class: 'link muted home-edit-link', onclick: () => { state.homeEditing = true; render(); window.scrollTo(0, 0); } }, 'Edit Home'),
  ];
}

function DueCard() {
  const t = todayISO();
  const due = state.tasks.filter((x) => !x.done && x.due && x.due <= t).sort(byDue);
  return Card('Due today and overdue',
    due.length ? h('ul', { class: 'tasks' }, due.map((x) => TaskRow(x, true))) : Empty('Nothing due today.'),
    h('a', { href: '#todo', class: 'link' }, 'All lists →'));
}

function OpenTasksCard() {
  const mine = state.tasks.filter((x) => !x.done && x.assignee === state.me.id);
  const theirs = other() ? state.tasks.filter((x) => !x.done && x.assignee === other().id) : [];
  return Card('Open tasks',
    h('div', { class: 'stats' },
      h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'mine'; } },
        h('b', {}, String(mine.length)), h('span', {}, 'assigned to me')),
      other() ? h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'theirs'; } },
        h('b', {}, String(theirs.length)), h('span', {}, `assigned to ${other().name}`)) : null,
      h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'either'; } },
        h('b', {}, String(state.tasks.filter((x) => !x.done && !x.assignee).length)), h('span', {}, 'for either of us'))));
}

// ----- customisable Home layout (saved on this device) -----
const HOME_CARDS = {
  weather: { name: 'Weather', render: () => WeatherCard() },
  due: { name: 'Due today and overdue', render: () => DueCard() },
  today: { name: 'Today’s calendar', render: () => TodayCard() },
  open: { name: 'Open tasks', render: () => OpenTasksCard() },
  messages: { name: 'Messages', render: () => MessagesCard() },
  trip: { name: 'Next trip', render: () => NextTripCard() },
};
const HOME_DEFAULT = ['weather', 'due', 'open', 'messages', 'today', 'trip'];
const HOME_KEY = 'homebase-home-layout';

function homeLayout() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(HOME_KEY) || 'null'); } catch {}
  const order = (saved && Array.isArray(saved.order) ? saved.order : []).filter((id) => HOME_CARDS[id]);
  HOME_DEFAULT.forEach((id, i) => { if (!order.includes(id)) order.splice(Math.min(i, order.length), 0, id); }); // new sections land in their default spot
  const hidden = (saved && Array.isArray(saved.hidden) ? saved.hidden : []).filter((id) => HOME_CARDS[id]);
  return { order, hidden };
}
function saveHomeLayout(layout) {
  try {
    if (layout) localStorage.setItem(HOME_KEY, JSON.stringify(layout));
    else localStorage.removeItem(HOME_KEY);
  } catch {}
}
function moveHomeCard(id, dir) {
  const l = homeLayout();
  const i = l.order.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return;
  [l.order[i], l.order[j]] = [l.order[j], l.order[i]];
  saveHomeLayout(l);
  render();
}
function toggleHomeCard(id) {
  const l = homeLayout();
  l.hidden = l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id];
  saveHomeLayout(l);
  render();
}

// ----- to-do -----
const byDue = (a, b) => (a.due || '9999') .localeCompare(b.due || '9999') || (a.created_at > b.created_at ? 1 : -1);
const byDoneAt = (a, b) => String(b.done_at || '').localeCompare(String(a.done_at || ''));

function filterTask(t) {
  if (state.filter === 'mine') return t.assignee === state.me.id;
  if (state.filter === 'theirs') return other() && t.assignee === other().id;
  if (state.filter === 'either') return !t.assignee;
  return true;
}

function TaskRow(t, showList = false) {
  const list = state.lists.find((l) => l.id === t.list_id);
  const who = state.members.find((m) => m.id === t.assignee);
  const t0 = todayISO();
  const dueCls = !t.done && t.due && t.due < t0 ? ' late' : t.due === t0 ? ' today' : '';
  return h('li', { class: 'task' + (t.done ? ' done' : '') },
    h('button', { class: 'check', 'aria-label': t.done ? `Mark “${t.title}” not done` : `Mark “${t.title}” done`, onclick: () => toggleTask(t) },
      t.done ? icon('check') : null),
    h('button', { class: 'task-body', onclick: () => { state.editing = t.id; render(); } },
      h('span', { class: 'task-title' }, t.title),
      h('span', { class: 'task-meta' },
        showList && list ? h('span', { class: 'tag' }, list.name) : null,
        t.due ? h('span', { class: 'tag' + dueCls }, fmtDue(t.due)) : null,
        who ? h('span', { class: 'who' }, h('i', { class: 'dot', style: `background:${safeColor(who.color)}` }), memberName(who)) : null,
        t.repeat_rule ? h('span', { class: 'tag repeat-tag' }, icon('repeat', 'icon tiny'), repeatLabel(t.repeat_rule)) : null,
        t.notes ? icon('note', 'icon tiny') : null)));
}

function toggleTask(t) {
  if (!t.done && t.repeat_rule) {
    const prev = t.due;
    const next = nextDue(t.repeat_rule, t.due);
    t.due = next;
    render();
    save(() => store.updateTask(t.id, { due: next }));
    showToast(`Done. Next: ${fmtDue(next)}`, {
      label: 'Undo',
      run: () => { t.due = prev; save(() => store.updateTask(t.id, { due: prev })); },
    });
    return;
  }
  const patch = { done: !t.done, done_at: !t.done ? new Date().toISOString() : null };
  Object.assign(t, patch); // instant feedback
  render();
  save(() => store.updateTask(t.id, patch));
}

function TodoView() {
  if (!state.lists.some((l) => l.id === state.activeList)) state.activeList = state.lists[0]?.id || null;
  const list = state.lists.find((l) => l.id === state.activeList);
  const all = state.tasks.filter((t) => t.list_id === state.activeList);
  const shown = all.filter(filterTask);
  const open = shown.filter((t) => !t.done).sort(byDue);
  const done = shown.filter((t) => t.done).sort(byDoneAt);
  const o = other();
  const filters = [['all', 'All'], ['mine', 'Mine'], o ? ['theirs', `${o.name}’s`] : null, ['either', 'Either']].filter(Boolean);

  return [
    Header('To-do'),
    h('div', { class: 'chips', role: 'tablist', 'aria-label': 'Lists' },
      state.lists.map((l) =>
        h('button', {
          class: 'chip' + (l.id === state.activeList ? ' active' : ''), role: 'tab', 'aria-selected': String(l.id === state.activeList),
          onclick: () => { state.activeList = l.id; state.confirmDeleteList = null; render(); },
        }, l.name, h('span', { class: 'count' }, String(state.tasks.filter((t) => t.list_id === l.id && !t.done).length)))),
      state.addingList
        ? h('form', { class: 'chip-form', onsubmit: addList },
            h('input', { name: 'name', placeholder: 'New list name', 'data-keep': 'new-list', maxlength: 40, required: true }),
            h('button', { class: 'chip active' }, 'Add'),
            h('button', { type: 'button', class: 'chip', onclick: () => { state.addingList = false; render(); } }, 'Cancel'))
        : h('button', { class: 'chip ghost', onclick: () => { state.addingList = true; render(); focusKeep('new-list'); } }, icon('plus', 'icon tiny'), 'List')),
    h('div', { class: 'seg-row', role: 'group', 'aria-label': 'Show' },
      filters.map(([v, label]) =>
        h('button', { class: 'seg-btn' + (state.filter === v ? ' active' : ''), onclick: () => { state.filter = v; render(); } }, label))),
    list
      ? [
          h('form', { class: 'add-task', onsubmit: addTask },
            h('input', { name: 'title', placeholder: `Add to ${list.name}…`, 'data-keep': 'new-task', autocomplete: 'off', maxlength: 200, 'aria-label': 'New task' }),
            h('button', { class: 'btn primary', 'aria-label': 'Add task' }, icon('plus'))),
          open.length
            ? h('ul', { class: 'tasks' }, open.map((t) => TaskRow(t)))
            : Empty(all.some((t) => !t.done) ? 'Nothing here with this filter.' : 'All done. Nice.'),
          done.length
            ? [
                h('button', { class: 'link done-toggle', onclick: () => { state.showDone = !state.showDone; render(); } },
                  `${state.showDone ? 'Hide' : 'Show'} completed (${done.length})`),
                state.showDone ? h('ul', { class: 'tasks' }, done.map((t) => TaskRow(t))) : null,
              ]
            : null,
          h('div', { class: 'list-actions' },
            state.confirmDeleteList === list.id
              ? [
                  h('span', { class: 'muted' }, `Delete “${list.name}” and its ${all.length} task${all.length === 1 ? '' : 's'}?`),
                  h('button', { class: 'btn danger', onclick: () => deleteList(list.id) }, 'Delete'),
                  h('button', { class: 'btn', onclick: () => { state.confirmDeleteList = null; render(); } }, 'Cancel'),
                ]
              : h('button', { class: 'link muted', onclick: () => { state.confirmDeleteList = list.id; render(); } }, 'Delete this list')),
        ]
      : Empty('No lists yet. Add one above.'),
  ];
}

function focusKeep(key) {
  const el = document.querySelector(`[data-keep="${key}"]`);
  if (el) el.focus();
}

async function addList(e) {
  e.preventDefault();
  const input = e.target.elements.name;
  const name = input.value.trim();
  if (!name) return;
  input.value = '';
  state.addingList = false;
  try {
    const l = await store.createList(name);
    state.activeList = l.id;
  } catch (err) { showToast(err.message); }
  scheduleRefresh();
}

async function deleteList(id) {
  state.confirmDeleteList = null;
  await save(() => store.deleteList(id));
}

// Typing a name and pressing Enter (or +) opens the full form so the date, who it's for,
// repeat and notes can be set before saving.
function addTask(e) {
  e.preventDefault();
  const input = e.target.elements.title;
  const title = input.value.trim();
  input.value = '';
  const assignee = state.filter === 'mine' ? state.me.id : state.filter === 'theirs' && other() ? other().id : null;
  state.draftTask = { title, list_id: state.activeList, assignee, due: null, notes: '', repeat_rule: null };
  state.editing = 'new';
  render();
  setTimeout(() => { if (!title) focusKeep('ed-title'); }, 30);
}

function TaskEditor() {
  const isNew = state.editing === 'new';
  const t = isNew ? state.draftTask : state.tasks.find((x) => x.id === state.editing);
  if (!t) { state.editing = null; return null; }
  const close = () => { state.editing = null; render(); };
  const choices = [['', 'Either'], ...state.members.map((m) => [m.id, memberName(m)])];
  return h('div', {
      class: 'sheet-backdrop',
      onclick: (e) => { if (e.target === e.currentTarget) close(); },
      onkeydown: (e) => { if (e.key === 'Escape') close(); },
    },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Edit task',
        onsubmit: (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const patch = {
            title: String(f.get('title') || '').trim() || t.title,
            notes: String(f.get('notes') || ''),
            due: f.get('due') || null,
            assignee: f.get('assignee') || null,
            list_id: f.get('list') || t.list_id,
            repeat_rule: f.get('repeat') === 'custom' ? ruleFromForm(e.target) : f.get('repeat') || null,
          };
          if (patch.repeat_rule && !patch.due) patch.due = todayISO(); // repeating tasks need a date to repeat from
          if (patch.repeat_rule && alignsWith(patch.repeat_rule)) patch.due = firstOnOrAfter(patch.repeat_rule, patch.due); // e.g. move to the next Tuesday
          state.editing = null;
          if (isNew) {
            if (!String(f.get('title') || '').trim()) { showToast('Give the task a name'); return; }
            if (patch.list_id !== state.activeList) state.activeList = patch.list_id;
            state.tasks = [...state.tasks, { ...patch, id: 'tmp-' + uid(), done: false, created_at: new Date().toISOString() }];
            render();
            save(() => store.createTask(patch));
            return;
          }
          Object.assign(t, patch);
          render();
          save(() => store.updateTask(t.id, patch));
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New task' : 'Edit task'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('label', { class: 'field' }, h('span', {}, 'Task'),
        h('input', { name: 'title', value: t.title, 'data-keep': 'ed-title', required: true, maxlength: 200 })),
      h('label', { class: 'field' }, h('span', {}, 'Notes'),
        h('textarea', { name: 'notes', rows: 3, 'data-keep': 'ed-notes', value: t.notes || '' })),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Due'),
          h('input', { type: 'date', name: 'due', value: t.due || '', 'data-keep': 'ed-due' })),
        h('label', { class: 'field' }, h('span', {}, 'List'),
          h('select', { name: 'list' }, state.lists.map((l) => h('option', { value: l.id, selected: l.id === t.list_id }, l.name))))),
      h('label', { class: 'field' }, h('span', {}, 'Repeat'),
        h('select', {
            name: 'repeat',
            onchange: (e) => {
              // pick a start date automatically if none is set
              const form = e.target.form;
              if (e.target.value && !form.elements.due.value) form.elements.due.value = todayISO();
              form.querySelector('.repeat-custom').hidden = e.target.value !== 'custom';
              updateRepeatSummary(form);
            },
          },
          REPEATS.map(([v, label]) => h('option', { value: v, selected: v === 'custom' ? !!t.repeat_rule && !REPEATS.some(([p]) => p === t.repeat_rule) : (t.repeat_rule || '') === v }, label)))),
      RepeatBuilder(t),
      h('fieldset', { class: 'field' },
        h('legend', {}, 'Who'),
        h('div', { class: 'seg-row' },
          choices.map(([v, label]) =>
            h('label', { class: 'seg-opt' },
              h('input', { type: 'radio', name: 'assignee', value: v, checked: (t.assignee || '') === v }),
              h('span', { class: 'seg-btn' }, label))))),
      h('div', { class: 'sheet-actions' },
        isNew
          ? h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel')
          : h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => { state.editing = null; state.tasks = state.tasks.filter((x) => x.id !== t.id); render(); save(() => store.deleteTask(t.id)); },
            }, icon('trash', 'icon tiny'), 'Delete'),
        isNew ? null : h('button', {
          type: 'button', class: 'btn',
          onclick: () => { state.editing = null; sendChat({ ref_type: 'task', ref_id: t.id }); location.hash = '#messages'; },
        }, icon('messages', 'icon tiny'), 'Send to chat'),
        h('button', { class: 'btn primary' }, isNew ? 'Add task' : 'Save'))));
}

// ----- placeholders for later phases -----
// ----- messages -----
const unreadCount = () => state.messages.filter((m) => m.sender_id !== state.me?.id && !m.read_at && !m.pending).length;

function maybeMarkRead() {
  if (state.route !== 'messages' || !state.threadId || !unreadCount()) return;
  if (document.visibilityState && document.visibilityState !== 'visible') return;
  const now = new Date().toISOString();
  state.messages.forEach((m) => { if (m.sender_id !== state.me.id && !m.read_at) m.read_at = now; });
  save(() => store.markRead(state.threadId));
}

function dayLabel(iso) {
  const t = todayISO();
  if (iso === t) return 'Today';
  if (iso === addDays(t, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const opts = { weekday: 'long', month: 'long', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

function linkify(text) {
  return text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) =>
    i % 2 ? h('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part) : part);
}

function messagePreview(m) {
  if (m.body) return m.body;
  if (m.attachment_url) return 'Photo';
  if (m.ref_type === 'task') return 'Shared a task';
  if (m.ref_type === 'trip') return 'Shared a trip';
  return '';
}

function MessagesCard() {
  const last = state.messages[state.messages.length - 1];
  const n = unreadCount();
  const who = last ? (last.sender_id === state.me.id ? 'You' : state.members.find((x) => x.id === last.sender_id)?.name || '') : '';
  return Card('Messages',
    last
      ? h('a', { href: '#messages', class: 'last-msg' }, h('b', {}, who + ': '), messagePreview(last))
      : Empty('No messages yet.'),
    n ? h('p', { class: 'unread-note' }, `${n} unread`) : null,
    h('a', { href: '#messages', class: 'link' }, 'Open chat →'));
}

function PhotoView(path) {
  const url = state.photoUrls[path];
  if (!url) return h('span', { class: 'photo-loading' }, 'Loading photo…');
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'photo' },
    h('img', {
      src: url, alt: 'Photo',
      onload: (e) => {
        const sc = e.target.closest('.chat-scroll');
        if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < e.target.clientHeight + 120) sc.scrollTop = sc.scrollHeight;
      },
    }));
}

function TaskRefCard(m) {
  const t = state.tasks.find((x) => x.id === m.ref_id);
  if (!t) return h('div', { class: 'ref-card gone' }, 'This task was deleted');
  const l = state.lists.find((x) => x.id === t.list_id);
  const who = state.members.find((x) => x.id === t.assignee);
  return h('button', { class: 'ref-card', onclick: () => { state.editing = t.id; render(); } },
    h('span', { class: 'ref-kind' }, icon('todo', 'icon tiny'), l ? l.name : 'Task'),
    h('span', { class: 'ref-title' + (t.done ? ' done' : '') }, t.title),
    t.due || who
      ? h('span', { class: 'ref-meta' }, [t.due ? 'Due ' + fmtDue(t.due) : null, who ? 'for ' + memberName(who) : null].filter(Boolean).join(' · '))
      : null);
}

function MessageBubble(m) {
  const mine = m.sender_id === state.me.id;
  const time = new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return h('li', { class: 'msg' + (mine ? ' mine' : '') + (m.pending ? ' pending' : '') },
    h('div', { class: 'bubble-wrap' },
      m.attachment_url ? PhotoView(m.attachment_url) : null,
      m.ref_type === 'task' ? TaskRefCard(m) : null,
      m.ref_type === 'trip' ? TripRefCard(m) : null,
      m.body ? h('div', { class: 'bubble' }, linkify(m.body)) : null,
      h('span', { class: 'msg-time' }, m.pending ? 'Sending…' : time)));
}

function MessagesView() {
  const msgs = state.messages;
  const items = [];
  let lastDay = null;
  for (const m of msgs) {
    const day = isoDate(new Date(m.created_at));
    if (day !== lastDay) { items.push(h('li', { class: 'day-sep' }, dayLabel(day))); lastDay = day; }
    items.push(MessageBubble(m));
  }
  const last = msgs[msgs.length - 1];
  const o = other();
  return [
    Header('Messages', o ? `You and ${o.name}` : null),
    h('div', { class: 'chat' },
      h('ul', { class: 'chat-scroll', 'aria-live': 'polite' },
        msgs.length ? items : h('li', { class: 'empty chat-empty' }, 'No messages yet. Say hi.'),
        last && last.sender_id === state.me.id && last.read_at ? h('li', { class: 'seen' }, 'Seen') : null),
      Composer()),
  ];
}

function Composer() {
  return h('form', { class: 'composer', onsubmit: sendText },
    h('label', { class: 'icon-btn attach', title: 'Send a photo' },
      icon('image'),
      h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', 'aria-label': 'Send a photo', onchange: sendPhoto })),
    h('textarea', {
      name: 'body', rows: 1, placeholder: state.sending ? 'Sending photo…' : 'Message', 'data-keep': 'chat-input', maxlength: 4000, 'aria-label': 'Message',
      oninput: (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px'; },
      onkeydown: (e) => {
        // Enter sends on computers; on phones Enter adds a new line and the button sends.
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) {
          e.preventDefault();
          e.target.form.requestSubmit();
        }
      },
    }),
    h('button', { class: 'btn primary send', 'aria-label': 'Send', disabled: state.sending }, icon('send')));
}

function sendText(e) {
  e.preventDefault();
  const ta = e.target.elements.body;
  const body = ta.value.trim();
  if (!body) return;
  ta.value = '';
  ta.style.height = '';
  sendChat({ body });
}

function sendChat(fields) {
  if (!state.threadId) { showToast('Chat isn’t ready yet. Try again in a moment.'); return; }
  const msg = { thread_id: state.threadId, body: '', attachment_url: null, ref_type: null, ref_id: null, ...fields };
  state.messages = [...state.messages, { ...msg, id: 'tmp-' + uid(), sender_id: state.me.id, read_at: null, created_at: new Date().toISOString(), pending: true }];
  state.stickBottom = true;
  render();
  save(() => store.sendMessage(msg));
}

async function sendPhoto(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  state.sending = true;
  render();
  try {
    const blob = await shrinkImage(file, store.demo ? 900 : 1600, store.demo ? 0.7 : 0.82);
    const path = await store.uploadPhoto(blob);
    state.photoUrls[path] = store.demo ? path : URL.createObjectURL(blob);
    sendChat({ attachment_url: path });
  } catch (err) {
    showToast(err.message || 'Couldn’t send that photo');
  }
  state.sending = false;
  render();
}

// Resize photos before upload so they send fast and don't fill up storage.
function shrinkImage(file, max, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Couldn’t read that photo'))), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn’t read that photo')); };
    img.src = url;
  });
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Couldn’t read that photo'));
    r.readAsDataURL(blob);
  });
}

// ----- settings -----
const SWATCHES = ['#2563eb', '#16a34a', '#db2777', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#475569'];

function closeSettings() {
  const input = document.querySelector('[data-keep="set-name"]');
  const name = input ? input.value.trim() : '';
  if (name && name !== state.me.name) save(() => store.updateMe({ name })).then(() => showToast('Name saved'));
  const back = state.prevRoute && state.prevRoute !== 'account' ? state.prevRoute : 'home';
  location.hash = '#' + back;
}

function SettingsView() {
  return [
    h('header', { class: 'top' },
      h('div', {}, h('h1', {}, 'Settings'), h('p', { class: 'sub' }, 'Changes save as you make them.')),
      h('button', { class: 'btn settings-close', onclick: closeSettings, 'aria-label': 'Close settings' }, icon('x', 'icon tiny'), 'Close')),
    Card('You',
      h('form', {
          class: 'inline-form',
          onsubmit: (e) => {
            e.preventDefault();
            const name = e.target.elements.name.value.trim();
            if (name) save(() => store.updateMe({ name })).then(() => showToast('Saved'));
          },
        },
        h('label', { class: 'field grow' }, h('span', {}, 'Your name'),
          h('input', { name: 'name', value: state.me.name, maxlength: 30, 'data-keep': 'set-name' })),
        h('button', { class: 'btn primary' }, 'Save')),
      h('div', { class: 'field' }, h('span', {}, 'Your colour'),
        h('div', { class: 'swatches' },
          SWATCHES.map((c) =>
            h('button', {
              class: 'swatch' + (state.me.color === c ? ' active' : ''), style: `background:${c}`, 'aria-label': `Colour ${c}`,
              onclick: () => { state.me.color = c; render(); save(() => store.updateMe({ color: c })); },
            }))))),
    StyleCard(),
    ThemeCard(),
    Card('Household',
      h('ul', { class: 'members' },
        state.members.map((m) =>
          h('li', {}, h('i', { class: 'dot', style: `background:${safeColor(m.color)}` }), m.name, m.id === state.me.id ? h('span', { class: 'muted' }, ' (you)') : null)))),
    GoogleConnectCard(),
    state.feeds.some((f) => f.member_id === state.me.id) ? GoogleCalendarsCard() : null,
    NotificationsCard(),
    NATIVE ? null : Card('Install on your phone',
      h('p', {}, h('b', {}, 'iPhone: '), 'open this page in Safari, tap Share, then “Add to Home Screen”.'),
      h('p', {}, h('b', {}, 'Android: '), 'open it in Chrome, tap the ⋮ menu, then “Install app”.')),
    Card('About',
      h('p', { class: 'muted small' }, 'What Home Base does and everything it can do.'),
      h('a', { href: '#about', class: 'btn' }, icon('info', 'icon tiny'), 'About Home Base')),
    Card('Account',
      DEMO ? h('p', { class: 'muted' }, 'Demo mode: data is saved in this browser only. Add your Supabase details to config.js to go live.') : null,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: signOut }, DEMO ? 'Switch person' : 'Sign out'),
        DEMO ? h('button', { class: 'btn danger-text', onclick: async () => { await store.reset(); state.me = null; render(); showToast('Demo data reset'); } }, 'Reset demo data') : null)),
  ];
}

// ---------- start up ----------
const ROUTES = ['home', 'calendar', 'todo', 'trips', 'messages', 'retire', 'account', 'about'];
function routeFromHash() {
  const trip = /^#trip-([\w-]+)/.exec(location.hash);
  if (trip) {
    if (state.openTrip !== trip[1]) state.tripTab = 'plan';
    state.openTrip = trip[1];
    return 'trips';
  }
  state.openTrip = null;
  const m = /^#\/?(\w+)/.exec(location.hash);
  return m && ROUTES.includes(m[1]) ? m[1] : 'home';
}

async function startSession() {
  try {
    const s = await store.init();
    if (s) {
      if (!state.me && state.signingIn) goHome(); // just signed in: start on Home
      state.signingIn = false;
      state.me = s.me;
      state.members = s.members;
      await loadData();
    } else {
      state.me = null;
    }
  } catch (e) {
    state.error = e.message;
    state.me = null;
  }
  state.loading = false;
  render();
}

async function boot() {
  try {
    store = DEMO ? makeDemoStore() : await makeSupabaseStore();
  } catch (e) {
    state.loading = false;
    state.error = 'Could not connect: ' + e.message;
    render();
    return;
  }
  // Errors Google/Supabase send back after sign-in (e.g. an account not on the list).
  const params = new URLSearchParams(location.search.slice(1) + '&' + location.hash.replace(/^#\/?/, ''));
  const err = params.get('error_description');
  if (err) {
    state.error = /database error/i.test(err) ? 'That Google account isn’t on the household list.' : err;
    history.replaceState(null, '', location.pathname);
  }
  if (store.demo) state.demoMembers = await store.members();
  startOnHome();
  state.route = routeFromHash();
  loadCalPrefs();
  addEventListener('hashchange', () => { if (state.route !== 'account') state.prevRoute = state.route; state.route = routeFromHash(); state.editing = null; state.editingEvent = null; state.viewingEvent = null; state.freeOpen = false; state.editingTrip = null; state.editingItem = null; state.jumpOpen = false; state.searchOpen = false; state.homeEditing = false; state.weatherOpen = false; state.stickBottom = true; render(); window.scrollTo(0, 0); maybeMarkRead(); updateAppBadge(); });
  const markActive = () => { try { localStorage.setItem('homebase-last-active', String(Date.now())); } catch {} };
  markActive();
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); markActive(); return; }
    scheduleRefresh();
    checkForUpdate();
    // Back after a long break (the app was left open in the background): start on Home again.
    if (hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && state.me && state.route !== 'home' && !state.editing && !state.editingEvent) {
      location.hash = '#home';
    }
  });
  addEventListener('pagehide', markActive);
  addEventListener('pageshow', (e) => {
    if (e.persisted) checkForUpdate(); // Safari restored the page from memory without reloading it
    if (e.persisted && hiddenAt && Date.now() - hiddenAt > 30 * 60 * 1000 && state.route !== 'home') location.hash = '#home';
  });
  store.subscribe(() => {
    if (store.demo && !state.me) store.members().then((m) => { state.demoMembers = m; render(); });
    scheduleRefresh();
  });
  checkForUpdate();
  setInterval(() => { if (document.visibilityState === 'visible') checkForUpdate(); }, 15 * 60 * 1000);
  await listenForAppLinks();
  await startSession();
  registerServiceWorker();
  listenToServiceWorker();
  refreshPushState();
  finishGoogleConnect();
}

async function listenForAppLinks() {
  if (!NATIVE) return;
  const { App } = window.Capacitor.Plugins;
  const handle = (url) => {
    if (!url) return;
    try {
      if (localStorage.getItem('homebase-last-link') === url) return;
      localStorage.setItem('homebase-last-link', url);
    } catch {}
    const u = new URL(url);
    if (u.hostname === 'auth') {
      location.replace('./' + u.search + '#home');
    } else if (u.hostname === 'gcal') {
      const p = u.searchParams;
      try {
        localStorage.setItem('homebase-gcal-return', JSON.stringify({
          code: p.get('code'), state: p.get('state'), error: p.get('error'), scope: p.get('scope'), at: Date.now(),
        }));
      } catch {}
      if (state.me) finishGoogleConnect();
    }
  };
  App.addListener('appUrlOpen', (e) => handle(e.url));
  App.addListener('backButton', () => {
    // Android Back: close whatever is open first, then step back to Home, then leave the app.
    const close = document.querySelector('.sheet-backdrop .sheet-head .icon-btn, .sheet-backdrop [aria-label="Close"]');
    if (close) { close.click(); return; }
    if (state.homeEditing) { state.homeEditing = false; render(); return; }
    if (state.openTrip) { location.hash = '#trips'; return; }
    if (state.route !== 'home') { location.hash = '#home'; return; }
    App.minimizeApp();
  });
  watchKeyboard();
  listenForNativePush();
  try { handle((await App.getLaunchUrl())?.url); } catch {}
}

function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  let full = Math.max(innerHeight, vv.height);
  const update = () => {
    full = Math.max(full, innerHeight, vv.height);
    document.documentElement.style.setProperty('--vvh', vv.height + 'px');
    document.documentElement.classList.toggle('kb-open', vv.height < full * 0.78);
    if (document.documentElement.classList.contains('kb-open')) {
      const el = document.activeElement;
      if (el && el.scrollIntoView && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 50);
    }
  };
  vv.addEventListener('resize', update);
  addEventListener('orientationchange', () => { full = 0; setTimeout(update, 300); });
  update();
}

// ----- Picking up new versions of the site without a manual reload -----
// GitHub Pages stamps every file with the time of the last deploy (Last-Modified). We note it when the
// page loads; when a newer deploy appears we reload, or show a banner if you're in the middle of something.
const VERSION_FILES = ['app.js', 'styles.css', 'index.html'];
let loadedDeploy = 0;
let updateReady = false;
async function latestDeploy() {
  const times = await Promise.all(VERSION_FILES.map(async (f) => {
    const r = await fetch(f, { method: 'HEAD', cache: 'no-store' });
    return r.ok ? Date.parse(r.headers.get('last-modified') || '') || 0 : 0;
  }));
  return Math.max(...times);
}
function safeToReload() {
  const a = document.activeElement;
  const typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value;
  return !typing && !document.querySelector('.sheet-backdrop') && !state.editing && !state.editingEvent && !state.homeEditing;
}
async function checkForUpdate() {
  if (!navigator.onLine) return;
  try {
    const t = await latestDeploy();
    if (!t) return;
    if (!loadedDeploy) { loadedDeploy = t; return; }
    if (t > loadedDeploy) updateReady = true;
  } catch { return; }
  if (!updateReady) return;
  if (safeToReload()) { location.reload(); return; }
  if (!state.updateBanner) { state.updateBanner = true; render(); }
}

function registerServiceWorker() {
  if (NATIVE) return;
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // A newer version of the app just installed: reload once to use it.
        if (hadController && !reloaded) { reloaded = true; location.reload(); }
      });
    }
  } catch {}
}

boot();

// ---------- push notifications ----------
const pushSupported = () =>
  !DEMO && (NATIVE ? !!(window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications)
    : !!CONFIG.vapidPublicKey && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);

// ----- Android app: Firebase Cloud Messaging through the Capacitor plugin -----
const FCM_KEY = 'homebase-fcm-token';
const nativePush = () => window.Capacitor.Plugins.PushNotifications;
let fcmWaiter = null;

function listenForNativePush() {
  if (!NATIVE || !pushSupported()) return;
  const P = nativePush();
  P.addListener('registration', async ({ value }) => {
    try { localStorage.setItem(FCM_KEY, value); } catch {}
    if (fcmWaiter) { fcmWaiter.resolve(value); fcmWaiter = null; return; }
    if (state.me && state.pushOn) { try { await store.registerDeviceToken(value); } catch {} } // Google refreshed the token
  });
  P.addListener('registrationError', (e) => { if (fcmWaiter) { fcmWaiter.reject(new Error(e.error || 'registration failed')); fcmWaiter = null; } });
  P.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const url = (notification && notification.data && notification.data.url) || '';
    const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
    if (ROUTES.includes(hash.slice(1))) location.hash = hash;
    scheduleRefresh();
  });
  P.addListener('pushNotificationReceived', (n) => {
    scheduleRefresh();
    const url = (n.data && n.data.url) || '';
    if (!(url.includes('#messages') && state.route === 'messages')) showToast(n.title ? `${n.title}: ${n.body || ''}` : (n.body || 'New notification'));
  });
}

async function nativeRegister() {
  const P = nativePush();
  let perm = await P.checkPermissions();
  if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await P.requestPermissions();
  if (perm.receive !== 'granted') throw new Error('Notifications are blocked. Turn them on in Android Settings → Apps → Home Base → Notifications.');
  await P.createChannel({ id: 'messages', name: 'Messages', description: 'New messages', importance: 5, visibility: 1, vibration: true });
  await P.createChannel({ id: 'tasks', name: 'Task reminders', description: 'To-dos due today', importance: 3, visibility: 1 });
  const token = await new Promise((resolve, reject) => {
    fcmWaiter = { resolve, reject };
    setTimeout(() => { if (fcmWaiter) { fcmWaiter = null; reject(new Error('No reply from Google. Check your connection and try again.')); } }, 20000);
    P.register().catch((e) => { if (fcmWaiter) { fcmWaiter = null; reject(e); } });
  });
  await store.registerDeviceToken(token);
  return token;
}

function b64urlToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function pushRegistration() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg || navigator.serviceWorker.ready;
}

// On start-up: is this phone subscribed? Re-save it, since phones can change the address.
async function refreshPushState() {
  if (!pushSupported() || !state.me) return;
  if (NATIVE) {
    try {
      const perm = await nativePush().checkPermissions();
      state.pushOn = perm.receive === 'granted' && !!localStorage.getItem(FCM_KEY);
      if (state.pushOn) await nativeRegister();
    } catch { state.pushOn = false; }
    await loadReminders();
    render();
    return;
  }
  try {
    const reg = await pushRegistration();
    const sub = await reg.pushManager.getSubscription();
    state.pushOn = !!sub && Notification.permission === 'granted';
    if (state.pushOn) await store.savePushSubscription(sub.toJSON());
  } catch {}
  await loadReminders();
  render();
}

async function loadReminders() {
  try {
    state.reminders = await store.reminderSettings();
    state.remindersMissing = false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!DEMO && tz && state.reminders.timezone !== tz) {
      state.reminders.timezone = tz;
      store.saveReminderSettings({ timezone: tz }).catch(() => {});
    }
  } catch {
    state.reminders = null;
    state.remindersMissing = true;
  }
}

function setReminders(patch) {
  state.reminders = { ...(state.reminders || {}), ...patch };
  render();
  save(() => store.saveReminderSettings(patch));
}

async function testReminder() {
  try {
    const res = await store.testTaskReminder();
    const r = res && res.result;
    showToast(r && r.sent ? 'Test reminder sent. Check your notifications.' : `Not sent: ${(r && (r.reason || r.error)) || 'unknown reason'}`);
  } catch (e) { showToast(e.message || String(e)); }
}

const hourLabel = (hr) => new Date(2000, 0, 1, hr).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function TaskReminderSection() {
  if (state.remindersMissing) return h('p', { class: 'muted small' }, 'Task reminders need a one-time database step (see the setup message).');
  const r = state.reminders;
  if (!r) return null;
  return h('div', { class: 'reminder-box' },
    h('h3', { class: 'theme-group' }, 'Task reminders'),
    h('label', { class: 'check-row' },
      h('input', { type: 'checkbox', checked: !!r.task_reminders, onchange: (e) => setReminders({ task_reminders: e.target.checked }) }),
      h('span', {}, 'Remind me about to-dos that are due')),
    r.task_reminders
      ? h('label', { class: 'field reminder-time' }, h('span', {}, 'Every day at'),
          h('select', { onchange: (e) => setReminders({ reminder_hour: Number(e.target.value) }) },
            [...Array(18)].map((_, i) => i + 5).map((hr) => h('option', { value: hr, selected: r.reminder_hour === hr }, hourLabel(hr)))))
      : null,
    h('p', { class: 'muted small' }, 'One notification listing what’s due today or overdue, assigned to you or to either of you. Nothing is sent on days with nothing due.'),
    r.task_reminders ? h('button', { class: 'btn', onclick: testReminder }, 'Send me a test') : null);
}

async function enablePush() {
  state.pushBusy = true;
  render();
  if (NATIVE) {
    try {
      await nativeRegister();
      state.pushOn = true;
      await loadReminders();
      showToast('Notifications are on for this phone');
    } catch (e) { showToast(e.message || String(e)); }
    state.pushBusy = false;
    render();
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      const reg = await pushRegistration();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(CONFIG.vapidPublicKey) });
      await store.savePushSubscription(sub.toJSON());
      state.pushOn = true;
      await loadReminders();
      showToast('Notifications are on for this phone');
    }
  } catch (e) {
    showToast('Couldn’t turn on notifications: ' + (e.message || e));
  }
  state.pushBusy = false;
  render();
}

async function disablePush() {
  state.pushBusy = true;
  render();
  if (NATIVE) {
    try {
      const token = localStorage.getItem(FCM_KEY);
      if (token) await store.unregisterDeviceToken(token);
      await nativePush().unregister();
      localStorage.removeItem(FCM_KEY);
      state.pushOn = false;
      showToast('Notifications are off for this phone');
    } catch (e) { showToast('Couldn’t turn off notifications: ' + (e.message || e)); }
    state.pushBusy = false;
    render();
    return;
  }
  try {
    const reg = await pushRegistration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await store.deletePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    state.pushOn = false;
    showToast('Notifications are off for this phone');
  } catch (e) {
    showToast('Couldn’t turn off notifications: ' + (e.message || e));
  }
  state.pushBusy = false;
  render();
}

function NotificationsCard() {
  if (DEMO) return Card('Notifications', h('p', { class: 'muted' }, 'Message notifications work in the live app, not in demo mode.'));
  if (!pushSupported()) {
    return Card('Notifications',
      h('p', { class: 'muted' }, NATIVE ? 'This version of the app can’t show notifications. Update to the latest build.' : 'This browser can’t show notifications. On Android, open the app in Chrome and install it (⋮ → Install app), then try again from the installed app.'));
  }
  const o = other();
  if (!NATIVE && Notification.permission === 'denied') {
    return Card('Notifications',
      h('p', {}, 'Notifications are blocked for this app.'),
      h('p', { class: 'muted' }, 'To allow them: Android Settings → Apps → Home Base → Notifications. If it isn’t listed there, Chrome → ⋮ → Settings → Site settings → Notifications → allow this site.'));
  }
  return Card('Notifications',
    state.pushOn
      ? h('p', {}, `On for this phone. You’ll get a notification when ${o ? o.name : 'the other person'} sends a message, and task reminders below.`)
      : h('p', {}, `Get a notification on this phone when ${o ? o.name : 'the other person'} sends a message, even when the app is closed.`),
    h('div', { class: 'btn-row' },
      state.pushOn
        ? h('button', { class: 'btn', disabled: state.pushBusy, onclick: disablePush }, 'Turn off')
        : h('button', { class: 'btn primary', disabled: state.pushBusy, onclick: enablePush }, state.pushBusy ? 'Turning on…' : 'Turn on notifications')),
    state.pushOn ? TaskReminderSection() : null);
}

function listenToServiceWorker() {
  try {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (!e.data) return;
      if (e.data.type === 'open-chat') location.hash = '#messages';
      if (e.data.type === 'open' && e.data.hash) location.hash = e.data.hash;
      scheduleRefresh();
    });
  } catch {}
}

// Icon badge = unread messages; clear chat banners once the chat is open.
function updateAppBadge() {
  const n = unreadCount();
  try {
    if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  } catch {}
  if (state.route === 'messages' && (!document.visibilityState || document.visibilityState === 'visible')) {
    try {
      navigator.serviceWorker.getRegistration()
        .then((reg) => (reg ? reg.getNotifications({ tag: 'chat' }) : []))
        .then((list) => list.forEach((x) => x.close()))
        .catch(() => {});
    } catch {}
  }
}

// ---------- calendar ----------
const OURS_COLOR = '#7c3aed';
const CAL_PREFS_KEY = 'homebase-cal-prefs';
const pad2 = (n) => String(n).padStart(2, '0');
const timeHM = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fmtClock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function loadCalPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(CAL_PREFS_KEY) || '{}');
    if (p.layers) Object.assign(state.layers, p.layers);
    if (['agenda', 'week', 'month'].includes(p.calView)) state.calView = p.calView;
  } catch {}
}
function saveCalPrefs() {
  try { localStorage.setItem(CAL_PREFS_KEY, JSON.stringify({ layers: state.layers, calView: state.calView })); } catch {}
}

function calRange() {
  const now = Date.now();
  const [y, m] = state.calMonth.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1).getTime();
  const monthEnd = new Date(y, m, 1).getTime();
  const af = state.agendaFrom ? new Date(state.agendaFrom + 'T00:00:00').getTime() : now;
  return {
    from: new Date(Math.min(now - 60 * DAY, monthStart - 7 * DAY, af - 2 * DAY)).toISOString(),
    to: new Date(Math.max(now + (state.agendaDays + 7) * DAY, monthEnd + 14 * DAY, af + (state.agendaDays + 7) * DAY)).toISOString(),
  };
}
const DAY = 86400000;

const ownerKey = (e) => (e.owner_id == null ? 'ours' : e.owner_id === state.me.id ? 'mine' : 'theirs');
function eventColor(e) {
  if (e.owner_id == null) return OURS_COLOR;
  const m = state.members.find((x) => x.id === e.owner_id);
  return safeColor(m && m.color);
}
const ownerLabel = (e) => {
  if (e.owner_id == null) return 'Ours';
  const m = state.members.find((x) => x.id === e.owner_id);
  return m ? memberName(m) : '';
};
const visibleEvents = () => [...state.events, ...tripEvents()].filter((e) => state.layers[ownerKey(e)]);

// Local days (YYYY-MM-DD) an event covers.
function eventDays(e) {
  const out = [];
  if (e.all_day) {
    let d = e.starts_at.slice(0, 10);
    const end = e.ends_at.slice(0, 10);
    do { out.push(d); d = addDays(d, 1); } while (d < end && out.length < 62);
    return out;
  }
  const s = new Date(e.starts_at), en = new Date(Math.max(new Date(e.ends_at).getTime() - 1, s.getTime()));
  let d = isoDate(s);
  const last = isoDate(en);
  while (d <= last && out.length < 62) { out.push(d); d = addDays(d, 1); }
  return out;
}

function eventsByDay(fromISO, toISO) {
  const map = new Map();
  for (const e of visibleEvents()) {
    for (const d of eventDays(e)) {
      if (d < fromISO || d > toISO) continue;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(e);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => (b.all_day - a.all_day) || a.starts_at.localeCompare(b.starts_at));
  }
  return map;
}

function tasksByDay() {
  const map = new Map();
  if (!state.layers.tasks) return map;
  for (const t of state.tasks) {
    if (t.done || !t.due) continue;
    if (!map.has(t.due)) map.set(t.due, []);
    map.get(t.due).push(t);
  }
  return map;
}

function eventTimeLabel(e, day) {
  if (e.all_day) return 'All day';
  const s = new Date(e.starts_at), en = new Date(e.ends_at);
  const sd = isoDate(s), ed = isoDate(new Date(en.getTime() - 1));
  if (sd === ed || en.getTime() === s.getTime()) return en > s ? `${fmtClock(s)} – ${fmtClock(en)}` : fmtClock(s);
  if (day === sd) return `From ${fmtClock(s)}`;
  if (day === ed) return `Until ${fmtClock(en)}`;
  return 'All day';
}

function EventRow(e, day) {
  const sub = [ownerLabel(e), e.location].filter(Boolean).join(' · ');
  return h('li', { class: 'ev' },
    h('button', {
        class: 'ev-btn',
        onclick: () => openEvent(e),
      },
      h('span', { class: 'ev-bar', style: `background:${eventColor(e)}` }),
      h('span', { class: 'ev-time' }, eventTimeLabel(e, day).split(' – ').map((x, i) => h('span', { class: i ? 'ev-end' : '' }, i ? '– ' + x : x))),
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, e.title),
        sub ? h('span', { class: 'ev-sub' }, sub) : null)));
}

function TaskDueRow(t) {
  const who = state.members.find((m) => m.id === t.assignee);
  return h('li', { class: 'ev ev-task' },
    h('button', { class: 'ev-btn', onclick: () => { state.editing = t.id; render(); } },
      h('span', { class: 'ev-bar task-bar' }),
      h('span', { class: 'ev-time' }, 'Due'),
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, t.title),
        h('span', { class: 'ev-sub' }, ['To-do', who ? memberName(who) : null].filter(Boolean).join(' · ')))));
}

function DayItems(day, evMap, taskMap) {
  const evs = evMap.get(day) || [];
  const tasks = taskMap.get(day) || [];
  return h('ul', { class: 'ev-list' }, evs.map((e) => EventRow(e, day)), tasks.map(TaskDueRow));
}

function LayerChips() {
  const o = other();
  const chips = [
    ['mine', 'Me', safeColor(state.me.color)],
    o ? ['theirs', o.name, safeColor(o.color)] : null,
    ['ours', 'Ours', OURS_COLOR],
    ['tasks', 'To-dos', null],
  ].filter(Boolean);
  return h('div', { class: 'chips layer-chips', role: 'group', 'aria-label': 'Show calendars' },
    chips.map(([k, label, color]) =>
      h('button', {
          class: 'chip layer' + (state.layers[k] ? ' on' : ''), 'aria-pressed': String(!!state.layers[k]),
          onclick: () => { state.layers[k] = !state.layers[k]; saveCalPrefs(); render(); },
        },
        color ? h('i', { class: 'dot', style: `background:${color}` }) : icon('todo', 'icon tiny'),
        label)));
}

function CalendarView() {
  const t = todayISO();
  const [y, m] = state.calMonth.split('-').map(Number);
  const monthName = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return [
    Header('Calendar'),
    h('div', { class: 'cal-toolbar' },
      h('div', { class: 'seg-row cal-seg' },
        [['agenda', 'Agenda'], ['week', 'Week'], ['month', 'Month']].map(([v, label]) =>
          h('button', { class: 'seg-btn' + (state.calView === v ? ' active' : ''), onclick: () => { state.calView = v; saveCalPrefs(); render(); } }, label))),
      h('button', { class: 'btn icon-only', 'aria-label': 'Search events', title: 'Search events', onclick: () => { state.searchOpen = true; render(); setTimeout(() => focusKeep('cal-search'), 30); } }, icon('search')),
      h('button', { class: 'btn', onclick: () => { state.freeOpen = true; render(); } }, 'Free time'),
      h('button', { class: 'btn primary', onclick: () => openNewEvent(state.calView === 'month' ? state.calSelected : state.calView === 'week' && state.calWeek && state.calWeek > t ? state.calWeek : t) }, icon('plus', 'icon tiny'), 'Event')),
    LayerChips(),
    state.calView === 'month' ? MonthView() : state.calView === 'week' ? WeekView() : AgendaView(),
    !DEMO && (state.feeds.length || state.googleCals.length)
      ? h('p', { class: 'cal-foot muted' }, syncSummary(), ' ',
          h('button', { class: 'link', onclick: syncNow, disabled: state.syncing }, state.syncing ? 'Syncing…' : 'Sync now'))
      : !DEMO
        ? h('p', { class: 'cal-foot muted' }, 'Connect your Google calendars in ', h('a', { href: '#account', class: 'link inline' }, 'Settings'), '.')
        : null,
  ];
}

function syncSummary() {
  const times = [...state.feeds, ...state.googleCals].map((f) => f.last_synced_at).filter(Boolean).sort();
  if (!times.length) return 'Google calendars not synced yet.';
  const mins = Math.round((Date.now() - new Date(times[0]).getTime()) / 60000);
  return `Google calendars synced ${mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago'}.`;
}

function AgendaView() {
  const today = todayISO();
  const from = state.agendaFrom || today, to = addDays(from, state.agendaDays);
  const shift = (days) => { state.agendaFrom = addDays(from, days); if (state.agendaFrom === today) state.agendaFrom = null; scheduleRefresh(); render(); };
  const evMap = eventsByDay(from, to);
  const taskMap = tasksByDay();
  // Overdue to-dos show under today.
  if (state.layers.tasks && from === today) {
    const late = state.tasks.filter((x) => !x.done && x.due && x.due < from);
    if (late.length) taskMap.set(from, [...late, ...(taskMap.get(from) || [])]);
  }
  const days = [...new Set([...evMap.keys(), ...[...taskMap.keys()].filter((d) => d >= from && d <= to)])].sort();
  if (!days.includes(from)) days.unshift(from);
  const [fy] = from.split('-').map(Number);
  const navLabel = from === today ? 'From today' : `From ${shortDate(from)}${fy !== new Date().getFullYear() ? ', ' + fy : ''}`;
  return h('div', { class: 'agenda' },
    PeriodNav(navLabel, () => shift(-28), () => shift(28), from !== today, 'Earlier', 'Later'),
    days.map((d) =>
      h('section', { class: 'agenda-day' + (d === today ? ' today' : '') },
        h('h2', { class: 'agenda-date' },
          h('span', {}, d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : dayLabel(d)),
          d === today || d === addDays(today, 1) ? h('span', { class: 'muted' }, longDate(d)) : null),
        (evMap.get(d) || []).length || (taskMap.get(d) || []).length
          ? DayItems(d, evMap, taskMap)
          : h('p', { class: 'empty small' }, 'Nothing planned.'))),
    h('button', { class: 'btn more-btn', onclick: () => { state.agendaDays += 60; scheduleRefresh(); render(); } }, 'Show more'));
}

const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};
const shortDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function MonthView() {
  const [y, m] = state.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const gridStart = isoDate(new Date(y, m - 1, 1 - first.getDay())); // weeks start on Sunday
  const lastDay = isoDate(new Date(y, m, 0));
  const weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
  const gridEnd = addDays(gridStart, weeks * 7 - 1);
  const evMap = eventsByDay(gridStart, gridEnd);
  const taskMap = tasksByDay();
  const t = todayISO();
  const go = (delta) => {
    const d = new Date(y, m - 1 + delta, 1);
    state.calMonth = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    state.calSelected = state.calMonth === t.slice(0, 7) ? t : `${state.calMonth}-01`;
    scheduleRefresh();
    render();
  };
  const wd = [...Array(7)].map((_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(gridStart, i);
    const evs = evMap.get(d) || [];
    const tk = taskMap.get(d) || [];
    const inMonth = d.slice(0, 7) === state.calMonth;
    cells.push(h('button', {
        class: 'mcell' + (inMonth ? '' : ' out') + (d === t ? ' today' : '') + (d === state.calSelected ? ' sel' : ''),
        onclick: () => { state.calSelected = d; render(); },
        'aria-label': `${dayLabel(d)}, ${evs.length + tk.length} items`,
      },
      h('span', { class: 'mnum' }, String(Number(d.slice(8)))),
      h('span', { class: 'mdots' },
        evs.slice(0, 3).map((e) => h('span', { class: 'mev', style: `--c:${eventColor(e)}` }, h('span', { class: 'mev-t' }, e.title))),
        evs.length > 3 ? h('span', { class: 'mmore' }, `+${evs.length - 3}`) : null,
        tk.length ? h('span', { class: 'mtask' }, `${tk.length} due`) : null)));
  }
  const sel = state.calSelected && state.calSelected >= gridStart && state.calSelected <= gridEnd ? state.calSelected : null;
  return [
    PeriodNav(new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), () => go(-1), () => go(1), state.calMonth !== t.slice(0, 7), 'Previous month', 'Next month'),
    h('div', { class: 'month' },
      wd.map((x) => h('span', { class: 'mwd' }, x)),
      cells),
    sel
      ? h('section', { class: 'agenda-day' },
          h('h2', { class: 'agenda-date' }, dayLabel(sel)),
          (evMap.get(sel) || []).length || (taskMap.get(sel) || []).length
            ? DayItems(sel, evMap, taskMap)
            : h('p', { class: 'empty small' }, 'Nothing planned.'),
          h('button', { class: 'link', onclick: () => openNewEvent(sel) }, '+ Add event on this day'))
      : null,
  ];
}

// ----- add / edit events -----
function openNewEvent(day, opts = {}) {
  const now = new Date();
  const startH = day === todayISO() ? Math.min(now.getHours() + 1, 22) : 18;
  state.draftEvent = {
    title: '', all_day: false, date: day || todayISO(), endDate: day || todayISO(),
    start: opts.start || `${pad2(startH)}:00`, end: opts.end || `${pad2(Math.min(startH + 1, 23))}:00`,
    owner: '', location: '', notes: '',
  };
  state.editingEvent = 'new';
  render();
}

function writableGoogleCals() {
  return state.googleCals.filter((c) => c.can_write && (c.member_id === state.me.id || c.as_ours));
}
const gcalLabel = (c) => c.name + (c.as_ours ? ' (Ours)' : c.member_id !== state.me.id ? ` (${(memberById(c.member_id) || {}).name || ''})` : '');

function EventEditor() {
  const isNew = state.editingEvent === 'new';
  const ev = isNew ? null : state.events.find((x) => x.id === state.editingEvent);
  if (!isNew && !ev) { state.editingEvent = null; return null; }
  const googleCal = ev && ev.source === 'google' ? state.googleCals.find((c) => c.id === ev.google_calendar_id) : null;
  const targets = isNew ? writableGoogleCals() : [];
  let lastTarget = '';
  try { lastTarget = localStorage.getItem('homebase-event-target') || ''; } catch {}
  if (!targets.some((c) => c.id === lastTarget)) lastTarget = '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const d = isNew ? state.draftEvent : {
    title: ev.title, all_day: ev.all_day,
    date: ev.all_day ? ev.starts_at.slice(0, 10) : isoDate(new Date(ev.starts_at)),
    endDate: ev.all_day ? addDays(ev.ends_at.slice(0, 10), -1) : isoDate(new Date(ev.ends_at)),
    start: ev.all_day ? '18:00' : timeHM(new Date(ev.starts_at)),
    end: ev.all_day ? '19:00' : timeHM(new Date(ev.ends_at)),
    owner: ev.owner_id || '', location: ev.location || '', notes: ev.notes || '',
  };
  const close = () => { state.editingEvent = null; render(); };
  const choices = [['', 'Ours'], ...state.members.map((m) => [m.id, memberName(m)])];
  const allDayToggle = (e) => {
    const form = e.target.form;
    form.classList.toggle('is-all-day', e.target.checked);
  };
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); }, onkeydown: (e) => { if (e.key === 'Escape') close(); } },
    h('form', {
        class: 'sheet' + (d.all_day ? ' is-all-day' : '') + (googleCal || (isNew && lastTarget) ? ' to-google' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'New event' : 'Edit event',
        onsubmit: (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const allDay = f.get('all_day') === 'on';
          const date = String(f.get('date'));
          let starts, ends;
          if (allDay) {
            let endDate = String(f.get('endDate') || date);
            if (endDate < date) endDate = date;
            starts = `${date}T00:00:00.000Z`;
            ends = `${addDays(endDate, 1)}T00:00:00.000Z`;
          } else {
            const s = new Date(`${date}T${f.get('start') || '18:00'}`);
            let en = new Date(`${date}T${f.get('end') || '19:00'}`);
            if (en <= s) en = new Date(en.getTime() + DAY); // e.g. 10 PM – 1 AM
            starts = s.toISOString();
            ends = en.toISOString();
          }
          const row = {
            title: String(f.get('title') || '').trim() || 'Untitled',
            all_day: allDay, starts_at: starts, ends_at: ends,
            owner_id: f.get('owner') || null,
            location: String(f.get('location') || '').trim() || null,
            notes: String(f.get('notes') || ''),
          };
          state.editingEvent = null;
          const target = isNew ? String(f.get('target') || '') : '';
          try { if (isNew) localStorage.setItem('homebase-event-target', target); } catch {}
          if (isNew && target) {
            const gc = state.googleCals.find((c) => c.id === target);
            const temp = { ...row, id: 'tmp-' + uid(), source: 'google', google_calendar_id: target, owner_id: gc && gc.as_ours ? null : (gc ? gc.member_id : state.me.id) };
            state.events = [...state.events, temp];
            render();
            store.googleAction('create-event', { calendar_id: target, event: row, time_zone: tz })
              .then(() => showToast(`Added to Google Calendar (${gc ? gc.name : 'Google'})`))
              .catch((err) => { state.events = state.events.filter((x) => x.id !== temp.id); showToast(err.message || String(err)); })
              .finally(scheduleRefresh);
          } else if (isNew) {
            state.events = [...state.events, { ...row, id: 'tmp-' + uid(), source: 'app' }];
            render();
            save(() => store.createEvent(row));
          } else if (googleCal) {
            const before = { ...ev };
            Object.assign(ev, row, { owner_id: ev.owner_id });
            render();
            store.googleAction('update-event', { event_id: ev.id, event: row, time_zone: tz })
              .then(() => showToast('Updated in Google Calendar'))
              .catch((err) => { Object.assign(ev, before); showToast(err.message || String(err)); })
              .finally(scheduleRefresh);
          } else {
            Object.assign(ev, row);
            render();
            save(() => store.updateEvent(ev.id, row));
          }
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New event' : 'Edit event'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      googleCal ? h('p', { class: 'google-note' }, `Google Calendar · ${gcalLabel(googleCal)}. Changes are saved to Google.`) : null,
      targets.length
        ? h('label', { class: 'field' }, h('span', {}, 'Save to'),
            h('select', {
                name: 'target',
                onchange: (e) => e.target.form.classList.toggle('to-google', !!e.target.value),
              },
              h('option', { value: '', selected: !lastTarget }, 'Home Base'),
              targets.map((c) => h('option', { value: c.id, selected: c.id === lastTarget }, `Google: ${gcalLabel(c)}`))))
        : null,
      h('label', { class: 'field' }, h('span', {}, 'What'),
        h('input', { name: 'title', value: d.title, 'data-keep': 'ev-title', required: true, maxlength: 200, placeholder: 'Dinner with the Parkers' })),
      h('label', { class: 'check-row' },
        h('input', { type: 'checkbox', name: 'all_day', checked: d.all_day, onchange: allDayToggle }), h('span', {}, 'All day')),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Date'), h('input', { type: 'date', name: 'date', value: d.date, required: true, 'data-keep': 'ev-date' })),
        h('label', { class: 'field only-all-day' }, h('span', {}, 'Until'), h('input', { type: 'date', name: 'endDate', value: d.endDate, 'data-keep': 'ev-end-date' }))),
      h('div', { class: 'field-row only-timed' },
        h('label', { class: 'field' }, h('span', {}, 'Starts'), h('input', { type: 'time', name: 'start', value: d.start, 'data-keep': 'ev-start' })),
        h('label', { class: 'field' }, h('span', {}, 'Ends'), h('input', { type: 'time', name: 'end', value: d.end, 'data-keep': 'ev-end' }))),
      h('fieldset', { class: 'field only-app' },
        h('legend', {}, 'Whose'),
        h('div', { class: 'seg-row' },
          choices.map(([v, label]) =>
            h('label', { class: 'seg-opt' },
              h('input', { type: 'radio', name: 'owner', value: v, checked: (d.owner || '') === v }),
              h('span', { class: 'seg-btn' }, label))))),
      h('label', { class: 'field' }, h('span', {}, 'Where'),
        h('input', { name: 'location', value: d.location, 'data-keep': 'ev-loc', maxlength: 300, placeholder: 'Optional' })),
      h('label', { class: 'field' }, h('span', {}, 'Notes'),
        h('textarea', { name: 'notes', rows: 2, value: d.notes, 'data-keep': 'ev-notes' })),
      h('div', { class: 'sheet-actions' },
        !isNew
          ? h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => {
                state.editingEvent = null;
                const removed = ev;
                state.events = state.events.filter((x) => x.id !== ev.id);
                render();
                if (googleCal) {
                  store.googleAction('delete-event', { event_id: removed.id })
                    .then(() => showToast('Deleted from Google Calendar'))
                    .catch((err) => { state.events = [...state.events, removed]; showToast(err.message || String(err)); })
                    .finally(scheduleRefresh);
                } else save(() => store.deleteEvent(removed.id));
              },
            }, icon('trash', 'icon tiny'), googleCal ? 'Delete from Google' : 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, 'Save'))));
}

function EventDetail() {
  const e = state.events.find((x) => x.id === state.viewingEvent);
  if (!e) { state.viewingEvent = null; return null; }
  const close = () => { state.viewingEvent = null; render(); };
  const days = eventDays(e);
  const when = e.all_day
    ? (days.length > 1 ? `${shortDate(days[0])} – ${shortDate(days[days.length - 1])}, all day` : `${dayLabel(days[0])}, all day`)
    : `${dayLabel(isoDate(new Date(e.starts_at)))}, ${eventTimeLabel(e, isoDate(new Date(e.starts_at)))}`;
  return h('div', { class: 'sheet-backdrop', onclick: (ev) => { if (ev.target === ev.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': e.title },
      h('div', { class: 'sheet-head' },
        h('h2', {}, e.title),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('p', { class: 'detail-line' }, h('i', { class: 'dot', style: `background:${eventColor(e)}` }), ownerLabel(e)),
      h('p', { class: 'detail-line' }, when),
      e.location ? h('p', { class: 'detail-line' }, e.location) : null,
      h('p', { class: 'muted small' }, canEditGoogle(e)
        ? 'From Google Calendar. Tap Edit to change it; changes are saved to Google.'
        : e.google_calendar_id && state.googleCals.some((c) => c.id === e.google_calendar_id && c.can_write)
          ? 'From Google Calendar. Only the person who connected this calendar can change it.'
          : 'From Google Calendar. To change it, edit it in Google Calendar; it updates here within 15 minutes.'),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn', onclick: () => { state.viewingEvent = null; sendChat({ body: `${e.title} — ${when}` }); location.hash = '#messages'; } }, icon('messages', 'icon tiny'), 'Send to chat'),
        canEditGoogle(e)
          ? h('button', { class: 'btn primary', onclick: () => { state.viewingEvent = null; state.editingEvent = e.id; render(); } }, 'Edit')
          : h('button', { class: 'btn primary', onclick: close }, 'Done'))));
}

// ----- "Are we both free?" -----
function findFreeSlots(daysAhead, minHours, dayStartH = 8, dayEndH = 22) {
  const busy = state.events
    .filter((e) => !e.all_day)
    .map((e) => [new Date(e.starts_at).getTime(), new Date(e.ends_at).getTime()])
    .sort((a, b) => a[0] - b[0]);
  const slots = [];
  const now = Date.now();
  for (let i = 0; i < daysAhead; i++) {
    const day = addDays(todayISO(), i);
    const [y, m, d] = day.split('-').map(Number);
    let ws = new Date(y, m - 1, d, dayStartH).getTime();
    const we = new Date(y, m - 1, d, dayEndH).getTime();
    if (we <= now) continue;
    if (ws < now) ws = Math.ceil(now / 1800000) * 1800000; // next half hour
    let cursor = ws;
    for (const [bs, be] of busy) {
      if (be <= cursor || bs >= we) continue;
      if (bs - cursor >= minHours * 3600000) slots.push([cursor, bs, day]);
      cursor = Math.max(cursor, be);
      if (cursor >= we) break;
    }
    if (we - cursor >= minHours * 3600000) slots.push([cursor, we, day]);
  }
  return slots;
}

function FreeTimeSheet() {
  const close = () => { state.freeOpen = false; render(); };
  const slots = findFreeSlots(state.freeDays, state.freeHours);
  const o = other();
  const opt = (key, val, label) =>
    h('button', { type: 'button', class: 'seg-btn' + (state[key] === val ? ' active' : ''), onclick: () => { state[key] = val; render(); } }, label);
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Free time' },
      h('div', { class: 'sheet-head' },
        h('h2', {}, o ? `When are you and ${o.name} both free?` : 'Free time'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'field' }, h('span', {}, 'Looking ahead'),
        h('div', { class: 'seg-row' }, opt('freeDays', 7, '1 week'), opt('freeDays', 14, '2 weeks'), opt('freeDays', 30, '1 month'))),
      h('div', { class: 'field' }, h('span', {}, 'At least'),
        h('div', { class: 'seg-row' }, opt('freeHours', 1, '1 hour'), opt('freeHours', 2, '2 hours'), opt('freeHours', 4, '4 hours'))),
      h('p', { class: 'muted small' }, 'Between 8 AM and 10 PM, around both calendars and “Ours”. All-day events don’t count as busy.'),
      slots.length
        ? h('ul', { class: 'free-list' },
            slots.slice(0, 40).map(([s, e, day]) => {
              const hrs = (e - s) / 3600000;
              return h('li', {},
                h('button', {
                    class: 'free-slot',
                    onclick: () => {
                      state.freeOpen = false;
                      const st = new Date(s);
                      const en = new Date(Math.min(e, s + state.freeHours * 3600000));
                      openNewEvent(day, { start: timeHM(st), end: timeHM(en) });
                    },
                  },
                  h('span', { class: 'free-day' }, dayLabel(day)),
                  h('span', {}, `${fmtClock(new Date(s))} – ${fmtClock(new Date(e))}`),
                  h('span', { class: 'muted' }, hrs >= 1 ? `${Math.round(hrs * 10) / 10} h` : '')));
            }))
        : h('p', { class: 'empty' }, 'No free time that long. Try a shorter length or a longer range.')));
}

// ----- Google calendar links (Settings) -----
function GoogleCalendarsCard() {
  if (DEMO) return Card('Google calendars', h('p', { class: 'muted' }, 'Linking Google calendars works in the live app, not in demo mode.'));
  const mine = state.feeds.filter((f) => f.member_id === state.me.id);
  const theirs = state.feeds.filter((f) => f.member_id !== state.me.id);
  const o = other();
  const status = (f) => f.last_error
    ? h('span', { class: 'feed-err' }, f.last_error)
    : f.last_synced_at
      ? h('span', { class: 'muted' }, `${f.event_count ?? 0} events · synced ${new Date(f.last_synced_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`)
      : h('span', { class: 'muted' }, 'Waiting for first sync…');
  return Card('Calendars linked by address',
    h('p', { class: 'muted small' }, 'Calendars you linked with a secret address. You can remove these once the same calendars are ticked under Google Calendar above.'),
    mine.length
      ? h('ul', { class: 'feeds' }, mine.map((f) =>
          h('li', {},
            h('div', { class: 'feed-main' }, h('b', {}, f.name), status(f)),
            state.confirmRemoveFeed === f.id
              ? h('div', { class: 'btn-row' },
                  h('button', { class: 'btn danger', onclick: () => { state.confirmRemoveFeed = null; save(() => store.removeFeed(f.id)); } }, 'Remove'),
                  h('button', { class: 'btn', onclick: () => { state.confirmRemoveFeed = null; render(); } }, 'Keep'))
              : h('button', { class: 'link muted', onclick: () => { state.confirmRemoveFeed = f.id; render(); } }, 'Remove'))))
      : h('p', {}, 'No calendars linked yet.'),
    h('form', { class: 'feed-form', onsubmit: addFeed },
      h('label', { class: 'field' }, h('span', {}, 'Calendar name'),
        h('input', { name: 'name', placeholder: 'e.g. Personal, Work', maxlength: 40, required: true, 'data-keep': 'feed-name' })),
      h('label', { class: 'field' }, h('span', {}, 'Secret address in iCal format'),
        h('input', { name: 'url', type: 'url', placeholder: 'https://calendar.google.com/calendar/ical/…/basic.ics', required: true, 'data-keep': 'feed-url', autocomplete: 'off' })),
      h('button', { class: 'btn primary', disabled: state.syncing }, state.syncing ? 'Linking…' : 'Link calendar')),
    h('details', { class: 'help' },
      h('summary', {}, 'Where do I find that address?'),
      h('ol', {},
        h('li', {}, 'On a computer, open calendar.google.com.'),
        h('li', {}, 'Click the gear (top right) → Settings.'),
        h('li', {}, 'On the left under “Settings for my calendars”, click the calendar you want.'),
        h('li', {}, 'Scroll to “Integrate calendar” and copy “Secret address in iCal format”.'),
        h('li', {}, 'Paste it here. Repeat for each calendar you want to show.')),
      h('p', { class: 'muted small' }, 'Anyone with that address can see the calendar, so keep it private. Home Base stores it so only the server can read it; it never shows it again, not even to you.')),
    o ? h('div', { class: 'feeds-other' },
      h('h3', {}, `${o.name}’s calendars`),
      theirs.length
        ? h('ul', { class: 'feeds' }, theirs.map((f) => h('li', {}, h('div', { class: 'feed-main' }, h('b', {}, f.name), status(f)))))
        : h('p', { class: 'muted small' }, `${o.name} hasn’t linked any yet. They can do it from Settings on their phone or computer.`)) : null);
}

async function addFeed(e) {
  e.preventDefault();
  const form = e.target;
  const name = form.elements.name.value.trim();
  const url = form.elements.url.value.trim();
  if (!/^(https?|webcal):\/\//i.test(url)) { showToast('That doesn’t look like a calendar address.'); return; }
  if (/calendar\.google\.com\/calendar\/(u\/\d\/)?r|embed\?/.test(url)) { showToast('That’s the normal calendar link. Use the “Secret address in iCal format” instead.'); return; }
  state.syncing = true;
  render();
  try {
    const feed = await store.addFeed(name, url);
    form.elements.name.value = '';
    form.elements.url.value = '';
    const res = await store.syncCalendars(feed.id);
    const r = res && res.results && res.results[0];
    showToast(r && r.error ? `Linked, but: ${r.error}` : `Linked “${name}”${r ? ` · ${r.events} events` : ''}`);
  } catch (err) {
    showToast('Couldn’t link that calendar: ' + (err.message || err));
  }
  state.syncing = false;
  scheduleRefresh();
}

async function syncNow() {
  state.syncing = true;
  render();
  try {
    const out = await Promise.allSettled([
      state.feeds.length ? store.syncCalendars() : Promise.resolve({ results: [] }),
      state.googleCals.length ? store.googleAction('sync') : Promise.resolve({ results: [] }),
    ]);
    const failed = out.find((x) => x.status === 'rejected');
    if (failed) throw failed.reason;
    const errs = out.flatMap((x) => (x.value && x.value.results) || []).filter((r) => r.error);
    showToast(errs.length ? `Some calendars couldn’t sync: ${errs[0].error}` : 'Calendars synced');
  } catch (err) {
    showToast('Sync failed: ' + (err.message || err));
  }
  state.syncing = false;
  scheduleRefresh();
}

// ----- Home: today's plans -----
function TodayCard() {
  const t = todayISO();
  const evMap = eventsByDay(t, t);
  const all = (evMap.get(t) || []);
  return Card('Today',
    all.length
      ? h('ul', { class: 'ev-list compact' }, all.map((e) => EventRow(e, t)))
      : Empty('Nothing on the calendar today.'),
    h('a', { href: '#calendar', class: 'link' }, 'Open calendar →'));
}

// ---------- Connect Google Calendar ----------
const GCAL_SCOPE = 'openid email https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events';
const gcalRedirect = () => (NATIVE ? CONFIG.siteUrl : location.origin + location.pathname.replace(/[^/]*$/, '')) + 'gcal.html';

function connectGoogle() {
  if (!CONFIG.googleClientId) { showToast('Google Calendar isn’t set up yet (the Client ID is missing from config.js).'); return; }
  const st = (NATIVE ? 'app-' : '') + uid();
  try { localStorage.setItem('homebase-gcal-state', st); } catch {}
  const p = new URLSearchParams({
    client_id: CONFIG.googleClientId,
    redirect_uri: gcalRedirect(),
    response_type: 'code',
    scope: GCAL_SCOPE,
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    state: st,
  });
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + p.toString();
  if (NATIVE) window.Capacitor.Plugins.Browser.open({ url });
  else location.href = url;
}

// After Google sends the person back (via gcal.html), finish connecting.
async function finishGoogleConnect() {
  let ret = null, expected = null;
  try {
    ret = JSON.parse(localStorage.getItem('homebase-gcal-return') || 'null');
    expected = localStorage.getItem('homebase-gcal-state');
    localStorage.removeItem('homebase-gcal-return');
    localStorage.removeItem('homebase-gcal-state');
  } catch {}
  if (!ret || Date.now() - ret.at > 10 * 60000 || DEMO || !state.me) return;
  if (location.hash !== '#account') location.hash = '#account';
  if (ret.error) { showToast(ret.error === 'access_denied' ? 'Google Calendar wasn’t connected.' : 'Google said: ' + ret.error); return; }
  if (!ret.code || ret.state !== expected) { showToast('That Google connection didn’t match. Please tap Connect again.'); return; }
  if (!/calendar/.test(ret.scope || '')) { showToast('Please tick the box that lets Home Base see your calendars, then connect again.'); return; }
  state.gcal.loading = true;
  render();
  try {
    const res = await store.googleAction('connect', { code: ret.code, redirect_uri: gcalRedirect() });
    state.gcal = { loaded: true, loading: false, accounts: res.accounts || [] };
    showToast(`Connected ${res.connected}. Now tick the calendars you want to see.`);
  } catch (e) {
    state.gcal.loading = false;
    showToast(e.message || String(e));
  }
  render();
}

async function loadGoogleList() {
  if (DEMO || state.gcal.loading) return;
  state.gcal.loading = true;
  try {
    const res = await store.googleAction('list');
    state.gcal = { loaded: true, loading: false, accounts: res.accounts || [] };
  } catch (e) {
    state.gcal = { loaded: true, loading: false, accounts: state.gcal.accounts || [], error: e.message };
  }
  render();
}

const gcalDisplayName = (c) => (c.primary ? 'Main calendar' : c.name);

async function toggleGcal(acc, c, on) {
  state.gcalBusy = c.google_cal_id;
  render();
  try {
    const res = await store.googleAction('select', { account_id: acc.id, google_cal_id: c.google_cal_id, name: gcalDisplayName(c), on, as_ours: false, can_write: !!c.can_write });
    const r = res && res.result;
    showToast(!on ? `Removed “${gcalDisplayName(c)}”` : r && r.error ? `Added, but: ${r.error}` : `Added “${gcalDisplayName(c)}”${r ? ` · ${r.events} events` : ''}`);
  } catch (e) {
    showToast(e.message || String(e));
  }
  state.gcalBusy = null;
  state.gcal.loaded = false;
  await loadGoogleList();
  scheduleRefresh();
}

async function setGcalOurs(c, asOurs) {
  state.gcalBusy = c.google_cal_id;
  render();
  try {
    await store.googleAction('set-ours', { id: c.selected_row.id, as_ours: asOurs });
    showToast(asOurs ? `“${gcalDisplayName(c)}” now shows as Ours` : `“${gcalDisplayName(c)}” now shows as yours`);
  } catch (e) { showToast(e.message || String(e)); }
  state.gcalBusy = null;
  state.gcal.loaded = false;
  await loadGoogleList();
  scheduleRefresh();
}

async function disconnectGoogle(acc) {
  state.confirmDisconnect = null;
  state.gcalBusy = acc.id;
  render();
  try {
    await store.googleAction('disconnect', { account_id: acc.id });
    showToast(`Disconnected ${acc.email}`);
  } catch (e) { showToast(e.message || String(e)); }
  state.gcalBusy = null;
  state.gcal.loaded = false;
  await loadGoogleList();
  scheduleRefresh();
}

function GcalRow(acc, c) {
  const busy = state.gcalBusy === c.google_cal_id;
  const row = c.selected_row;
  const o = other();
  return h('li', { class: 'gcal-row' + (c.selected ? ' on' : '') },
    h('label', { class: 'gcal-pick' },
      h('input', {
        type: 'checkbox', checked: c.selected, disabled: busy || (c.shown_by_other && !c.selected),
        onchange: (e) => toggleGcal(acc, c, e.target.checked),
      }),
      h('span', { class: 'gcal-swatch', style: `background:${safeColor(c.color)}` }),
      h('span', { class: 'gcal-name' },
        h('b', {}, gcalDisplayName(c)),
        c.primary && c.name !== acc.email ? h('span', { class: 'muted small' }, c.name) : null,
        busy ? h('span', { class: 'muted small' }, 'Working…') : null,
        c.shown_by_other && !c.selected ? h('span', { class: 'muted small' }, `Already shown by ${o ? o.name : 'the other person'}`) : null,
        row && !busy
          ? (row.last_error
              ? h('span', { class: 'feed-err' }, row.last_error)
              : h('span', { class: 'muted small' }, `${row.event_count ?? 0} events${row.as_ours ? ' · shown as Ours' : ''}`))
          : null)),
    c.selected && row
      ? h('label', { class: 'ours-toggle' },
          h('input', { type: 'checkbox', checked: !!row.as_ours, disabled: busy, onchange: (e) => setGcalOurs(c, e.target.checked) }),
          h('span', {}, 'Show as Ours'))
      : null);
}

function GoogleConnectCard() {
  if (DEMO) return Card('Google Calendar', h('p', { class: 'muted' }, 'Connecting Google Calendar works in the live app, not in demo mode.'));
  const g = state.gcal;
  if (!g.loaded && !g.loading) setTimeout(loadGoogleList, 0);
  const accounts = g.accounts || [];
  const o = other();
  const theirs = state.googleCals.filter((c) => c.member_id !== state.me.id);
  return Card('Google Calendar',
    h('p', { class: 'muted small' }, 'Tick the calendars you want in Home Base. They show in your colour, or purple if you choose “Show as Ours” (good for a shared Family calendar). They update every 15 minutes.'),
    g.error ? h('p', { class: 'feed-err' }, g.error) : null,
    g.loading && !accounts.length ? h('p', { class: 'muted' }, 'Loading your calendars…') : null,
    accounts.map((acc) =>
      h('div', { class: 'gacc' },
        h('div', { class: 'gacc-head' },
          h('b', {}, acc.email),
          state.confirmDisconnect === acc.id
            ? h('span', { class: 'btn-row' },
                h('button', { class: 'btn danger', onclick: () => disconnectGoogle(acc) }, 'Disconnect'),
                h('button', { class: 'btn', onclick: () => { state.confirmDisconnect = null; render(); } }, 'Keep'))
            : h('button', { class: 'link muted', onclick: () => { state.confirmDisconnect = acc.id; render(); } }, 'Disconnect')),
        acc.error ? h('p', { class: 'feed-err' }, acc.error) : null,
        acc.can_write_events === false
          ? h('div', { class: 'reconnect-note' },
              h('span', {}, 'Home Base can only read this account. Reconnect to add and edit events from Home Base.'),
              h('button', { class: 'btn primary small-btn', onclick: connectGoogle }, 'Reconnect'))
          : null,
        h('ul', { class: 'gcal-list' }, acc.calendars.map((c) => GcalRow(acc, c))))),
    h('button', { class: 'btn' + (accounts.length ? '' : ' primary'), onclick: connectGoogle, disabled: g.loading },
      accounts.length ? 'Connect another Google account' : 'Connect Google Calendar'),
    o ? h('div', { class: 'feeds-other' },
      h('h3', {}, `${o.name}’s calendars`),
      theirs.length
        ? h('ul', { class: 'feeds' }, theirs.map((c) =>
            h('li', {}, h('div', { class: 'feed-main' }, h('b', {}, c.name + (c.as_ours ? ' (Ours)' : '')),
              c.last_error ? h('span', { class: 'feed-err' }, c.last_error) : h('span', { class: 'muted' }, `${c.event_count ?? 0} events`)))))
        : h('p', { class: 'muted small' }, `${o.name} hasn’t connected any yet.`)) : null);
}

// ---------- planner week view ----------
function weekStartOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return isoDate(new Date(y, m - 1, d - dt.getDay())); // Sunday
}

const shortClock = (d) =>
  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/:00(?=\s?[AP]M)/i, '').replace(/\s?AM/i, 'a').replace(/\s?PM/i, 'p');

function plannerTime(e, day) {
  if (e.all_day) return '';
  const s = new Date(e.starts_at);
  if (isoDate(s) === day) return shortClock(s);
  return '…';
}

function PlannerDay(day, evMap, taskMap, t) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const evs = evMap.get(day) || [];
  const tasks = taskMap.get(day) || [];
  return h('section', { class: 'pday' + (day === t ? ' today' : '') },
    h('header', { class: 'pday-head' },
      h('span', { class: 'pday-name' }, dt.toLocaleDateString(undefined, { weekday: 'long' })),
      h('span', { class: 'pday-num' }, String(d)),
      h('button', { class: 'pday-add', 'aria-label': `Add event on ${dayLabel(day)}`, onclick: () => openNewEvent(day) }, icon('plus', 'icon tiny'))),
    evs.length || tasks.length
      ? h('ul', { class: 'pday-list' },
          evs.map((e) => h('li', {},
            h('button', {
                class: 'pev' + (e.all_day ? ' allday' : ''), style: `--c:${eventColor(e)}`,
                onclick: () => openEvent(e),
              },
              plannerTime(e, day) ? h('span', { class: 'pev-time' }, plannerTime(e, day)) : null,
              h('span', { class: 'pev-title' }, e.title)))),
          tasks.map((tk) => h('li', {},
            h('button', { class: 'pev ptask', onclick: () => { state.editing = tk.id; render(); } },
              h('span', { class: 'pbox', 'aria-hidden': 'true' }),
              h('span', { class: 'pev-title' }, tk.title)))))
      : h('button', { class: 'pday-empty', onclick: () => openNewEvent(day), 'aria-label': `Add event on ${dayLabel(day)}` }, ''));
}

let weekNoteTimer = null;
function saveWeekNoteSoon(week, body, now = false) {
  state.weekNote = { week, body };
  clearTimeout(weekNoteTimer);
  const go = () => store.saveWeekNote(week, body).catch((e) => showToast('Couldn’t save notes: ' + (e.message || e)));
  if (now) go(); else weekNoteTimer = setTimeout(go, 700);
}

function PlannerNotes(ws) {
  const note = state.weekNote && state.weekNote.week === ws ? state.weekNote : null;
  return h('section', { class: 'pday pnotes' },
    h('header', { class: 'pday-head' }, h('span', { class: 'pday-name' }, 'Notes')),
    state.weekNotesMissing
      ? h('p', { class: 'muted small' }, 'Week notes need a one-time database step (see the setup message).')
      : h('textarea', {
          class: 'pnotes-text', 'data-keep': 'week-notes-' + ws, 'data-keep-live': '1', 'aria-label': 'Notes for this week',
          placeholder: 'Notes for this week…', value: note ? note.body : '',
          oninput: (e) => saveWeekNoteSoon(ws, e.target.value),
          onblur: (e) => { if (!note || e.target.value !== note.body || weekNoteTimer) saveWeekNoteSoon(ws, e.target.value, true); },
        }));
}

function WeekView() {
  const t = todayISO();
  if (!state.calWeek) state.calWeek = weekStartOf(t);
  const ws = state.calWeek;
  const we = addDays(ws, 6);
  const evMap = eventsByDay(ws, we);
  const taskMap = tasksByDay();
  const go = (weeks) => {
    state.calWeek = weeks === 0 ? weekStartOf(t) : addDays(ws, 7 * weeks);
    state.calMonth = state.calWeek.slice(0, 7);
    scheduleRefresh();
    render();
  };
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  return [
    PeriodNav(weekRangeLabel(ws), () => go(-1), () => go(1), ws !== weekStartOf(t), 'Previous week', 'Next week'),
    h('div', { class: 'planner' },
      days.map((d) => PlannerDay(d, evMap, taskMap, t)),
      PlannerNotes(ws)),
  ];
}

function weekRangeLabel(ws) {
  const we = addDays(ws, 6);
  const [y1, m1, d1] = ws.split('-').map(Number);
  const [y2, m2, d2] = we.split('-').map(Number);
  const a = new Date(y1, m1 - 1, d1), b = new Date(y2, m2 - 1, d2);
  const sameMonth = m1 === m2 && y1 === y2;
  const left = a.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  const right = sameMonth ? String(d2) : b.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  return `${left} – ${right}, ${y2}`;
}

// ---------- repeating to-dos ----------
// Rules use iCal RRULE pieces: FREQ, INTERVAL, BYDAY (MO,TH or 2TU / -1FR), BYMONTHDAY (15 or -1).
const REPEATS = [
  ['', 'Doesn’t repeat'],
  ['FREQ=DAILY', 'Every day'],
  ['FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'Every weekday (Mon–Fri)'],
  ['FREQ=WEEKLY', 'Every week'],
  ['FREQ=WEEKLY;INTERVAL=2', 'Every 2 weeks'],
  ['FREQ=MONTHLY', 'Every month'],
  ['FREQ=MONTHLY;INTERVAL=3', 'Every 3 months'],
  ['FREQ=YEARLY', 'Every year'],
  ['custom', 'Custom: pick days or a monthly date…'],
];
const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NTH = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', '-1': 'last' };
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const parseRule = (rule) => Object.fromEntries(String(rule || '').split(';').filter(Boolean).map((x) => x.split('=')));
const isoParts = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = isoParts(iso); return new Date(y, m - 1, d).getDay(); };

function repeatLabel(rule) {
  const r = parseRule(rule);
  const n = Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1);
  const every = (one, many, unit) => (n === 1 ? one : `Every ${n} ${unit}`);
  switch (r.FREQ) {
    case 'DAILY': return every('Daily', '', 'days');
    case 'WEEKLY': {
      if (!r.BYDAY) return every('Weekly', '', 'weeks');
      const days = r.BYDAY.split(',').map((x) => WD.indexOf(x)).filter((i) => i >= 0).sort();
      if (n === 1 && days.join() === '1,2,3,4,5') return 'Weekdays';
      const names = days.map((i) => WD_SHORT[i]).join(', ');
      return n === 1 ? `Every ${names}` : `Every ${n} weeks · ${names}`;
    }
    case 'MONTHLY': {
      const lead = n === 1 ? 'Monthly' : `Every ${n} months`;
      if (r.BYMONTHDAY) return r.BYMONTHDAY === '-1' ? `${lead}, last day` : `${lead} on the ${ordinal(+r.BYMONTHDAY)}`;
      const m = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
      if (m) return `${lead}, ${NTH[m[1]]} ${WD_SHORT[WD.indexOf(m[2])]}`;
      return lead;
    }
    case 'YEARLY': return every('Yearly', '', 'years');
    default: return 'Repeats';
  }
}

// The next date this rule lands on, strictly after `iso`.
function stepRule(rule, iso) {
  const r = parseRule(rule);
  const n = Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1);
  const [y, m, d] = isoParts(iso);
  switch (r.FREQ) {
    case 'DAILY': return addDays(iso, n);
    case 'WEEKLY': {
      if (!r.BYDAY) return addDays(iso, 7 * n);
      const days = r.BYDAY.split(',').map((x) => WD.indexOf(x)).filter((i) => i >= 0);
      if (!days.length) return addDays(iso, 7 * n);
      for (let x = addDays(iso, 1); dowOf(x) !== 0; x = addDays(x, 1)) if (days.includes(dowOf(x))) return x; // rest of this week
      const weekStart = addDays(iso, 7 * n - dowOf(iso)); // Sunday, n weeks on
      for (let i = 0; i < 7; i++) { const x = addDays(weekStart, i); if (days.includes(dowOf(x))) return x; }
      return addDays(iso, 7 * n);
    }
    case 'MONTHLY': {
      const inMonth = (yy, mm) => { // mm is 0-based
        const dim = new Date(yy, mm + 1, 0).getDate();
        if (r.BYMONTHDAY) { const k = parseInt(r.BYMONTHDAY, 10); return isoDate(new Date(yy, mm, k < 0 ? dim : Math.min(k, dim))); }
        const nth = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
        if (nth) {
          const wd = WD.indexOf(nth[2]), k = parseInt(nth[1], 10);
          if (k > 0) { const first = (wd - new Date(yy, mm, 1).getDay() + 7) % 7 + 1; return isoDate(new Date(yy, mm, Math.min(first + 7 * (k - 1), dim))); }
          const last = dim - ((new Date(yy, mm, dim).getDay() - wd + 7) % 7);
          return isoDate(new Date(yy, mm, last));
        }
        return isoDate(new Date(yy, mm, Math.min(d, dim)));
      };
      for (let i = 0; i <= 48; i += n) {
        const first = new Date(y, m - 1 + i, 1);
        const x = inMonth(first.getFullYear(), first.getMonth());
        if (x > iso) return x;
      }
      return addDays(iso, 30 * n);
    }
    case 'YEARLY': {
      const dim = new Date(y + n, m, 0).getDate();
      return isoDate(new Date(y + n, m - 1, Math.min(d, dim)));
    }
    default: return addDays(iso, 1);
  }
}
// First date on or after `iso` that fits the rule (used to line up the due date with the chosen days).
const firstOnOrAfter = (rule, iso) => { const x = stepRule(rule, addDays(iso, -1)); return x; };
function alignsWith(rule) { const r = parseRule(rule); return !!(r.BYDAY || r.BYMONTHDAY); }

// Next due date after `due` (or today), never on or before today.
function nextDue(rule, due) {
  const today = todayISO();
  let next = stepRule(rule, due || today);
  for (let guard = 0; next <= today && guard < 2000; guard++) next = stepRule(rule, next);
  return next;
}

// ----- "Custom" repeat builder in the task editor -----
function ruleFromForm(form) {
  const f = new FormData(form);
  const n = Math.min(99, Math.max(1, parseInt(f.get('rc_n'), 10) || 1));
  const unit = f.get('rc_unit');
  const due = f.get('due') || todayISO();
  const iv = n > 1 ? `;INTERVAL=${n}` : '';
  if (unit === 'days') return `FREQ=DAILY${iv}`;
  if (unit === 'years') return `FREQ=YEARLY${iv}`;
  if (unit === 'weeks') {
    const days = f.getAll('rc_day');
    return `FREQ=WEEKLY${iv};BYDAY=${(days.length ? days : [WD[dowOf(due)]]).join(',')}`;
  }
  if (f.get('rc_mode') === 'nth') return `FREQ=MONTHLY${iv};BYDAY=${f.get('rc_nth')}${f.get('rc_wd')}`;
  return `FREQ=MONTHLY${iv};BYMONTHDAY=${f.get('rc_mday')}`;
}
function updateRepeatSummary(form) {
  const box = form.querySelector('.repeat-custom');
  if (!box) return;
  box.dataset.unit = form.elements.rc_unit.value;
  const out = box.querySelector('.rc-summary');
  if (out) out.textContent = repeatLabel(ruleFromForm(form));
}
function RepeatBuilder(t) {
  const preset = REPEATS.some(([v]) => v === (t.repeat_rule || ''));
  const r = preset ? {} : parseRule(t.repeat_rule);
  const due = t.due || todayISO();
  const [, , dd] = isoParts(due);
  const unit = { DAILY: 'days', WEEKLY: 'weeks', MONTHLY: 'months', YEARLY: 'years' }[r.FREQ] || 'weeks';
  const days = r.FREQ === 'WEEKLY' && r.BYDAY ? r.BYDAY.split(',') : [WD[dowOf(due)]];
  const nth = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
  const mode = nth ? 'nth' : 'date';
  const dueNth = Math.min(4, Math.ceil(dd / 7));
  const sync = (e) => updateRepeatSummary(e.target.form);
  return h('div', { class: 'repeat-custom', 'data-unit': unit, hidden: preset },
    h('div', { class: 'rc-row' },
      h('span', {}, 'Every'),
      h('input', { type: 'number', name: 'rc_n', min: 1, max: 99, value: r.INTERVAL || 1, class: 'rc-n', 'aria-label': 'How often', oninput: sync }),
      h('select', { name: 'rc_unit', 'aria-label': 'Unit', onchange: sync },
        [['days', 'day(s)'], ['weeks', 'week(s)'], ['months', 'month(s)'], ['years', 'year(s)']].map(([v, l]) => h('option', { value: v, selected: v === unit }, l)))),
    h('div', { class: 'rc-week', role: 'group', 'aria-label': 'On these days' },
      WD.map((code, i) => h('label', { class: 'rc-day', title: WD_LONG[i] },
        h('input', { type: 'checkbox', name: 'rc_day', value: code, checked: days.includes(code), onchange: sync }),
        h('span', {}, WD_SHORT[i].slice(0, 2))))),
    h('div', { class: 'rc-month' },
      h('label', { class: 'rc-opt' },
        h('input', { type: 'radio', name: 'rc_mode', value: 'date', checked: mode === 'date', onchange: sync }),
        h('span', {}, 'On day'),
        h('select', { name: 'rc_mday', 'aria-label': 'Day of the month', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=date]').checked = true; sync(e); } },
          [...Array(31)].map((_, i) => h('option', { value: i + 1, selected: String(r.BYMONTHDAY || (nth ? '' : dd)) === String(i + 1) }, ordinal(i + 1))),
          h('option', { value: -1, selected: r.BYMONTHDAY === '-1' }, 'Last day'))),
      h('label', { class: 'rc-opt' },
        h('input', { type: 'radio', name: 'rc_mode', value: 'nth', checked: mode === 'nth', onchange: sync }),
        h('span', {}, 'On the'),
        h('select', { name: 'rc_nth', 'aria-label': 'Which week', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=nth]').checked = true; sync(e); } },
          [1, 2, 3, 4, -1].map((k) => h('option', { value: k, selected: nth ? nth[1] === String(k) : k === dueNth }, NTH[k]))),
        h('select', { name: 'rc_wd', 'aria-label': 'Weekday', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=nth]').checked = true; sync(e); } },
          WD.map((code, i) => h('option', { value: code, selected: nth ? nth[2] === code : i === dowOf(due) }, WD_LONG[i]))))),
    h('p', { class: 'rc-summary muted small', 'aria-live': 'polite' }, preset ? '' : repeatLabel(t.repeat_rule)));
}

// ---------- themes ----------
// [id, name, group, dark]. Group is a genre id, or 'basic'/'fun' for Classic.
const THEMES = [
  ['sage', 'Sage', 'hub'], ['paper', 'Paper', 'hub'], ['linen', 'Linen', 'hub'], ['blush', 'Blush', 'hub'],
  ['clay', 'Clay', 'hub'], ['matcha', 'Matcha', 'hub'], ['coastal', 'Coastal', 'hub'], ['slate', 'Slate', 'hub'],
  ['lavender', 'Lavender', 'hub'], ['mocha', 'Mocha', 'hub'],
  ['academia', 'Academia', 'hub', true], ['charcoal', 'Charcoal', 'hub', true], ['nightfall', 'Nightfall', 'hub', true],
  ['glass-aurora', 'Aurora', 'glass'], ['glass-lagoon', 'Lagoon', 'glass'], ['glass-peach', 'Peach', 'glass'], ['glass-mint', 'Mint', 'glass'],
  ['glass-midnight', 'Midnight', 'glass', true], ['glass-graphite', 'Graphite', 'glass', true],
  ['journal-cream', 'Cream', 'journal'], ['journal-kraft', 'Kraft', 'journal'], ['journal-blossom', 'Blossom', 'journal'], ['journal-mint', 'Mint', 'journal'],
  ['journal-blueprint', 'Blueprint', 'journal', true], ['journal-chalk', 'Chalkboard', 'journal', true],
  ['min-snow', 'Snow', 'minimal'], ['min-stone', 'Stone', 'minimal'], ['min-oat', 'Oat', 'minimal'], ['min-fog', 'Fog', 'minimal'],
  ['min-moss', 'Moss', 'minimal'], ['min-ink', 'Ink', 'minimal', true],
  ['cyber-day', 'Daylight', 'cyber'], ['cyber-neon', 'Neon', 'cyber', true], ['cyber-synth', 'Synthwave', 'cyber', true],
  ['cyber-matrix', 'Matrix', 'cyber', true], ['cyber-ice', 'Ice', 'cyber', true], ['cyber-crimson', 'Crimson', 'cyber', true],
  ['whimsy-meadow', 'Meadow', 'whimsy'], ['whimsy-moss', 'Mossy Wood', 'whimsy'], ['whimsy-seaside', 'Seaside', 'whimsy'],
  ['whimsy-bakery', 'Bakery', 'whimsy'], ['whimsy-castle', 'Sky Castle', 'whimsy'], ['whimsy-stars', 'Starry Night', 'whimsy', true],
  ['system', 'System', 'basic'], ['light', 'Light', 'basic'], ['dark', 'Dark', 'basic'],
  ['ocean', 'Ocean', 'basic'], ['forest', 'Forest', 'basic'], ['rose', 'Rose', 'basic'], ['midnight', 'Midnight', 'basic'],
  ['fantasy', 'Fantasy', 'fun'], ['cyberpunk', 'Cyberpunk', 'fun'], ['cozy', 'Cozy', 'fun'], ['meadow', 'Meadow', 'fun'],
];
const THEME_FONTS = {
  fantasy: 'family=Cinzel:wght@600;700&family=EB+Garamond:wght@400;600',
  cyberpunk: 'family=Orbitron:wght@600;800&family=Rajdhani:wght@500;600;700',
  cozy: 'family=Fraunces:opsz,wght@9..144,600&family=Nunito:wght@400;600;700',
  meadow: 'family=Kaisei+Decol:wght@500;700&family=Zen+Maru+Gothic:wght@400;500;700',
};
const currentTheme = () => document.documentElement.getAttribute('data-theme') || 'system';

function loadThemeFonts(id) {
  const q = THEME_FONTS[id];
  if (!q || document.querySelector(`link[data-font="${id}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${q}&display=swap`;
  l.dataset.font = id;
  document.head.appendChild(l);
}

// Each genre keeps its own theme on this device, and so does Classic.
const themeGroup = (id) => (THEMES.find((t) => t[0] === id) || [])[2];
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
function savedThemeFor(style) {
  if (style === 'hub') {
    const g = currentGenre();
    let t = lsGet('homebase-theme-' + g);
    if (!t && g === 'hub') t = lsGet('homebase-hub-theme') || lsGet('homebase-theme'); // chosen before genres existed
    return themeGroup(t) === g ? t : genreInfo(g).theme;
  }
  const t = lsGet('homebase-theme');
  return ['basic', 'fun'].includes(themeGroup(t)) ? t : 'system';
}
function applyTheme(id) {
  document.documentElement.setAttribute('data-theme', id);
  try { localStorage.setItem(isHub() ? 'homebase-theme-' + currentGenre() : 'homebase-theme', id); } catch {}
  loadThemeFonts(id);
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#6d28d9');
  } catch {}
}

function ThemeCard() {
  Object.keys(THEME_FONTS).forEach(loadThemeFonts); // so the previews show each theme's lettering
  const cur = currentTheme();
  const o = other();
  const tile = ([id, name]) =>
    h('button', {
        class: 'theme-tile' + (cur === id ? ' on' : ''), 'data-theme': id, 'aria-pressed': String(cur === id),
        onclick: () => { applyTheme(id); render(); },
      },
      h('span', { class: 'tt-bg', 'aria-hidden': 'true' },
        h('span', { class: 'tt-card' },
          h('span', { class: 'tt-title' }, 'Aa'),
          h('span', { class: 'tt-line' }),
          h('span', { class: 'tt-pill' }))),
      h('span', { class: 'tt-name' }, name));
  const note = `Just for this ${'ontouchstart' in window ? 'phone' : 'device'}${o ? ` — ${o.name} can pick her own` : ''}.`;
  if (isHub()) {
    const gi = genreInfo(currentGenre());
    const mine = THEMES.filter((t) => t[2] === gi.id);
    const hubTile = ([id, name]) =>
      h('button', {
          class: 'theme-tile hub-tile' + (cur === id ? ' on' : ''), 'data-theme': id, 'aria-pressed': String(cur === id),
          onclick: () => { applyTheme(id); render(); },
        },
        h('span', { class: 'ht-pic', 'aria-hidden': 'true' },
          h('span', { class: 'hub-cover-theme' }),
          h('span', { class: 'ht-body' },
            h('span', { class: 'ht-title' }, 'Aa'),
            h('span', { class: 'ht-band' }),
            h('span', { class: 'ht-row' }, h('span', { class: 'ht-tile' }), h('span', { class: 'ht-tile' })))),
        h('span', { class: 'tt-name' }, name));
    return Card(`${gi.name} themes`,
      h('p', { class: 'muted small' }, `${note} Each genre has its own themes.`),
      h('h3', { class: 'theme-group' }, 'Light'),
      h('div', { class: 'theme-grid' }, mine.filter((t) => !t[3]).map(hubTile)),
      h('h3', { class: 'theme-group' }, 'Dark'),
      h('div', { class: 'theme-grid' }, mine.filter((t) => t[3]).map(hubTile)));
  }
  return Card('Classic themes',
    h('p', { class: 'muted small' }, note),
    h('h3', { class: 'theme-group' }, 'Basic'),
    h('div', { class: 'theme-grid' }, THEMES.filter((t) => t[2] === 'basic').map(tile)),
    h('h3', { class: 'theme-group' }, 'Fun'),
    h('div', { class: 'theme-grid' }, THEMES.filter((t) => t[2] === 'fun').map(tile)));
}

// ---------- trips ----------
const TRIP_STATUS = [['idea', 'Idea'], ['planned', 'Planning'], ['booked', 'Booked'], ['done', 'Done']];
const statusLabel = (s) => (TRIP_STATUS.find(([v]) => v === s) || [s, s])[1];
const BOOKING_TYPES = [['flight', 'Flight'], ['hotel', 'Hotel'], ['car', 'Car'], ['train', 'Train / bus'], ['activity', 'Activity / tickets'], ['other', 'Other']];
const bookingLabel = (v) => (BOOKING_TYPES.find(([k]) => k === v) || ['other', 'Booking'])[1];
const EXPENSE_CATS = ['Travel', 'Lodging', 'Food', 'Activities', 'Shopping', 'Other'];
const STARTER_PERSONAL = ['Clothes', 'Pajamas', 'Toothbrush', 'Toiletries', 'Medications', 'Phone charger', 'Sunglasses'];
const STARTER_SHARED = ['IDs / passports', 'Tickets and reservations', 'Snacks', 'Water bottles', 'First-aid kit', 'House keys', 'Travel adapters'];

const money = (n) => Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const tripOf = (it) => state.trips.find((t) => t.id === it.trip_id);
const tripItemsOf = (id, kind) => state.tripItems.filter((i) => i.trip_id === id && (!kind || i.kind === kind));
const byDayTime = (a, b) => (a.day || '9999').localeCompare(b.day || '9999') || (a.at_time || '99').localeCompare(b.at_time || '99');
const memberById = (id) => state.members.find((m) => m.id === id);
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
const mapsUrl = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
function fmtTimeOfDay(hms) {
  if (!hms) return '';
  const [hh, mm] = hms.split(':').map(Number);
  return new Date(2000, 0, 1, hh, mm).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function tripHue(t) {
  let x = 7;
  for (const c of (t.destination || t.name || '')) x = (x * 31 + c.charCodeAt(0)) % 360;
  return x;
}
const tripBanner = (t) => {
  const hu = tripHue(t);
  return `background: linear-gradient(135deg, hsl(${hu} 62% 46%), hsl(${(hu + 35) % 360} 68% 36%))`;
};
function tripDays(t) {
  if (!t.starts_on) return [];
  const out = [];
  const end = t.ends_on && t.ends_on >= t.starts_on ? t.ends_on : t.starts_on;
  for (let d = t.starts_on; d <= end && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}
function tripWhen(t) {
  if (!t.starts_on) return 'No dates yet';
  return t.ends_on && t.ends_on !== t.starts_on ? `${shortDate(t.starts_on)} – ${shortDate(t.ends_on)}` : shortDate(t.starts_on);
}
function tripCountdown(t) {
  if (!t.starts_on) return '';
  const today = todayISO();
  const end = t.ends_on || t.starts_on;
  if (today > end) return '';
  if (today >= t.starts_on) return 'Happening now';
  const n = Math.round((Date.parse(t.starts_on) - Date.parse(today)) / DAY);
  return n === 1 ? 'Tomorrow' : `In ${n} days`;
}
const tripIsUpcoming = (t) => t.status !== 'done' && t.starts_on && (t.ends_on || t.starts_on) >= todayISO();

// Trips show on the calendar as "Ours" all-day events.
function tripEvents() {
  return state.trips.filter((t) => t.starts_on && t.status !== 'idea').map((t) => ({
    id: 'trip-' + t.id, trip_id: t.id, owner_id: null, source: 'trip', title: 'Trip: ' + t.name, all_day: true,
    starts_at: `${t.starts_on}T00:00:00.000Z`,
    ends_at: `${addDays(t.ends_on && t.ends_on >= t.starts_on ? t.ends_on : t.starts_on, 1)}T00:00:00.000Z`,
    location: t.destination || null,
  }));
}
function openEvent(e) {
  if (e.source === 'trip') { location.hash = '#trip-' + e.trip_id; return; }
  if (e.source === 'app') state.editingEvent = e.id; else state.viewingEvent = e.id;
  render();
}

// ----- list -----
function TripsView() {
  if (state.openTrip) {
    const t = state.trips.find((x) => x.id === state.openTrip);
    if (t) return TripDetail(t);
  }
  const upcoming = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const ideas = state.trips.filter((t) => t.status !== 'done' && !t.starts_on);
  const past = state.trips.filter((t) => !upcoming.includes(t) && !ideas.includes(t)).sort((a, b) => (b.starts_on || '').localeCompare(a.starts_on || ''));
  const section = (title, list) => list.length ? [h('h2', { class: 'section-title' }, title), h('div', { class: 'trip-grid' }, list.map(TripCard))] : null;
  return [
    Header('Trips'),
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openTripEditor(null) }, icon('plus', 'icon tiny'), 'Trip')),
    state.trips.length ? null : Empty('No trips yet. Add one, even if it’s just an idea.'),
    section('Coming up', upcoming), section('Ideas', ideas), section('Past', past),
  ];
}

function TripCard(t) {
  const pk = state.packing.filter((p) => p.trip_id === t.id);
  const packed = pk.filter((p) => p.packed).length;
  const cd = tripCountdown(t);
  return h('a', { href: '#trip-' + t.id, class: 'trip-card' },
    h('div', { class: 'trip-banner', style: tripBanner(t) },
      h('span', { class: 'trip-pill' }, statusLabel(t.status)),
      cd ? h('span', { class: 'trip-pill strong' }, cd) : null),
    h('div', { class: 'trip-body' },
      h('h3', {}, t.name),
      h('p', { class: 'muted small' }, [t.destination, tripWhen(t)].filter(Boolean).join(' · ')),
      pk.length ? h('p', { class: 'muted small' }, `Packed ${packed} of ${pk.length}`) : null));
}

function NextTripCard() {
  const next = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  if (!next) return Card('Next trip', Empty('Nothing planned yet.'), h('a', { href: '#trips', class: 'link' }, 'Plan a trip →'));
  const pk = state.packing.filter((p) => p.trip_id === next.id);
  const packed = pk.filter((p) => p.packed).length;
  return Card('Next trip',
    h('a', { href: '#trip-' + next.id, class: 'next-trip' },
      h('span', { class: 'next-trip-count', style: tripBanner(next) }, tripCountdown(next)),
      h('span', { class: 'next-trip-main' }, h('b', {}, next.name), h('span', { class: 'muted small' }, [next.destination, tripWhen(next)].filter(Boolean).join(' · ')))),
    pk.length ? h('p', { class: 'muted small' }, `Packed ${packed} of ${pk.length}`) : null,
    h('a', { href: '#trip-' + next.id, class: 'link' }, 'Open trip →'));
}

// ----- detail -----
function TripDetail(t) {
  const tabs = [['plan', 'Plan'], ['bookings', 'Bookings'], ['packing', 'Packing'], ['budget', 'Budget'], ['ideas', 'Ideas']];
  const tab = state.tripTab;
  const cd = tripCountdown(t);
  return [
    h('div', { class: 'trip-hero', style: tripBanner(t) },
      h('div', { class: 'trip-hero-top' },
        h('a', { href: '#trips', class: 'trip-back' }, '‹ Trips'),
        h('span', { class: 'trip-pill' }, statusLabel(t.status))),
      h('h1', {}, t.name),
      h('p', {}, [t.destination, tripWhen(t), cd].filter(Boolean).join(' · ')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn hero-btn', onclick: () => openTripEditor(t) }, 'Edit trip'),
        h('button', { class: 'btn hero-btn', onclick: () => { sendChat({ ref_type: 'trip', ref_id: t.id }); location.hash = '#messages'; } }, icon('messages', 'icon tiny'), 'Send to chat'))),
    h('div', { class: 'seg-row trip-tabs', role: 'tablist' },
      tabs.map(([v, l]) => h('button', { class: 'seg-btn' + (tab === v ? ' active' : ''), role: 'tab', 'aria-selected': String(tab === v), onclick: () => { state.tripTab = v; render(); } }, l))),
    tab === 'bookings' ? TripBookings(t) : tab === 'packing' ? TripPacking(t) : tab === 'budget' ? TripBudget(t) : tab === 'ideas' ? TripIdeas(t) : TripPlan(t),
    t.notes && tab === 'plan' ? Card('Trip notes', h('p', { class: 'pre' }, t.notes)) : null,
  ];
}

function ItemRow(it) {
  const d = it.details || {};
  const isB = it.kind === 'booking';
  const sub = isB
    ? [bookingLabel(d.type), d.confirmation ? 'Conf. ' + d.confirmation : null].filter(Boolean).join(' · ')
    : [d.address, d.notes].filter(Boolean).join(' · ');
  return h('li', { class: 'ev has-side' },
    h('button', { class: 'ev-btn', onclick: () => openItemEditor(tripOf(it), it.kind, it) },
      h('span', { class: 'ev-bar', style: `background:${isB ? 'var(--accent)' : 'var(--muted)'}` }),
      h('span', { class: 'ev-time' }, it.at_time ? fmtTimeOfDay(it.at_time) : isB ? 'Booking' : ''),
      h('span', { class: 'ev-main' }, h('span', { class: 'ev-title' }, it.title), sub ? h('span', { class: 'ev-sub' }, sub) : null)),
    d.address ? h('a', { class: 'side-link', href: mapsUrl(d.address), target: '_blank', rel: 'noopener noreferrer' }, 'Map') : null);
}

function TripPlan(t) {
  const days = tripDays(t);
  const stops = tripItemsOf(t.id, 'stop');
  const bookings = tripItemsOf(t.id, 'booking');
  const onDay = (d) => [...stops.filter((s) => s.day === d), ...bookings.filter((b) => b.day === d)].sort(byDayTime);
  const anytime = stops.filter((s) => !s.day || !days.includes(s.day)).sort(byDayTime);
  return [
    days.length ? null : h('p', { class: 'muted small' }, 'Add dates to the trip to plan it day by day.'),
    days.map((d, i) =>
      h('section', { class: 'agenda-day' },
        h('h2', { class: 'agenda-date' }, h('span', {}, `Day ${i + 1}`), h('span', { class: 'muted' }, longDate(d))),
        onDay(d).length ? h('ul', { class: 'ev-list' }, onDay(d).map(ItemRow)) : h('p', { class: 'empty small' }, 'Nothing planned yet.'),
        h('button', { class: 'link', onclick: () => openItemEditor(t, 'stop', { day: d }) }, '+ Add to this day'))),
    h('section', { class: 'agenda-day' },
      h('h2', { class: 'agenda-date' }, 'Anytime'),
      anytime.length ? h('ul', { class: 'ev-list' }, anytime.map(ItemRow)) : null,
      h('button', { class: 'link', onclick: () => openItemEditor(t, 'stop', {}) }, '+ Add a stop')),
  ];
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); showToast('Copied'); } catch { showToast(text); }
}

async function openAttachment(path) {
  if (NATIVE) {
    try { await window.Capacitor.Plugins.Browser.open({ url: await store.fileUrl(path) }); }
    catch (e) { showToast('Couldn’t open the file: ' + (e.message || e)); }
    return;
  }
  const w = window.open('', '_blank');
  try {
    const url = await store.fileUrl(path);
    if (w) w.location.href = url; else location.href = url;
  } catch (e) {
    if (w) w.close();
    showToast('Couldn’t open the file: ' + (e.message || e));
  }
}

function TripBookings(t) {
  const list = tripItemsOf(t.id, 'booking').sort(byDayTime);
  return [
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'booking', {}) }, icon('plus', 'icon tiny'), 'Booking')),
    list.length
      ? list.map((b) => {
          const d = b.details || {};
          return h('section', { class: 'card booking' },
            h('div', { class: 'booking-head' }, h('span', { class: 'tag' }, bookingLabel(d.type)), h('b', {}, b.title)),
            b.day ? h('p', { class: 'muted small' }, [longDate(b.day), fmtTimeOfDay(b.at_time)].filter(Boolean).join(' · ')) : null,
            d.confirmation ? h('p', { class: 'conf' }, 'Confirmation ', h('b', { class: 'mono' }, d.confirmation), ' ',
              h('button', { class: 'link inline', onclick: () => copyText(d.confirmation) }, 'Copy')) : null,
            b.cost != null ? h('p', { class: 'small' }, money(b.cost)) : null,
            d.notes ? h('p', { class: 'pre small muted' }, d.notes) : null,
            h('div', { class: 'btn-row' },
              d.attachment_path ? h('button', { class: 'btn', onclick: () => openAttachment(d.attachment_path) }, 'Open ', d.attachment_name || 'attachment') : null,
              h('button', { class: 'link muted', onclick: () => openItemEditor(t, 'booking', b) }, 'Edit')));
        })
      : Empty('No bookings yet. Add flights, hotels, cars and tickets with their confirmation numbers.'),
  ];
}

function TripPacking(t) {
  const items = state.packing.filter((p) => p.trip_id === t.id);
  const o = other();
  const groups = [[null, 'Shared'], [state.me.id, 'Me'], o ? [o.id, o.name] : null].filter(Boolean);
  const done = items.filter((i) => i.packed).length;
  return [
    items.length
      ? h('div', { class: 'progress-wrap' },
          h('div', { class: 'progress' }, h('div', { class: 'progress-bar', style: `width:${Math.round((done / items.length) * 100)}%` })),
          h('span', { class: 'muted small' }, `${done} of ${items.length} packed`))
      : null,
    groups.map(([mid, label]) => {
      const list = items.filter((i) => (i.member_id || null) === mid).sort((a, b) => (a.packed - b.packed) || String(a.created_at).localeCompare(String(b.created_at)));
      return Card(label,
        list.length ? h('ul', { class: 'pack-list' }, list.map((p) =>
          h('li', { class: 'pack' + (p.packed ? ' done' : '') },
            h('button', { class: 'check', 'aria-label': p.packed ? `Unpack ${p.text}` : `Pack ${p.text}`, onclick: () => { p.packed = !p.packed; render(); save(() => store.updatePacking(p.id, { packed: p.packed })); } },
              p.packed ? icon('check') : null),
            h('span', { class: 'pack-text' }, p.text),
            h('button', { class: 'icon-btn small-x', 'aria-label': `Remove ${p.text}`, onclick: () => { state.packing = state.packing.filter((x) => x.id !== p.id); render(); save(() => store.deletePacking(p.id)); } }, icon('x', 'icon tiny'))))) : null,
        h('form', { class: 'add-task', onsubmit: (e) => addPacking(e, t, mid) },
          h('input', { name: 'text', placeholder: 'Add item…', 'data-keep': 'pack-' + t.id + '-' + (mid || 'shared'), autocomplete: 'off', maxlength: 120, 'aria-label': `Add to ${label}` }),
          h('button', { class: 'btn primary', 'aria-label': 'Add item' }, icon('plus'))),
        list.length ? null : h('button', { class: 'link', onclick: () => addStarter(t, mid) }, mid ? 'Add the basics (clothes, toiletries, charger…)' : 'Add shared basics (IDs, tickets, snacks…)'));
    }),
  ];
}

function addPacking(e, t, mid) {
  e.preventDefault();
  const input = e.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  save(() => store.createPacking({ trip_id: t.id, member_id: mid, text, packed: false }));
}
function addStarter(t, mid) {
  const list = mid ? STARTER_PERSONAL : STARTER_SHARED;
  save(async () => { for (const text of list) await store.createPacking({ trip_id: t.id, member_id: mid, text, packed: false }); });
}

const costCategory = (i) => i.kind === 'booking'
  ? ({ flight: 'Travel', car: 'Travel', train: 'Travel', hotel: 'Lodging', activity: 'Activities' })[(i.details || {}).type] || 'Other'
  : (i.details || {}).category || 'Other';

function TripBudget(t) {
  const costs = state.tripItems.filter((i) => i.trip_id === t.id && i.cost != null && (i.kind === 'expense' || i.kind === 'booking')).sort(byDayTime);
  const spent = costs.reduce((s, i) => s + Number(i.cost || 0), 0);
  const budget = t.budget != null && t.budget !== '' ? Number(t.budget) : null;
  const over = budget != null && spent > budget;
  const byCat = EXPENSE_CATS.map((c) => [c, costs.filter((i) => costCategory(i) === c).reduce((s, i) => s + Number(i.cost), 0)]).filter(([, v]) => v > 0);
  const maxCat = Math.max(1, ...byCat.map(([, v]) => v));
  return [
    h('section', { class: 'card budget-sum' },
      h('div', { class: 'budget-nums' },
        h('div', {}, h('span', { class: 'muted small' }, 'Spent'), h('b', {}, money(spent))),
        h('div', {}, h('span', { class: 'muted small' }, 'Budget'), h('b', {}, budget != null ? money(budget) : '—')),
        h('div', {}, h('span', { class: 'muted small' }, over ? 'Over by' : 'Left'), h('b', { class: over ? 'over' : '' }, budget != null ? money(Math.abs(budget - spent)) : '—'))),
      budget
        ? h('div', { class: 'progress' }, h('div', { class: 'progress-bar' + (over ? ' over' : ''), style: `width:${Math.min(100, Math.round((spent / budget) * 100))}%` }))
        : h('button', { class: 'link', onclick: () => openTripEditor(t) }, 'Set a budget'),
      byCat.length ? h('ul', { class: 'cat-bars' }, byCat.map(([c, v]) =>
        h('li', {}, h('span', { class: 'cat-name' }, c),
          h('span', { class: 'cat-track' }, h('span', { class: 'cat-fill', style: `width:${Math.round((v / maxCat) * 100)}%` })),
          h('span', { class: 'cat-val' }, money(v))))) : null),
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'expense', {}) }, icon('plus', 'icon tiny'), 'Expense')),
    costs.length
      ? h('section', { class: 'card' }, h('ul', { class: 'ev-list' }, costs.map((i) => {
          const d = i.details || {};
          const payer = i.kind === 'expense' && d.paid_by ? memberById(d.paid_by) : null;
          return h('li', { class: 'ev' },
            h('button', { class: 'ev-btn expense-row', onclick: () => openItemEditor(t, i.kind, i) },
              h('span', { class: 'ev-bar', style: 'background:var(--accent)' }),
              h('span', { class: 'ev-time' }, i.day ? shortDate(i.day) : ''),
              h('span', { class: 'ev-main' }, h('span', { class: 'ev-title' }, i.title),
                h('span', { class: 'ev-sub' }, [costCategory(i), payer ? 'paid by ' + memberName(payer) : null, i.kind === 'booking' ? 'booking' : null].filter(Boolean).join(' · '))),
              h('span', { class: 'amt' }, money(i.cost))));
        })))
      : Empty('No expenses yet. Bookings with a price count here too.'),
  ];
}

function TripIdeas(t) {
  const list = tripItemsOf(t.id, 'idea');
  return [
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'idea', {}) }, icon('plus', 'icon tiny'), 'Idea')),
    list.length
      ? list.map((i) => {
          const d = i.details || {};
          return h('section', { class: 'card idea' },
            h('b', {}, i.title),
            d.url ? h('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', class: 'link idea-url' }, hostOf(d.url)) : null,
            d.notes ? h('p', { class: 'pre small muted' }, d.notes) : null,
            h('div', { class: 'btn-row' },
              h('button', {
                class: 'btn',
                onclick: () => {
                  const patch = { kind: 'stop', details: { address: '', notes: [d.notes, d.url].filter(Boolean).join('\n') } };
                  Object.assign(i, patch);
                  state.tripTab = 'plan';
                  save(() => store.updateTripItem(i.id, patch));
                  openItemEditor(t, 'stop', i);
                },
              }, 'Add to plan'),
              h('button', { class: 'link muted', onclick: () => openItemEditor(t, 'idea', i) }, 'Edit')));
        })
      : Empty('Collect places, restaurants and links you might want to visit.'),
  ];
}

// ----- editors -----
function openTripEditor(t) { state.editingTrip = t ? t.id : 'new'; state.confirmDeleteTrip = false; render(); }

function TripEditor() {
  const isNew = state.editingTrip === 'new';
  const t = isNew ? { name: '', destination: '', starts_on: '', ends_on: '', status: 'planned', budget: '', notes: '' } : state.trips.find((x) => x.id === state.editingTrip);
  if (!t) { state.editingTrip = null; return null; }
  const close = () => { state.editingTrip = null; render(); };
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'New trip' : 'Edit trip',
        onsubmit: async (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          let starts = f.get('starts_on') || null, ends = f.get('ends_on') || null;
          if (starts && ends && ends < starts) ends = starts;
          if (!starts) ends = null;
          const budgetRaw = String(f.get('budget') || '').replace(/[$,\s]/g, '');
          const row = {
            name: String(f.get('name') || '').trim() || 'Trip',
            destination: String(f.get('destination') || '').trim() || null,
            starts_on: starts, ends_on: ends,
            status: f.get('status') || 'planned',
            budget: budgetRaw && !isNaN(Number(budgetRaw)) ? Number(budgetRaw) : null,
            notes: String(f.get('notes') || ''),
          };
          state.editingTrip = null;
          if (isNew) {
            try {
              const created = await store.createTrip(row);
              state.trips = [...state.trips, created];
              state.tripTab = 'plan';
              location.hash = '#trip-' + created.id;
              warnIfPastTrip(created);
            } catch (err) { showToast(err.message || String(err)); }
            scheduleRefresh();
          } else {
            const prevStatus = t.status;
            Object.assign(t, row);
            render();
            save(() => store.updateTrip(t.id, row));
            warnIfPastTrip(t, prevStatus);
          }
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New trip' : 'Edit trip'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('label', { class: 'field' }, h('span', {}, 'Trip name'), h('input', { name: 'name', value: t.name, required: true, maxlength: 80, placeholder: 'Beach weekend', 'data-keep': 'trip-name' })),
      h('label', { class: 'field' }, h('span', {}, 'Where'), h('input', { name: 'destination', value: t.destination || '', maxlength: 120, placeholder: 'Outer Banks, NC', 'data-keep': 'trip-dest' })),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'From'), h('input', { type: 'date', name: 'starts_on', value: t.starts_on || '', 'data-keep': 'trip-start' })),
        h('label', { class: 'field' }, h('span', {}, 'To'), h('input', { type: 'date', name: 'ends_on', value: t.ends_on || '', 'data-keep': 'trip-end' }))),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Status'),
          h('select', { name: 'status' }, TRIP_STATUS.map(([v, l]) => h('option', { value: v, selected: t.status === v }, l)))),
        h('label', { class: 'field' }, h('span', {}, 'Budget ($)'), h('input', { name: 'budget', inputmode: 'decimal', value: t.budget != null ? String(t.budget) : '', placeholder: 'Optional', 'data-keep': 'trip-budget' }))),
      h('label', { class: 'field' }, h('span', {}, 'Notes'), h('textarea', { name: 'notes', rows: 3, value: t.notes || '', 'data-keep': 'trip-notes' })),
      h('div', { class: 'sheet-actions' },
        !isNew
          ? state.confirmDeleteTrip
            ? h('button', {
                type: 'button', class: 'btn danger',
                onclick: () => { const id = t.id; state.editingTrip = null; state.trips = state.trips.filter((x) => x.id !== id); location.hash = '#trips'; save(() => store.deleteTrip(id)); },
              }, 'Delete trip and everything in it')
            : h('button', { type: 'button', class: 'btn danger-text', onclick: () => { state.confirmDeleteTrip = true; render(); } }, icon('trash', 'icon tiny'), 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, isNew ? 'Create trip' : 'Save'))));
}

function openItemEditor(t, kind, item) {
  if (!t) return;
  state.editingItem = { tripId: t.id, kind, id: item && item.id ? item.id : null, prefill: item || {} };
  render();
}

function ItemEditor() {
  const ed = state.editingItem;
  const t = state.trips.find((x) => x.id === ed.tripId);
  if (!t) { state.editingItem = null; return null; }
  const existing = ed.id ? state.tripItems.find((i) => i.id === ed.id) : null;
  const it = existing || ed.prefill || {};
  const d = it.details || {};
  const kind = ed.kind;
  const close = () => { state.editingItem = null; render(); };
  const titles = { stop: ['Add to plan', 'Edit plan item', 'What', 'Lunch at the pier'], booking: ['New booking', 'Edit booking', 'Name', 'Delta 1234 · JFK → MIA'], expense: ['New expense', 'Edit expense', 'What', 'Groceries'], idea: ['New idea', 'Edit idea', 'Idea', 'Sunset boat tour'] }[kind];
  const days = tripDays(t);
  const o = other();
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': existing ? titles[1] : titles[0],
        onsubmit: async (e) => {
          e.preventDefault();
          const form = e.target;
          const f = new FormData(form);
          const str = (k) => String(f.get(k) || '').trim();
          const costRaw = str('cost').replace(/[$,\s]/g, '');
          const details = { ...d };
          let row = { trip_id: t.id, kind, title: str('title') || 'Untitled', day: str('day') || null, at_time: str('at_time') || null };
          if (kind === 'stop') Object.assign(details, { address: str('address'), notes: str('notes') });
          if (kind === 'booking') Object.assign(details, { type: str('type') || 'other', confirmation: str('confirmation'), notes: str('notes') });
          if (kind === 'expense') Object.assign(details, { category: str('category') || 'Other', paid_by: str('paid_by') || null });
          if (kind === 'idea') { Object.assign(details, { url: str('url'), notes: str('notes') }); row.day = null; row.at_time = null; }
          if (kind === 'expense' || kind === 'booking') row.cost = costRaw && !isNaN(Number(costRaw)) ? Number(costRaw) : null;
          if (kind === 'expense' && row.cost == null) { showToast('Enter an amount'); return; }
          if (form.elements.remove_file && form.elements.remove_file.checked) { delete details.attachment_path; delete details.attachment_name; }
          const file = form.elements.file && form.elements.file.files[0];
          state.editingItem = null;
          render();
          try {
            if (file) {
              if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB.');
              showToast('Uploading ' + file.name + '…');
              details.attachment_path = await store.uploadTripFile(t.id, file);
              details.attachment_name = file.name.slice(0, 80);
            }
            row.details = details;
            if (existing) { Object.assign(existing, row); render(); await store.updateTripItem(existing.id, row); }
            else await store.createTripItem(row);
            if (file) showToast('Saved with attachment');
          } catch (err) { showToast(err.message || String(err)); }
          scheduleRefresh();
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, existing ? titles[1] : titles[0]),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      kind === 'booking'
        ? h('label', { class: 'field' }, h('span', {}, 'Type'),
            h('select', { name: 'type' }, BOOKING_TYPES.map(([v, l]) => h('option', { value: v, selected: (d.type || 'flight') === v }, l))))
        : null,
      h('label', { class: 'field' }, h('span', {}, titles[2]),
        h('input', { name: 'title', value: it.title || '', required: true, maxlength: 160, placeholder: titles[3], 'data-keep': 'item-title' })),
      kind === 'expense'
        ? h('div', { class: 'field-row' },
            h('label', { class: 'field' }, h('span', {}, 'Amount ($)'), h('input', { name: 'cost', inputmode: 'decimal', required: true, value: it.cost != null ? String(it.cost) : '', 'data-keep': 'item-cost' })),
            h('label', { class: 'field' }, h('span', {}, 'Category'),
              h('select', { name: 'category' }, EXPENSE_CATS.map((c) => h('option', { value: c, selected: (d.category || 'Food') === c }, c)))))
        : null,
      kind !== 'idea'
        ? h('div', { class: 'field-row' },
            kind === 'stop' && days.length
              ? h('label', { class: 'field' }, h('span', {}, 'Day'),
                  h('select', { name: 'day' },
                    h('option', { value: '', selected: !it.day }, 'Anytime'),
                    days.map((x, i) => h('option', { value: x, selected: it.day === x }, `Day ${i + 1} · ${shortDate(x)}`))))
              : h('label', { class: 'field' }, h('span', {}, kind === 'expense' ? 'Date' : 'Day'),
                  h('input', { type: 'date', name: 'day', value: it.day || '', 'data-keep': 'item-day' })),
            kind !== 'expense'
              ? h('label', { class: 'field' }, h('span', {}, 'Time'), h('input', { type: 'time', name: 'at_time', value: it.at_time ? it.at_time.slice(0, 5) : '', 'data-keep': 'item-time' }))
              : h('label', { class: 'field' }, h('span', {}, 'Paid by'),
                  h('select', { name: 'paid_by' },
                    h('option', { value: '', selected: !d.paid_by }, '—'),
                    state.members.map((m) => h('option', { value: m.id, selected: d.paid_by === m.id }, memberName(m))))))
        : null,
      kind === 'stop' ? h('label', { class: 'field' }, h('span', {}, 'Address'), h('input', { name: 'address', value: d.address || '', maxlength: 200, placeholder: 'For a map link (optional)', 'data-keep': 'item-address' })) : null,
      kind === 'booking'
        ? h('div', { class: 'field-row' },
            h('label', { class: 'field' }, h('span', {}, 'Confirmation #'), h('input', { name: 'confirmation', value: d.confirmation || '', maxlength: 60, autocomplete: 'off', 'data-keep': 'item-conf' })),
            h('label', { class: 'field' }, h('span', {}, 'Price ($)'), h('input', { name: 'cost', inputmode: 'decimal', value: it.cost != null ? String(it.cost) : '', placeholder: 'Optional', 'data-keep': 'item-cost' })))
        : null,
      kind === 'idea' ? h('label', { class: 'field' }, h('span', {}, 'Link'), h('input', { name: 'url', type: 'url', value: d.url || '', placeholder: 'https://…', 'data-keep': 'item-url' })) : null,
      kind !== 'expense' ? h('label', { class: 'field' }, h('span', {}, 'Notes'), h('textarea', { name: 'notes', rows: 2, value: d.notes || '', 'data-keep': 'item-notes' })) : null,
      kind === 'booking'
        ? h('div', { class: 'field' },
            h('span', {}, 'Ticket or confirmation (PDF or photo)'),
            d.attachment_path ? h('label', { class: 'check-row small' }, h('input', { type: 'checkbox', name: 'remove_file' }), h('span', {}, `Remove “${d.attachment_name || 'attachment'}”`)) : null,
            h('input', { type: 'file', name: 'file', accept: 'application/pdf,image/*' }))
        : null,
      h('div', { class: 'sheet-actions' },
        existing
          ? h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => { state.editingItem = null; state.tripItems = state.tripItems.filter((x) => x.id !== existing.id); render(); save(() => store.deleteTripItem(existing.id)); },
            }, icon('trash', 'icon tiny'), 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, 'Save'))));
}

function TripRefCard(m) {
  const t = state.trips.find((x) => x.id === m.ref_id);
  if (!t) return h('div', { class: 'ref-card gone' }, 'This trip was deleted');
  return h('a', { class: 'ref-card trip-ref', href: '#trip-' + t.id },
    h('span', { class: 'ref-band', style: tripBanner(t) }),
    h('span', { class: 'ref-kind' }, icon('trips', 'icon tiny'), 'Trip'),
    h('span', { class: 'ref-title' }, t.name),
    h('span', { class: 'ref-meta' }, [t.destination, tripWhen(t), tripCountdown(t)].filter(Boolean).join(' · ')));
}

// ---------- calendar: jump to any month, search ----------
function PeriodNav(label, onPrev, onNext, showToday, prevLabel = 'Earlier', nextLabel = 'Later') {
  return h('div', { class: 'month-nav' },
    h('button', { class: 'icon-btn', 'aria-label': prevLabel, onclick: onPrev }, '‹'),
    h('div', { class: 'nav-mid' },
      h('button', { class: 'jump-btn', onclick: openJump, 'aria-label': `${label}. Choose another month` }, label, h('span', { class: 'caret', 'aria-hidden': 'true' }, '▾')),
      showToday ? h('button', { class: 'link today-link', onclick: () => jumpTo(todayISO()) }, 'Today') : null),
    h('button', { class: 'icon-btn', 'aria-label': nextLabel, onclick: onNext }, '›'));
}

function currentViewMonth() {
  const t = todayISO();
  if (state.calView === 'month') return state.calMonth;
  if (state.calView === 'week') return addDays(state.calWeek || weekStartOf(t), 3).slice(0, 7);
  return (state.agendaFrom || t).slice(0, 7);
}

function openJump() {
  state.jumpYear = Number(currentViewMonth().slice(0, 4));
  state.jumpOpen = true;
  render();
}

function jumpTo(iso) {
  state.jumpOpen = false;
  state.calMonth = iso.slice(0, 7);
  state.calSelected = iso;
  state.calWeek = weekStartOf(iso);
  state.agendaFrom = iso === todayISO() ? null : iso;
  scheduleRefresh();
  render();
  window.scrollTo(0, 0);
}

function JumpSheet() {
  const close = () => { state.jumpOpen = false; render(); };
  const y = state.jumpYear;
  const cur = currentViewMonth();
  const nowMonth = todayISO().slice(0, 7);
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Go to month' },
      h('div', { class: 'sheet-head' },
        h('h2', {}, 'Go to'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'year-row' },
        h('button', { class: 'icon-btn', 'aria-label': 'Previous year', onclick: () => { state.jumpYear--; render(); } }, '‹'),
        h('b', { class: 'year-label' }, String(y)),
        h('button', { class: 'icon-btn', 'aria-label': 'Next year', onclick: () => { state.jumpYear++; render(); } }, '›')),
      h('div', { class: 'month-pick' },
        [...Array(12)].map((_, i) => {
          const key = `${y}-${pad2(i + 1)}`;
          return h('button', {
              class: 'mp' + (key === cur ? ' on' : '') + (key === nowMonth ? ' now' : ''),
              onclick: () => jumpTo(key === nowMonth ? todayISO() : `${key}-01`),
            }, new Date(y, i, 1).toLocaleDateString(undefined, { month: 'short' }));
        })),
      h('label', { class: 'field' }, h('span', {}, 'Or pick a date'),
        h('input', { type: 'date', onchange: (e) => { if (e.target.value) jumpTo(e.target.value); } })),
      h('div', { class: 'sheet-actions' },
        h('span', {}),
        h('button', { class: 'btn primary', onclick: () => jumpTo(todayISO()) }, 'Today'))));
}

async function runSearch(e) {
  e.preventDefault();
  const q = e.target.elements.q.value.trim();
  state.searchQ = q;
  if (q.length < 2) { state.searchResults = null; render(); return; }
  state.searching = true;
  render();
  try {
    const found = await store.searchEvents(q);
    const n = q.toLowerCase();
    const trips = tripEvents().filter((x) => x.title.toLowerCase().includes(n) || (x.location || '').toLowerCase().includes(n));
    state.searchResults = [...found, ...trips].filter((x) => state.layers[ownerKey(x)]);
  } catch (err) {
    showToast('Search failed: ' + (err.message || err));
    state.searchResults = [];
  }
  state.searching = false;
  render();
}

function SearchSheet() {
  const close = () => { state.searchOpen = false; render(); };
  const res = state.searchResults;
  const today = todayISO();
  const dayOf = (e) => (e.all_day ? e.starts_at.slice(0, 10) : isoDate(new Date(e.starts_at)));
  const upcoming = res ? res.filter((e) => dayOf(e) >= today).sort((a, b) => a.starts_at.localeCompare(b.starts_at)) : [];
  const past = res ? res.filter((e) => dayOf(e) < today).sort((a, b) => b.starts_at.localeCompare(a.starts_at)) : [];
  const row = (e) => {
    const d = dayOf(e);
    const [yy] = d.split('-').map(Number);
    return h('li', {},
      h('button', {
          class: 'search-hit',
          onclick: () => { state.searchOpen = false; jumpTo(d); if (state.calView === 'agenda') state.agendaFrom = d === today ? null : d; },
        },
        h('span', { class: 'ev-bar', style: `background:${eventColor(e)}` }),
        h('span', { class: 'hit-date' },
          h('b', {}, shortDate(d)),
          h('span', { class: 'muted' }, yy !== new Date().getFullYear() ? String(yy) : new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' }))),
        h('span', { class: 'ev-main' },
          h('span', { class: 'ev-title' }, e.title),
          h('span', { class: 'ev-sub' }, [eventTimeLabel(e, d), ownerLabel(e), e.location].filter(Boolean).join(' · ')))));
  };
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet search-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Search events' },
      h('div', { class: 'sheet-head' },
        h('h2', {}, 'Search events'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('form', { class: 'add-task', onsubmit: runSearch },
        h('input', { name: 'q', type: 'search', placeholder: 'e.g. dentist, Mom, Disney', value: state.searchQ, 'data-keep': 'cal-search', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search events' }),
        h('button', { class: 'btn primary', 'aria-label': 'Search' }, icon('search'))),
      state.searching ? h('p', { class: 'muted' }, 'Searching…')
        : res == null ? h('p', { class: 'muted small' }, 'Searches every event, past and upcoming, by name or place. Tap a result to jump to that date.')
        : !res.length ? h('p', { class: 'empty' }, `No events match “${state.searchQ}”.`)
        : [
            upcoming.length ? [h('h3', { class: 'theme-group' }, `Upcoming (${upcoming.length})`), h('ul', { class: 'search-list' }, upcoming.map(row))] : null,
            past.length ? [h('h3', { class: 'theme-group' }, `Past (${past.length})`), h('ul', { class: 'search-list' }, past.map(row))] : null,
          ]));
}

// A fresh open of the app starts on Home (not the last tab used).
// Kept: reloads, a tapped message notification, and returning from Google sign-in.
function startOnHome() {
  try {
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const type = nav ? nav.type : 'navigate';
    const params = new URLSearchParams(location.search);
    const fromNotification = params.get('from') === 'notification';
    if (params.has('from')) history.replaceState(null, '', location.pathname + location.hash);
    let pendingGoogle = false;
    try { pendingGoogle = !!localStorage.getItem('homebase-gcal-return'); } catch {}
    const signingIn = /access_token|error_description/.test(location.hash) || params.has('code') || params.has('error_description');
    if (signingIn) state.signingIn = true;
    // A quick reload keeps your page; reopening the app (or a browser restoring its tabs) starts on Home.
    const lastActive = Number(localStorage.getItem('homebase-last-active') || 0);
    const quickReload = (type === 'reload' || type === 'back_forward') && Date.now() - lastActive < 2 * 60 * 1000;
    if (quickReload || fromNotification || pendingGoogle || signingIn) return;
    if (location.hash && location.hash !== '#home') history.replaceState(null, '', location.pathname + '#home');
  } catch {}
}

// Date pickers start on the current year, so a January trip is easy to save as last January.
function warnIfPastTrip(t, prevStatus) {
  if (!t || !t.starts_on) return;
  const end = t.ends_on || t.starts_on;
  if (t.status === 'done') {
    // Marked Done, but the trip hasn't finished yet: it would drop off Home and move to Past.
    if (end < todayISO()) return;
    const back = prevStatus && prevStatus !== 'done' ? prevStatus : 'booked';
    showToast(`Heads up: “${t.name}” is marked Done, but it ${t.starts_on > todayISO() ? 'hasn’t happened yet' : 'is still going'}.`, {
      label: `Change to ${statusLabel(back)}`,
      run: () => {
        const tr = state.trips.find((x) => x.id === t.id);
        if (tr) tr.status = back;
        save(() => store.updateTrip(t.id, { status: back }));
      },
    });
    return;
  }
  if (end >= todayISO()) return;
  const bump = (iso) => (iso ? String(Number(iso.slice(0, 4)) + 1) + iso.slice(4) : iso);
  const next = { starts_on: bump(t.starts_on), ends_on: bump(t.ends_on) };
  showToast(`Heads up: ${tripWhen(t)}, ${t.starts_on.slice(0, 4)} is in the past.`, {
    label: `Make it ${next.starts_on.slice(0, 4)}`,
    run: () => {
      const tr = state.trips.find((x) => x.id === t.id);
      if (tr) Object.assign(tr, next);
      save(() => store.updateTrip(t.id, next));
    },
  });
}

// Live, shrunken copy of the Home screen shown while editing the layout.
// Matches the device: a phone preview on phones, a laptop with the computer layout on computers.
const isDesktopLayout = () => { try { return matchMedia('(min-width: 820px)').matches; } catch { return false; } };
let previewMqBound = false;
function bindPreviewResize() {
  if (previewMqBound) return;
  previewMqBound = true;
  try { matchMedia('(min-width: 820px)').addEventListener('change', () => { if (state.homeEditing) render(); }); } catch {}
}

function HomePreview(layout, greet) {
  bindPreviewResize();
  const ids = layout.order.filter((id) => HOME_CARDS[id] && !layout.hidden.includes(id));
  const sections = ids.length
    ? h('div', { class: 'grid home-grid' }, ids.map((id) => HOME_CARDS[id].render()))
    : h('p', { class: 'empty' }, 'Everything is hidden.');
  const header = h('header', { class: 'top' }, h('div', {}, h('h1', {}, `${greet}, ${state.me.name}`)));

  if (isDesktopLayout()) {
    return h('section', { class: 'home-preview-wrap is-desktop' },
      h('h3', { class: 'theme-group' }, 'Preview · computer'),
      h('div', { class: 'laptop', role: 'img', 'aria-label': 'Preview of your Home screen on a computer' },
        h('div', { class: 'laptop-screen' },
          h('div', { class: 'preview-zoom pv-desktop', inert: true, 'aria-hidden': 'true' },
            h('aside', { class: 'pv-side' },
              h('div', { class: 'pv-brand' }, icon('logo', 'icon brand-icon'), h('span', {}, APP)),
              TABS.map(([id, label]) => h('div', { class: 'pv-nav' + (id === 'home' ? ' active' : '') }, icon(id), h('span', {}, label)))),
            h('div', { class: 'pv-main' }, h('div', { class: 'page' }, header, sections)))),
        h('div', { class: 'laptop-base' })));
  }
  return h('section', { class: 'home-preview-wrap' },
    h('h3', { class: 'theme-group' }, 'Preview · phone'),
    h('div', { class: 'phone-frame', role: 'img', 'aria-label': 'Preview of your Home screen on a phone' },
      h('div', { class: 'phone-screen' },
        h('div', { class: 'preview-zoom pv-phone', inert: true, 'aria-hidden': 'true' }, header, sections))));
}

// ---------- About ----------
const APP_UPDATED = '2026-12-13';
const ABOUT_SECTIONS = [
  { icon: 'home', title: 'Home', intro: 'Your day at a glance as soon as you open the app.', points: [
    'To-dos due today or overdue, and how many open tasks each of you has',
    'The latest message, today’s plans for both of you, and a countdown to your next trip',
    'This week at a glance: each day’s events and tasks due; tap a day to open it in the calendar',
    'Current weather for your town with a little buddy dressed for it (mouse, monkey, piglet or puppy); tap it for the next 12 hours, the 7-day forecast and to pick your buddy',
    'Always opens on Home when you start the app or sign back in',
    'Rearrange or hide sections with Edit Home, with a live preview for phone or computer',
  ] },
  { icon: 'calendar', title: 'Calendar', intro: 'Both of your schedules in one place, plus a shared “Ours” calendar.', points: [
    'Agenda, Week (a paper-planner layout with shared weekly notes) and Month views',
    'Your events, hers, and shared “Ours” events in their own colours; tap Me / Her / Ours / To-dos to show or hide them',
    'Connect Google Calendar and tick the calendars to show; a shared Family calendar can show as “Ours”',
    'Add, edit and delete Google Calendar events right from Home Base; they sync to your phone’s calendar too',
    'Add events for either of you or both, including all-day and multi-day',
    '“Free time” finds when you’re both free; search finds any event, past or upcoming',
    'Jump to any month or year in a tap; trips appear automatically',
  ] },
  { icon: 'calendar', title: 'How the calendar works', intro: 'Where a new event is saved, and who can change it.', points: [
    'When you add an event, “Save to” picks where it’s kept. It appears once you’ve connected a Google calendar you can edit',
    'Home Base: the event is kept in the app and shows on both phones right away. Tap it to edit or delete it',
    'A Google calendar: the event goes straight to Google, so it’s on your phone’s calendar too. Editing or deleting it here changes it in Google as well',
    'Events added in Google itself show up here within about 15 minutes',
    'Tap a Google event to see it. Edit is there for your own calendars that Google lets you change, and for any calendar shared as “Ours”',
    'Her own Google events are view only for you, and yours are for her; change those in Google Calendar',
  ] },
  { icon: 'todo', title: 'To-do', intro: 'Shared lists that stay in sync on both phones.', points: [
    'As many lists as you like (Groceries, House, Errands…)',
    'Due dates, notes, and who it’s for: you, her or either',
    'Repeating tasks (daily, weekdays, weekly, monthly, yearly) that move to the next date when ticked, with Undo',
    'Filter by Mine, Hers or Either; send any task into the chat',
    'A daily reminder notification for what’s due, at the time you choose',
  ] },
  { icon: 'trips', title: 'Trips', intro: 'Everything for a trip in one place, from idea to unpacking.', points: [
    'Plan: a day-by-day itinerary with times and map links',
    'Bookings: flights, hotels, cars and tickets with confirmation numbers and attached PDF or photo tickets',
    'Packing: shared and personal checklists with progress and a one-tap starter list',
    'Budget: planned vs spent by category; Ideas: places and links to move into the plan',
    'Countdown on Home, trip dates on the calendar, and heads-ups for past dates or trips marked Done too early',
  ] },
  { icon: 'messages', title: 'Messages', intro: 'A private chat just for the two of you.', points: [
    'Text, links and photos, with “Seen” read receipts and an unread badge',
    'Share tasks, trips and calendar events as tappable cards',
    'Notifications on your phones when a message arrives, even with the app closed',
  ] },
  { icon: 'settings', title: 'Make it yours', intro: 'Each phone can be set up its own way.', points: [
    'Look: a genre dashboard with a cover image and three columns, or Classic (the original look), set per device in Settings',
    'Genres (each with its own light and dark themes): Hub, Glass, Journal, Minimal, Cyberpunk and Whimsical',
    'Classic themes: System, Light, Dark, Ocean, Forest, Rose, Midnight, plus Fantasy, Cyberpunk, Cozy and Meadow',
    'Your name and colour, used across the app',
    'Your own Home layout',
  ] },
  { icon: 'logo', title: 'Private by design', intro: 'Built for one household, not the public.', points: [
    'Only your two Google accounts can sign in; anyone else is turned away',
    'The database only shows your household’s data to the two of you',
    'Photos and tickets are stored privately; Google Calendar only reads the calendars you tick, and only changes an event when you do it in Home Base',
    'Installs on Android, iPhone and computers, opens on Home, and updates itself',
  ] },
];

function AboutView() {
  const updated = new Date(APP_UPDATED + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  return [
    Header('About'),
    h('section', { class: 'about-hero' },
      icon('logo', 'icon about-logo'),
      h('div', {},
        h('h2', {}, APP),
        h('p', {}, 'A private app for the two of you: a shared calendar, to-do lists, trip planning and messages, on your phones and in any browser.'),
        h('p', { class: 'muted small' }, `Last updated ${updated}${DEMO ? ' · Demo mode' : ''}`))),
    h('div', { class: 'about-grid' },
      ABOUT_SECTIONS.map((sec) =>
        h('section', { class: 'card about-card' },
          h('h2', {}, icon(sec.icon, 'icon about-icon'), sec.title),
          h('p', { class: 'about-intro' }, sec.intro),
          h('ul', { class: 'about-list' }, sec.points.map((pt) => h('li', {}, pt)))))),
    h('p', { class: 'muted small about-foot' },
      'Source code and setup guide: ',
      h('a', { href: 'https://github.com/vinny7054/home-base', target: '_blank', rel: 'noopener noreferrer', class: 'link inline' }, 'github.com/vinny7054/home-base'),
      ' · ', h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener', class: 'link inline' }, 'Privacy')),
  ];
}

// Google events you can change from Home Base: from a writable calendar you connected, or one shared as Ours.
function canEditGoogle(e) {
  if (!e || e.source !== 'google' || !e.google_calendar_id) return false;
  const gc = state.googleCals.find((c) => c.id === e.google_calendar_id);
  return !!(gc && gc.can_write && (gc.member_id === state.me.id || gc.as_ours));
}

// =====================================================================
// HUB STYLE — a Notion-inspired, desktop-first look.
// "Classic" is the original look. Each device remembers its own choice.
// =====================================================================
const STYLE_KEY = 'homebase-style';
const currentStyle = () => (document.documentElement.getAttribute('data-style') === 'classic' ? 'classic' : 'hub');
const isHub = () => currentStyle() === 'hub';

// Genres: different looks for the dashboard. Each has its own set of themes.
const GENRES = [
  { id: 'hub', name: 'Hub', theme: 'sage', desc: 'Notion-style: serif type, soft colour bands, a cover photo.',
    fonts: 'family=Lora:ital,wght@0,500;0,600;0,700;1,500&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=Josefin+Sans:wght@300;400&family=Bebas+Neue' },
  { id: 'glass', name: 'Glass', theme: 'glass-aurora', desc: 'Frosted-glass panels floating over soft colour.',
    fonts: 'family=Plus+Jakarta+Sans:wght@300;400;500;600;700' },
  { id: 'journal', name: 'Journal', theme: 'journal-cream', desc: 'A bullet journal: dotted paper, handwriting, washi tape.',
    fonts: 'family=Caveat:wght@500;700&family=Shantell+Sans:wght@400;600' },
  { id: 'minimal', name: 'Minimal', theme: 'min-snow', desc: 'Calm and quiet: light type, hairlines, lots of space.',
    fonts: 'family=Inter:wght@300;400;500;600' },
  { id: 'cyber', name: 'Cyberpunk', theme: 'cyber-neon', desc: 'Neon edges, techno type and a glowing grid.',
    fonts: 'family=Orbitron:wght@500;700;800&family=Rajdhani:wght@400;500;600;700&family=Share+Tech+Mono' },
  { id: 'whimsy', name: 'Whimsical', theme: 'whimsy-meadow', desc: 'Storybook skies and meadows, soft rounded cards.',
    fonts: 'family=Fredoka:wght@400;500;600&family=Nunito:wght@400;600;700' },
];
const genreInfo = (id) => GENRES.find((g) => g.id === id) || GENRES[0];
const currentGenre = () => genreInfo(document.documentElement.getAttribute('data-genre') || lsGet('homebase-genre') || 'hub').id;

function loadGenreFonts(id) {
  if (document.querySelector(`link[data-font="g-${id}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${genreInfo(id).fonts}&display=swap`;
  l.dataset.font = 'g-' + id;
  document.head.appendChild(l);
}

function applyStyle(style) {
  document.documentElement.setAttribute('data-style', style);
  try { localStorage.setItem(STYLE_KEY, style); } catch {}
  if (style === 'hub') {
    const g = genreInfo(lsGet('homebase-genre') || 'hub').id;
    document.documentElement.setAttribute('data-genre', g);
    loadGenreFonts(g);
  } else {
    document.documentElement.removeAttribute('data-genre');
  }
  applyTheme(savedThemeFor(style));
}

function applyGenre(id) {
  try { localStorage.setItem('homebase-genre', id); } catch {}
  applyStyle('hub');
}

function StyleCard() {
  const classic = !isHub();
  const cur = currentGenre();
  if (!classic) GENRES.forEach((g) => loadGenreFonts(g.id));
  const tile = (g) =>
    h('button', { class: 'genre-tile gp-' + g.id + (cur === g.id ? ' on' : ''), 'data-theme': g.theme, 'aria-pressed': String(cur === g.id), onclick: () => { applyGenre(g.id); render(); } },
      h('span', { class: 'gp-pic', 'aria-hidden': 'true' },
        h('span', { class: 'gp-cover' }),
        h('span', { class: 'gp-body' },
          h('span', { class: 'gp-title' }, 'Aa'),
          h('span', { class: 'gp-cols' }, h('span', {}), h('span', {}), h('span', {})))),
      h('span', { class: 'style-name' }, g.name),
      h('span', { class: 'style-desc' }, g.desc));
  return Card('Look',
    h('label', { class: 'toggle-row' },
      h('span', {}, h('b', {}, 'Classic'), h('span', { class: 'muted small block' }, 'The original simple look, with its own themes. Turn off to choose a genre.')),
      h('input', { type: 'checkbox', class: 'switch', checked: classic, onchange: (e) => { applyStyle(e.target.checked ? 'classic' : 'hub'); render(); } })),
    classic ? null : [
      h('h3', { class: 'theme-group' }, 'Genre'),
      h('div', { class: 'genre-grid' }, GENRES.map(tile)),
      h('p', { class: 'muted small' }, 'Each genre has its own themes and remembers the one you picked. Just for this device.'),
    ]);
}

// ----- cover image -----
const COVERS = [['sage', 'Sage leaves'], ['linen', 'Linen'], ['dusk', 'Dusk hills'], ['terrazzo', 'Terrazzo']];
function coverChoice() {
  let c = 'theme';
  try { c = localStorage.getItem('homebase-cover') || 'theme'; } catch {}
  return c;
}
function coverUrl() {
  const c = coverChoice();
  if (c === 'none' || c === 'theme') return null;
  if (c === 'custom') { try { return localStorage.getItem('homebase-cover-img'); } catch { return null; } }
  return `covers/${COVERS.some(([k]) => k === c) ? c : 'sage'}.svg`;
}
function setCover(c, img) {
  try {
    localStorage.setItem('homebase-cover', c);
    if (img) localStorage.setItem('homebase-cover-img', img);
  } catch { showToast('That photo is too big to keep on this device. Try a smaller one.'); return; }
  state.coverOpen = false;
  render();
}
async function uploadCover(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const blob = await shrinkImage(file, 1800, 0.8);
    setCover('custom', await blobToDataURL(blob));
  } catch (err) { showToast(err.message || 'Couldn’t use that photo'); }
}
function CoverSheet() {
  const close = () => { state.coverOpen = false; render(); };
  const cur = coverChoice();
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Change cover' },
      h('div', { class: 'sheet-head' }, h('h2', {}, 'Cover'), h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'cover-pick' },
        h('button', { class: 'cover-tile' + (cur === 'theme' ? ' on' : ''), onclick: () => setCover('theme') },
          h('div', { class: 'hub-cover-theme' }), h('span', {}, 'Match theme')),
        COVERS.map(([k, label]) =>
          h('button', { class: 'cover-tile' + (cur === k ? ' on' : ''), onclick: () => setCover(k) },
            h('img', { src: `covers/${k}.svg`, alt: '' }), h('span', {}, label)))),
      h('div', { class: 'btn-row' },
        h('label', { class: 'btn' }, 'Upload a photo…', h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', onchange: uploadCover })),
        h('button', { class: 'btn danger-text', onclick: () => setCover('none') }, 'No cover')),
      h('p', { class: 'muted small' }, 'The cover is saved on this device only.')));
}

// ----- new widgets -----
function WeekCard() {
  const t = todayISO();
  const ws = state.miniWeek || weekStartOf(t);
  const we = addDays(ws, 6);
  const evMap = eventsByDay(ws, we);
  const tasks = tasksByDay();
  const shift = (n) => { state.miniWeek = n ? addDays(ws, 7 * n) : null; scheduleRefresh(); render(); };
  const openDay = (d) => { state.calView = 'week'; jumpTo(d); location.hash = '#calendar'; };
  return h('section', { class: 'card mini-cal week-card' },
    h('div', { class: 'mini-head' },
      h('button', { class: 'mini-nav', 'aria-label': 'Previous week', onclick: () => shift(-1) }, '‹'),
      h('button', { class: 'mini-title', onclick: () => shift(0), title: 'This week' }, weekRangeLabel(ws)),
      h('button', { class: 'mini-nav', 'aria-label': 'Next week', onclick: () => shift(1) }, '›')),
    h('ol', { class: 'wk-days' },
      [...Array(7)].map((_, i) => {
        const d = addDays(ws, i);
        const evs = evMap.get(d) || [];
        const due = (tasks.get(d) || []).length;
        const dt = new Date(d + 'T12:00:00');
        return h('li', { class: 'wk-row' + (d === t ? ' today' : '') + (d < t ? ' past' : '') },
          h('button', { class: 'wk-date', onclick: () => openDay(d), 'aria-label': `Open ${dayLabel(d)} in the calendar` },
            h('span', { class: 'wk-wd' }, dt.toLocaleDateString(undefined, { weekday: 'short' })),
            h('b', { class: 'wk-num' }, String(dt.getDate()))),
          h('div', { class: 'wk-evs' },
            evs.slice(0, 3).map((e) =>
              h('button', { class: 'wk-ev', style: `--c:${eventColor(e)}`, onclick: () => openEvent(e), title: e.title },
                h('span', { class: 'wk-time' }, e.all_day ? 'All day' : fmtClock(new Date(e.starts_at)).replace(/\s?([AP])M/i, (_, x) => x.toLowerCase())),
                h('span', { class: 'wk-title' }, e.title))),
            evs.length > 3 ? h('button', { class: 'wk-more', onclick: () => openDay(d) }, `+${evs.length - 3} more`) : null,
            due ? h('span', { class: 'wk-due' }, `${due} task${due === 1 ? '' : 's'} due`) : null,
            !evs.length && !due ? h('span', { class: 'wk-free' }, 'Free') : null));
      })),
    h('a', { href: '#calendar', class: 'link', onclick: () => { state.calView = 'week'; state.calWeek = ws; } }, 'Open calendar →'));
}

function ClockCard() {
  const now = new Date();
  const parts = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).match(/(\d+):(\d+)\s*(\w+)?/) || [];
  return h('section', { class: 'card clock-card', 'aria-label': 'Clock' },
    h('div', { class: 'clock-tile' }, h('b', { class: 'clock-h' }, pad2(Number(parts[1] || now.getHours()))), h('span', { class: 'clock-ampm' }, (parts[3] || '').toUpperCase())),
    h('div', { class: 'clock-tile' }, h('b', { class: 'clock-m' }, parts[2] || pad2(now.getMinutes())), h('span', { class: 'clock-day' }, now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase())));
}
// keep the clock ticking without redrawing the page
setInterval(() => {
  const hEl = document.querySelector('.clock-h');
  if (!hEl) return;
  const now = new Date();
  const parts = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).match(/(\d+):(\d+)\s*(\w+)?/) || [];
  document.querySelectorAll('.clock-h').forEach((x) => { x.textContent = pad2(Number(parts[1])); });
  document.querySelectorAll('.clock-m').forEach((x) => { x.textContent = parts[2]; });
  document.querySelectorAll('.clock-ampm').forEach((x) => { x.textContent = (parts[3] || '').toUpperCase(); });
  document.querySelectorAll('.clock-day').forEach((x) => { x.textContent = now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase(); });
}, 15000);

function LinksCard() {
  const upcoming = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on)).slice(0, 2);
  const link = (href, ic, label, onclick) => h('li', {}, h('a', { href, class: 'qlink', onclick }, icon(ic, 'icon tiny'), h('span', {}, label)));
  return Card('Quick links',
    h('ul', { class: 'qlinks' },
      link('#calendar', 'calendar', 'Calendar'),
      state.lists.map((l) => link('#todo', 'todo', l.name, () => { state.activeList = l.id; })),
      upcoming.map((t) => link('#trip-' + t.id, 'trips', t.name)),
      link('#messages', 'messages', 'Messages'),
      link('#account', 'settings', 'Settings')));
}

function TasksTableCard() {
  const t = todayISO();
  const open = state.tasks.filter((x) => !x.done).sort(byDue).slice(0, 8);
  const total = state.tasks.filter((x) => !x.done).length;
  return Card('Get things done',
    h('div', { class: 'ntable-wrap' },
      h('table', { class: 'ntable' },
        h('thead', {}, h('tr', {},
          h('th', {}, 'Task'), h('th', { class: 'c-done' }, 'Done'), h('th', {}, 'Due'), h('th', {}, 'Who'), h('th', { class: 'c-list' }, 'List'))),
        h('tbody', {},
          open.map((x) => {
            const who = state.members.find((m) => m.id === x.assignee);
            const list = state.lists.find((l) => l.id === x.list_id);
            const late = x.due && x.due < t;
            return h('tr', {},
              h('td', {}, h('button', { class: 'tlink', onclick: () => { state.editing = x.id; render(); } }, x.title)),
              h('td', { class: 'c-done' }, h('button', { class: 'nbox', 'aria-label': `Mark “${x.title}” done`, onclick: () => toggleTask(x) })),
              h('td', { class: late ? 'late' : '' }, x.due ? fmtDue(x.due) : ''),
              h('td', {}, who ? h('span', { class: 'ntag', style: `--c:${safeColor(who.color)}` }, memberName(who)) : h('span', { class: 'ntag' }, 'Either')),
              h('td', { class: 'c-list' }, list ? h('span', { class: 'ntag plain' }, list.name) : ''));
          }),
          h('tr', { class: 'new-row' }, h('td', { colspan: 5 },
            h('button', { class: 'tlink muted', onclick: () => { state.draftTask = { title: '', list_id: state.activeList || (state.lists[0] || {}).id, assignee: null, due: null, notes: '', repeat_rule: null }; state.editing = 'new'; render(); setTimeout(() => focusKeep('ed-title'), 30); } }, '+ New')))))),
    total > open.length ? h('a', { href: '#todo', class: 'link' }, `All ${total} open tasks →`) : null);
}

// ----- hub layout (three columns) -----
const HUB_CARDS = {
  ...HOME_CARDS,
  minical: { name: 'This week', render: () => WeekCard() },
  clock: { name: 'Clock', render: () => ClockCard() },
  links: { name: 'Quick links', render: () => LinksCard() },
  tasks: { name: 'Get things done (task table)', render: () => TasksTableCard() },
};
const HUB_COLS = [['left', 'Left'], ['mid', 'Middle'], ['right', 'Right']];
const HUB_DEFAULT = { left: ['minical', 'clock', 'links'], mid: ['today', 'tasks', 'trip'], right: ['weather', 'due', 'messages', 'open'], hidden: [] };
const HUB_KEY = 'homebase-hub-layout';

function hubLayout() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(HUB_KEY) || 'null'); } catch {}
  const l = { left: [], mid: [], right: [], hidden: [] };
  const seen = new Set();
  for (const [c] of HUB_COLS) {
    for (const id of (saved && Array.isArray(saved[c]) ? saved[c] : HUB_DEFAULT[c])) {
      if (HUB_CARDS[id] && !seen.has(id)) { l[c].push(id); seen.add(id); }
    }
  }
  for (const [c] of HUB_COLS) HUB_DEFAULT[c].forEach((id, i) => { if (!seen.has(id)) { l[c].splice(Math.min(i, l[c].length), 0, id); seen.add(id); } });
  l.hidden = (saved && Array.isArray(saved.hidden) ? saved.hidden : []).filter((id) => HUB_CARDS[id]);
  return l;
}
function saveHubLayout(l) {
  try { if (l) localStorage.setItem(HUB_KEY, JSON.stringify(l)); else localStorage.removeItem(HUB_KEY); } catch {}
  render();
}
function hubColOf(l, id) { return HUB_COLS.map(([c]) => c).find((c) => l[c].includes(id)); }
function moveHub(id, dir) {
  const l = hubLayout(); const c = hubColOf(l, id); const a = l[c]; const i = a.indexOf(id), j = i + dir;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  saveHubLayout(l);
}
function moveHubCol(id, dir) {
  const l = hubLayout(); const cols = HUB_COLS.map(([c]) => c);
  const c = hubColOf(l, id); const ni = cols.indexOf(c) + dir;
  if (ni < 0 || ni >= cols.length) return;
  const i = l[c].indexOf(id);
  l[c].splice(i, 1);
  const target = l[cols[ni]];
  target.splice(Math.min(i, target.length), 0, id);
  saveHubLayout(l);
}
function toggleHub(id) {
  const l = hubLayout();
  l.hidden = l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id];
  saveHubLayout(l);
}

function HubCover(editable) {
  const url = coverUrl();
  const themed = coverChoice() === 'theme';
  return h('div', { class: 'hub-cover' + (url || themed ? '' : ' no-cover') },
    url ? h('img', { src: url, alt: '', class: 'hub-cover-img' }) : null,
    themed ? h('div', { class: 'hub-cover-theme', 'aria-hidden': 'true' }) : null,
    editable ? h('button', { class: 'cover-btn', onclick: () => { state.coverOpen = true; render(); } }, url || themed ? 'Change cover' : 'Add cover') : null);
}

function HubHomeContent(layout, { editable = false } = {}) {
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const col = (c) => h('div', { class: `hub-col hub-col-${c === 'mid' ? 'mid' : 'side'} hub-${c}` },
    layout[c].filter((id) => !layout.hidden.includes(id)).map((id) => HUB_CARDS[id].render()));
  return [
    HubCover(editable),
    h('div', { class: 'hub-title-block' },
      icon('logo', 'icon hub-page-icon'),
      h('h1', { class: 'hub-title' }, APP),
      h('p', { class: 'hub-sub' }, `${greet}, ${state.me.name} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`)),
    h('div', { class: 'hub-grid' }, col('left'), col('mid'), col('right')),
  ];
}

function HubHome() {
  const layout = hubLayout();
  if (!state.homeEditing) {
    return [
      HubHomeContent(layout, { editable: true }),
      h('button', { class: 'link muted home-edit-link', onclick: () => { state.homeEditing = true; render(); window.scrollTo(0, 0); } }, 'Edit Home'),
    ];
  }
  const row = (id, c, i, arr) => {
    const hidden = layout.hidden.includes(id);
    const ci = HUB_COLS.findIndex(([k]) => k === c);
    const nm = HUB_CARDS[id].name;
    return h('div', { class: 'home-item' + (hidden ? ' is-hidden' : '') },
      h('div', { class: 'home-tools' },
        h('b', {}, nm),
        h('button', { class: 'icon-btn', 'aria-label': `Move ${nm} to the left column`, disabled: ci === 0, onclick: () => moveHubCol(id, -1) }, '←'),
        h('button', { class: 'icon-btn', 'aria-label': `Move ${nm} up`, disabled: i === 0, onclick: () => moveHub(id, -1) }, '↑'),
        h('button', { class: 'icon-btn', 'aria-label': `Move ${nm} down`, disabled: i === arr.length - 1, onclick: () => moveHub(id, 1) }, '↓'),
        h('button', { class: 'icon-btn', 'aria-label': `Move ${nm} to the right column`, disabled: ci === HUB_COLS.length - 1, onclick: () => moveHubCol(id, 1) }, '→'),
        h('button', { class: 'btn small-btn', onclick: () => toggleHub(id) }, hidden ? 'Show' : 'Hide')));
  };
  return [
    Header('Edit Home'),
    h('p', { class: 'muted small edit-hint' }, `Move sections between columns with ← →, reorder with ↑ ↓, and Hide what you don’t need. On a phone the columns stack. Only changes this ${isDesktopLayout() ? 'computer' : 'phone'}.`),
    h('div', { class: 'hub-edit-cols' },
      HUB_COLS.map(([c, label]) =>
        h('div', { class: 'hub-edit-col' },
          h('h3', { class: 'theme-group' }, label),
          layout[c].length ? layout[c].map((id, i, arr) => row(id, c, i, arr)) : h('p', { class: 'muted small' }, 'Empty')))),
    h('div', { class: 'btn-row home-edit-actions' },
      h('button', { class: 'btn primary', onclick: () => { state.homeEditing = false; render(); } }, 'Done'),
      h('button', { class: 'btn', onclick: () => saveHubLayout(null) }, 'Reset')),
    HubPreview(layout),
  ];
}

function HubPreview(layout) {
  if (isDesktopLayout()) {
    return h('section', { class: 'home-preview-wrap is-desktop' },
      h('h3', { class: 'theme-group' }, 'Preview · computer'),
      h('div', { class: 'laptop', role: 'img', 'aria-label': 'Preview of your Home screen on a computer' },
        h('div', { class: 'laptop-screen' },
          h('div', { class: 'preview-zoom pv-desktop pv-hub', inert: true, 'aria-hidden': 'true' },
            h('aside', { class: 'pv-side' },
              h('div', { class: 'pv-brand' }, icon('logo', 'icon brand-icon'), h('span', {}, APP)),
              TABS.map(([id, label]) => h('div', { class: 'pv-nav' + (id === 'home' ? ' active' : '') }, icon(id), h('span', {}, label)))),
            h('div', { class: 'pv-main' }, h('div', { class: 'page hub-page' }, HubHomeContent(layout))))),
        h('div', { class: 'laptop-base' })));
  }
  return h('section', { class: 'home-preview-wrap' },
    h('h3', { class: 'theme-group' }, 'Preview · phone'),
    h('div', { class: 'phone-frame', role: 'img', 'aria-label': 'Preview of your Home screen on a phone' },
      h('div', { class: 'phone-screen' },
        h('div', { class: 'preview-zoom pv-phone pv-hub', inert: true, 'aria-hidden': 'true' }, HubHomeContent(layout)))));
}

// Top bar on computers: breadcrumb like Notion.
const ROUTE_LABELS = { home: 'Home', calendar: 'Calendar', todo: 'To-do', trips: 'Trips', messages: 'Messages', retire: 'Retirement', account: 'Settings', about: 'About' };
function HubTopbar() {
  const trip = state.openTrip ? state.trips.find((x) => x.id === state.openTrip) : null;
  return h('div', { class: 'hub-topbar' },
    h('a', { href: '#home', class: 'crumb' }, icon('logo', 'icon tiny'), APP),
    state.route !== 'home' ? [h('span', { class: 'crumb-sep' }, '/'), h('a', { href: '#' + state.route, class: 'crumb' }, ROUTE_LABELS[state.route] || '')] : null,
    trip ? [h('span', { class: 'crumb-sep' }, '/'), h('span', { class: 'crumb' }, trip.name)] : null,
    h('span', { class: 'crumb-right muted' }, new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })));
}

// =====================================================================
// WEATHER — Open-Meteo (free, no key). Location and units are per device.
// =====================================================================
const WX_KEY = 'homebase-weather';
const WX_CODES = {
  0: ['Clear', '☀️', '🌙'], 1: ['Mostly clear', '🌤️', '🌙'], 2: ['Partly cloudy', '⛅', '☁️'], 3: ['Cloudy', '☁️', '☁️'],
  45: ['Fog', '🌫️'], 48: ['Freezing fog', '🌫️'],
  51: ['Light drizzle', '🌦️', '🌧️'], 53: ['Drizzle', '🌦️', '🌧️'], 55: ['Heavy drizzle', '🌧️'], 56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
  61: ['Light rain', '🌦️', '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'], 66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'],
  71: ['Light snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow grains', '🌨️'],
  80: ['Showers', '🌦️', '🌧️'], 81: ['Showers', '🌧️'], 82: ['Heavy showers', '🌧️'], 85: ['Snow showers', '🌨️'], 86: ['Snow showers', '❄️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm, hail', '⛈️'], 99: ['Thunderstorm, hail', '⛈️'],
};
const wxInfo = (code, day = 1) => { const w = WX_CODES[code] || ['—', '🌡️']; return { text: w[0], icon: (!day && w[2]) || w[1] }; };

function wxPrefs() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(WX_KEY) || 'null'); } catch {}
  return { unit: 'F', ...(p || {}) };
}
function saveWxPrefs(patch) {
  const p = { ...wxPrefs(), ...patch };
  try { localStorage.setItem(WX_KEY, JSON.stringify(p)); } catch {}
  return p;
}

let wxLoading = false;
async function loadWeather(force) {
  const p = wxPrefs();
  if (!p.lat || wxLoading) return;
  const fresh = state.weather && state.weather.key === `${p.lat},${p.lon},${p.unit}` && Date.now() - state.weather.at < 20 * 60 * 1000;
  if (fresh && !force) return;
  wxLoading = true;
  try {
    const q = new URLSearchParams({
      latitude: p.lat, longitude: p.lon, timezone: 'auto', forecast_days: '7',
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation,is_day',
      hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
      temperature_unit: p.unit === 'C' ? 'celsius' : 'fahrenheit', wind_speed_unit: p.unit === 'C' ? 'kmh' : 'mph',
    });
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (!res.ok) throw new Error('Weather service error ' + res.status);
    state.weather = { key: `${p.lat},${p.lon},${p.unit}`, at: Date.now(), data: await res.json(), error: null };
  } catch (e) {
    state.weather = { ...(state.weather || {}), at: Date.now(), error: 'Couldn’t load the weather. Check your connection.' };
  }
  wxLoading = false;
  render();
}
setInterval(() => { if (state.me) loadWeather(); }, 20 * 60 * 1000);

const wxTime = (s) => new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const wxHour = (s) => new Date(s).toLocaleTimeString([], { hour: 'numeric' });

function WeatherCard() {
  const p = wxPrefs();
  if (!p.lat) {
    return Card('Weather',
      h('p', { class: 'muted small' }, 'See the current weather and forecast here.'),
      h('button', { class: 'btn primary', onclick: () => { state.weatherOpen = true; render(); } }, 'Set location'));
  }
  setTimeout(() => loadWeather(), 0);
  const w = state.weather && state.weather.data;
  if (!w || !w.current) {
    return Card('Weather', state.weather && state.weather.error ? h('p', { class: 'muted small' }, state.weather.error) : h('p', { class: 'muted small' }, 'Loading…'));
  }
  const c = w.current, dd = w.daily || {};
  const info = wxInfo(c.weather_code, c.is_day);
  return Card('Weather',
    h('button', { class: 'wx-now', onclick: () => { state.weatherOpen = true; render(); }, 'aria-label': `Weather in ${p.name}: ${Math.round(c.temperature_2m)} degrees, ${info.text}. Open forecast` },
      MouseScene(c.weather_code, c.is_day, c.temperature_2m, p.unit),
      h('span', { class: 'wx-main' },
        h('b', { class: 'wx-temp' }, `${Math.round(c.temperature_2m)}°`),
        h('span', { class: 'wx-text' }, info.text),
        dd.temperature_2m_max ? h('span', { class: 'wx-hl muted small' }, `H ${Math.round(dd.temperature_2m_max[0])}°  L ${Math.round(dd.temperature_2m_min[0])}°`) : null),
      h('span', { class: 'wx-place muted small' }, p.name)),
    h('button', { class: 'link', onclick: () => { state.weatherOpen = true; render(); } }, 'Forecast →'));
}

async function wxSearch(e) {
  e.preventDefault();
  const name = e.target.elements.city.value.trim();
  if (!name) return;
  state.wxResults = 'loading'; render();
  try {
    const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name, count: '6', language: 'en', format: 'json' }));
    const j = await res.json();
    state.wxResults = (j.results || []).map((r) => ({ name: [r.name, r.admin1, r.country_code === 'US' ? null : r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
  } catch { state.wxResults = []; showToast('Couldn’t search right now'); }
  render();
}
function wxUseHere() {
  if (!navigator.geolocation) { showToast('This browser can’t share your location'); return; }
  state.wxLocating = true; render();
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3);
    let name = 'Current location';
    try {
      const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
      const j = await r.json();
      name = [j.city || j.locality, j.principalSubdivisionCode ? j.principalSubdivisionCode.replace(/^US-/, '') : j.countryName].filter(Boolean).join(', ') || name;
    } catch {}
    state.wxLocating = false;
    wxSetPlace({ name, lat, lon });
  }, () => { state.wxLocating = false; render(); showToast('Location not shared. Search for your town instead.'); }, { timeout: 15000, maximumAge: 600000 });
}
function wxSetPlace(place) {
  saveWxPrefs(place);
  state.wxResults = null; state.wxChanging = false; state.weather = null;
  loadWeather(true);
  render();
}

function WeatherSheet() {
  const p = wxPrefs();
  const close = () => { state.weatherOpen = false; state.wxChanging = false; state.wxResults = null; render(); };
  const w = state.weather && state.weather.data;
  const picking = !p.lat || state.wxChanging;
  const body = [];
  if (picking) {
    body.push(
      h('button', { class: 'btn', onclick: wxUseHere, disabled: state.wxLocating }, state.wxLocating ? 'Finding you…' : '📍 Use my location'),
      h('form', { class: 'inline-form wx-search', onsubmit: wxSearch },
        h('label', { class: 'field grow' }, h('span', {}, 'Or search for a town or city'),
          h('input', { name: 'city', placeholder: 'e.g. Columbus', autocomplete: 'off', 'data-keep': 'wx-city' })),
        h('button', { class: 'btn primary' }, 'Search')),
      state.wxResults === 'loading' ? h('p', { class: 'muted small' }, 'Searching…')
        : Array.isArray(state.wxResults)
          ? (state.wxResults.length
              ? h('ul', { class: 'wx-results' }, state.wxResults.map((r) => h('li', {}, h('button', { class: 'tlink', onclick: () => wxSetPlace(r) }, r.name))))
              : h('p', { class: 'muted small' }, 'No places found. Try another spelling.'))
          : null,
      p.lat ? h('button', { class: 'link muted', onclick: () => { state.wxChanging = false; render(); } }, 'Cancel') : null);
  } else if (!w || !w.current) {
    body.push(h('p', { class: 'muted' }, state.weather && state.weather.error ? state.weather.error : 'Loading…'));
  } else {
    const c = w.current, d = w.daily || {}, hr = w.hourly || {};
    const info = wxInfo(c.weather_code, c.is_day);
    const nowIdx = Math.max(0, (hr.time || []).findIndex((x) => x >= (c.time || '').slice(0, 13)));
    const hours = (hr.time || []).slice(nowIdx, nowIdx + 12).map((x, i) => ({
      time: x, temp: hr.temperature_2m[nowIdx + i], code: hr.weather_code[nowIdx + i], rain: (hr.precipitation_probability || [])[nowIdx + i], day: (hr.is_day || [])[nowIdx + i],
    }));
    const lo = Math.min(...(d.temperature_2m_min || [0])), hi = Math.max(...(d.temperature_2m_max || [1]));
    const span = Math.max(1, hi - lo);
    const ws = p.unit === 'C' ? 'km/h' : 'mph';
    body.push(
      MouseScene(c.weather_code, c.is_day, c.temperature_2m, p.unit, true),
      h('div', { class: 'wx-hero' },
        h('div', {},
          h('b', { class: 'wx-temp big' }, `${Math.round(c.temperature_2m)}°${p.unit}`),
          h('p', { class: 'wx-text' }, info.text),
          d.temperature_2m_max ? h('p', { class: 'muted small' }, `High ${Math.round(d.temperature_2m_max[0])}° · Low ${Math.round(d.temperature_2m_min[0])}°`) : null)),
      h('dl', { class: 'wx-facts' },
        [['Feels like', `${Math.round(c.apparent_temperature)}°`], ['Humidity', `${Math.round(c.relative_humidity_2m)}%`],
         ['Wind', `${Math.round(c.wind_speed_10m)} ${ws}`], ['Chance of rain', d.precipitation_probability_max ? `${d.precipitation_probability_max[0] ?? 0}%` : '—'],
         ['Sunrise', d.sunrise ? wxTime(d.sunrise[0]) : '—'], ['Sunset', d.sunset ? wxTime(d.sunset[0]) : '—']]
          .map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      h('h3', { class: 'theme-group' }, 'Next 12 hours'),
      h('div', { class: 'wx-hours' }, hours.map((x, i) =>
        h('div', { class: 'wx-hour' },
          h('span', { class: 'muted small' }, i === 0 ? 'Now' : wxHour(x.time)),
          h('span', { class: 'wx-hicon', 'aria-hidden': 'true' }, wxInfo(x.code, x.day).icon),
          h('b', {}, `${Math.round(x.temp)}°`),
          h('span', { class: 'wx-rain' }, x.rain ? `${x.rain}%` : '')))),
      h('h3', { class: 'theme-group' }, '7 days'),
      h('ul', { class: 'wx-days' }, (d.time || []).map((day, i) => {
        const a = d.temperature_2m_min[i], b = d.temperature_2m_max[i];
        return h('li', {},
          h('span', { class: 'wx-dname' }, i === 0 ? 'Today' : new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })),
          h('span', { class: 'wx-dicon', title: wxInfo(d.weather_code[i]).text }, wxInfo(d.weather_code[i]).icon),
          h('span', { class: 'wx-rain' }, d.precipitation_probability_max && d.precipitation_probability_max[i] ? `${d.precipitation_probability_max[i]}%` : ''),
          h('span', { class: 'wx-lo muted' }, `${Math.round(a)}°`),
          h('span', { class: 'wx-bar' }, h('i', { style: `left:${((a - lo) / span) * 100}%;right:${100 - ((b - lo) / span) * 100}%` })),
          h('span', { class: 'wx-hi' }, `${Math.round(b)}°`));
      })),
      BuddyPicker(c.weather_code, c.is_day, c.temperature_2m, p.unit),
      h('p', { class: 'muted small' }, 'Weather by ', h('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener noreferrer', class: 'link inline' }, 'Open-Meteo'), '.'));
  }
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet wx-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Weather' },
      h('div', { class: 'sheet-head' },
        h('h2', {}, p.lat && !picking ? p.name : 'Weather location'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      body,
      p.lat && !picking ? h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: () => { state.wxChanging = true; render(); } }, 'Change location'),
        h('div', { class: 'seg-row', role: 'group', 'aria-label': 'Units' },
          ['F', 'C'].map((u) => h('button', { class: 'seg-btn' + (p.unit === u ? ' active' : ''), 'aria-pressed': String(p.unit === u), onclick: () => { saveWxPrefs({ unit: u }); state.weather = null; loadWeather(true); render(); } }, '°' + u)))) : null));
}

// ----- Weather buddies: original characters dressed for the weather -----
// Each buddy shares the same pose (body at x=160, head at y=82), so outfits fit them all.
const CRITTERS = {
  mouse: {
    name: 'Mouse', fur: '#b9b1aa', belly: '#ebe3db', skin: '#f2b3bf',
    tail: `<path d="M180 134 C 210 146 222 116 240 122 C 250 126 248 136 239 135" fill="none" stroke="#e7a9b5" stroke-width="3" stroke-linecap="round"/>`,
    earsBack: `<circle cx="133" cy="58" r="16" fill="#b9b1aa"/><circle cx="133" cy="58" r="10" fill="#f2b3bf"/><circle cx="187" cy="58" r="16" fill="#b9b1aa"/><circle cx="187" cy="58" r="10" fill="#f2b3bf"/>`,
    faceOver: `<ellipse cx="142" cy="90" rx="5" ry="3" fill="#f4a7b5" opacity=".65"/><ellipse cx="178" cy="90" rx="5" ry="3" fill="#f4a7b5" opacity=".65"/><ellipse cx="160" cy="91" rx="3.6" ry="2.8" fill="#e07b8d"/><path d="M156 95 Q160 99 164 95" fill="none" stroke="#6b5a55" stroke-width="1.4" stroke-linecap="round"/><path d="M152 92 L128 87 M152 93 L128 96 M168 92 L192 87 M168 93 L192 96" stroke="#8c817a" stroke-width=".8"/>`,
  },
  monkey: {
    name: 'Monkey', note: 'For Punch', fur: '#9c8b7b', belly: '#c9b8a6', skin: '#e3a39c',
    tail: `<path d="M179 138 q10 2 12 -6" fill="none" stroke="#8a7a6b" stroke-width="5" stroke-linecap="round"/>`,
    earsBack: `<circle cx="131" cy="84" r="9" fill="#9c8b7b"/><circle cx="131" cy="84" r="5.5" fill="#e3a39c"/><circle cx="189" cy="84" r="9" fill="#9c8b7b"/><circle cx="189" cy="84" r="5.5" fill="#e3a39c"/>`,
    faceUnder: `<path d="M142 60 Q150 52 160 58 Q170 52 178 60" fill="#8a7a6b"/><path d="M160 66 C 146 62 138 72 140 84 C 141 98 150 104 160 104 C 170 104 179 98 180 84 C 182 72 174 62 160 66 Z" fill="#e8aaa2"/>`,
    faceOver: `<ellipse cx="157" cy="91" rx="1.3" ry="1.6" fill="#7a4d48"/><ellipse cx="163" cy="91" rx="1.3" ry="1.6" fill="#7a4d48"/><path d="M155 97 Q160 100 165 97" fill="none" stroke="#7a4d48" stroke-width="1.4" stroke-linecap="round"/>`,
    carry: `<g><ellipse cx="128" cy="132" rx="11" ry="13" fill="#e0843f"/><circle cx="126" cy="114" r="9" fill="#e0843f"/><ellipse cx="126" cy="117" rx="5.5" ry="4.5" fill="#f4c69f"/><circle cx="123" cy="112" r="1.2" fill="#3b2a22"/><circle cx="129" cy="112" r="1.2" fill="#3b2a22"/><path d="M124 118 q2 1.5 4 0" stroke="#3b2a22" stroke-width="1" fill="none"/><path d="M118 124 q-6 8 -2 16 M136 124 q8 4 6 12" stroke="#cf7232" stroke-width="5" stroke-linecap="round" fill="none"/></g>`,
  },
  pig: {
    name: 'Piglet', fur: '#f5b9c4', belly: '#fbd6dd', skin: '#ee9fb0',
    tail: `<path d="M181 132 q10 -4 10 3 q0 6 -6 4 q-4 -2 0 -6 q6 -5 10 2" fill="none" stroke="#ee9fb0" stroke-width="2.5" stroke-linecap="round"/>`,
    earsBack: `<path d="M136 66 L130 44 L152 58 Z" fill="#ee9fb0"/><path d="M184 66 L190 44 L168 58 Z" fill="#ee9fb0"/><path d="M138 62 L134 50 L147 58 Z" fill="#f9cbd4"/><path d="M182 62 L186 50 L173 58 Z" fill="#f9cbd4"/>`,
    faceOver: `<ellipse cx="141" cy="91" rx="5" ry="3" fill="#ef8fa3" opacity=".6"/><ellipse cx="179" cy="91" rx="5" ry="3" fill="#ef8fa3" opacity=".6"/><ellipse cx="160" cy="93" rx="10.5" ry="7.5" fill="#f19bb0"/><ellipse cx="156.5" cy="93" rx="1.8" ry="2.8" fill="#b65a70"/><ellipse cx="163.5" cy="93" rx="1.8" ry="2.8" fill="#b65a70"/><path d="M155 103 Q160 106 165 103" fill="none" stroke="#a5566a" stroke-width="1.4" stroke-linecap="round"/>`,
  },
  dog: {
    name: 'Puppy', fur: '#d9a066', belly: '#f5e6d3', skin: '#6b4a3a',
    tail: `<path class="wxs-wag" d="M180 128 Q198 122 200 104" fill="none" stroke="#c98d55" stroke-width="6" stroke-linecap="round"/>`,
    faceUnder: `<ellipse cx="170" cy="76" rx="9" ry="8" fill="#b57a45" opacity=".75"/><ellipse cx="160" cy="94" rx="14" ry="10.5" fill="#f5e6d3"/>`,
    earsFront: `<path d="M138 64 C 124 66 120 92 128 102 C 134 108 140 96 142 84 Z" fill="#9a6338"/><path d="M182 64 C 196 66 200 92 192 102 C 186 108 180 96 178 84 Z" fill="#9a6338"/>`,
    faceOver: `<ellipse cx="160" cy="89" rx="4.6" ry="3.4" fill="#2b2523"/><path d="M160 92 V96 M154 96 Q160 101 166 96" fill="none" stroke="#5a4036" stroke-width="1.4" stroke-linecap="round"/><path d="M158 99 q2 6 4 0" fill="#e2727f"/>`,
  },
};
const critterOf = (id) => CRITTERS[id] || CRITTERS.mouse;

function wxKind(code) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code <= 1) return 'clear';
  return 'cloudy';
}
function weatherScene(code, isDay, temp, unit, critterId) {
  const cr = critterOf(critterId);
  const kind = wxKind(code);
  const f = unit === 'C' ? temp * 9 / 5 + 32 : temp;
  const night = !isDay;
  const wet = kind === 'rain' || kind === 'storm';
  const outfit = wet ? 'rain' : kind === 'snow' || f < 40 ? 'winter' : night ? 'night' : f >= 82 && kind === 'clear' ? 'hot' : kind === 'clear' && f >= 60 ? 'sunny' : f < 62 ? 'cardigan' : 'tee';
  const SKY = {
    clear: night ? ['#1d2a52', '#3d4c80'] : ['#8fcdf3', '#dff1fc'], cloudy: night ? ['#262f4a', '#4a5470'] : ['#b3c1cf', '#e6ebf0'],
    rain: night ? ['#222a3a', '#46506a'] : ['#8796a6', '#cbd3db'], storm: ['#4a5262', '#8a93a0'],
    snow: night ? ['#2a3550', '#5a6886'] : ['#c4d3e2', '#eef3f8'], fog: night ? ['#3a4150', '#6a7180'] : ['#cfd4d8', '#eef0f1'],
  }[kind];
  const ground = kind === 'snow' ? (night ? '#c9d3e6' : '#f6f9fc') : night ? '#4d6a4a' : wet ? '#7fa274' : '#9cc58a';
  const cloud = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><circle cx="0" cy="0" r="12"/><circle cx="14" cy="-6" r="15"/><circle cx="30" cy="0" r="11"/><rect x="-12" y="0" width="54" height="11" rx="5.5"/></g>`;
  const cloudC = night ? '#6b7593' : kind === 'storm' ? '#7b8390' : wet ? '#9aa6b2' : '#ffffff';
  let back = '';
  if (kind === 'clear' || (kind === 'cloudy' && code === 2)) {
    back += night
      ? `<circle cx="262" cy="36" r="14" fill="#f6e9b8"/><circle cx="269" cy="31" r="12" fill="${SKY[0]}"/>` + [[40, 30], [90, 18], [130, 40], [200, 22], [300, 60], [60, 66], [230, 70]].map(([x, y], i) => `<circle class="wxs-star" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="1.4" fill="#fff8d6"/>`).join('')
      : `<circle cx="262" cy="38" r="26" fill="#ffd45c" opacity=".25"/><circle class="wxs-sun" cx="262" cy="38" r="16" fill="#ffd45c"/>`;
  }
  if (kind !== 'clear') back += cloud(40, 34, 1, cloudC) + cloud(226, 28, 1.15, cloudC) + (kind === 'cloudy' && code === 2 ? '' : cloud(120, 18, .8, cloudC));
  if (kind === 'storm') back += `<path class="wxs-bolt" d="M246 46 l-10 20 h9 l-7 18 l18 -24 h-9 l7 -14 z" fill="#ffd93b"/>`;
  if (wet) back += [...Array(16)].map((_, i) => `<line class="wxs-drop" style="animation-delay:${(i * 0.13) % 1}s" x1="${12 + i * 19}" y1="${44 + (i % 4) * 9}" x2="${8 + i * 19}" y2="${54 + (i % 4) * 9}" stroke="#dbe7f2" stroke-width="1.6" stroke-linecap="round"/>`).join('');
  if (kind === 'snow') back += [...Array(18)].map((_, i) => `<circle class="wxs-flake" style="animation-delay:${(i * 0.37) % 3}s" cx="${10 + i * 17.5}" cy="${30 + (i % 5) * 12}" r="${i % 3 ? 2 : 2.6}" fill="#fff"/>`).join('');
  if (kind === 'fog') back += `<g fill="#fff" opacity=".55"><rect x="0" y="62" width="200" height="9" rx="4.5"/><rect x="120" y="82" width="200" height="9" rx="4.5"/><rect x="20" y="104" width="150" height="8" rx="4"/></g>`;

  const fur = cr.fur, skin = cr.skin, ink = '#2b2523';
  const coat = { rain: '#f2c230', winter: '#4f7cac', cardigan: '#8fb3a0', night: '#9fb0e6' }[outfit];
  const sleeve = coat || fur;
  const leftHandBusy = !!cr.carry;
  let m = cr.tail || '';
  if (outfit === 'rain') m += `<ellipse cx="160" cy="80" rx="35" ry="32" fill="#f2c230"/>`;
  m += cr.earsBack || '';
  m += `<ellipse cx="160" cy="123" rx="22" ry="24" fill="${fur}"/>`;
  if (coat) {
    m += `<path d="M138 116 Q138 98 160 98 Q182 98 182 116 L184 140 Q160 150 136 140 Z" fill="${coat}"/>`;
    if (outfit === 'cardigan') m += `<path d="M152 100 L160 128 L168 100 Z" fill="#efe7dc"/><circle cx="160" cy="133" r="1.8" fill="#5d7a6a"/><circle cx="160" cy="140" r="1.8" fill="#5d7a6a"/>`;
    else if (outfit === 'night') m += `<path d="M140 112 H180 M139 122 H181 M138 132 H182" stroke="#fff" stroke-width="3" opacity=".6"/>`;
    else m += `<line x1="160" y1="102" x2="160" y2="145" stroke="#00000022" stroke-width="1.5"/><circle cx="165" cy="114" r="2" fill="#00000040"/><circle cx="165" cy="126" r="2" fill="#00000040"/><circle cx="165" cy="138" r="2" fill="#00000040"/>`;
  } else {
    m += `<ellipse cx="160" cy="128" rx="14" ry="16" fill="${cr.belly}"/>`;
    if (outfit === 'tee' || outfit === 'sunny' || outfit === 'hot') m += `<path d="M139 112 Q139 100 160 100 Q181 100 181 112 L181 126 Q160 132 139 126 Z" fill="${outfit === 'hot' ? '#f28b6b' : '#f3d36b'}"/>`;
  }
  if (outfit === 'rain') m += `<ellipse cx="160" cy="151" rx="34" ry="5" fill="#a9c3d6" opacity=".8"/><rect x="142" y="138" width="14" height="12" rx="3" fill="#d9472f"/><rect x="164" y="138" width="14" height="12" rx="3" fill="#d9472f"/>`;
  else if (outfit === 'winter') m += `<rect x="142" y="139" width="14" height="10" rx="4" fill="#6b4a3a"/><rect x="164" y="139" width="14" height="10" rx="4" fill="#6b4a3a"/>`;
  else m += `<ellipse cx="150" cy="147" rx="8" ry="4" fill="${skin}"/><ellipse cx="170" cy="147" rx="8" ry="4" fill="${skin}"/>`;
  m += `<ellipse cx="139" cy="121" rx="6" ry="11" transform="rotate(18 139 121)" fill="${sleeve}"/><ellipse cx="181" cy="121" rx="6" ry="11" transform="rotate(-18 181 121)" fill="${sleeve}"/>`;
  const hand = outfit === 'winter' ? '#d9534f' : skin;
  m += `<circle cx="135" cy="131" r="${outfit === 'winter' ? 5.5 : 4.2}" fill="${hand}"/><circle cx="185" cy="131" r="${outfit === 'winter' ? 5.5 : 4.2}" fill="${hand}"/>`;
  if (outfit === 'winter') m += `<rect x="135" y="100" width="50" height="11" rx="5.5" fill="#d9534f"/><rect x="166" y="104" width="10" height="24" rx="3" fill="#d9534f"/><path d="M166 112 h10 M166 119 h10" stroke="#f3efe8" stroke-width="2.5"/>`;
  m += `<ellipse cx="160" cy="82" rx="28" ry="25" fill="${fur}"/>`;
  m += cr.faceUnder || '';
  m += outfit === 'sunny' || outfit === 'hot'
    ? `<rect x="141" y="75" width="15" height="10" rx="4" fill="${ink}"/><rect x="164" y="75" width="15" height="10" rx="4" fill="${ink}"/><path d="M156 79 H164" stroke="${ink}" stroke-width="2"/><path d="M144 77 l4 0" stroke="#fff" stroke-width="1.4" opacity=".7"/>`
    : night && outfit !== 'rain' && outfit !== 'winter'
      ? `<path d="M146 81 Q150 84 154 81 M166 81 Q170 84 174 81" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`
      : `<ellipse cx="150" cy="80" rx="3.4" ry="4.2" fill="${ink}"/><ellipse cx="170" cy="80" rx="3.4" ry="4.2" fill="${ink}"/><circle cx="151.2" cy="78.4" r="1.2" fill="#fff"/><circle cx="171.2" cy="78.4" r="1.2" fill="#fff"/>`;
  m += cr.faceOver || '';
  m += cr.earsFront || '';
  if (outfit === 'winter') m += `<path d="M134 70 Q134 44 160 44 Q186 44 186 70 Z" fill="#d9534f"/><rect x="132" y="64" width="56" height="9" rx="4.5" fill="#b8403c"/><circle cx="160" cy="42" r="6.5" fill="#f3efe8"/>`;
  if (outfit === 'sunny' || outfit === 'hot') m += `<ellipse cx="160" cy="62" rx="44" ry="8" fill="#e8c37a"/><path d="M140 62 Q140 43 160 43 Q180 43 180 62 Z" fill="#f0d08f"/><rect x="140" y="55" width="40" height="5" fill="#d0675a"/>`;
  if (outfit === 'night') m += `<path d="M136 66 Q150 34 198 38 Q180 48 184 66 Z" fill="#6c7fd1"/><circle cx="199" cy="38" r="5" fill="#fff"/><rect x="134" y="61" width="52" height="8" rx="4" fill="#fff"/>`;
  if (outfit === 'rain') m += `<path d="M194 40 L194 129" stroke="#5b4b46" stroke-width="2.5"/><path d="M194 129 q0 7 -6 6.5" fill="none" stroke="#5b4b46" stroke-width="2.5" stroke-linecap="round"/><circle cx="188" cy="131" r="4.2" fill="${skin}"/><path d="M144 42 Q194 -6 244 42 Q231 35 219 42 Q207 35 194 42 Q181 35 169 42 Q157 35 144 42 Z" fill="#e35d6a"/><path d="M194 42 V2 M169 42 Q178 10 194 2 M219 42 Q210 10 194 2" fill="none" stroke="#c9434f" stroke-width="1.5"/>`;
  if (outfit === 'hot' && !leftHandBusy) m += `<path d="M130 128 L140 128 L135 143 Z" fill="#d9a35b"/><circle cx="135" cy="124" r="6.5" fill="#f6a8c0"/>`;
  if (kind === 'fog' && !leftHandBusy) m += `<circle cx="131" cy="140" r="16" fill="#fff3b0" opacity=".55"/><path d="M135 131 V133" stroke="#5b4b46" stroke-width="2"/><rect x="125" y="133" width="12" height="15" rx="3" fill="#e9b949" stroke="#5b4b46" stroke-width="1.5"/>`;
  m += cr.carry || '';
  const gid = `wxsky-${kind}-${night ? 'n' : 'd'}`;
  return `<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="presentation">
<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[0]}"/><stop offset="1" stop-color="${SKY[1]}"/></linearGradient></defs>
<rect width="320" height="160" fill="url(#${gid})"/>${back}
<path d="M0 140 Q80 128 160 137 T320 132 V160 H0 Z" fill="${ground}"/>
<g class="wxs-mouse">${m}</g></svg>`;
}
function MouseScene(code, isDay, temp, unit, big) {
  const el = h('div', { class: 'wx-scene' + (big ? ' big' : ''), 'aria-hidden': 'true' });
  el.innerHTML = weatherScene(code, isDay, temp, unit, wxPrefs().critter);
  return el;
}
function BuddyPicker(code, isDay, temp, unit) {
  const cur = wxPrefs().critter || 'mouse';
  return [
    h('h3', { class: 'theme-group' }, 'Weather buddy'),
    h('div', { class: 'buddy-grid' }, Object.entries(CRITTERS).map(([id, c]) => {
      const pic = h('span', { class: 'buddy-pic', 'aria-hidden': 'true' });
      pic.innerHTML = weatherScene(code, isDay, temp, unit, id);
      return h('button', { class: 'buddy' + (cur === id ? ' on' : ''), 'aria-pressed': String(cur === id), onclick: () => { saveWxPrefs({ critter: id }); render(); } },
        pic, h('span', { class: 'buddy-name' }, c.name), c.note ? h('span', { class: 'buddy-note' }, c.note) : null);
    })),
  ];
}

// =====================================================================
// RETIREMENT
// =====================================================================
const RT_LOC = [
  { n: 'Montevideo, Uruguay', living: 2200, hPre: 200, h65: 200, tax: 12 },
  { n: 'Santiago, Chile', living: 1800, hPre: 300, h65: 300, tax: 12 },
  { n: 'Buenos Aires, Argentina', living: 1800, hPre: 250, h65: 250, tax: 12 },
  { n: 'Chiang Mai, Thailand', living: 1500, hPre: 200, h65: 250, tax: 12 },
  { n: 'New York City, USA', living: 4500, hPre: 900, h65: 450, tax: 15 },
];
const rtCouple = (L) => Math.round(L.living * 1.5 / 50) * 50;
const RT_ADV = [
  ['age', 'Current age'], ['b403', '403(b) balance now ($)'], ['roth', 'Roth IRA balance now ($)'],
  ['rothC', 'Roth contributions per year now ($)'], ['salary', 'Salary now ($)'], ['c0', '403(b) contribution now (%)'],
  ['cInc', 'Contribution increase per year (%)'], ['cCap', 'Contribution cap (% of salary)'], ['raise', 'Raise after inflation, next 2 years (%)'],
  ['ret', 'Investment return after inflation (%)'], ['ssCut', 'Social Security cut per year stopped before 62 (%)'], ['ss67', 'Social Security at 67, SSA estimate ($/mo)'],
  ['p55', 'Pension if retiring at 55 ($/mo)'], ['p60', 'Pension if retiring at 60 ($/mo)'], ['p65', 'Pension if retiring at 65 ($/mo)'],
  ['lim403', '403(b) yearly limit, 50+ ($)'], ['limRoth', 'Roth IRA yearly limit, 50+ ($)'],
];
const RT_DEF = {
  age: 50, b403: 50000, roth: 0, rothC: 0, salary: 60000, c0: 6, cInc: 0, cCap: 15, raise: 0, ret: 4, ssCut: 1.5, ss67: 2000,
  p55: 0, p60: 0, p65: 0, lim403: 32500, limRoth: 8600, retire: 62, ssAge: 67, living: null, x403: 0, xRoth: 0, sample: true,
};
const rtUsd = (v) => '$' + Math.round(v).toLocaleString('en-US');
const rtBig = (v) => (v >= 999500 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 10000 ? '$' + Math.round(v / 1000) + 'k' : rtUsd(v));

function rtPension(a, p) {
  if (a >= 65) return p.p65;
  if (a >= 60) return p.p60 + (p.p65 - p.p60) * (a - 60) / 5;
  if (a >= 55) return p.p55 + (p.p60 - p.p55) * (a - 55) / 5;
  return 0;
}
function rtSocial(p) {
  const m = (67 - p.ssAge) * 12;
  const f = p.ssAge < 67 ? 1 - (Math.min(36, m) * 5 / 900 + Math.max(0, m - 36) * 5 / 1200) : 1 + 0.08 * (p.ssAge - 67);
  return p.ss67 * (1 - p.ssCut / 100 * Math.max(0, 62 - p.retire)) * f;
}
function rtDraw(s, spend, gross, t) {
  const need = Math.max(0, (spend - gross * (1 - t)) * 12);
  const w4 = Math.min(s.e, need / (1 - t));
  const wR = Math.min(s.f, need - w4 * (1 - t));
  return { w4, wR, sh: Math.max(0, need - w4 * (1 - t) - wR), inc: gross * (1 - t) + (w4 * (1 - t) + wR) / 12 };
}
function rtMine(p, L) {
  const r = p.ret / 100, t = L.tax / 100, pen = rtPension(p.retire, p), ss = rtSocial(p), y0 = new Date().getFullYear();
  const s = { e: p.b403, f: p.roth };
  let out = null, atRet = null;
  const rows = [];
  for (let a = p.age + 1; a <= 95; a++) {
    const w = a < p.retire;
    const sal = w ? p.salary * (1 + p.raise / 100) ** Math.min(a - p.age, 2) : 0;
    const c4 = w ? Math.min(sal * Math.min((p.c0 + p.cInc * (a - p.age - 1)) / 100, p.cCap / 100) + p.x403, p.lim403) : 0;
    const cR = w ? Math.min(p.rothC + p.xRoth, p.limRoth) : 0;
    const spend = w ? 0 : p.living + (a >= 65 ? L.h65 : L.hPre);
    const P = w ? 0 : pen, SS = !w && a >= p.ssAge ? ss : 0;
    const d = w ? { w4: 0, wR: 0, sh: 0, inc: 0 } : rtDraw(s, spend, P + SS, t);
    if (a === p.retire) atRet = s.e + s.f;
    s.e = (s.e - d.w4 + c4) * (1 + r);
    s.f = (s.f - d.wR + cR) * (1 + r);
    if (d.sh > 1 && out === null) out = a;
    rows.push({ x: a, y: y0 + a - p.age, w, c4, cR, spend, P, SS, ...d, e: s.e, f: s.f });
  }
  return { rows, out, atRet, pen, ss, left: s.e + s.f };
}
const rtProjection = (p, res) => ({
  b403: p.b403, roth: p.roth,
  years: res.rows.map((d) => ({ y: d.y, w: d.w ? 1 : 0, o65: d.x >= 65 ? 1 : 0, c403: Math.round(d.c4), cR: Math.round(d.cR), pen: Math.round(d.P), ss: Math.round(d.SS) })),
});
function rtCombine(projs) {
  const by = {};
  for (const pr of projs) for (const y of pr.years || []) {
    const t = (by[y.y] ||= { y: y.y, n: 0, w: 0, o65: 0, c403: 0, cR: 0, pen: 0, ss: 0 });
    t.n++; for (const k of ['w', 'o65', 'c403', 'cR', 'pen', 'ss']) t[k] += y[k];
  }
  return {
    plans: projs.length,
    b403: projs.reduce((a, x) => a + x.b403, 0), roth: projs.reduce((a, x) => a + x.roth, 0),
    years: Object.values(by).sort((a, b) => a.y - b.y),
  };
}
function rtTogether(c, living, L, ret) {
  const r = ret / 100, t = L.tax / 100, s = { e: c.b403, f: c.roth };
  let out = null, atRet = null, firstAll = null;
  const rows = [];
  for (const y of c.years.filter((y) => y.n === c.plans)) {
    const all = y.w === 0;
    if (all && firstAll === null) { firstAll = y.y; atRet = s.e + s.f; }
    const spend = all ? living + y.o65 * L.h65 + (y.n - y.o65) * L.hPre : 0;
    const P = all ? y.pen : 0, SS = all ? y.ss : 0;
    const d = all ? rtDraw(s, spend, P + SS, t) : { w4: 0, wR: 0, sh: 0, inc: 0 };
    s.e = (s.e - d.w4 + y.c403) * (1 + r);
    s.f = (s.f - d.wR + y.cR) * (1 + r);
    if (d.sh > 1 && out === null) out = y.y;
    rows.push({ x: y.y, y: y.y, w: !all, c4: y.c403, cR: y.cR, spend, P, SS, ...d, e: s.e, f: s.f });
  }
  return { rows, out, atRet, firstAll, left: s.e + s.f };
}

const rtState = () => (state.retire ||= { tab: 'mine', plan: null, hh: null, combined: null, adv: false, loaded: false });
const rtLoc = () => RT_LOC[Math.min(RT_LOC.length - 1, Math.max(0, rtState().hh?.loc ?? 0))];
const rtPlan = () => {
  const p = { ...RT_DEF, ...(rtState().plan || {}) };
  if (p.living == null) p.living = rtLoc().living;
  return p;
};
const rtHH = () => {
  const hh = { loc: 0, living: null, ...(rtState().hh || {}) };
  if (hh.living == null) hh.living = rtCouple(rtLoc());
  return hh;
};

async function rtLoad() {
  const rs = rtState();
  try {
    const [plan, hh] = await Promise.all([store.retirePlan(), store.retireHousehold()]);
    rs.plan = plan; rs.hh = hh; rs.missing = false;
    rs.combined = await store.retireCombined();
  } catch { rs.missing = true; }
  rs.loaded = true;
  if (state.route === 'retire') render();
}

let rtSaveTimer = null;
function rtSaveSoon() {
  clearTimeout(rtSaveTimer);
  rtSaveTimer = setTimeout(async () => {
    const rs = rtState(), p = rtPlan();
    try {
      if (rs.plan && !rs.plan.sample) await store.saveRetirePlan(rs.plan, rtProjection(p, rtMine(p, rtLoc())));
      if (rs.hh) await store.saveRetireHousehold(rs.hh);
      rs.combined = await store.retireCombined();
      if (rs.tab === 'together' && state.route === 'retire') render();
    } catch (e) { showToast(e.message || 'Couldn’t save your plan'); }
  }, 600);
}
function rtSet(patch) {
  const rs = rtState();
  rs.plan = { ...rtPlan(), ...patch, sample: false };
  rtSaveSoon();
}
function rtSetHH(patch) {
  const rs = rtState();
  rs.hh = { ...rtHH(), ...patch };
  rtSaveSoon();
}

function rtRefresh() {
  const old = document.getElementById('rt-out');
  if (old) old.replaceWith(rtState().tab === 'together' ? RetireTogetherOut() : RetireMineOut());
}

function rtSlider(id, label, value, min, max, step, fmt, onset) {
  return h('label', { class: 'rt-slider' },
    h('span', { class: 'rt-sl-top' }, h('span', {}, label), h('output', { id: 'rt-o-' + id }, fmt(value))),
    h('input', {
      type: 'range', id: 'rt-' + id, min, max, step, value,
      oninput: (e) => { const v = +e.target.value; document.getElementById('rt-o-' + id).textContent = fmt(v); onset(v); rtRefresh(); },
    }));
}

function RetireView() {
  const rs = rtState();
  if (!rs.loaded) { rtLoad(); return [Header('Retirement'), Empty('Loading…')]; }
  if (rs.missing) return [Header('Retirement'), Card('One more setup step', h('p', {}, 'The retirement tables aren’t in the database yet. Run the “Retirement planner” section of supabase/schema.sql in Supabase.'))];
  const partner = other();
  return [
    Header('Retirement', 'Today’s dollars. Your numbers are only visible to you.'),
    h('div', { class: 'seg-row', role: 'tablist' },
      [['mine', 'My plan'], ['together', partner ? 'Together' : 'Combined']].map(([v, l]) =>
        h('button', { class: 'seg-btn' + (rs.tab === v ? ' active' : ''), role: 'tab', 'aria-selected': String(rs.tab === v), onclick: () => { rs.tab = v; rs.adv = false; render(); } }, l))),
    rs.tab === 'together' ? RetireTogether() : RetireMine(),
  ];
}

function rtLocPicker() {
  return h('label', { class: 'field' }, h('span', {}, 'Where we retire (shared)'),
    h('select', { onchange: (e) => { const i = +e.target.value; rtSetHH({ loc: i, living: rtCouple(RT_LOC[i]) }); rtState().plan = { ...rtPlan(), living: RT_LOC[i].living }; rtSaveSoon(); render(); } },
      RT_LOC.map((l, i) => h('option', { value: i, selected: i === rtHH().loc }, l.n))));
}

function RetireMine() {
  const rs = rtState(), p = rtPlan();
  return [
    p.sample ? h('p', { class: 'rt-note' }, 'These are sample numbers. Tap the cogwheel to enter yours: balances, salary, pension and your Social Security estimate.') : null,
    h('div', { class: 'card rt-controls' },
      h('div', { class: 'rt-ctl-top' }, rtLocPicker(),
        h('button', { class: 'icon-btn rt-gear' + (rs.adv ? ' active' : ''), 'aria-label': 'My numbers and assumptions', title: 'My numbers and assumptions', 'aria-expanded': String(rs.adv), onclick: () => { rs.adv = !rs.adv; render(); } }, icon('settings'))),
      rs.adv ? h('div', { class: 'rt-adv' },
        RT_ADV.map(([k, l]) => h('label', { class: 'field' }, h('span', {}, l),
          h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: p[k], 'data-keep': 'rt-' + k,
            onchange: (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { rtSet({ [k]: v }); render(); } } })))) : null,
      h('div', { class: 'rt-sliders' },
        rtSlider('retire', 'Retire at age', p.retire, Math.max(55, p.age + 1), 70, 1, String, (v) => rtSet({ retire: v })),
        rtSlider('ssAge', 'Start Social Security at', p.ssAge, 62, 70, 1, String, (v) => rtSet({ ssAge: v })),
        rtSlider('living', 'My living costs per month', p.living, 800, 8000, 50, rtUsd, (v) => rtSet({ living: v })),
        rtSlider('x403', 'Extra into 403(b) per year', p.x403, 0, 10000, 250, rtUsd, (v) => rtSet({ x403: v })),
        rtSlider('xRoth', 'Extra into Roth IRA per year', p.xRoth, 0, 7300, 100, rtUsd, (v) => rtSet({ xRoth: v })))),
    RetireMineOut(),
  ];
}

function RetireMineOut() {
  const p = rtPlan(), L = rtLoc(), R = rtMine(p, L), where = L.n.split(',')[0];
  const comp = RT_LOC.map((l, i) => ({ l, i, r: rtMine({ ...p, living: l.living }, l) }));
  return h('div', { id: 'rt-out' },
    h('div', { class: 'card rt-head' },
      h('h2', { class: 'rt-headline' }, R.out ? `Your savings run out at ${R.out} in ${where}` : `Your savings last past 95 in ${where}`),
      h('div', { class: 'rt-figs' },
        rtFig(rtBig(R.atRet || 0), 'Saved when you retire'),
        rtFig(rtUsd((R.pen + R.ss) * (1 - L.tax / 100)), 'Monthly income once Social Security starts, after tax'),
        rtFig(rtUsd(p.living + L.hPre), 'Monthly spending, with health insurance'),
        rtFig(R.out ? 'Ran out' : rtBig(R.left), 'Left at 95')),
      rtChart(R, 'age', [[p.retire, 'Retire'], [p.ssAge, 'Social Security']])),
    Card('Compare places', h('p', { class: 'muted small' }, 'Same plan, each place’s typical costs for one person.'), rtBars(comp, 'one')),
    Card('Where the monthly money comes from', rtIncome(R, 'Age')),
    rtTable(R, 'Age'));
}

function RetireTogether() {
  const rs = rtState(), c = rs.combined, partner = other(), hh = rtHH();
  const mine = rtState().plan && !rtState().plan.sample;
  const ready = c && c.plans >= 2;
  return [
    h('div', { class: 'card rt-controls' },
      rtLocPicker(),
      h('div', { class: 'rt-sliders' },
        rtSlider('hhLiving', 'Household living costs per month (shared)', hh.living, 1000, 12000, 50, rtUsd, (v) => { rtState().hh = { ...rtHH(), living: v }; rtSaveSoon(); })),
      h('p', { class: 'muted small' }, `Typical for two in ${rtLoc().n.split(',')[0]}: about ${rtUsd(rtCouple(rtLoc()))} (an estimate: 1.5 × one person). Health insurance is added for each of you.`)),
    ready ? RetireTogetherOut()
      : Card('Waiting for both plans',
          h('p', {}, !mine ? 'Set up your own plan first in “My plan”.' : `${partner ? partner.name : 'Your partner'} hasn’t set up a plan yet. The combined view appears once you both have one.`),
          h('p', { class: 'muted small' }, 'Neither of you sees the other’s inputs. This view only gets yearly totals from both plans added together.')),
  ];
}

function RetireTogetherOut() {
  const rs = rtState(), c = rs.combined, hh = rtHH(), L = rtLoc();
  if (!c || c.plans < 2) return h('div', { id: 'rt-out' });
  const ret = rtPlan().ret;
  const R = rtTogether(c, hh.living, L, ret);
  const last = R.rows[R.rows.length - 1];
  const where = L.n.split(',')[0];
  const comp = RT_LOC.map((l, i) => ({ l, i, r: rtTogether(c, rtCouple(l), l, ret) }));
  const endY = last ? last.y : '';
  return h('div', { id: 'rt-out' },
    h('div', { class: 'card rt-head' },
      h('h2', { class: 'rt-headline' }, R.out ? `Your household savings run out in ${R.out} in ${where}` : `Your household savings last through ${endY} in ${where}`),
      h('div', { class: 'rt-figs' },
        rtFig(R.firstAll ? rtBig(R.atRet) : '—', R.firstAll ? `Saved together when you’ve both retired (${R.firstAll})` : 'You’re not both retired within this plan'),
        rtFig(last ? rtUsd((last.P + last.SS) * (1 - L.tax / 100)) : '—', 'Household monthly income in later years, after tax'),
        rtFig(rtUsd(hh.living + c.plans * L.hPre), 'Household monthly spending, with insurance'),
        rtFig(R.out ? 'Ran out' : rtBig(R.left), `Left in ${endY}`)),
      rtChart(R, 'year', R.firstAll ? [[R.firstAll, 'Both retired']] : [])),
    Card('Compare places', h('p', { class: 'muted small' }, 'Same plans, each place’s typical household costs.'), rtBars(comp, 'two')),
    Card('Where the household’s monthly money comes from', rtIncome(R, 'Year')),
    h('p', { class: 'muted small rt-foot' }, 'Years run until the older of you turns 95. Spending starts once you’ve both retired; until then the working salary is assumed to cover costs. Savings, pensions and Social Security are pooled.'),
    rtTable(R, 'Year'));
}

const rtFig = (v, l) => h('div', {}, h('b', {}, v), h('span', {}, l));

function rtBars(comp, who) {
  const rs = rtState();
  const mx = Math.max(1, ...comp.map((c) => (c.r.out ? 0 : c.r.left)));
  return h('div', { class: 'rt-bars' }, comp.map((c) =>
    h('button', { class: 'rt-bar' + (c.i === rtHH().loc ? ' on' : ''), onclick: () => { rtSetHH({ loc: c.i, living: rtCouple(c.l) }); rs.plan = { ...rtPlan(), living: c.l.living }; rtSaveSoon(); render(); } },
      h('span', { class: 'rt-bn' }, c.l.n),
      h('span', { class: 'rt-bt' },
        h('i', { class: c.r.out ? 'out' : '', style: `width:${c.r.out ? 100 : Math.max(4, c.r.left / mx * 100)}%` }),
        h('em', {}, c.r.out ? `Runs out ${who === 'two' ? 'in' : 'at'} ${c.r.out}` : rtBig(c.r.left) + ' left')))));
}

function rtIncome(R, unit) {
  const before = R.rows.find((d) => !d.w && !d.SS), after = R.rows.find((d) => !d.w && d.SS);
  const t = rtLoc().tax / 100;
  const part = (d, title) => {
    if (!d) return null;
    const segs = [['Pension', d.P * (1 - t), 'rt-c1'], ['Social Security', d.SS * (1 - t), 'rt-c2'], ['403(b)', d.w4 * (1 - t) / 12, 'rt-c3'], ['Roth', d.wR / 12, 'rt-c4']].filter((s) => s[1] > 0.5);
    const tot = Math.max(d.spend, segs.reduce((a, s) => a + s[1], 0)) || 1;
    return h('div', { class: 'rt-inc' },
      h('h3', {}, `${title} (${unit.toLowerCase()} ${d.x})`),
      h('div', { class: 'rt-stack' }, segs.map((s) => h('i', { class: s[2], style: `width:${s[1] / tot * 100}%` }))),
      h('div', { class: 'rt-keys' }, segs.map((s) => h('span', {}, h('i', { class: s[2] }), `${s[0]} ${rtUsd(s[1])}`))),
      h('p', { class: 'small' }, d.sh > 1 ? h('b', { class: 'rt-short' }, `Short ${rtUsd(d.sh / 12)} a month`) : `Covers ${rtUsd(d.spend)} of spending${d.inc - d.spend > 1 ? `, with ${rtUsd(d.inc - d.spend)} to spare` : ''}`));
  };
  return [part(before, 'Before Social Security'), part(after, 'With Social Security'), h('p', { class: 'muted small' }, 'After tax. 403(b) withdrawals fill the gap, then the Roth.')];
}

function rtTable(R, unit) {
  return h('details', { class: 'card rt-years' }, h('summary', {}, 'Year by year'),
    h('div', { class: 'rt-scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, [unit, '403(b)', 'Roth', 'Saved', 'Income /mo', 'Spending /mo', 'Short /yr'].map((x) => h('th', {}, x)))),
      h('tbody', {}, R.rows.map((d) => h('tr', { class: d.sh > 1 ? 'short' : '' },
        h('td', {}, String(d.x)), h('td', {}, rtUsd(d.e)), h('td', {}, rtUsd(d.f)),
        h('td', {}, d.w ? rtUsd(d.c4 + d.cR) : ''), h('td', {}, d.w ? '' : rtUsd(d.inc)), h('td', {}, d.w ? '' : rtUsd(d.spend)), h('td', {}, d.sh > 1 ? rtUsd(d.sh) : '')))))));
}

let rtRO = null;
function rtChart(R, unit, marks) {
  const wrap = h('div', { class: 'rt-chart' },
    h('div', { class: 'rt-legend' }, h('span', {}, h('i', { class: 'rt-c2' }), '403(b)'), h('span', {}, h('i', { class: 'rt-c4' }), 'Roth IRA'), h('span', { class: 'muted' }, unit === 'age' ? 'By age' : 'By year')));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'rt-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Savings balance over time');
  const tip = h('div', { class: 'rt-tip' });
  wrap.append(svg, tip);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, rows = R.rows;
    if (!W || !rows.length) return;
    const ml = 56, mr = 10, mt = 12, mb = 26;
    const max = Math.max(1, ...rows.map((d) => d.e + d.f)) * 1.08;
    const a0 = rows[0].x, a1 = rows[rows.length - 1].x || a0 + 1;
    const x = (a) => ml + (a - a0) / Math.max(1, a1 - a0) * (W - ml - mr), y = (v) => mt + (1 - v / max) * (H - mt - mb);
    const step = [50000, 100000, 200000, 500000, 1000000].find((s) => max / s <= 6) || 2000000;
    let g = '';
    for (let v = 0; v <= max; v += step) g += `<line x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}" class="rt-grid"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end" class="rt-ax">${v ? rtBig(v) : '$0'}</text>`;
    const tick = unit === 'age' ? 5 : 10;
    for (let a = Math.ceil(a0 / tick) * tick; a <= a1; a += tick) g += `<text x="${x(a)}" y="${H - 6}" text-anchor="middle" class="rt-ax">${a}</text>`;
    const mid = rows.map((d) => `${x(d.x)},${y(d.e)}`).join(' ');
    const top = rows.map((d) => `${x(d.x)},${y(d.e + d.f)}`).join(' ');
    g += `<polygon points="${mid} ${x(a1)},${y(0)} ${x(a0)},${y(0)}" class="rt-c2"/>`;
    g += `<polygon points="${top} ${rows.slice().reverse().map((d) => `${x(d.x)},${y(d.e)}`).join(' ')}" class="rt-c4"/>`;
    marks.forEach(([a, t], i) => {
      if (a < a0 || a > a1) return;
      g += `<line x1="${x(a)}" x2="${x(a)}" y1="${mt}" y2="${H - mb}" class="rt-mark"/><text x="${x(a) + 5}" y="${mt + 12 + i * 16}" class="rt-mt">${t}</text>`;
    });
    if (R.out) g += `<text x="${x(R.out)}" y="${y(0) - 8}" text-anchor="middle" class="rt-outt">Runs out</text>`;
    g += `<line class="rt-xh" y1="${mt}" y2="${H - mb}" style="display:none"/><rect class="rt-hit" x="${ml}" y="0" width="${W - ml - mr}" height="${H}" fill="transparent"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = g;
    const xh = svg.querySelector('.rt-xh'), hit = svg.querySelector('.rt-hit');
    const move = (ev) => {
      const px = ev.clientX - svg.getBoundingClientRect().left;
      const a = Math.max(a0, Math.min(a1, Math.round(a0 + (px - ml) / Math.max(1, W - ml - mr) * (a1 - a0))));
      const d = rows.find((r) => r.x === a);
      if (!d) return;
      xh.setAttribute('x1', x(a)); xh.setAttribute('x2', x(a)); xh.style.display = '';
      tip.replaceChildren(h('b', {}, `${unit === 'age' ? 'Age' : 'Year'} ${a}`), h('br'), `403(b) ${rtUsd(d.e)}`, h('br'), `Roth ${rtUsd(d.f)}`, h('br'),
        d.w ? `Saving ${rtUsd(d.c4 + d.cR)} a year` : `Income ${rtUsd(d.inc)}/mo · spending ${rtUsd(d.spend)}/mo`);
      tip.style.display = 'block';
      const tw = tip.offsetWidth;
      tip.style.left = (x(a) + 16 + tw > W ? x(a) - tw - 4 : x(a) + 16) + 'px';
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; });
  };
  if (rtRO) rtRO.disconnect();
  rtRO = new ResizeObserver(draw);
  rtRO.observe(svg);
  return wrap;
}

// Make sure the saved look, genre and theme all agree once the app loads.
applyStyle(currentStyle());
