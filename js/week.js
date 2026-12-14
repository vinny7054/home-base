'use strict';

// ---------- planner week view ----------
function weekStartOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return isoDate(new Date(y, m - 1, d - dt.getDay())); // Sunday
}

const shortClock = (d) =>
  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/:00(?=\s?[AP]M)/i, '').replace(/\s?AM/i, 'a').replace(/\s?PM/i, 'p');

function plannerTime(e, day) {
  if (e.all_day) return '';
  const s = new Date(e.starts_at);
  if (isoDate(s) === day) return shortClock(s);
  return '…';
}

function PlannerDay(day, evMap, taskMap, t) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const evs = evMap.get(day) || [];
  const tasks = taskMap.get(day) || [];
  return h('section', { class: 'pday' + (day === t ? ' today' : '') },
    h('header', { class: 'pday-head' },
      h('span', { class: 'pday-name' }, dt.toLocaleDateString(undefined, { weekday: 'long' })),
      h('span', { class: 'pday-num' }, String(d)),
      h('button', { class: 'pday-add', 'aria-label': `Add event on ${dayLabel(day)}`, onclick: () => openNewEvent(day) }, icon('plus', 'icon tiny'))),
    evs.length || tasks.length
      ? h('ul', { class: 'pday-list' },
          evs.map((e) => h('li', {},
            h('button', {
                class: 'pev' + (e.all_day ? ' allday' : ''), style: `--c:${eventColor(e)}`,
                onclick: () => openEvent(e),
              },
              plannerTime(e, day) ? h('span', { class: 'pev-time' }, plannerTime(e, day)) : null,
              h('span', { class: 'pev-title' }, e.title)))),
          tasks.map((tk) => h('li', {},
            h('button', { class: 'pev ptask', onclick: () => { state.editing = tk.id; render(); } },
              h('span', { class: 'pbox', 'aria-hidden': 'true' }),
              h('span', { class: 'pev-title' }, tk.title)))))
      : h('button', { class: 'pday-empty', onclick: () => openNewEvent(day), 'aria-label': `Add event on ${dayLabel(day)}` }, ''));
}

let weekNoteTimer = null;
function saveWeekNoteSoon(week, body, now = false) {
  state.weekNote = { week, body };
  clearTimeout(weekNoteTimer);
  const go = () => store.saveWeekNote(week, body).catch((e) => showToast('Couldn’t save notes: ' + (e.message || e)));
  if (now) go(); else weekNoteTimer = setTimeout(go, 700);
}

function PlannerNotes(ws) {
  const note = state.weekNote && state.weekNote.week === ws ? state.weekNote : null;
  return h('section', { class: 'pday pnotes' },
    h('header', { class: 'pday-head' }, h('span', { class: 'pday-name' }, 'Notes')),
    state.weekNotesMissing
      ? h('p', { class: 'muted small' }, 'Week notes need a one-time database step (see the setup message).')
      : h('textarea', {
          class: 'pnotes-text', 'data-keep': 'week-notes-' + ws, 'data-keep-live': '1', 'aria-label': 'Notes for this week',
          placeholder: 'Notes for this week…', value: note ? note.body : '',
          oninput: (e) => saveWeekNoteSoon(ws, e.target.value),
          onblur: (e) => { if (!note || e.target.value !== note.body || weekNoteTimer) saveWeekNoteSoon(ws, e.target.value, true); },
        }));
}

function WeekView() {
  const t = todayISO();
  if (!state.calWeek) state.calWeek = weekStartOf(t);
  const ws = state.calWeek;
  const we = addDays(ws, 6);
  const evMap = eventsByDay(ws, we);
  const taskMap = tasksByDay();
  const go = (weeks) => {
    state.calWeek = weeks === 0 ? weekStartOf(t) : addDays(ws, 7 * weeks);
    state.calMonth = state.calWeek.slice(0, 7);
    scheduleRefresh();
    render();
  };
  const days = [...Array(7)].map((_, i) => addDays(ws, i));
  return [
    PeriodNav(weekRangeLabel(ws), () => go(-1), () => go(1), ws !== weekStartOf(t), 'Previous week', 'Next week'),
    h('div', { class: 'planner' },
      days.map((d) => PlannerDay(d, evMap, taskMap, t)),
      PlannerNotes(ws)),
  ];
}

function weekRangeLabel(ws) {
  const we = addDays(ws, 6);
  const [y1, m1, d1] = ws.split('-').map(Number);
  const [y2, m2, d2] = we.split('-').map(Number);
  const a = new Date(y1, m1 - 1, d1), b = new Date(y2, m2 - 1, d2);
  const sameMonth = m1 === m2 && y1 === y2;
  const left = a.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  const right = sameMonth ? String(d2) : b.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  return `${left} – ${right}, ${y2}`;
}
