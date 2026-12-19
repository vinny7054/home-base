'use strict';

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
  await P.createChannel({ id: 'tasks', name: 'Task reminders', description: 'Tasks due today', importance: 3, visibility: 1 });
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
const PUSH_WANTED = 'homebase-push-wanted'; // this browser had notifications turned on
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
    let sub = await reg.pushManager.getSubscription();
    const wanted = localStorage.getItem(PUSH_WANTED) === '1';
    // Browsers (Chrome on Android especially) can drop the subscription on their own. If notifications
    // are still allowed and this person turned them on here, quietly sign up again.
    if (!sub && wanted && Notification.permission === 'granted') {
      try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(CONFIG.vapidPublicKey) }); } catch {}
    }
    state.pushOn = !!sub && Notification.permission === 'granted';
    state.pushLost = !state.pushOn && wanted;
    if (state.pushOn) {
      localStorage.setItem(PUSH_WANTED, '1');
      await store.savePushSubscription(sub.toJSON());
    }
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
      h('span', {}, 'Remind me about tasks that are due')),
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
      state.pushLost = false;
      try { localStorage.setItem(PUSH_WANTED, '1'); } catch {}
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
    state.pushLost = false;
    try { localStorage.removeItem(PUSH_WANTED); } catch {}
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
      : state.pushLost
        ? h('p', {}, h('b', {}, 'Notifications were switched off on this phone, '), 'most likely by the browser itself. Tap below to turn them back on.')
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
