'use strict';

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
  if (!NATIVE && pushSupported()) {
    // Same for a browser: forget it on the server (while still signed in) and unsubscribe,
    // so it stops getting the signed-out person's notifications.
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && (await reg.pushManager.getSubscription());
      if (sub) {
        await store.deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
    } catch {}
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
