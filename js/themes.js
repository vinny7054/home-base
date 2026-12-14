'use strict';

// ---------- themes ----------
// [id, name, group, dark]. Group is a genre id, or 'basic'/'fun' for Classic.
const THEMES = [
  ['sage', 'Sage', 'hub'], ['paper', 'Paper', 'hub'], ['linen', 'Linen', 'hub'], ['blush', 'Blush', 'hub'],
  ['clay', 'Clay', 'hub'], ['matcha', 'Matcha', 'hub'], ['coastal', 'Coastal', 'hub'], ['slate', 'Slate', 'hub'],
  ['lavender', 'Lavender', 'hub'], ['mocha', 'Mocha', 'hub'],
  ['academia', 'Academia', 'hub', true], ['charcoal', 'Charcoal', 'hub', true], ['nightfall', 'Nightfall', 'hub', true],
  ['glass-aurora', 'Aurora', 'glass'], ['glass-lagoon', 'Lagoon', 'glass'], ['glass-peach', 'Peach', 'glass'], ['glass-mint', 'Mint', 'glass'],
  ['glass-midnight', 'Midnight', 'glass', true], ['glass-graphite', 'Graphite', 'glass', true],
  ['journal-cream', 'Cream', 'journal'], ['journal-kraft', 'Kraft', 'journal'], ['journal-blossom', 'Blossom', 'journal'], ['journal-mint', 'Mint', 'journal'],
  ['journal-blueprint', 'Blueprint', 'journal', true], ['journal-chalk', 'Chalkboard', 'journal', true],
  ['min-snow', 'Snow', 'minimal'], ['min-stone', 'Stone', 'minimal'], ['min-oat', 'Oat', 'minimal'], ['min-fog', 'Fog', 'minimal'],
  ['min-moss', 'Moss', 'minimal'], ['min-ink', 'Ink', 'minimal', true],
  ['cyber-day', 'Daylight', 'cyber'], ['cyber-neon', 'Neon', 'cyber', true], ['cyber-synth', 'Synthwave', 'cyber', true],
  ['cyber-matrix', 'Matrix', 'cyber', true], ['cyber-ice', 'Ice', 'cyber', true], ['cyber-crimson', 'Crimson', 'cyber', true],
  ['whimsy-meadow', 'Meadow', 'whimsy'], ['whimsy-moss', 'Mossy Wood', 'whimsy'], ['whimsy-seaside', 'Seaside', 'whimsy'],
  ['whimsy-bakery', 'Bakery', 'whimsy'], ['whimsy-castle', 'Sky Castle', 'whimsy'], ['whimsy-stars', 'Starry Night', 'whimsy', true],
  ['system', 'System', 'basic'], ['light', 'Light', 'basic'], ['dark', 'Dark', 'basic'],
  ['ocean', 'Ocean', 'basic'], ['forest', 'Forest', 'basic'], ['rose', 'Rose', 'basic'], ['midnight', 'Midnight', 'basic'],
  ['fantasy', 'Fantasy', 'fun'], ['cyberpunk', 'Cyberpunk', 'fun'], ['cozy', 'Cozy', 'fun'], ['meadow', 'Meadow', 'fun'],
];
const THEME_FONTS = {
  fantasy: 'family=Cinzel:wght@600;700&family=EB+Garamond:wght@400;600',
  cyberpunk: 'family=Orbitron:wght@600;800&family=Rajdhani:wght@500;600;700',
  cozy: 'family=Fraunces:opsz,wght@9..144,600&family=Nunito:wght@400;600;700',
  meadow: 'family=Kaisei+Decol:wght@500;700&family=Zen+Maru+Gothic:wght@400;500;700',
};
const currentTheme = () => document.documentElement.getAttribute('data-theme') || 'system';

function loadThemeFonts(id) {
  const q = THEME_FONTS[id];
  if (!q || document.querySelector(`link[data-font="${id}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${q}&display=swap`;
  l.dataset.font = id;
  document.head.appendChild(l);
}

// Each genre keeps its own theme on this device, and so does Classic.
const themeGroup = (id) => (THEMES.find((t) => t[0] === id) || [])[2];
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
function savedThemeFor(style) {
  if (style === 'hub') {
    const g = currentGenre();
    let t = lsGet('homebase-theme-' + g);
    if (!t && g === 'hub') t = lsGet('homebase-hub-theme') || lsGet('homebase-theme'); // chosen before genres existed
    return themeGroup(t) === g ? t : genreInfo(g).theme;
  }
  const t = lsGet('homebase-theme');
  return ['basic', 'fun'].includes(themeGroup(t)) ? t : 'system';
}
function applyTheme(id) {
  document.documentElement.setAttribute('data-theme', id);
  try { localStorage.setItem(isHub() ? 'homebase-theme-' + currentGenre() : 'homebase-theme', id); } catch {}
  loadThemeFonts(id);
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#6d28d9');
  } catch {}
}

function ThemeCard() {
  Object.keys(THEME_FONTS).forEach(loadThemeFonts); // so the previews show each theme's lettering
  const cur = currentTheme();
  const o = other();
  const tile = ([id, name]) =>
    h('button', {
        class: 'theme-tile' + (cur === id ? ' on' : ''), 'data-theme': id, 'aria-pressed': String(cur === id),
        onclick: () => { applyTheme(id); render(); },
      },
      h('span', { class: 'tt-bg', 'aria-hidden': 'true' },
        h('span', { class: 'tt-card' },
          h('span', { class: 'tt-title' }, 'Aa'),
          h('span', { class: 'tt-line' }),
          h('span', { class: 'tt-pill' }))),
      h('span', { class: 'tt-name' }, name));
  const note = `Just for this ${'ontouchstart' in window ? 'phone' : 'device'}${o ? ` — ${o.name} can pick her own` : ''}.`;
  if (isHub()) {
    const gi = genreInfo(currentGenre());
    const mine = THEMES.filter((t) => t[2] === gi.id);
    const hubTile = ([id, name]) =>
      h('button', {
          class: 'theme-tile hub-tile' + (cur === id ? ' on' : ''), 'data-theme': id, 'aria-pressed': String(cur === id),
          onclick: () => { applyTheme(id); render(); },
        },
        h('span', { class: 'ht-pic', 'aria-hidden': 'true' },
          h('span', { class: 'hub-cover-theme' }),
          h('span', { class: 'ht-body' },
            h('span', { class: 'ht-title' }, 'Aa'),
            h('span', { class: 'ht-band' }),
            h('span', { class: 'ht-row' }, h('span', { class: 'ht-tile' }), h('span', { class: 'ht-tile' })))),
        h('span', { class: 'tt-name' }, name));
    return Card(`${gi.name} themes`,
      h('p', { class: 'muted small' }, `${note} Each genre has its own themes.`),
      h('h3', { class: 'theme-group' }, 'Light'),
      h('div', { class: 'theme-grid' }, mine.filter((t) => !t[3]).map(hubTile)),
      h('h3', { class: 'theme-group' }, 'Dark'),
      h('div', { class: 'theme-grid' }, mine.filter((t) => t[3]).map(hubTile)));
  }
  return Card('Classic themes',
    h('p', { class: 'muted small' }, note),
    h('h3', { class: 'theme-group' }, 'Basic'),
    h('div', { class: 'theme-grid' }, THEMES.filter((t) => t[2] === 'basic').map(tile)),
    h('h3', { class: 'theme-group' }, 'Fun'),
    h('div', { class: 'theme-grid' }, THEMES.filter((t) => t[2] === 'fun').map(tile)));
}
