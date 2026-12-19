'use strict';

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
  pushLost: false,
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

// Which part of the app each live-updated table belongs to, so a change
// reloads only that part (a new chat message shouldn't refetch the calendar).
const TABLE_PART = {
  tasks: 'core', lists: 'core', members: 'core',
  messages: 'chat',
  events: 'events',
  week_notes: 'week',
  trips: 'trips', trip_items: 'trips', packing_items: 'trips',
};
const REALTIME_TABLES = Object.keys(TABLE_PART);

// parts: a Set of TABLE_PART values; empty or missing means reload everything.
async function loadData(parts) {
  const all = !parts || !parts.size;
  const want = (p) => all || parts.has(p);
  const optional = (p, fallback) => p.catch(() => fallback);
  const jobs = [];

  if (want('core')) {
    jobs.push(Promise.all([store.lists(), store.tasks(), store.members()]).then(([lists, tasks, members]) => {
      state.lists = lists;
      state.tasks = tasks;
      state.members = members;
      state.me = members.find((m) => m.id === state.me?.id) || state.me;
    }));
  }
  if (want('events')) {
    const range = calRange();
    jobs.push(optional(store.events(range.from, range.to), state.events).then((events) => { state.events = events; }));
  }
  if (all) {
    jobs.push(Promise.all([optional(store.feeds(), []), optional(store.googleCalendars(), [])]).then(([feeds, googleCals]) => {
      state.feeds = feeds;
      state.googleCals = googleCals;
    }));
  }
  if (want('week')) {
    const week = state.calWeek || weekStartOf(todayISO());
    jobs.push(store.weekNote(week).then((n) => { state.weekNotesMissing = false; return n; }, () => { state.weekNotesMissing = true; return null; })
      .then((note) => { if (note) state.weekNote = note; }));
  }
  if (want('trips')) {
    jobs.push(Promise.all([optional(store.trips(), state.trips), optional(store.tripItems(), state.tripItems), optional(store.packing(), state.packing)])
      .then(([trips, tripItems, packing]) => {
        state.trips = trips;
        state.tripItems = tripItems.map((i) => ({ ...i, details: i.details || {} }));
        state.packing = packing;
      }));
  }
  if (want('chat')) {
    jobs.push((async () => {
      if (all || !state.threadId) {
        const threads = await store.threads();
        state.threadId = threads[0]?.id || null;
      }
      state.messages = state.threadId ? await store.messages(state.threadId) : [];
      const need = [...new Set(state.messages.map((m) => m.attachment_url).filter((x) => x && !state.photoUrls[x]))];
      if (need.length) Object.assign(state.photoUrls, await store.photoUrls(need));
    })());
  }

  await Promise.all(jobs);
  maybeMarkRead();
  updateAppBadge();
}

// part: one of the TABLE_PART values, or nothing for a full reload.
// Calls that land within 60 ms are merged into one reload.
let refreshTimer;
let pendingParts = new Set();
let pendingAll = false;
function scheduleRefresh(part) {
  if (part) pendingParts.add(part);
  else pendingAll = true;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    const parts = pendingAll ? null : pendingParts;
    pendingParts = new Set();
    pendingAll = false;
    if (!state.me) return;
    try { await loadData(parts); } catch (e) { showToast(e.message); }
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
