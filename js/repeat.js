'use strict';

// ---------- repeating to-dos ----------
// Rules use iCal RRULE pieces: FREQ, INTERVAL, BYDAY (MO,TH or 2TU / -1FR), BYMONTHDAY (15 or -1).
const REPEATS = [
  ['', 'Doesn’t repeat'],
  ['FREQ=DAILY', 'Every day'],
  ['FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'Every weekday (Mon–Fri)'],
  ['FREQ=WEEKLY', 'Every week'],
  ['FREQ=WEEKLY;INTERVAL=2', 'Every 2 weeks'],
  ['FREQ=MONTHLY', 'Every month'],
  ['FREQ=MONTHLY;INTERVAL=3', 'Every 3 months'],
  ['FREQ=YEARLY', 'Every year'],
  ['custom', 'Custom: pick days or a monthly date…'],
];
const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NTH = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', '-1': 'last' };
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const parseRule = (rule) => Object.fromEntries(String(rule || '').split(';').filter(Boolean).map((x) => x.split('=')));
const isoParts = (iso) => iso.split('-').map(Number);
const dowOf = (iso) => { const [y, m, d] = isoParts(iso); return new Date(y, m - 1, d).getDay(); };

function repeatLabel(rule) {
  const r = parseRule(rule);
  const n = Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1);
  const every = (one, many, unit) => (n === 1 ? one : `Every ${n} ${unit}`);
  switch (r.FREQ) {
    case 'DAILY': return every('Daily', '', 'days');
    case 'WEEKLY': {
      if (!r.BYDAY) return every('Weekly', '', 'weeks');
      const days = r.BYDAY.split(',').map((x) => WD.indexOf(x)).filter((i) => i >= 0).sort();
      if (n === 1 && days.join() === '1,2,3,4,5') return 'Weekdays';
      const names = days.map((i) => WD_SHORT[i]).join(', ');
      return n === 1 ? `Every ${names}` : `Every ${n} weeks · ${names}`;
    }
    case 'MONTHLY': {
      const lead = n === 1 ? 'Monthly' : `Every ${n} months`;
      if (r.BYMONTHDAY) return r.BYMONTHDAY === '-1' ? `${lead}, last day` : `${lead} on the ${ordinal(+r.BYMONTHDAY)}`;
      const m = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
      if (m) return `${lead}, ${NTH[m[1]]} ${WD_SHORT[WD.indexOf(m[2])]}`;
      return lead;
    }
    case 'YEARLY': return every('Yearly', '', 'years');
    default: return 'Repeats';
  }
}

// The next date this rule lands on, strictly after `iso`.
function stepRule(rule, iso) {
  const r = parseRule(rule);
  const n = Math.max(1, parseInt(r.INTERVAL || '1', 10) || 1);
  const [y, m, d] = isoParts(iso);
  switch (r.FREQ) {
    case 'DAILY': return addDays(iso, n);
    case 'WEEKLY': {
      if (!r.BYDAY) return addDays(iso, 7 * n);
      const days = r.BYDAY.split(',').map((x) => WD.indexOf(x)).filter((i) => i >= 0);
      if (!days.length) return addDays(iso, 7 * n);
      for (let x = addDays(iso, 1); dowOf(x) !== 0; x = addDays(x, 1)) if (days.includes(dowOf(x))) return x; // rest of this week
      const weekStart = addDays(iso, 7 * n - dowOf(iso)); // Sunday, n weeks on
      for (let i = 0; i < 7; i++) { const x = addDays(weekStart, i); if (days.includes(dowOf(x))) return x; }
      return addDays(iso, 7 * n);
    }
    case 'MONTHLY': {
      const inMonth = (yy, mm) => { // mm is 0-based
        const dim = new Date(yy, mm + 1, 0).getDate();
        if (r.BYMONTHDAY) { const k = parseInt(r.BYMONTHDAY, 10); return isoDate(new Date(yy, mm, k < 0 ? dim : Math.min(k, dim))); }
        const nth = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
        if (nth) {
          const wd = WD.indexOf(nth[2]), k = parseInt(nth[1], 10);
          if (k > 0) { const first = (wd - new Date(yy, mm, 1).getDay() + 7) % 7 + 1; return isoDate(new Date(yy, mm, Math.min(first + 7 * (k - 1), dim))); }
          const last = dim - ((new Date(yy, mm, dim).getDay() - wd + 7) % 7);
          return isoDate(new Date(yy, mm, last));
        }
        return isoDate(new Date(yy, mm, Math.min(d, dim)));
      };
      for (let i = 0; i <= 48; i += n) {
        const first = new Date(y, m - 1 + i, 1);
        const x = inMonth(first.getFullYear(), first.getMonth());
        if (x > iso) return x;
      }
      return addDays(iso, 30 * n);
    }
    case 'YEARLY': {
      const dim = new Date(y + n, m, 0).getDate();
      return isoDate(new Date(y + n, m - 1, Math.min(d, dim)));
    }
    default: return addDays(iso, 1);
  }
}
// First date on or after `iso` that fits the rule (used to line up the due date with the chosen days).
const firstOnOrAfter = (rule, iso) => { const x = stepRule(rule, addDays(iso, -1)); return x; };
function alignsWith(rule) { const r = parseRule(rule); return !!(r.BYDAY || r.BYMONTHDAY); }

// Next due date after `due` (or today), never on or before today.
function nextDue(rule, due) {
  const today = todayISO();
  let next = stepRule(rule, due || today);
  for (let guard = 0; next <= today && guard < 2000; guard++) next = stepRule(rule, next);
  return next;
}

// ----- "Custom" repeat builder in the task editor -----
function ruleFromForm(form) {
  const f = new FormData(form);
  const n = Math.min(99, Math.max(1, parseInt(f.get('rc_n'), 10) || 1));
  const unit = f.get('rc_unit');
  const due = f.get('due') || todayISO();
  const iv = n > 1 ? `;INTERVAL=${n}` : '';
  if (unit === 'days') return `FREQ=DAILY${iv}`;
  if (unit === 'years') return `FREQ=YEARLY${iv}`;
  if (unit === 'weeks') {
    const days = f.getAll('rc_day');
    return `FREQ=WEEKLY${iv};BYDAY=${(days.length ? days : [WD[dowOf(due)]]).join(',')}`;
  }
  if (f.get('rc_mode') === 'nth') return `FREQ=MONTHLY${iv};BYDAY=${f.get('rc_nth')}${f.get('rc_wd')}`;
  return `FREQ=MONTHLY${iv};BYMONTHDAY=${f.get('rc_mday')}`;
}
function updateRepeatSummary(form) {
  const box = form.querySelector('.repeat-custom');
  if (!box) return;
  box.dataset.unit = form.elements.rc_unit.value;
  const out = box.querySelector('.rc-summary');
  if (out) out.textContent = repeatLabel(ruleFromForm(form));
}
function RepeatBuilder(t) {
  const preset = REPEATS.some(([v]) => v === (t.repeat_rule || ''));
  const r = preset ? {} : parseRule(t.repeat_rule);
  const due = t.due || todayISO();
  const [, , dd] = isoParts(due);
  const unit = { DAILY: 'days', WEEKLY: 'weeks', MONTHLY: 'months', YEARLY: 'years' }[r.FREQ] || 'weeks';
  const days = r.FREQ === 'WEEKLY' && r.BYDAY ? r.BYDAY.split(',') : [WD[dowOf(due)]];
  const nth = /^(-?\d)([A-Z]{2})$/.exec(r.BYDAY || '');
  const mode = nth ? 'nth' : 'date';
  const dueNth = Math.min(4, Math.ceil(dd / 7));
  const sync = (e) => updateRepeatSummary(e.target.form);
  return h('div', { class: 'repeat-custom', 'data-unit': unit, hidden: preset },
    h('div', { class: 'rc-row' },
      h('span', {}, 'Every'),
      h('input', { type: 'number', name: 'rc_n', min: 1, max: 99, value: r.INTERVAL || 1, class: 'rc-n', 'aria-label': 'How often', oninput: sync }),
      h('select', { name: 'rc_unit', 'aria-label': 'Unit', onchange: sync },
        [['days', 'day(s)'], ['weeks', 'week(s)'], ['months', 'month(s)'], ['years', 'year(s)']].map(([v, l]) => h('option', { value: v, selected: v === unit }, l)))),
    h('div', { class: 'rc-week', role: 'group', 'aria-label': 'On these days' },
      WD.map((code, i) => h('label', { class: 'rc-day', title: WD_LONG[i] },
        h('input', { type: 'checkbox', name: 'rc_day', value: code, checked: days.includes(code), onchange: sync }),
        h('span', {}, WD_SHORT[i].slice(0, 2))))),
    h('div', { class: 'rc-month' },
      h('label', { class: 'rc-opt' },
        h('input', { type: 'radio', name: 'rc_mode', value: 'date', checked: mode === 'date', onchange: sync }),
        h('span', {}, 'On day'),
        h('select', { name: 'rc_mday', 'aria-label': 'Day of the month', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=date]').checked = true; sync(e); } },
          [...Array(31)].map((_, i) => h('option', { value: i + 1, selected: String(r.BYMONTHDAY || (nth ? '' : dd)) === String(i + 1) }, ordinal(i + 1))),
          h('option', { value: -1, selected: r.BYMONTHDAY === '-1' }, 'Last day'))),
      h('label', { class: 'rc-opt' },
        h('input', { type: 'radio', name: 'rc_mode', value: 'nth', checked: mode === 'nth', onchange: sync }),
        h('span', {}, 'On the'),
        h('select', { name: 'rc_nth', 'aria-label': 'Which week', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=nth]').checked = true; sync(e); } },
          [1, 2, 3, 4, -1].map((k) => h('option', { value: k, selected: nth ? nth[1] === String(k) : k === dueNth }, NTH[k]))),
        h('select', { name: 'rc_wd', 'aria-label': 'Weekday', onchange: (e) => { e.target.form.querySelector('[name=rc_mode][value=nth]').checked = true; sync(e); } },
          WD.map((code, i) => h('option', { value: code, selected: nth ? nth[2] === code : i === dowOf(due) }, WD_LONG[i]))))),
    h('p', { class: 'rc-summary muted small', 'aria-live': 'polite' }, preset ? '' : repeatLabel(t.repeat_rule)));
}
