'use strict';

// ----- hub layout (three columns) -----
const HUB_CARDS = {
  ...HOME_CARDS,
  minical: { name: 'This week', render: () => WeekCard() },
  clock: { name: 'Clock', render: () => ClockCard() },
  links: { name: 'Quick links', render: () => LinksCard() },
  tasks: { name: 'Tasks due (table)', render: () => TasksTableCard() },
  // While the set-up panel at the top is asking for a location, skip the card's own duplicate prompt.
  weather: { ...HOME_CARDS.weather, render: () => (wxAsking() ? null : WeatherCard()) },
  due: { ...HOME_CARDS.due, name: 'Due today and overdue (list)' },
};
const HUB_COLS = [['left', 'Left'], ['mid', 'Middle'], ['right', 'Right']];
// Phones stack middle, right, left: today, due tasks, messages, weather first. Clock, links and the duplicate due list start hidden.
const HUB_DEFAULT = { left: ['minical', 'clock', 'links'], mid: ['today', 'tasks', 'messages'], right: ['weather', 'trip', 'open', 'due'], hidden: ['clock', 'links', 'due'] };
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
  l.hidden = (saved && Array.isArray(saved.hidden) ? saved.hidden : HUB_DEFAULT.hidden).filter((id) => HUB_CARDS[id]);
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

function HubCover() {
  const url = coverUrl();
  const themed = coverChoice() === 'theme';
  return h('div', { class: 'hub-cover' + (url || themed ? '' : ' no-cover') },
    url ? h('img', { src: url, alt: '', class: 'hub-cover-img' }) : null,
    themed ? h('div', { class: 'hub-cover-theme', 'aria-hidden': 'true' }) : null);
}

// One line per person under the greeting: today's events and tasks due (today or overdue).
// Shared things ("Ours" events, tasks for either of you) get their own "Both" line.
function DaySummary() {
  const t = todayISO();
  const o = other();
  const rows = [
    { key: state.me.id, label: 'You', color: state.me.color },
    ...(o ? [{ key: o.id, label: o.name, color: o.color }] : []),
    { key: null, label: 'Both', color: OURS_COLOR },
  ].map((r) => ({ ...r, events: 0, tasks: 0 }));
  const row = (id) => rows.find((r) => r.key === (id ?? null)) || rows[rows.length - 1];
  for (const e of eventsByDay(t, t).get(t) || []) row(e.owner_id).events++;
  for (const x of state.tasks) if (!x.done && x.due && x.due <= t) row(x.assignee).tasks++;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const shown = rows.filter((r) => r.key !== null || r.events || r.tasks);
  if (rows.every((r) => !r.events && !r.tasks)) return h('p', { class: 'day-summary is-empty' }, 'Nothing on today for either of you.');
  return h('ul', { class: 'day-summary', 'aria-label': 'Today for each of you' },
    shown.map((r) => h('li', {},
      h('i', { class: 'dot', style: `background:${safeColor(r.color)}`, 'aria-hidden': 'true' }),
      h('b', {}, r.label),
      h('span', {}, r.events || r.tasks
        ? [r.events ? plural(r.events, 'event') : null, r.tasks ? plural(r.tasks, 'task') : null].filter(Boolean).join(' · ')
        : 'nothing today'))));
}

function HubHomeContent(layout, { editable = false } = {}) {
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const col = (c) => h('div', { class: `hub-col hub-col-${c === 'mid' ? 'mid' : 'side'} hub-${c}` },
    layout[c].filter((id) => !layout.hidden.includes(id)).map((id) => HUB_CARDS[id].render()));
  return [
    HubCover(),
    h('div', { class: 'hub-title-block' },
      h('h1', { class: 'hub-title' }, `${greet}, ${state.me.name}`),
      h('div', { class: 'hub-sub' },
        h('span', {}, new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
        editable ? h('button', { class: 'btn small-btn hub-edit-btn', onclick: () => { state.homeEditing = true; render(); window.scrollTo(0, 0); } }, 'Edit Home') : null,
        DaySummary())),
    editable && !layout.hidden.includes('weather') ? WeatherAsk() : null,
    h('div', { class: 'hub-grid' }, col('left'), col('mid'), col('right')),
  ];
}

function HubHome() {
  const layout = hubLayout();
  if (!state.homeEditing) {
    return HubHomeContent(layout, { editable: true });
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
    h('p', { class: 'muted small edit-hint' }, `Move sections between columns with ← →, reorder with ↑ ↓, Hide what you don’t need, and change the cover picture. On a phone the columns stack. Only changes this ${isDesktopLayout() ? 'computer' : 'phone'}.`),
    h('div', { class: 'hub-edit-cols' },
      HUB_COLS.map(([c, label]) =>
        h('div', { class: 'hub-edit-col' },
          h('h3', { class: 'theme-group' }, label),
          layout[c].length ? layout[c].map((id, i, arr) => row(id, c, i, arr)) : h('p', { class: 'muted small' }, 'Empty')))),
    h('div', { class: 'btn-row home-edit-actions' },
      h('button', { class: 'btn primary', onclick: () => { state.homeEditing = false; render(); } }, 'Done'),
      h('button', { class: 'btn', onclick: () => { state.coverOpen = true; render(); } }, coverUrl() || coverChoice() === 'theme' ? 'Change cover' : 'Add cover'),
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
const ROUTE_LABELS = { home: 'Home', calendar: 'Calendar', todo: 'Tasks', trips: 'Trips', messages: 'Messages', account: 'Settings', about: 'About' };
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

// Shown once at the top of Home until this device has a weather location (or someone taps Not now).
function wxAsking() { const p = wxPrefs(); return !p.lat && !p.askDismissed; }
function WeatherAsk() {
  if (!wxAsking()) return null;
  return h('section', { class: 'wx-ask', 'aria-label': 'Set up the weather' },
    h('p', {}, h('b', {}, 'Where are you?'), ' Add your town once and the weather buddy shows today’s weather here.'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn primary', onclick: wxUseHere, disabled: state.wxLocating }, state.wxLocating ? 'Finding you…' : 'Use my location'),
      h('button', { class: 'btn', onclick: () => { state.wxChanging = true; state.weatherOpen = true; render(); } }, 'Search for my town'),
      h('button', { class: 'link muted wx-ask-later', onclick: () => { saveWxPrefs({ askDismissed: true }); render(); } }, 'Not now')));
}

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
