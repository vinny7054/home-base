'use strict';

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
