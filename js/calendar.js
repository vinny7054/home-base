'use strict';

// ---------- calendar ----------
const OURS_COLOR = '#7c3aed';
const CAL_PREFS_KEY = 'homebase-cal-prefs';
const pad2 = (n) => String(n).padStart(2, '0');
const timeHM = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const fmtClock = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function loadCalPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(CAL_PREFS_KEY) || '{}');
    if (p.layers) Object.assign(state.layers, p.layers);
    if (['agenda', 'week', 'month'].includes(p.calView)) state.calView = p.calView;
  } catch {}
}
function saveCalPrefs() {
  try { localStorage.setItem(CAL_PREFS_KEY, JSON.stringify({ layers: state.layers, calView: state.calView })); } catch {}
}

function calRange() {
  const now = Date.now();
  const [y, m] = state.calMonth.split('-').map(Number);
  const monthStart = new Date(y, m - 1, 1).getTime();
  const monthEnd = new Date(y, m, 1).getTime();
  const af = state.agendaFrom ? new Date(state.agendaFrom + 'T00:00:00').getTime() : now;
  return {
    from: new Date(Math.min(now - 60 * DAY, monthStart - 7 * DAY, af - 2 * DAY)).toISOString(),
    to: new Date(Math.max(now + (state.agendaDays + 7) * DAY, monthEnd + 14 * DAY, af + (state.agendaDays + 7) * DAY)).toISOString(),
  };
}
const DAY = 86400000;

const ownerKey = (e) => (e.owner_id == null ? 'ours' : e.owner_id === state.me.id ? 'mine' : 'theirs');
function eventColor(e) {
  if (e.owner_id == null) return OURS_COLOR;
  const m = state.members.find((x) => x.id === e.owner_id);
  return safeColor(m && m.color);
}
const ownerLabel = (e) => {
  if (e.owner_id == null) return 'Ours';
  const m = state.members.find((x) => x.id === e.owner_id);
  return m ? memberName(m) : '';
};
const visibleEvents = () => [...state.events, ...tripEvents()].filter((e) => state.layers[ownerKey(e)]);

// Local days (YYYY-MM-DD) an event covers.
function eventDays(e) {
  const out = [];
  if (e.all_day) {
    let d = e.starts_at.slice(0, 10);
    const end = e.ends_at.slice(0, 10);
    do { out.push(d); d = addDays(d, 1); } while (d < end && out.length < 62);
    return out;
  }
  const s = new Date(e.starts_at), en = new Date(Math.max(new Date(e.ends_at).getTime() - 1, s.getTime()));
  let d = isoDate(s);
  const last = isoDate(en);
  while (d <= last && out.length < 62) { out.push(d); d = addDays(d, 1); }
  return out;
}

function eventsByDay(fromISO, toISO) {
  const map = new Map();
  for (const e of visibleEvents()) {
    for (const d of eventDays(e)) {
      if (d < fromISO || d > toISO) continue;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(e);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => (b.all_day - a.all_day) || a.starts_at.localeCompare(b.starts_at));
  }
  return map;
}

function tasksByDay() {
  const map = new Map();
  if (!state.layers.tasks) return map;
  for (const t of state.tasks) {
    if (t.done || !t.due) continue;
    if (!map.has(t.due)) map.set(t.due, []);
    map.get(t.due).push(t);
  }
  return map;
}

function eventTimeLabel(e, day) {
  if (e.all_day) return 'All day';
  const s = new Date(e.starts_at), en = new Date(e.ends_at);
  const sd = isoDate(s), ed = isoDate(new Date(en.getTime() - 1));
  if (sd === ed || en.getTime() === s.getTime()) return en > s ? `${fmtClock(s)} – ${fmtClock(en)}` : fmtClock(s);
  if (day === sd) return `From ${fmtClock(s)}`;
  if (day === ed) return `Until ${fmtClock(en)}`;
  return 'All day';
}

function EventRow(e, day) {
  const sub = [ownerLabel(e), e.location].filter(Boolean).join(' · ');
  return h('li', { class: 'ev' },
    h('button', {
        class: 'ev-btn',
        onclick: () => openEvent(e),
      },
      h('span', { class: 'ev-bar', style: `background:${eventColor(e)}` }),
      h('span', { class: 'ev-time' }, eventTimeLabel(e, day).split(' – ').map((x, i) => h('span', { class: i ? 'ev-end' : '' }, i ? '– ' + x : x))),
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, e.title),
        sub ? h('span', { class: 'ev-sub' }, sub) : null)));
}

function TaskDueRow(t) {
  const who = state.members.find((m) => m.id === t.assignee);
  return h('li', { class: 'ev ev-task' },
    h('button', { class: 'ev-btn', onclick: () => { state.editing = t.id; render(); } },
      h('span', { class: 'ev-bar task-bar' }),
      h('span', { class: 'ev-time' }, 'Due'),
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, t.title),
        h('span', { class: 'ev-sub' }, ['To-do', who ? memberName(who) : null].filter(Boolean).join(' · ')))));
}

function DayItems(day, evMap, taskMap) {
  const evs = evMap.get(day) || [];
  const tasks = taskMap.get(day) || [];
  return h('ul', { class: 'ev-list' }, evs.map((e) => EventRow(e, day)), tasks.map(TaskDueRow));
}

function LayerChips() {
  const o = other();
  const chips = [
    ['mine', 'Me', safeColor(state.me.color)],
    o ? ['theirs', o.name, safeColor(o.color)] : null,
    ['ours', 'Ours', OURS_COLOR],
    ['tasks', 'To-dos', null],
  ].filter(Boolean);
  return h('div', { class: 'chips layer-chips', role: 'group', 'aria-label': 'Show calendars' },
    chips.map(([k, label, color]) =>
      h('button', {
          class: 'chip layer' + (state.layers[k] ? ' on' : ''), 'aria-pressed': String(!!state.layers[k]),
          onclick: () => { state.layers[k] = !state.layers[k]; saveCalPrefs(); render(); },
        },
        color ? h('i', { class: 'dot', style: `background:${color}` }) : icon('todo', 'icon tiny'),
        label)));
}

function CalendarView() {
  const t = todayISO();
  const [y, m] = state.calMonth.split('-').map(Number);
  const monthName = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return [
    Header('Calendar'),
    h('div', { class: 'cal-toolbar' },
      h('div', { class: 'seg-row cal-seg' },
        [['agenda', 'Agenda'], ['week', 'Week'], ['month', 'Month']].map(([v, label]) =>
          h('button', { class: 'seg-btn' + (state.calView === v ? ' active' : ''), onclick: () => { state.calView = v; saveCalPrefs(); render(); } }, label))),
      h('button', { class: 'btn icon-only', 'aria-label': 'Search events', title: 'Search events', onclick: () => { state.searchOpen = true; render(); setTimeout(() => focusKeep('cal-search'), 30); } }, icon('search')),
      h('button', { class: 'btn', onclick: () => { state.freeOpen = true; render(); } }, 'Free time'),
      h('button', { class: 'btn primary', onclick: () => openNewEvent(state.calView === 'month' ? state.calSelected : state.calView === 'week' && state.calWeek && state.calWeek > t ? state.calWeek : t) }, icon('plus', 'icon tiny'), 'Event')),
    LayerChips(),
    state.calView === 'month' ? MonthView() : state.calView === 'week' ? WeekView() : AgendaView(),
    !DEMO && (state.feeds.length || state.googleCals.length)
      ? h('p', { class: 'cal-foot muted' }, syncSummary(), ' ',
          h('button', { class: 'link', onclick: syncNow, disabled: state.syncing }, state.syncing ? 'Syncing…' : 'Sync now'))
      : !DEMO
        ? h('p', { class: 'cal-foot muted' }, 'Connect your Google calendars in ', h('a', { href: '#account', class: 'link inline' }, 'Settings'), '.')
        : null,
  ];
}

function syncSummary() {
  const times = [...state.feeds, ...state.googleCals].map((f) => f.last_synced_at).filter(Boolean).sort();
  if (!times.length) return 'Google calendars not synced yet.';
  const mins = Math.round((Date.now() - new Date(times[0]).getTime()) / 60000);
  return `Google calendars synced ${mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago'}.`;
}

function AgendaView() {
  const today = todayISO();
  const from = state.agendaFrom || today, to = addDays(from, state.agendaDays);
  const shift = (days) => { state.agendaFrom = addDays(from, days); if (state.agendaFrom === today) state.agendaFrom = null; scheduleRefresh(); render(); };
  const evMap = eventsByDay(from, to);
  const taskMap = tasksByDay();
  // Overdue to-dos show under today.
  if (state.layers.tasks && from === today) {
    const late = state.tasks.filter((x) => !x.done && x.due && x.due < from);
    if (late.length) taskMap.set(from, [...late, ...(taskMap.get(from) || [])]);
  }
  const days = [...new Set([...evMap.keys(), ...[...taskMap.keys()].filter((d) => d >= from && d <= to)])].sort();
  if (!days.includes(from)) days.unshift(from);
  const [fy] = from.split('-').map(Number);
  const navLabel = from === today ? 'From today' : `From ${shortDate(from)}${fy !== new Date().getFullYear() ? ', ' + fy : ''}`;
  return h('div', { class: 'agenda' },
    PeriodNav(navLabel, () => shift(-28), () => shift(28), from !== today, 'Earlier', 'Later'),
    days.map((d) =>
      h('section', { class: 'agenda-day' + (d === today ? ' today' : '') },
        h('h2', { class: 'agenda-date' },
          h('span', {}, d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : dayLabel(d)),
          d === today || d === addDays(today, 1) ? h('span', { class: 'muted' }, longDate(d)) : null),
        (evMap.get(d) || []).length || (taskMap.get(d) || []).length
          ? DayItems(d, evMap, taskMap)
          : h('p', { class: 'empty small' }, 'Nothing planned.'))),
    h('button', { class: 'btn more-btn', onclick: () => { state.agendaDays += 60; scheduleRefresh(); render(); } }, 'Show more'));
}

const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};
const shortDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function MonthView() {
  const [y, m] = state.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const gridStart = isoDate(new Date(y, m - 1, 1 - first.getDay())); // weeks start on Sunday
  const lastDay = isoDate(new Date(y, m, 0));
  const weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
  const gridEnd = addDays(gridStart, weeks * 7 - 1);
  const evMap = eventsByDay(gridStart, gridEnd);
  const taskMap = tasksByDay();
  const t = todayISO();
  const go = (delta) => {
    const d = new Date(y, m - 1 + delta, 1);
    state.calMonth = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    state.calSelected = state.calMonth === t.slice(0, 7) ? t : `${state.calMonth}-01`;
    scheduleRefresh();
    render();
  };
  const wd = [...Array(7)].map((_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(gridStart, i);
    const evs = evMap.get(d) || [];
    const tk = taskMap.get(d) || [];
    const inMonth = d.slice(0, 7) === state.calMonth;
    cells.push(h('button', {
        class: 'mcell' + (inMonth ? '' : ' out') + (d === t ? ' today' : '') + (d === state.calSelected ? ' sel' : ''),
        onclick: () => { state.calSelected = d; render(); },
        'aria-label': `${dayLabel(d)}, ${evs.length + tk.length} items`,
      },
      h('span', { class: 'mnum' }, String(Number(d.slice(8)))),
      h('span', { class: 'mdots' },
        evs.slice(0, 3).map((e) => h('span', { class: 'mev', style: `--c:${eventColor(e)}` }, h('span', { class: 'mev-t' }, e.title))),
        evs.length > 3 ? h('span', { class: 'mmore' }, `+${evs.length - 3}`) : null,
        tk.length ? h('span', { class: 'mtask' }, `${tk.length} due`) : null)));
  }
  const sel = state.calSelected && state.calSelected >= gridStart && state.calSelected <= gridEnd ? state.calSelected : null;
  return [
    PeriodNav(new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), () => go(-1), () => go(1), state.calMonth !== t.slice(0, 7), 'Previous month', 'Next month'),
    h('div', { class: 'month' },
      wd.map((x) => h('span', { class: 'mwd' }, x)),
      cells),
    sel
      ? h('section', { class: 'agenda-day' },
          h('h2', { class: 'agenda-date' }, dayLabel(sel)),
          (evMap.get(sel) || []).length || (taskMap.get(sel) || []).length
            ? DayItems(sel, evMap, taskMap)
            : h('p', { class: 'empty small' }, 'Nothing planned.'),
          h('button', { class: 'link', onclick: () => openNewEvent(sel) }, '+ Add event on this day'))
      : null,
  ];
}

// ----- add / edit events -----
function openNewEvent(day, opts = {}) {
  const now = new Date();
  const startH = day === todayISO() ? Math.min(now.getHours() + 1, 22) : 18;
  state.draftEvent = {
    title: '', all_day: false, date: day || todayISO(), endDate: day || todayISO(),
    start: opts.start || `${pad2(startH)}:00`, end: opts.end || `${pad2(Math.min(startH + 1, 23))}:00`,
    owner: '', location: '', notes: '',
  };
  state.editingEvent = 'new';
  render();
}

function writableGoogleCals() {
  return state.googleCals.filter((c) => c.can_write && (c.member_id === state.me.id || c.as_ours));
}
const gcalLabel = (c) => c.name + (c.as_ours ? ' (Ours)' : c.member_id !== state.me.id ? ` (${(memberById(c.member_id) || {}).name || ''})` : '');

function EventEditor() {
  const isNew = state.editingEvent === 'new';
  const ev = isNew ? null : state.events.find((x) => x.id === state.editingEvent);
  if (!isNew && !ev) { state.editingEvent = null; return null; }
  const googleCal = ev && ev.source === 'google' ? state.googleCals.find((c) => c.id === ev.google_calendar_id) : null;
  const targets = isNew ? writableGoogleCals() : [];
  let lastTarget = '';
  try { lastTarget = localStorage.getItem('homebase-event-target') || ''; } catch {}
  if (!targets.some((c) => c.id === lastTarget)) lastTarget = '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const d = isNew ? state.draftEvent : {
    title: ev.title, all_day: ev.all_day,
    date: ev.all_day ? ev.starts_at.slice(0, 10) : isoDate(new Date(ev.starts_at)),
    endDate: ev.all_day ? addDays(ev.ends_at.slice(0, 10), -1) : isoDate(new Date(ev.ends_at)),
    start: ev.all_day ? '18:00' : timeHM(new Date(ev.starts_at)),
    end: ev.all_day ? '19:00' : timeHM(new Date(ev.ends_at)),
    owner: ev.owner_id || '', location: ev.location || '', notes: ev.notes || '',
  };
  const close = () => { state.editingEvent = null; render(); };
  const choices = [['', 'Ours'], ...state.members.map((m) => [m.id, memberName(m)])];
  const allDayToggle = (e) => {
    const form = e.target.form;
    form.classList.toggle('is-all-day', e.target.checked);
  };
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); }, onkeydown: (e) => { if (e.key === 'Escape') close(); } },
    h('form', {
        class: 'sheet' + (d.all_day ? ' is-all-day' : '') + (googleCal || (isNew && lastTarget) ? ' to-google' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'New event' : 'Edit event',
        onsubmit: (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const allDay = f.get('all_day') === 'on';
          const date = String(f.get('date'));
          let starts, ends;
          if (allDay) {
            let endDate = String(f.get('endDate') || date);
            if (endDate < date) endDate = date;
            starts = `${date}T00:00:00.000Z`;
            ends = `${addDays(endDate, 1)}T00:00:00.000Z`;
          } else {
            const s = new Date(`${date}T${f.get('start') || '18:00'}`);
            let en = new Date(`${date}T${f.get('end') || '19:00'}`);
            if (en <= s) en = new Date(en.getTime() + DAY); // e.g. 10 PM – 1 AM
            starts = s.toISOString();
            ends = en.toISOString();
          }
          const row = {
            title: String(f.get('title') || '').trim() || 'Untitled',
            all_day: allDay, starts_at: starts, ends_at: ends,
            owner_id: f.get('owner') || null,
            location: String(f.get('location') || '').trim() || null,
            notes: String(f.get('notes') || ''),
          };
          state.editingEvent = null;
          const target = isNew ? String(f.get('target') || '') : '';
          try { if (isNew) localStorage.setItem('homebase-event-target', target); } catch {}
          if (isNew && target) {
            const gc = state.googleCals.find((c) => c.id === target);
            const temp = { ...row, id: 'tmp-' + uid(), source: 'google', google_calendar_id: target, owner_id: gc && gc.as_ours ? null : (gc ? gc.member_id : state.me.id) };
            state.events = [...state.events, temp];
            render();
            store.googleAction('create-event', { calendar_id: target, event: row, time_zone: tz })
              .then(() => showToast(`Added to Google Calendar (${gc ? gc.name : 'Google'})`))
              .catch((err) => { state.events = state.events.filter((x) => x.id !== temp.id); showToast(err.message || String(err)); })
              .finally(scheduleRefresh);
          } else if (isNew) {
            state.events = [...state.events, { ...row, id: 'tmp-' + uid(), source: 'app' }];
            render();
            save(() => store.createEvent(row));
          } else if (googleCal) {
            const before = { ...ev };
            Object.assign(ev, row, { owner_id: ev.owner_id });
            render();
            store.googleAction('update-event', { event_id: ev.id, event: row, time_zone: tz })
              .then(() => showToast('Updated in Google Calendar'))
              .catch((err) => { Object.assign(ev, before); showToast(err.message || String(err)); })
              .finally(scheduleRefresh);
          } else {
            Object.assign(ev, row);
            render();
            save(() => store.updateEvent(ev.id, row));
          }
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New event' : 'Edit event'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      googleCal ? h('p', { class: 'google-note' }, `Google Calendar · ${gcalLabel(googleCal)}. Changes are saved to Google.`) : null,
      targets.length
        ? h('label', { class: 'field' }, h('span', {}, 'Save to'),
            h('select', {
                name: 'target',
                onchange: (e) => e.target.form.classList.toggle('to-google', !!e.target.value),
              },
              h('option', { value: '', selected: !lastTarget }, 'Home Base'),
              targets.map((c) => h('option', { value: c.id, selected: c.id === lastTarget }, `Google: ${gcalLabel(c)}`))))
        : null,
      h('label', { class: 'field' }, h('span', {}, 'What'),
        h('input', { name: 'title', value: d.title, 'data-keep': 'ev-title', required: true, maxlength: 200, placeholder: 'Dinner with the Parkers' })),
      h('label', { class: 'check-row' },
        h('input', { type: 'checkbox', name: 'all_day', checked: d.all_day, onchange: allDayToggle }), h('span', {}, 'All day')),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Date'), h('input', { type: 'date', name: 'date', value: d.date, required: true, 'data-keep': 'ev-date' })),
        h('label', { class: 'field only-all-day' }, h('span', {}, 'Until'), h('input', { type: 'date', name: 'endDate', value: d.endDate, 'data-keep': 'ev-end-date' }))),
      h('div', { class: 'field-row only-timed' },
        h('label', { class: 'field' }, h('span', {}, 'Starts'), h('input', { type: 'time', name: 'start', value: d.start, 'data-keep': 'ev-start' })),
        h('label', { class: 'field' }, h('span', {}, 'Ends'), h('input', { type: 'time', name: 'end', value: d.end, 'data-keep': 'ev-end' }))),
      h('fieldset', { class: 'field only-app' },
        h('legend', {}, 'Whose'),
        h('div', { class: 'seg-row' },
          choices.map(([v, label]) =>
            h('label', { class: 'seg-opt' },
              h('input', { type: 'radio', name: 'owner', value: v, checked: (d.owner || '') === v }),
              h('span', { class: 'seg-btn' }, label))))),
      h('label', { class: 'field' }, h('span', {}, 'Where'),
        h('input', { name: 'location', value: d.location, 'data-keep': 'ev-loc', maxlength: 300, placeholder: 'Optional' })),
      h('label', { class: 'field' }, h('span', {}, 'Notes'),
        h('textarea', { name: 'notes', rows: 2, value: d.notes, 'data-keep': 'ev-notes' })),
      h('div', { class: 'sheet-actions' },
        !isNew
          ? h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => {
                state.editingEvent = null;
                const removed = ev;
                state.events = state.events.filter((x) => x.id !== ev.id);
                render();
                if (googleCal) {
                  store.googleAction('delete-event', { event_id: removed.id })
                    .then(() => showToast('Deleted from Google Calendar'))
                    .catch((err) => { state.events = [...state.events, removed]; showToast(err.message || String(err)); })
                    .finally(scheduleRefresh);
                } else save(() => store.deleteEvent(removed.id));
              },
            }, icon('trash', 'icon tiny'), googleCal ? 'Delete from Google' : 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, 'Save'))));
}

function EventDetail() {
  const e = state.events.find((x) => x.id === state.viewingEvent);
  if (!e) { state.viewingEvent = null; return null; }
  const close = () => { state.viewingEvent = null; render(); };
  const days = eventDays(e);
  const when = e.all_day
    ? (days.length > 1 ? `${shortDate(days[0])} – ${shortDate(days[days.length - 1])}, all day` : `${dayLabel(days[0])}, all day`)
    : `${dayLabel(isoDate(new Date(e.starts_at)))}, ${eventTimeLabel(e, isoDate(new Date(e.starts_at)))}`;
  return h('div', { class: 'sheet-backdrop', onclick: (ev) => { if (ev.target === ev.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': e.title },
      h('div', { class: 'sheet-head' },
        h('h2', {}, e.title),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('p', { class: 'detail-line' }, h('i', { class: 'dot', style: `background:${eventColor(e)}` }), ownerLabel(e)),
      h('p', { class: 'detail-line' }, when),
      e.location ? h('p', { class: 'detail-line' }, e.location) : null,
      h('p', { class: 'muted small' }, canEditGoogle(e)
        ? 'From Google Calendar. Tap Edit to change it; changes are saved to Google.'
        : e.google_calendar_id && state.googleCals.some((c) => c.id === e.google_calendar_id && c.can_write)
          ? 'From Google Calendar. Only the person who connected this calendar can change it.'
          : 'From Google Calendar. To change it, edit it in Google Calendar; it updates here within 15 minutes.'),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn', onclick: () => { state.viewingEvent = null; sendChat({ body: `${e.title} — ${when}` }); location.hash = '#messages'; } }, icon('messages', 'icon tiny'), 'Send to chat'),
        canEditGoogle(e)
          ? h('button', { class: 'btn primary', onclick: () => { state.viewingEvent = null; state.editingEvent = e.id; render(); } }, 'Edit')
          : h('button', { class: 'btn primary', onclick: close }, 'Done'))));
}

// ----- "Are we both free?" -----
function findFreeSlots(daysAhead, minHours, dayStartH = 8, dayEndH = 22) {
  const busy = state.events
    .filter((e) => !e.all_day)
    .map((e) => [new Date(e.starts_at).getTime(), new Date(e.ends_at).getTime()])
    .sort((a, b) => a[0] - b[0]);
  const slots = [];
  const now = Date.now();
  for (let i = 0; i < daysAhead; i++) {
    const day = addDays(todayISO(), i);
    const [y, m, d] = day.split('-').map(Number);
    let ws = new Date(y, m - 1, d, dayStartH).getTime();
    const we = new Date(y, m - 1, d, dayEndH).getTime();
    if (we <= now) continue;
    if (ws < now) ws = Math.ceil(now / 1800000) * 1800000; // next half hour
    let cursor = ws;
    for (const [bs, be] of busy) {
      if (be <= cursor || bs >= we) continue;
      if (bs - cursor >= minHours * 3600000) slots.push([cursor, bs, day]);
      cursor = Math.max(cursor, be);
      if (cursor >= we) break;
    }
    if (we - cursor >= minHours * 3600000) slots.push([cursor, we, day]);
  }
  return slots;
}

function FreeTimeSheet() {
  const close = () => { state.freeOpen = false; render(); };
  const slots = findFreeSlots(state.freeDays, state.freeHours);
  const o = other();
  const opt = (key, val, label) =>
    h('button', { type: 'button', class: 'seg-btn' + (state[key] === val ? ' active' : ''), onclick: () => { state[key] = val; render(); } }, label);
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Free time' },
      h('div', { class: 'sheet-head' },
        h('h2', {}, o ? `When are you and ${o.name} both free?` : 'Free time'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('div', { class: 'field' }, h('span', {}, 'Looking ahead'),
        h('div', { class: 'seg-row' }, opt('freeDays', 7, '1 week'), opt('freeDays', 14, '2 weeks'), opt('freeDays', 30, '1 month'))),
      h('div', { class: 'field' }, h('span', {}, 'At least'),
        h('div', { class: 'seg-row' }, opt('freeHours', 1, '1 hour'), opt('freeHours', 2, '2 hours'), opt('freeHours', 4, '4 hours'))),
      h('p', { class: 'muted small' }, 'Between 8 AM and 10 PM, around both calendars and “Ours”. All-day events don’t count as busy.'),
      slots.length
        ? h('ul', { class: 'free-list' },
            slots.slice(0, 40).map(([s, e, day]) => {
              const hrs = (e - s) / 3600000;
              return h('li', {},
                h('button', {
                    class: 'free-slot',
                    onclick: () => {
                      state.freeOpen = false;
                      const st = new Date(s);
                      const en = new Date(Math.min(e, s + state.freeHours * 3600000));
                      openNewEvent(day, { start: timeHM(st), end: timeHM(en) });
                    },
                  },
                  h('span', { class: 'free-day' }, dayLabel(day)),
                  h('span', {}, `${fmtClock(new Date(s))} – ${fmtClock(new Date(e))}`),
                  h('span', { class: 'muted' }, hrs >= 1 ? `${Math.round(hrs * 10) / 10} h` : '')));
            }))
        : h('p', { class: 'empty' }, 'No free time that long. Try a shorter length or a longer range.')));
}

// ----- Google calendar links (Settings) -----
function GoogleCalendarsCard() {
  if (DEMO) return Card('Google calendars', h('p', { class: 'muted' }, 'Linking Google calendars works in the live app, not in demo mode.'));
  const mine = state.feeds.filter((f) => f.member_id === state.me.id);
  const theirs = state.feeds.filter((f) => f.member_id !== state.me.id);
  const o = other();
  const status = (f) => f.last_error
    ? h('span', { class: 'feed-err' }, f.last_error)
    : f.last_synced_at
      ? h('span', { class: 'muted' }, `${f.event_count ?? 0} events · synced ${new Date(f.last_synced_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`)
      : h('span', { class: 'muted' }, 'Waiting for first sync…');
  return Card('Calendars linked by address',
    h('p', { class: 'muted small' }, 'Calendars you linked with a secret address. You can remove these once the same calendars are ticked under Google Calendar above.'),
    mine.length
      ? h('ul', { class: 'feeds' }, mine.map((f) =>
          h('li', {},
            h('div', { class: 'feed-main' }, h('b', {}, f.name), status(f)),
            state.confirmRemoveFeed === f.id
              ? h('div', { class: 'btn-row' },
                  h('button', { class: 'btn danger', onclick: () => { state.confirmRemoveFeed = null; save(() => store.removeFeed(f.id)); } }, 'Remove'),
                  h('button', { class: 'btn', onclick: () => { state.confirmRemoveFeed = null; render(); } }, 'Keep'))
              : h('button', { class: 'link muted', onclick: () => { state.confirmRemoveFeed = f.id; render(); } }, 'Remove'))))
      : h('p', {}, 'No calendars linked yet.'),
    h('form', { class: 'feed-form', onsubmit: addFeed },
      h('label', { class: 'field' }, h('span', {}, 'Calendar name'),
        h('input', { name: 'name', placeholder: 'e.g. Personal, Work', maxlength: 40, required: true, 'data-keep': 'feed-name' })),
      h('label', { class: 'field' }, h('span', {}, 'Secret address in iCal format'),
        h('input', { name: 'url', type: 'url', placeholder: 'https://calendar.google.com/calendar/ical/…/basic.ics', required: true, 'data-keep': 'feed-url', autocomplete: 'off' })),
      h('button', { class: 'btn primary', disabled: state.syncing }, state.syncing ? 'Linking…' : 'Link calendar')),
    h('details', { class: 'help' },
      h('summary', {}, 'Where do I find that address?'),
      h('ol', {},
        h('li', {}, 'On a computer, open calendar.google.com.'),
        h('li', {}, 'Click the gear (top right) → Settings.'),
        h('li', {}, 'On the left under “Settings for my calendars”, click the calendar you want.'),
        h('li', {}, 'Scroll to “Integrate calendar” and copy “Secret address in iCal format”.'),
        h('li', {}, 'Paste it here. Repeat for each calendar you want to show.')),
      h('p', { class: 'muted small' }, 'Anyone with that address can see the calendar, so keep it private. Home Base stores it so only the server can read it; it never shows it again, not even to you.')),
    o ? h('div', { class: 'feeds-other' },
      h('h3', {}, `${o.name}’s calendars`),
      theirs.length
        ? h('ul', { class: 'feeds' }, theirs.map((f) => h('li', {}, h('div', { class: 'feed-main' }, h('b', {}, f.name), status(f)))))
        : h('p', { class: 'muted small' }, `${o.name} hasn’t linked any yet. They can do it from Settings on their phone or computer.`)) : null);
}

async function addFeed(e) {
  e.preventDefault();
  const form = e.target;
  const name = form.elements.name.value.trim();
  const url = form.elements.url.value.trim();
  if (!/^(https?|webcal):\/\//i.test(url)) { showToast('That doesn’t look like a calendar address.'); return; }
  if (/calendar\.google\.com\/calendar\/(u\/\d\/)?r|embed\?/.test(url)) { showToast('That’s the normal calendar link. Use the “Secret address in iCal format” instead.'); return; }
  state.syncing = true;
  render();
  try {
    const feed = await store.addFeed(name, url);
    form.elements.name.value = '';
    form.elements.url.value = '';
    const res = await store.syncCalendars(feed.id);
    const r = res && res.results && res.results[0];
    showToast(r && r.error ? `Linked, but: ${r.error}` : `Linked “${name}”${r ? ` · ${r.events} events` : ''}`);
  } catch (err) {
    showToast('Couldn’t link that calendar: ' + (err.message || err));
  }
  state.syncing = false;
  scheduleRefresh();
}

async function syncNow() {
  state.syncing = true;
  render();
  try {
    const out = await Promise.allSettled([
      state.feeds.length ? store.syncCalendars() : Promise.resolve({ results: [] }),
      state.googleCals.length ? store.googleAction('sync') : Promise.resolve({ results: [] }),
    ]);
    const failed = out.find((x) => x.status === 'rejected');
    if (failed) throw failed.reason;
    const errs = out.flatMap((x) => (x.value && x.value.results) || []).filter((r) => r.error);
    showToast(errs.length ? `Some calendars couldn’t sync: ${errs[0].error}` : 'Calendars synced');
  } catch (err) {
    showToast('Sync failed: ' + (err.message || err));
  }
  state.syncing = false;
  scheduleRefresh();
}

// ----- Home: today's plans -----
function TodayCard() {
  const t = todayISO();
  const evMap = eventsByDay(t, t);
  const all = (evMap.get(t) || []);
  return Card('Today',
    all.length
      ? h('ul', { class: 'ev-list compact' }, all.map((e) => EventRow(e, t)))
      : Empty('Nothing on the calendar today.'),
    h('a', { href: '#calendar', class: 'link' }, 'Open calendar →'));
}
