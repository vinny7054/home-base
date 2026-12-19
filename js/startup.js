'use strict';

// ---------- start up ----------
const ROUTES = ['home', 'calendar', 'todo', 'trips', 'messages', 'account', 'about'];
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
    refreshPushState(); // re-check notifications each time you come back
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
  store.subscribe((table) => {
    if (store.demo && !state.me) store.members().then((m) => { state.demoMembers = m; render(); });
    scheduleRefresh(TABLE_PART[table]);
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
const VERSION_FILES = ['js/main.js', 'styles.css', 'index.html'];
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
