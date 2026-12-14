'use strict';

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
