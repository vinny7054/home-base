'use strict';

// ----- settings -----
const SWATCHES = ['#2563eb', '#16a34a', '#db2777', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#475569'];

function closeSettings() {
  const input = document.querySelector('[data-keep="set-name"]');
  const name = input ? input.value.trim() : '';
  if (name && name !== state.me.name) save(() => store.updateMe({ name })).then(() => showToast('Name saved'));
  const back = state.prevRoute && state.prevRoute !== 'account' ? state.prevRoute : 'home';
  location.hash = '#' + back;
}

function SettingsView() {
  return [
    h('header', { class: 'top' },
      h('div', {}, h('h1', {}, 'Settings'), h('p', { class: 'sub' }, 'Changes save as you make them.')),
      h('button', { class: 'btn settings-close', onclick: closeSettings, 'aria-label': 'Close settings' }, icon('x', 'icon tiny'), 'Close')),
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
    StyleCard(),
    ThemeCard(),
    Card('Household',
      h('ul', { class: 'members' },
        state.members.map((m) =>
          h('li', {}, h('i', { class: 'dot', style: `background:${safeColor(m.color)}` }), m.name, m.id === state.me.id ? h('span', { class: 'muted' }, ' (you)') : null)))),
    GoogleConnectCard(),
    state.feeds.some((f) => f.member_id === state.me.id) ? GoogleCalendarsCard() : null,
    NotificationsCard(),
    NATIVE ? null : Card('Install on your phone',
      h('p', {}, h('b', {}, 'iPhone: '), 'open this page in Safari, tap Share, then “Add to Home Screen”.'),
      h('p', {}, h('b', {}, 'Android: '), 'open it in Chrome, tap the ⋮ menu, then “Install app”.')),
    Card('About',
      h('p', { class: 'muted small' }, 'What Home Base does and everything it can do.'),
      h('a', { href: '#about', class: 'btn' }, icon('info', 'icon tiny'), 'About Home Base')),
    Card('Account',
      DEMO ? h('p', { class: 'muted' }, 'Demo mode: data is saved in this browser only. Add your Supabase details to config.js to go live.') : null,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', onclick: signOut }, DEMO ? 'Switch person' : 'Sign out'),
        DEMO ? h('button', { class: 'btn danger-text', onclick: async () => { await store.reset(); state.me = null; render(); showToast('Demo data reset'); } }, 'Reset demo data') : null)),
  ];
}
