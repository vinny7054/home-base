'use strict';

// ----- new widgets -----
function WeekCard() {
  const t = todayISO();
  const ws = state.miniWeek || weekStartOf(t);
  const we = addDays(ws, 6);
  const evMap = eventsByDay(ws, we);
  const tasks = tasksByDay();
  const shift = (n) => { state.miniWeek = n ? addDays(ws, 7 * n) : null; scheduleRefresh(); render(); };
  const openDay = (d) => { state.calView = 'week'; jumpTo(d); location.hash = '#calendar'; };
  return h('section', { class: 'card mini-cal week-card' },
    h('div', { class: 'mini-head' },
      h('button', { class: 'mini-nav', 'aria-label': 'Previous week', onclick: () => shift(-1) }, '‹'),
      h('button', { class: 'mini-title', onclick: () => shift(0), title: 'This week' }, weekRangeLabel(ws)),
      h('button', { class: 'mini-nav', 'aria-label': 'Next week', onclick: () => shift(1) }, '›')),
    h('ol', { class: 'wk-days' },
      [...Array(7)].map((_, i) => {
        const d = addDays(ws, i);
        const evs = evMap.get(d) || [];
        const due = (tasks.get(d) || []).length;
        const dt = new Date(d + 'T12:00:00');
        return h('li', { class: 'wk-row' + (d === t ? ' today' : '') + (d < t ? ' past' : '') },
          h('button', { class: 'wk-date', onclick: () => openDay(d), 'aria-label': `Open ${dayLabel(d)} in the calendar` },
            h('span', { class: 'wk-wd' }, dt.toLocaleDateString(undefined, { weekday: 'short' })),
            h('b', { class: 'wk-num' }, String(dt.getDate()))),
          h('div', { class: 'wk-evs' },
            evs.slice(0, 3).map((e) =>
              h('button', { class: 'wk-ev', style: `--c:${eventColor(e)}`, onclick: () => openEvent(e), title: e.title },
                h('span', { class: 'wk-time' }, e.all_day ? 'All day' : fmtClock(new Date(e.starts_at)).replace(/\s?([AP])M/i, (_, x) => x.toLowerCase())),
                h('span', { class: 'wk-title' }, e.title))),
            evs.length > 3 ? h('button', { class: 'wk-more', onclick: () => openDay(d) }, `+${evs.length - 3} more`) : null,
            due ? h('span', { class: 'wk-due' }, `${due} to-do${due === 1 ? '' : 's'} due`) : null,
            !evs.length && !due ? h('span', { class: 'wk-free' }, 'Free') : null));
      })),
    h('a', { href: '#calendar', class: 'link', onclick: () => { state.calView = 'week'; state.calWeek = ws; } }, 'Open calendar →'));
}

function ClockCard() {
  const now = new Date();
  const parts = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).match(/(\d+):(\d+)\s*(\w+)?/) || [];
  return h('section', { class: 'card clock-card', 'aria-label': 'Clock' },
    h('div', { class: 'clock-tile' }, h('b', { class: 'clock-h' }, pad2(Number(parts[1] || now.getHours()))), h('span', { class: 'clock-ampm' }, (parts[3] || '').toUpperCase())),
    h('div', { class: 'clock-tile' }, h('b', { class: 'clock-m' }, parts[2] || pad2(now.getMinutes())), h('span', { class: 'clock-day' }, now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase())));
}
// keep the clock ticking without redrawing the page
setInterval(() => {
  const hEl = document.querySelector('.clock-h');
  if (!hEl) return;
  const now = new Date();
  const parts = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).match(/(\d+):(\d+)\s*(\w+)?/) || [];
  document.querySelectorAll('.clock-h').forEach((x) => { x.textContent = pad2(Number(parts[1])); });
  document.querySelectorAll('.clock-m').forEach((x) => { x.textContent = parts[2]; });
  document.querySelectorAll('.clock-ampm').forEach((x) => { x.textContent = (parts[3] || '').toUpperCase(); });
  document.querySelectorAll('.clock-day').forEach((x) => { x.textContent = now.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase(); });
}, 15000);

function LinksCard() {
  const upcoming = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on)).slice(0, 2);
  const link = (href, ic, label, onclick) => h('li', {}, h('a', { href, class: 'qlink', onclick }, icon(ic, 'icon tiny'), h('span', {}, label)));
  return Card('Quick links',
    h('ul', { class: 'qlinks' },
      link('#calendar', 'calendar', 'Calendar'),
      state.lists.map((l) => link('#todo', 'todo', l.name, () => { state.activeList = l.id; })),
      upcoming.map((t) => link('#trip-' + t.id, 'trips', t.name)),
      link('#messages', 'messages', 'Messages'),
      link('#account', 'settings', 'Settings')));
}

function TasksTableCard() {
  const t = todayISO();
  const open = state.tasks.filter((x) => !x.done && x.due && x.due <= t).sort(byDue).slice(0, 8);
  const total = state.tasks.filter((x) => !x.done).length;
  return Card('Get things done',
    h('div', { class: 'ntable-wrap' },
      h('table', { class: 'ntable' },
        h('thead', {}, h('tr', {},
          h('th', {}, 'To-do'), h('th', { class: 'c-done' }, 'Done'), h('th', {}, 'Due'), h('th', {}, 'Who'), h('th', { class: 'c-list' }, 'List'))),
        h('tbody', {},
          open.map((x) => {
            const who = state.members.find((m) => m.id === x.assignee);
            const list = state.lists.find((l) => l.id === x.list_id);
            const late = x.due && x.due < t;
            return h('tr', {},
              h('td', {}, h('button', { class: 'tlink', onclick: () => { state.editing = x.id; render(); } }, x.title)),
              h('td', { class: 'c-done' }, h('button', { class: 'nbox', 'aria-label': `Mark “${x.title}” done`, onclick: () => toggleTask(x) })),
              h('td', { class: late ? 'late' : '' }, x.due ? fmtDue(x.due) : ''),
              h('td', {}, who ? h('span', { class: 'ntag', style: `--c:${safeColor(who.color)}` }, memberName(who)) : h('span', { class: 'ntag' }, 'Either')),
              h('td', { class: 'c-list' }, list ? h('span', { class: 'ntag plain' }, list.name) : ''));
          }),
          open.length ? null : h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Nothing due today.')),
          h('tr', { class: 'new-row' }, h('td', { colspan: 5 },
            h('button', { class: 'tlink muted', onclick: () => { state.draftTask = { title: '', list_id: state.activeList || (state.lists[0] || {}).id, assignee: null, due: null, notes: '', repeat_rule: null }; state.editing = 'new'; render(); setTimeout(() => focusKeep('ed-title'), 30); } }, '+ New')))))),
    total ? h('a', { href: '#todo', class: 'link' }, `All ${total} open to-dos →`) : null);
}
