'use strict';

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
