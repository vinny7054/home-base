'use strict';

// ---------- About ----------
const APP_UPDATED = '2026-12-13';
const ABOUT_SECTIONS = [
  { icon: 'home', title: 'Home', intro: 'Your day at a glance as soon as you open the app.', points: [
    'To-dos due today or overdue, and how many open to-dos each of you has',
    'The latest message, today’s plans for both of you, and a countdown to your next trip',
    'This week at a glance: each day’s events and to-dos due; tap a day to open it in the calendar',
    'Current weather for your town with a little buddy dressed for it (mouse, monkey, piglet or puppy); tap it for the next 12 hours, the 7-day forecast and to pick your buddy',
    'Always opens on Home when you start the app or sign back in',
    'Rearrange or hide sections with Edit Home, with a live preview for phone or computer',
  ] },
  { icon: 'calendar', title: 'Calendar', intro: 'Both of your schedules in one place, plus a shared “Ours” calendar.', points: [
    'Agenda, Week (a paper-planner layout with shared weekly notes) and Month views',
    'Your events, hers, and shared “Ours” events in their own colours; tap Me / Her / Ours / To-dos to show or hide them',
    'Connect Google Calendar and tick the calendars to show; a shared Family calendar can show as “Ours”',
    'Add, edit and delete Google Calendar events right from Home Base; they sync to your phone’s calendar too',
    'Add events for either of you or both, including all-day and multi-day',
    '“Free time” finds when you’re both free; search finds any event, past or upcoming',
    'Jump to any month or year in a tap; trips appear automatically',
  ] },
  { icon: 'calendar', title: 'How the calendar works', intro: 'Where a new event is saved, and who can change it.', points: [
    'When you add an event, “Save to” picks where it’s kept. It appears once you’ve connected a Google calendar you can edit',
    'Home Base: the event is kept in the app and shows on both phones right away. Tap it to edit or delete it',
    'A Google calendar: the event goes straight to Google, so it’s on your phone’s calendar too. Editing or deleting it here changes it in Google as well',
    'Events added in Google itself show up here within about 15 minutes',
    'Tap a Google event to see it. Edit is there for your own calendars that Google lets you change, and for any calendar shared as “Ours”',
    'Her own Google events are view only for you, and yours are for her; change those in Google Calendar',
  ] },
  { icon: 'todo', title: 'To-do', intro: 'Shared lists that stay in sync on both phones.', points: [
    'As many lists as you like (Groceries, House, Errands…)',
    'Due dates, notes, and who it’s for: you, her or either',
    'Repeating to-dos (daily, weekdays, weekly, monthly, yearly) that move to the next date when ticked, with Undo',
    'Filter by Mine, Hers or Either; send any to-do into the chat',
    'A daily reminder notification for what’s due, at the time you choose',
  ] },
  { icon: 'trips', title: 'Trips', intro: 'Everything for a trip in one place, from idea to unpacking.', points: [
    'Plan: a day-by-day itinerary with times and map links',
    'Bookings: flights, hotels, cars and tickets with confirmation numbers and attached PDF or photo tickets',
    'Packing: shared and personal checklists with progress and a one-tap starter list',
    'Budget: planned vs spent by category; Ideas: places and links to move into the plan',
    'Countdown on Home, trip dates on the calendar, and heads-ups for past dates or trips marked Done too early',
  ] },
  { icon: 'messages', title: 'Messages', intro: 'A private chat just for the two of you.', points: [
    'Text, links and photos, with “Seen” read receipts and an unread badge',
    'Share to-dos, trips and calendar events as tappable cards',
    'Notifications on your phones when a message arrives, even with the app closed',
  ] },
  { icon: 'settings', title: 'Make it yours', intro: 'Each phone can be set up its own way.', points: [
    'Look: a genre dashboard with a cover image and three columns, or Classic (the original look), set per device in Settings',
    'Genres (each with its own light and dark themes): Hub, Glass, Journal, Minimal, Cyberpunk and Whimsical',
    'Classic themes: System, Light, Dark, Ocean, Forest, Rose, Midnight, plus Fantasy, Cyberpunk, Cozy and Meadow',
    'Your name and colour, used across the app',
    'Your own Home layout',
  ] },
  { icon: 'logo', title: 'Private by design', intro: 'Built for one household, not the public.', points: [
    'Only your two Google accounts can sign in; anyone else is turned away',
    'The database only shows your household’s data to the two of you',
    'Photos and tickets are stored privately; Google Calendar only reads the calendars you tick, and only changes an event when you do it in Home Base',
    'Installs on Android, iPhone and computers, opens on Home, and updates itself',
  ] },
];

function AboutView() {
  const updated = new Date(APP_UPDATED + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  return [
    Header('About'),
    h('section', { class: 'about-hero' },
      icon('logo', 'icon about-logo'),
      h('div', {},
        h('h2', {}, APP),
        h('p', {}, 'A private app for the two of you: a shared calendar, to-do lists, trip planning and messages, on your phones and in any browser.'),
        h('p', { class: 'muted small' }, `Last updated ${updated}${DEMO ? ' · Demo mode' : ''}`))),
    h('div', { class: 'about-grid' },
      ABOUT_SECTIONS.map((sec) =>
        h('section', { class: 'card about-card' },
          h('h2', {}, icon(sec.icon, 'icon about-icon'), sec.title),
          h('p', { class: 'about-intro' }, sec.intro),
          h('ul', { class: 'about-list' }, sec.points.map((pt) => h('li', {}, pt)))))),
    h('p', { class: 'muted small about-foot' },
      'Source code and setup guide: ',
      h('a', { href: 'https://github.com/vinny7054/home-base', target: '_blank', rel: 'noopener noreferrer', class: 'link inline' }, 'github.com/vinny7054/home-base'),
      ' · ', h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener', class: 'link inline' }, 'Privacy')),
  ];
}

// Google events you can change from Home Base: from a writable calendar you connected, or one shared as Ours.
function canEditGoogle(e) {
  if (!e || e.source !== 'google' || !e.google_calendar_id) return false;
  const gc = state.googleCals.find((c) => c.id === e.google_calendar_id);
  return !!(gc && gc.can_write && (gc.member_id === state.me.id || gc.as_ours));
}

// =====================================================================
// HUB STYLE — a Notion-inspired, desktop-first look.
// "Classic" is the original look. Each device remembers its own choice.
// =====================================================================
const STYLE_KEY = 'homebase-style';
const currentStyle = () => (document.documentElement.getAttribute('data-style') === 'classic' ? 'classic' : 'hub');
const isHub = () => currentStyle() === 'hub';

// Genres: different looks for the dashboard. Each has its own set of themes.
const GENRES = [
  { id: 'hub', name: 'Hub', theme: 'sage', desc: 'Notion-style: serif type, soft colour bands, a cover photo.',
    fonts: 'family=Lora:ital,wght@0,500;0,600;0,700;1,500&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&family=Josefin+Sans:wght@300;400&family=Bebas+Neue' },
  { id: 'glass', name: 'Glass', theme: 'glass-aurora', desc: 'Frosted-glass panels floating over soft colour.',
    fonts: 'family=Plus+Jakarta+Sans:wght@300;400;500;600;700' },
  { id: 'journal', name: 'Journal', theme: 'journal-cream', desc: 'A bullet journal: dotted paper, handwriting, washi tape.',
    fonts: 'family=Caveat:wght@500;700&family=Shantell+Sans:wght@400;600' },
  { id: 'minimal', name: 'Minimal', theme: 'min-snow', desc: 'Calm and quiet: light type, hairlines, lots of space.',
    fonts: 'family=Inter:wght@300;400;500;600' },
  { id: 'cyber', name: 'Cyberpunk', theme: 'cyber-neon', desc: 'Neon edges, techno type and a glowing grid.',
    fonts: 'family=Orbitron:wght@500;700;800&family=Rajdhani:wght@400;500;600;700&family=Share+Tech+Mono' },
  { id: 'whimsy', name: 'Whimsical', theme: 'whimsy-meadow', desc: 'Storybook skies and meadows, soft rounded cards.',
    fonts: 'family=Fredoka:wght@400;500;600&family=Nunito:wght@400;600;700' },
];
const genreInfo = (id) => GENRES.find((g) => g.id === id) || GENRES[0];
const currentGenre = () => genreInfo(document.documentElement.getAttribute('data-genre') || lsGet('homebase-genre') || 'hub').id;

function loadGenreFonts(id) {
  if (document.querySelector(`link[data-font="g-${id}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${genreInfo(id).fonts}&display=swap`;
  l.dataset.font = 'g-' + id;
  document.head.appendChild(l);
}

function applyStyle(style) {
  document.documentElement.setAttribute('data-style', style);
  try { localStorage.setItem(STYLE_KEY, style); } catch {}
  if (style === 'hub') {
    const g = genreInfo(lsGet('homebase-genre') || 'hub').id;
    document.documentElement.setAttribute('data-genre', g);
    loadGenreFonts(g);
  } else {
    document.documentElement.removeAttribute('data-genre');
  }
  applyTheme(savedThemeFor(style));
}

function applyGenre(id) {
  try { localStorage.setItem('homebase-genre', id); } catch {}
  applyStyle('hub');
}

function StyleCard() {
  const classic = !isHub();
  const cur = currentGenre();
  if (!classic) GENRES.forEach((g) => loadGenreFonts(g.id));
  const tile = (g) =>
    h('button', { class: 'genre-tile gp-' + g.id + (cur === g.id ? ' on' : ''), 'data-theme': g.theme, 'aria-pressed': String(cur === g.id), onclick: () => { applyGenre(g.id); render(); } },
      h('span', { class: 'gp-pic', 'aria-hidden': 'true' },
        h('span', { class: 'gp-cover' }),
        h('span', { class: 'gp-body' },
          h('span', { class: 'gp-title' }, 'Aa'),
          h('span', { class: 'gp-cols' }, h('span', {}), h('span', {}), h('span', {})))),
      h('span', { class: 'style-name' }, g.name),
      h('span', { class: 'style-desc' }, g.desc));
  return Card('Look',
    h('label', { class: 'toggle-row' },
      h('span', {}, h('b', {}, 'Classic'), h('span', { class: 'muted small block' }, 'The original simple look, with its own themes. Turn off to choose a genre.')),
      h('input', { type: 'checkbox', class: 'switch', checked: classic, onchange: (e) => { applyStyle(e.target.checked ? 'classic' : 'hub'); render(); } })),
    classic ? null : [
      h('h3', { class: 'theme-group' }, 'Genre'),
      h('div', { class: 'genre-grid' }, GENRES.map(tile)),
      h('p', { class: 'muted small' }, 'Each genre has its own themes and remembers the one you picked. Just for this device.'),
    ]);
}

// ----- cover image -----
const COVERS = [['sage', 'Sage leaves'], ['linen', 'Linen'], ['dusk', 'Dusk hills'], ['terrazzo', 'Terrazzo']];
function coverChoice() {
  let c = 'theme';
  try { c = localStorage.getItem('homebase-cover') || 'theme'; } catch {}
  return c;
}
function coverUrl() {
  const c = coverChoice();
  if (c === 'none' || c === 'theme') return null;
  if (c === 'custom') { try { return localStorage.getItem('homebase-cover-img'); } catch { return null; } }
  return `covers/${COVERS.some(([k]) => k === c) ? c : 'sage'}.svg`;
}
function setCover(c, img) {
  try {
    localStorage.setItem('homebase-cover', c);
    if (img) localStorage.setItem('homebase-cover-img', img);
  } catch { showToast('That photo is too big to keep on this device. Try a smaller one.'); return; }
  state.coverOpen = false;
  render();
}
async function uploadCover(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const blob = await shrinkImage(file, 1800, 0.8);
    setCover('custom', await blobToDataURL(blob));
  } catch (err) { showToast(err.message || 'Couldn’t use that photo'); }
}
function CoverSheet() {
  const close = () => { state.coverOpen = false; render(); };
  const cur = coverChoice();
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Change cover' },
      h('div', { class: 'sheet-head' }, h('h2', {}, 'Cover'), h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'cover-pick' },
        h('button', { class: 'cover-tile' + (cur === 'theme' ? ' on' : ''), onclick: () => setCover('theme') },
          h('div', { class: 'hub-cover-theme' }), h('span', {}, 'Match theme')),
        COVERS.map(([k, label]) =>
          h('button', { class: 'cover-tile' + (cur === k ? ' on' : ''), onclick: () => setCover(k) },
            h('img', { src: `covers/${k}.svg`, alt: '' }), h('span', {}, label)))),
      h('div', { class: 'btn-row' },
        h('label', { class: 'btn' }, 'Upload a photo…', h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', onchange: uploadCover })),
        h('button', { class: 'btn danger-text', onclick: () => setCover('none') }, 'No cover')),
      h('p', { class: 'muted small' }, 'The cover is saved on this device only.')));
}
