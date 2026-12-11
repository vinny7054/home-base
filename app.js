// Home Base — phase 1: sign-in, app shell, shared to-do lists.
// No build step: plain JavaScript modules, served as static files.
import { CONFIG } from './config.js';

const APP = CONFIG.appName || 'Home Base';
const DEMO = !CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey;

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
  trips: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  messages: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 8.5"/>',
  send: '<path d="M4.5 12 20 4.5 14 20l-3-6.5z"/><path d="m11 13.5 9-9"/>',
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
  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return withChat(JSON.parse(raw));
    } catch {}
    return withChat(seed());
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
    async photoUrls(paths) { return Object.fromEntries(paths.map((x) => [x, x])); },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    async reset() { db = withChat(seed()); save(); },
  };
}

// ---------- data layer: Supabase (live, shared between both phones) ----------
async function makeSupabaseStore() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);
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
          .subscribe();
      }
      return { me, members };
    },
    async signIn() {
      await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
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
    async savePushSubscription(sub) {
      must(await sb.from('push_subscriptions').upsert(
        { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
        { onConflict: 'endpoint' }));
    },
    async deletePushSubscription(endpoint) {
      must(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint));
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
  pushBusy: false,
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

function showToast(msg) {
  state.toast = msg;
  render();
  setTimeout(() => { if (state.toast === msg) { state.toast = ''; render(); } }, 3500);
}

// ---------- rendering ----------
function render() {
  const root = document.getElementById('app');
  const keep = snapshotInputs(root);
  const oldChat = root.querySelector('.chat-scroll');
  const nearBottom = !oldChat || oldChat.scrollHeight - oldChat.scrollTop - oldChat.clientHeight < 80;
  const oldTop = oldChat ? oldChat.scrollTop : 0;
  root.replaceChildren(...[state.loading ? h('div', { class: 'splash' }, APP) : state.me ? Shell() : SignIn()].flat());
  restoreInputs(root, keep);
  const chat = root.querySelector('.chat-scroll');
  if (chat) chat.scrollTop = nearBottom || state.stickBottom ? chat.scrollHeight : oldTop;
  state.stickBottom = false;
}

// Keep typed text and focus when the screen redraws (e.g. a live update arrives mid-typing).
function snapshotInputs(root) {
  const vals = {};
  root.querySelectorAll('[data-keep]').forEach((el) => { vals[el.dataset.keep] = el.value; });
  const a = document.activeElement;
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
];

function Shell() {
  const views = { home: HomeView, calendar: CalendarView, todo: TodoView, trips: TripsView, messages: MessagesView, account: SettingsView };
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
        h('div', { class: 'nav-me' }, h('i', { class: 'dot', style: `background:${safeColor(state.me.color)}` }), state.me.name),
      ),
      h('main', { class: 'main' }, h('div', { class: 'page' }, view())),
    ),
    state.editing ? TaskEditor() : null,
    DEMO ? h('div', { class: 'demo-badge' }, 'Demo mode') : null,
    state.toast ? h('div', { class: 'toast', role: 'status' }, state.toast) : null,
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
  try {
    await store.signIn(memberId);
    if (store.demo) await startSession();
  } catch (e) { state.error = e.message; render(); }
}
async function signOut() {
  await store.signOut();
  state.me = null;
  state.editing = null;
  location.hash = '#home';
  render();
}

// ----- home -----
function HomeView() {
  const t = todayISO();
  const due = state.tasks.filter((x) => !x.done && x.due && x.due <= t).sort(byDue);
  const mine = state.tasks.filter((x) => !x.done && x.assignee === state.me.id);
  const theirs = other() ? state.tasks.filter((x) => !x.done && x.assignee === other().id) : [];
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  return [
    Header(`${greet}, ${state.me.name}`,
      new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
    h('div', { class: 'grid' },
      Card('Due today and overdue',
        due.length ? h('ul', { class: 'tasks' }, due.map((x) => TaskRow(x, true))) : Empty('Nothing due today.'),
        h('a', { href: '#todo', class: 'link' }, 'All lists →')),
      Card('Open tasks',
        h('div', { class: 'stats' },
          h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'mine'; } },
            h('b', {}, String(mine.length)), h('span', {}, 'assigned to me')),
          other() ? h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'theirs'; } },
            h('b', {}, String(theirs.length)), h('span', {}, `assigned to ${other().name}`)) : null,
          h('a', { href: '#todo', class: 'stat', onclick: () => { state.filter = 'either'; } },
            h('b', {}, String(state.tasks.filter((x) => !x.done && !x.assignee).length)), h('span', {}, 'for either of us')))),
      MessagesCard(),
      Soon('Calendar (coming next)', ['Both Google calendars, side by side', 'Shared “Ours” events', '“Are we both free?” finder']),
      Soon('Trips (coming soon)', ['Itinerary, bookings, packing lists', 'Budget and ideas board']),
    ),
  ];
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
        t.notes ? icon('note', 'icon tiny') : null)));
}

function toggleTask(t) {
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

function addTask(e) {
  e.preventDefault();
  const input = e.target.elements.title;
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  const assignee = state.filter === 'mine' ? state.me.id : state.filter === 'theirs' && other() ? other().id : null;
  save(() => store.createTask({ list_id: state.activeList, title, assignee }));
}

function TaskEditor() {
  const t = state.tasks.find((x) => x.id === state.editing);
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
          };
          Object.assign(t, patch);
          state.editing = null;
          render();
          save(() => store.updateTask(t.id, patch));
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, 'Edit task'),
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
      h('fieldset', { class: 'field' },
        h('legend', {}, 'Who'),
        h('div', { class: 'seg-row' },
          choices.map(([v, label]) =>
            h('label', { class: 'seg-opt' },
              h('input', { type: 'radio', name: 'assignee', value: v, checked: (t.assignee || '') === v }),
              h('span', { class: 'seg-btn' }, label))))),
      h('div', { class: 'sheet-actions' },
        h('button', {
          type: 'button', class: 'btn danger-text',
          onclick: () => { state.editing = null; state.tasks = state.tasks.filter((x) => x.id !== t.id); render(); save(() => store.deleteTask(t.id)); },
        }, icon('trash', 'icon tiny'), 'Delete'),
        h('button', {
          type: 'button', class: 'btn',
          onclick: () => { state.editing = null; sendChat({ ref_type: 'task', ref_id: t.id }); location.hash = '#messages'; },
        }, icon('messages', 'icon tiny'), 'Send to chat'),
        h('button', { class: 'btn primary' }, 'Save'))));
}

// ----- placeholders for later phases -----
function CalendarView() {
  return [Header('Calendar'),
    Soon('Coming in the next phase', [
      'Your Google calendars and hers, each in its own colour',
      'A shared “Ours” calendar for things you both do',
      'Month, week and agenda views',
      '“Are we both free?” to find open time',
      'Trip dates shown automatically',
    ])];
}
function TripsView() {
  return [Header('Trips'),
    Soon('Coming soon', [
      'Trips with dates, destination and status',
      'Day-by-day itinerary with map links',
      'Bookings with confirmation numbers and PDF tickets',
      'Packing lists for each of you plus a shared one',
      'Budget and an ideas board',
    ])];
}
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

function SettingsView() {
  return [
    Header('Settings'),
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
    Card('Household',
      h('ul', { class: 'members' },
        state.members.map((m) =>
          h('li', {}, h('i', { class: 'dot', style: `background:${safeColor(m.color)}` }), m.name, m.id === state.me.id ? h('span', { class: 'muted' }, ' (you)') : null)))),
    NotificationsCard(),
    Card('Install on your phone',
      h('p', {}, h('b', {}, 'iPhone: '), 'open this page in Safari, tap Share, then “Add to Home Screen”.'),
      h('p', {}, h('b', {}, 'Android: '), 'open it in Chrome, tap the ⋮ menu, then “Install app”.')),
    Card('Account',
      DEMO ? h('p', { class: 'muted' }, 'Demo mode: data is saved in this browser only. Add your Supabase details to config.js to go live.') : null,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: signOut }, DEMO ? 'Switch person' : 'Sign out'),
        DEMO ? h('button', { class: 'btn danger-text', onclick: async () => { await store.reset(); state.me = null; render(); showToast('Demo data reset'); } }, 'Reset demo data') : null)),
  ];
}

// ---------- start up ----------
function routeFromHash() {
  const m = /^#\/?(\w+)/.exec(location.hash);
  return m ? m[1] : 'home';
}

async function startSession() {
  try {
    const s = await store.init();
    if (s) {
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
  state.route = routeFromHash();
  addEventListener('hashchange', () => { state.route = routeFromHash(); state.editing = null; state.stickBottom = true; render(); window.scrollTo(0, 0); maybeMarkRead(); updateAppBadge(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleRefresh(); });
  store.subscribe(() => {
    if (store.demo && !state.me) store.members().then((m) => { state.demoMembers = m; render(); });
    scheduleRefresh();
  });
  await startSession();
  registerServiceWorker();
  listenToServiceWorker();
  refreshPushState();
}

function registerServiceWorker() {
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  } catch {}
}

boot();

// ---------- push notifications ----------
const pushSupported = () =>
  !DEMO && !!CONFIG.vapidPublicKey && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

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
  try {
    const reg = await pushRegistration();
    const sub = await reg.pushManager.getSubscription();
    state.pushOn = !!sub && Notification.permission === 'granted';
    if (state.pushOn) await store.savePushSubscription(sub.toJSON());
  } catch {}
  render();
}

async function enablePush() {
  state.pushBusy = true;
  render();
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      const reg = await pushRegistration();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(CONFIG.vapidPublicKey) });
      await store.savePushSubscription(sub.toJSON());
      state.pushOn = true;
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
      h('p', { class: 'muted' }, 'This browser can’t show notifications. On Android, open the app in Chrome and install it (⋮ → Install app), then try again from the installed app.'));
  }
  const o = other();
  if (Notification.permission === 'denied') {
    return Card('Notifications',
      h('p', {}, 'Notifications are blocked for this app.'),
      h('p', { class: 'muted' }, 'To allow them: Android Settings → Apps → Home Base → Notifications. If it isn’t listed there, Chrome → ⋮ → Settings → Site settings → Notifications → allow this site.'));
  }
  return Card('Notifications',
    state.pushOn
      ? h('p', {}, `On for this phone. You’ll get a notification when ${o ? o.name : 'the other person'} sends a message.`)
      : h('p', {}, `Get a notification on this phone when ${o ? o.name : 'the other person'} sends a message, even when the app is closed.`),
    h('div', { class: 'btn-row' },
      state.pushOn
        ? h('button', { class: 'btn', disabled: state.pushBusy, onclick: disablePush }, 'Turn off')
        : h('button', { class: 'btn primary', disabled: state.pushBusy, onclick: enablePush }, state.pushBusy ? 'Turning on…' : 'Turn on notifications')));
}

function listenToServiceWorker() {
  try {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (!e.data) return;
      if (e.data.type === 'open-chat') location.hash = '#messages';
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
