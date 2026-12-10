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
  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return seed();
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
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    async reset() { db = seed(); save(); },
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
      const members = must(await sb.from('members').select('id, name, color, user_id').order('created_at'));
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
          .subscribe();
      }
      return { me, members };
    },
    async signIn() {
      await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    },
    async signOut() { await sb.auth.signOut(); },
    async members() { return must(await sb.from('members').select('id, name, color, user_id').order('created_at')); },
    async updateMe(patch) { must(await sb.from('members').update(patch).eq('id', me.id)); },
    async lists() { return must(await sb.from('lists').select('*').order('sort')); },
    async createList(name) { return must(await sb.from('lists').insert({ name, sort: Date.now() }).select().single()); },
    async deleteList(id) { must(await sb.from('lists').delete().eq('id', id)); },
    async tasks() { return must(await sb.from('tasks').select('*').order('created_at')); },
    async createTask(t) { must(await sb.from('tasks').insert({ ...t, created_by: me.id })); },
    async updateTask(id, patch) { must(await sb.from('tasks').update(patch).eq('id', id)); },
    async deleteTask(id) { must(await sb.from('tasks').delete().eq('id', id)); },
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
  root.replaceChildren(...[state.loading ? h('div', { class: 'splash' }, APP) : state.me ? Shell() : SignIn()].flat());
  restoreInputs(root, keep);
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
    h('div', { class: 'shell' },
      h('nav', { class: 'nav', 'aria-label': 'Main' },
        h('div', { class: 'brand' }, icon('logo', 'icon brand-icon'), h('span', {}, APP)),
        TABS.map(([id, label]) =>
          h('a', { href: '#' + id, class: 'nav-item' + (state.route === id ? ' active' : ''), 'aria-current': state.route === id ? 'page' : null },
            icon(id), h('span', {}, label))),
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
function MessagesView() {
  return [Header('Messages'),
    Soon('Coming next', [
      'One conversation between you two, plus a thread per trip',
      'Photos and links',
      'Share a task, event or trip into the chat',
      'Notifications on both phones',
    ])];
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
  addEventListener('hashchange', () => { state.route = routeFromHash(); state.editing = null; render(); window.scrollTo(0, 0); });
  store.subscribe(() => {
    if (store.demo && !state.me) store.members().then((m) => { state.demoMembers = m; render(); });
    scheduleRefresh();
  });
  await startSession();
  registerServiceWorker();
}

function registerServiceWorker() {
  try {
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  } catch {}
}

boot();
