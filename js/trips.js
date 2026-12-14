'use strict';

// ---------- trips ----------
const TRIP_STATUS = [['idea', 'Idea'], ['planned', 'Planning'], ['booked', 'Booked'], ['done', 'Done']];
const statusLabel = (s) => (TRIP_STATUS.find(([v]) => v === s) || [s, s])[1];
const BOOKING_TYPES = [['flight', 'Flight'], ['hotel', 'Hotel'], ['car', 'Car'], ['train', 'Train / bus'], ['activity', 'Activity / tickets'], ['other', 'Other']];
const bookingLabel = (v) => (BOOKING_TYPES.find(([k]) => k === v) || ['other', 'Booking'])[1];
const EXPENSE_CATS = ['Travel', 'Lodging', 'Food', 'Activities', 'Shopping', 'Other'];
const STARTER_PERSONAL = ['Clothes', 'Pajamas', 'Toothbrush', 'Toiletries', 'Medications', 'Phone charger', 'Sunglasses'];
const STARTER_SHARED = ['IDs / passports', 'Tickets and reservations', 'Snacks', 'Water bottles', 'First-aid kit', 'House keys', 'Travel adapters'];

const money = (n) => Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const tripOf = (it) => state.trips.find((t) => t.id === it.trip_id);
const tripItemsOf = (id, kind) => state.tripItems.filter((i) => i.trip_id === id && (!kind || i.kind === kind));
const byDayTime = (a, b) => (a.day || '9999').localeCompare(b.day || '9999') || (a.at_time || '99').localeCompare(b.at_time || '99');
const memberById = (id) => state.members.find((m) => m.id === id);
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
const mapsUrl = (q) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
function fmtTimeOfDay(hms) {
  if (!hms) return '';
  const [hh, mm] = hms.split(':').map(Number);
  return new Date(2000, 0, 1, hh, mm).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function tripHue(t) {
  let x = 7;
  for (const c of (t.destination || t.name || '')) x = (x * 31 + c.charCodeAt(0)) % 360;
  return x;
}
const tripBanner = (t) => {
  const hu = tripHue(t);
  return `background: linear-gradient(135deg, hsl(${hu} 62% 46%), hsl(${(hu + 35) % 360} 68% 36%))`;
};
function tripDays(t) {
  if (!t.starts_on) return [];
  const out = [];
  const end = t.ends_on && t.ends_on >= t.starts_on ? t.ends_on : t.starts_on;
  for (let d = t.starts_on; d <= end && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}
function tripWhen(t) {
  if (!t.starts_on) return 'No dates yet';
  return t.ends_on && t.ends_on !== t.starts_on ? `${shortDate(t.starts_on)} – ${shortDate(t.ends_on)}` : shortDate(t.starts_on);
}
function tripCountdown(t) {
  if (!t.starts_on) return '';
  const today = todayISO();
  const end = t.ends_on || t.starts_on;
  if (today > end) return '';
  if (today >= t.starts_on) return 'Happening now';
  const n = Math.round((Date.parse(t.starts_on) - Date.parse(today)) / DAY);
  return n === 1 ? 'Tomorrow' : `In ${n} days`;
}
const tripIsUpcoming = (t) => t.status !== 'done' && t.starts_on && (t.ends_on || t.starts_on) >= todayISO();

// Trips show on the calendar as "Ours" all-day events.
function tripEvents() {
  return state.trips.filter((t) => t.starts_on && t.status !== 'idea').map((t) => ({
    id: 'trip-' + t.id, trip_id: t.id, owner_id: null, source: 'trip', title: 'Trip: ' + t.name, all_day: true,
    starts_at: `${t.starts_on}T00:00:00.000Z`,
    ends_at: `${addDays(t.ends_on && t.ends_on >= t.starts_on ? t.ends_on : t.starts_on, 1)}T00:00:00.000Z`,
    location: t.destination || null,
  }));
}
function openEvent(e) {
  if (e.source === 'trip') { location.hash = '#trip-' + e.trip_id; return; }
  if (e.source === 'app') state.editingEvent = e.id; else state.viewingEvent = e.id;
  render();
}

// ----- list -----
function TripsView() {
  if (state.openTrip) {
    const t = state.trips.find((x) => x.id === state.openTrip);
    if (t) return TripDetail(t);
  }
  const upcoming = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const ideas = state.trips.filter((t) => t.status !== 'done' && !t.starts_on);
  const past = state.trips.filter((t) => !upcoming.includes(t) && !ideas.includes(t)).sort((a, b) => (b.starts_on || '').localeCompare(a.starts_on || ''));
  const section = (title, list) => list.length ? [h('h2', { class: 'section-title' }, title), h('div', { class: 'trip-grid' }, list.map(TripCard))] : null;
  return [
    Header('Trips'),
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openTripEditor(null) }, icon('plus', 'icon tiny'), 'Trip')),
    state.trips.length ? null : Empty('No trips yet. Add one, even if it’s just an idea.'),
    section('Coming up', upcoming), section('Ideas', ideas), section('Past', past),
  ];
}

function TripCard(t) {
  const pk = state.packing.filter((p) => p.trip_id === t.id);
  const packed = pk.filter((p) => p.packed).length;
  const cd = tripCountdown(t);
  return h('a', { href: '#trip-' + t.id, class: 'trip-card' },
    h('div', { class: 'trip-banner', style: tripBanner(t) },
      h('span', { class: 'trip-pill' }, statusLabel(t.status)),
      cd ? h('span', { class: 'trip-pill strong' }, cd) : null),
    h('div', { class: 'trip-body' },
      h('h3', {}, t.name),
      h('p', { class: 'muted small' }, [t.destination, tripWhen(t)].filter(Boolean).join(' · ')),
      pk.length ? h('p', { class: 'muted small' }, `Packed ${packed} of ${pk.length}`) : null));
}

function NextTripCard() {
  const next = state.trips.filter(tripIsUpcoming).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  if (!next) return Card('Next trip', Empty('Nothing planned yet.'), h('a', { href: '#trips', class: 'link' }, 'Plan a trip →'));
  const pk = state.packing.filter((p) => p.trip_id === next.id);
  const packed = pk.filter((p) => p.packed).length;
  return Card('Next trip',
    h('a', { href: '#trip-' + next.id, class: 'next-trip' },
      h('span', { class: 'next-trip-count', style: tripBanner(next) }, tripCountdown(next)),
      h('span', { class: 'next-trip-main' }, h('b', {}, next.name), h('span', { class: 'muted small' }, [next.destination, tripWhen(next)].filter(Boolean).join(' · ')))),
    pk.length ? h('p', { class: 'muted small' }, `Packed ${packed} of ${pk.length}`) : null,
    h('a', { href: '#trip-' + next.id, class: 'link' }, 'Open trip →'));
}

// ----- detail -----
function TripDetail(t) {
  const tabs = [['plan', 'Plan'], ['bookings', 'Bookings'], ['packing', 'Packing'], ['budget', 'Budget'], ['ideas', 'Ideas']];
  const tab = state.tripTab;
  const cd = tripCountdown(t);
  return [
    h('div', { class: 'trip-hero', style: tripBanner(t) },
      h('div', { class: 'trip-hero-top' },
        h('a', { href: '#trips', class: 'trip-back' }, '‹ Trips'),
        h('span', { class: 'trip-pill' }, statusLabel(t.status))),
      h('h1', {}, t.name),
      h('p', {}, [t.destination, tripWhen(t), cd].filter(Boolean).join(' · ')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn hero-btn', onclick: () => openTripEditor(t) }, 'Edit trip'),
        h('button', { class: 'btn hero-btn', onclick: () => { sendChat({ ref_type: 'trip', ref_id: t.id }); location.hash = '#messages'; } }, icon('messages', 'icon tiny'), 'Send to chat'))),
    h('div', { class: 'seg-row trip-tabs', role: 'tablist' },
      tabs.map(([v, l]) => h('button', { class: 'seg-btn' + (tab === v ? ' active' : ''), role: 'tab', 'aria-selected': String(tab === v), onclick: () => { state.tripTab = v; render(); } }, l))),
    tab === 'bookings' ? TripBookings(t) : tab === 'packing' ? TripPacking(t) : tab === 'budget' ? TripBudget(t) : tab === 'ideas' ? TripIdeas(t) : TripPlan(t),
    t.notes && tab === 'plan' ? Card('Trip notes', h('p', { class: 'pre' }, t.notes)) : null,
  ];
}

function ItemRow(it) {
  const d = it.details || {};
  const isB = it.kind === 'booking';
  const sub = isB
    ? [bookingLabel(d.type), d.confirmation ? 'Conf. ' + d.confirmation : null].filter(Boolean).join(' · ')
    : [d.address, d.notes].filter(Boolean).join(' · ');
  return h('li', { class: 'ev has-side' },
    h('button', { class: 'ev-btn', onclick: () => openItemEditor(tripOf(it), it.kind, it) },
      h('span', { class: 'ev-bar', style: `background:${isB ? 'var(--accent)' : 'var(--muted)'}` }),
      h('span', { class: 'ev-time' }, it.at_time ? fmtTimeOfDay(it.at_time) : isB ? 'Booking' : ''),
      h('span', { class: 'ev-main' }, h('span', { class: 'ev-title' }, it.title), sub ? h('span', { class: 'ev-sub' }, sub) : null)),
    d.address ? h('a', { class: 'side-link', href: mapsUrl(d.address), target: '_blank', rel: 'noopener noreferrer' }, 'Map') : null);
}

function TripPlan(t) {
  const days = tripDays(t);
  const stops = tripItemsOf(t.id, 'stop');
  const bookings = tripItemsOf(t.id, 'booking');
  const onDay = (d) => [...stops.filter((s) => s.day === d), ...bookings.filter((b) => b.day === d)].sort(byDayTime);
  const anytime = stops.filter((s) => !s.day || !days.includes(s.day)).sort(byDayTime);
  return [
    days.length ? null : h('p', { class: 'muted small' }, 'Add dates to the trip to plan it day by day.'),
    days.map((d, i) =>
      h('section', { class: 'agenda-day' },
        h('h2', { class: 'agenda-date' }, h('span', {}, `Day ${i + 1}`), h('span', { class: 'muted' }, longDate(d))),
        onDay(d).length ? h('ul', { class: 'ev-list' }, onDay(d).map(ItemRow)) : h('p', { class: 'empty small' }, 'Nothing planned yet.'),
        h('button', { class: 'link', onclick: () => openItemEditor(t, 'stop', { day: d }) }, '+ Add to this day'))),
    h('section', { class: 'agenda-day' },
      h('h2', { class: 'agenda-date' }, 'Anytime'),
      anytime.length ? h('ul', { class: 'ev-list' }, anytime.map(ItemRow)) : null,
      h('button', { class: 'link', onclick: () => openItemEditor(t, 'stop', {}) }, '+ Add a stop')),
  ];
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); showToast('Copied'); } catch { showToast(text); }
}

async function openAttachment(path) {
  if (NATIVE) {
    try { await window.Capacitor.Plugins.Browser.open({ url: await store.fileUrl(path) }); }
    catch (e) { showToast('Couldn’t open the file: ' + (e.message || e)); }
    return;
  }
  const w = window.open('', '_blank');
  try {
    const url = await store.fileUrl(path);
    if (w) w.location.href = url; else location.href = url;
  } catch (e) {
    if (w) w.close();
    showToast('Couldn’t open the file: ' + (e.message || e));
  }
}

function TripBookings(t) {
  const list = tripItemsOf(t.id, 'booking').sort(byDayTime);
  return [
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'booking', {}) }, icon('plus', 'icon tiny'), 'Booking')),
    list.length
      ? list.map((b) => {
          const d = b.details || {};
          return h('section', { class: 'card booking' },
            h('div', { class: 'booking-head' }, h('span', { class: 'tag' }, bookingLabel(d.type)), h('b', {}, b.title)),
            b.day ? h('p', { class: 'muted small' }, [longDate(b.day), fmtTimeOfDay(b.at_time)].filter(Boolean).join(' · ')) : null,
            d.confirmation ? h('p', { class: 'conf' }, 'Confirmation ', h('b', { class: 'mono' }, d.confirmation), ' ',
              h('button', { class: 'link inline', onclick: () => copyText(d.confirmation) }, 'Copy')) : null,
            b.cost != null ? h('p', { class: 'small' }, money(b.cost)) : null,
            d.notes ? h('p', { class: 'pre small muted' }, d.notes) : null,
            h('div', { class: 'btn-row' },
              d.attachment_path ? h('button', { class: 'btn', onclick: () => openAttachment(d.attachment_path) }, 'Open ', d.attachment_name || 'attachment') : null,
              h('button', { class: 'link muted', onclick: () => openItemEditor(t, 'booking', b) }, 'Edit')));
        })
      : Empty('No bookings yet. Add flights, hotels, cars and tickets with their confirmation numbers.'),
  ];
}

function TripPacking(t) {
  const items = state.packing.filter((p) => p.trip_id === t.id);
  const o = other();
  const groups = [[null, 'Shared'], [state.me.id, 'Me'], o ? [o.id, o.name] : null].filter(Boolean);
  const done = items.filter((i) => i.packed).length;
  return [
    items.length
      ? h('div', { class: 'progress-wrap' },
          h('div', { class: 'progress' }, h('div', { class: 'progress-bar', style: `width:${Math.round((done / items.length) * 100)}%` })),
          h('span', { class: 'muted small' }, `${done} of ${items.length} packed`))
      : null,
    groups.map(([mid, label]) => {
      const list = items.filter((i) => (i.member_id || null) === mid).sort((a, b) => (a.packed - b.packed) || String(a.created_at).localeCompare(String(b.created_at)));
      return Card(label,
        list.length ? h('ul', { class: 'pack-list' }, list.map((p) =>
          h('li', { class: 'pack' + (p.packed ? ' done' : '') },
            h('button', { class: 'check', 'aria-label': p.packed ? `Unpack ${p.text}` : `Pack ${p.text}`, onclick: () => { p.packed = !p.packed; render(); save(() => store.updatePacking(p.id, { packed: p.packed })); } },
              p.packed ? icon('check') : null),
            h('span', { class: 'pack-text' }, p.text),
            h('button', { class: 'icon-btn small-x', 'aria-label': `Remove ${p.text}`, onclick: () => { state.packing = state.packing.filter((x) => x.id !== p.id); render(); save(() => store.deletePacking(p.id)); } }, icon('x', 'icon tiny'))))) : null,
        h('form', { class: 'add-task', onsubmit: (e) => addPacking(e, t, mid) },
          h('input', { name: 'text', placeholder: 'Add item…', 'data-keep': 'pack-' + t.id + '-' + (mid || 'shared'), autocomplete: 'off', maxlength: 120, 'aria-label': `Add to ${label}` }),
          h('button', { class: 'btn primary', 'aria-label': 'Add item' }, icon('plus'))),
        list.length ? null : h('button', { class: 'link', onclick: () => addStarter(t, mid) }, mid ? 'Add the basics (clothes, toiletries, charger…)' : 'Add shared basics (IDs, tickets, snacks…)'));
    }),
  ];
}

function addPacking(e, t, mid) {
  e.preventDefault();
  const input = e.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  save(() => store.createPacking({ trip_id: t.id, member_id: mid, text, packed: false }));
}
function addStarter(t, mid) {
  const list = mid ? STARTER_PERSONAL : STARTER_SHARED;
  save(async () => { for (const text of list) await store.createPacking({ trip_id: t.id, member_id: mid, text, packed: false }); });
}

const costCategory = (i) => i.kind === 'booking'
  ? ({ flight: 'Travel', car: 'Travel', train: 'Travel', hotel: 'Lodging', activity: 'Activities' })[(i.details || {}).type] || 'Other'
  : (i.details || {}).category || 'Other';

function TripBudget(t) {
  const costs = state.tripItems.filter((i) => i.trip_id === t.id && i.cost != null && (i.kind === 'expense' || i.kind === 'booking')).sort(byDayTime);
  const spent = costs.reduce((s, i) => s + Number(i.cost || 0), 0);
  const budget = t.budget != null && t.budget !== '' ? Number(t.budget) : null;
  const over = budget != null && spent > budget;
  const byCat = EXPENSE_CATS.map((c) => [c, costs.filter((i) => costCategory(i) === c).reduce((s, i) => s + Number(i.cost), 0)]).filter(([, v]) => v > 0);
  const maxCat = Math.max(1, ...byCat.map(([, v]) => v));
  return [
    h('section', { class: 'card budget-sum' },
      h('div', { class: 'budget-nums' },
        h('div', {}, h('span', { class: 'muted small' }, 'Spent'), h('b', {}, money(spent))),
        h('div', {}, h('span', { class: 'muted small' }, 'Budget'), h('b', {}, budget != null ? money(budget) : '—')),
        h('div', {}, h('span', { class: 'muted small' }, over ? 'Over by' : 'Left'), h('b', { class: over ? 'over' : '' }, budget != null ? money(Math.abs(budget - spent)) : '—'))),
      budget
        ? h('div', { class: 'progress' }, h('div', { class: 'progress-bar' + (over ? ' over' : ''), style: `width:${Math.min(100, Math.round((spent / budget) * 100))}%` }))
        : h('button', { class: 'link', onclick: () => openTripEditor(t) }, 'Set a budget'),
      byCat.length ? h('ul', { class: 'cat-bars' }, byCat.map(([c, v]) =>
        h('li', {}, h('span', { class: 'cat-name' }, c),
          h('span', { class: 'cat-track' }, h('span', { class: 'cat-fill', style: `width:${Math.round((v / maxCat) * 100)}%` })),
          h('span', { class: 'cat-val' }, money(v))))) : null),
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'expense', {}) }, icon('plus', 'icon tiny'), 'Expense')),
    costs.length
      ? h('section', { class: 'card' }, h('ul', { class: 'ev-list' }, costs.map((i) => {
          const d = i.details || {};
          const payer = i.kind === 'expense' && d.paid_by ? memberById(d.paid_by) : null;
          return h('li', { class: 'ev' },
            h('button', { class: 'ev-btn expense-row', onclick: () => openItemEditor(t, i.kind, i) },
              h('span', { class: 'ev-bar', style: 'background:var(--accent)' }),
              h('span', { class: 'ev-time' }, i.day ? shortDate(i.day) : ''),
              h('span', { class: 'ev-main' }, h('span', { class: 'ev-title' }, i.title),
                h('span', { class: 'ev-sub' }, [costCategory(i), payer ? 'paid by ' + memberName(payer) : null, i.kind === 'booking' ? 'booking' : null].filter(Boolean).join(' · '))),
              h('span', { class: 'amt' }, money(i.cost))));
        })))
      : Empty('No expenses yet. Bookings with a price count here too.'),
  ];
}

function TripIdeas(t) {
  const list = tripItemsOf(t.id, 'idea');
  return [
    h('div', { class: 'cal-toolbar' }, h('button', { class: 'btn primary', onclick: () => openItemEditor(t, 'idea', {}) }, icon('plus', 'icon tiny'), 'Idea')),
    list.length
      ? list.map((i) => {
          const d = i.details || {};
          return h('section', { class: 'card idea' },
            h('b', {}, i.title),
            d.url ? h('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', class: 'link idea-url' }, hostOf(d.url)) : null,
            d.notes ? h('p', { class: 'pre small muted' }, d.notes) : null,
            h('div', { class: 'btn-row' },
              h('button', {
                class: 'btn',
                onclick: () => {
                  const patch = { kind: 'stop', details: { address: '', notes: [d.notes, d.url].filter(Boolean).join('\n') } };
                  Object.assign(i, patch);
                  state.tripTab = 'plan';
                  save(() => store.updateTripItem(i.id, patch));
                  openItemEditor(t, 'stop', i);
                },
              }, 'Add to plan'),
              h('button', { class: 'link muted', onclick: () => openItemEditor(t, 'idea', i) }, 'Edit')));
        })
      : Empty('Collect places, restaurants and links you might want to visit.'),
  ];
}

// ----- editors -----
function openTripEditor(t) { state.editingTrip = t ? t.id : 'new'; state.confirmDeleteTrip = false; render(); }

function TripEditor() {
  const isNew = state.editingTrip === 'new';
  const t = isNew ? { name: '', destination: '', starts_on: '', ends_on: '', status: 'planned', budget: '', notes: '' } : state.trips.find((x) => x.id === state.editingTrip);
  if (!t) { state.editingTrip = null; return null; }
  const close = () => { state.editingTrip = null; render(); };
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': isNew ? 'New trip' : 'Edit trip',
        onsubmit: async (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          let starts = f.get('starts_on') || null, ends = f.get('ends_on') || null;
          if (starts && ends && ends < starts) ends = starts;
          if (!starts) ends = null;
          const budgetRaw = String(f.get('budget') || '').replace(/[$,\s]/g, '');
          const row = {
            name: String(f.get('name') || '').trim() || 'Trip',
            destination: String(f.get('destination') || '').trim() || null,
            starts_on: starts, ends_on: ends,
            status: f.get('status') || 'planned',
            budget: budgetRaw && !isNaN(Number(budgetRaw)) ? Number(budgetRaw) : null,
            notes: String(f.get('notes') || ''),
          };
          state.editingTrip = null;
          if (isNew) {
            try {
              const created = await store.createTrip(row);
              state.trips = [...state.trips, created];
              state.tripTab = 'plan';
              location.hash = '#trip-' + created.id;
              warnIfPastTrip(created);
            } catch (err) { showToast(err.message || String(err)); }
            scheduleRefresh();
          } else {
            const prevStatus = t.status;
            Object.assign(t, row);
            render();
            save(() => store.updateTrip(t.id, row));
            warnIfPastTrip(t, prevStatus);
          }
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New trip' : 'Edit trip'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('label', { class: 'field' }, h('span', {}, 'Trip name'), h('input', { name: 'name', value: t.name, required: true, maxlength: 80, placeholder: 'Beach weekend', 'data-keep': 'trip-name' })),
      h('label', { class: 'field' }, h('span', {}, 'Where'), h('input', { name: 'destination', value: t.destination || '', maxlength: 120, placeholder: 'Outer Banks, NC', 'data-keep': 'trip-dest' })),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'From'), h('input', { type: 'date', name: 'starts_on', value: t.starts_on || '', 'data-keep': 'trip-start' })),
        h('label', { class: 'field' }, h('span', {}, 'To'), h('input', { type: 'date', name: 'ends_on', value: t.ends_on || '', 'data-keep': 'trip-end' }))),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Status'),
          h('select', { name: 'status' }, TRIP_STATUS.map(([v, l]) => h('option', { value: v, selected: t.status === v }, l)))),
        h('label', { class: 'field' }, h('span', {}, 'Budget ($)'), h('input', { name: 'budget', inputmode: 'decimal', value: t.budget != null ? String(t.budget) : '', placeholder: 'Optional', 'data-keep': 'trip-budget' }))),
      h('label', { class: 'field' }, h('span', {}, 'Notes'), h('textarea', { name: 'notes', rows: 3, value: t.notes || '', 'data-keep': 'trip-notes' })),
      h('div', { class: 'sheet-actions' },
        !isNew
          ? state.confirmDeleteTrip
            ? h('button', {
                type: 'button', class: 'btn danger',
                onclick: () => { const id = t.id; state.editingTrip = null; state.trips = state.trips.filter((x) => x.id !== id); location.hash = '#trips'; save(() => store.deleteTrip(id)); },
              }, 'Delete trip and everything in it')
            : h('button', { type: 'button', class: 'btn danger-text', onclick: () => { state.confirmDeleteTrip = true; render(); } }, icon('trash', 'icon tiny'), 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, isNew ? 'Create trip' : 'Save'))));
}

function openItemEditor(t, kind, item) {
  if (!t) return;
  state.editingItem = { tripId: t.id, kind, id: item && item.id ? item.id : null, prefill: item || {} };
  render();
}

function ItemEditor() {
  const ed = state.editingItem;
  const t = state.trips.find((x) => x.id === ed.tripId);
  if (!t) { state.editingItem = null; return null; }
  const existing = ed.id ? state.tripItems.find((i) => i.id === ed.id) : null;
  const it = existing || ed.prefill || {};
  const d = it.details || {};
  const kind = ed.kind;
  const close = () => { state.editingItem = null; render(); };
  const titles = { stop: ['Add to plan', 'Edit plan item', 'What', 'Lunch at the pier'], booking: ['New booking', 'Edit booking', 'Name', 'Delta 1234 · JFK → MIA'], expense: ['New expense', 'Edit expense', 'What', 'Groceries'], idea: ['New idea', 'Edit idea', 'Idea', 'Sunset boat tour'] }[kind];
  const days = tripDays(t);
  const o = other();
  return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': existing ? titles[1] : titles[0],
        onsubmit: async (e) => {
          e.preventDefault();
          const form = e.target;
          const f = new FormData(form);
          const str = (k) => String(f.get(k) || '').trim();
          const costRaw = str('cost').replace(/[$,\s]/g, '');
          const details = { ...d };
          let row = { trip_id: t.id, kind, title: str('title') || 'Untitled', day: str('day') || null, at_time: str('at_time') || null };
          if (kind === 'stop') Object.assign(details, { address: str('address'), notes: str('notes') });
          if (kind === 'booking') Object.assign(details, { type: str('type') || 'other', confirmation: str('confirmation'), notes: str('notes') });
          if (kind === 'expense') Object.assign(details, { category: str('category') || 'Other', paid_by: str('paid_by') || null });
          if (kind === 'idea') { Object.assign(details, { url: str('url'), notes: str('notes') }); row.day = null; row.at_time = null; }
          if (kind === 'expense' || kind === 'booking') row.cost = costRaw && !isNaN(Number(costRaw)) ? Number(costRaw) : null;
          if (kind === 'expense' && row.cost == null) { showToast('Enter an amount'); return; }
          if (form.elements.remove_file && form.elements.remove_file.checked) { delete details.attachment_path; delete details.attachment_name; }
          const file = form.elements.file && form.elements.file.files[0];
          state.editingItem = null;
          render();
          try {
            if (file) {
              if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB.');
              showToast('Uploading ' + file.name + '…');
              details.attachment_path = await store.uploadTripFile(t.id, file);
              details.attachment_name = file.name.slice(0, 80);
            }
            row.details = details;
            if (existing) { Object.assign(existing, row); render(); await store.updateTripItem(existing.id, row); }
            else await store.createTripItem(row);
            if (file) showToast('Saved with attachment');
          } catch (err) { showToast(err.message || String(err)); }
          scheduleRefresh();
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, existing ? titles[1] : titles[0]),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      kind === 'booking'
        ? h('label', { class: 'field' }, h('span', {}, 'Type'),
            h('select', { name: 'type' }, BOOKING_TYPES.map(([v, l]) => h('option', { value: v, selected: (d.type || 'flight') === v }, l))))
        : null,
      h('label', { class: 'field' }, h('span', {}, titles[2]),
        h('input', { name: 'title', value: it.title || '', required: true, maxlength: 160, placeholder: titles[3], 'data-keep': 'item-title' })),
      kind === 'expense'
        ? h('div', { class: 'field-row' },
            h('label', { class: 'field' }, h('span', {}, 'Amount ($)'), h('input', { name: 'cost', inputmode: 'decimal', required: true, value: it.cost != null ? String(it.cost) : '', 'data-keep': 'item-cost' })),
            h('label', { class: 'field' }, h('span', {}, 'Category'),
              h('select', { name: 'category' }, EXPENSE_CATS.map((c) => h('option', { value: c, selected: (d.category || 'Food') === c }, c)))))
        : null,
      kind !== 'idea'
        ? h('div', { class: 'field-row' },
            kind === 'stop' && days.length
              ? h('label', { class: 'field' }, h('span', {}, 'Day'),
                  h('select', { name: 'day' },
                    h('option', { value: '', selected: !it.day }, 'Anytime'),
                    days.map((x, i) => h('option', { value: x, selected: it.day === x }, `Day ${i + 1} · ${shortDate(x)}`))))
              : h('label', { class: 'field' }, h('span', {}, kind === 'expense' ? 'Date' : 'Day'),
                  h('input', { type: 'date', name: 'day', value: it.day || '', 'data-keep': 'item-day' })),
            kind !== 'expense'
              ? h('label', { class: 'field' }, h('span', {}, 'Time'), h('input', { type: 'time', name: 'at_time', value: it.at_time ? it.at_time.slice(0, 5) : '', 'data-keep': 'item-time' }))
              : h('label', { class: 'field' }, h('span', {}, 'Paid by'),
                  h('select', { name: 'paid_by' },
                    h('option', { value: '', selected: !d.paid_by }, '—'),
                    state.members.map((m) => h('option', { value: m.id, selected: d.paid_by === m.id }, memberName(m))))))
        : null,
      kind === 'stop' ? h('label', { class: 'field' }, h('span', {}, 'Address'), h('input', { name: 'address', value: d.address || '', maxlength: 200, placeholder: 'For a map link (optional)', 'data-keep': 'item-address' })) : null,
      kind === 'booking'
        ? h('div', { class: 'field-row' },
            h('label', { class: 'field' }, h('span', {}, 'Confirmation #'), h('input', { name: 'confirmation', value: d.confirmation || '', maxlength: 60, autocomplete: 'off', 'data-keep': 'item-conf' })),
            h('label', { class: 'field' }, h('span', {}, 'Price ($)'), h('input', { name: 'cost', inputmode: 'decimal', value: it.cost != null ? String(it.cost) : '', placeholder: 'Optional', 'data-keep': 'item-cost' })))
        : null,
      kind === 'idea' ? h('label', { class: 'field' }, h('span', {}, 'Link'), h('input', { name: 'url', type: 'url', value: d.url || '', placeholder: 'https://…', 'data-keep': 'item-url' })) : null,
      kind !== 'expense' ? h('label', { class: 'field' }, h('span', {}, 'Notes'), h('textarea', { name: 'notes', rows: 2, value: d.notes || '', 'data-keep': 'item-notes' })) : null,
      kind === 'booking'
        ? h('div', { class: 'field' },
            h('span', {}, 'Ticket or confirmation (PDF or photo)'),
            d.attachment_path ? h('label', { class: 'check-row small' }, h('input', { type: 'checkbox', name: 'remove_file' }), h('span', {}, `Remove “${d.attachment_name || 'attachment'}”`)) : null,
            h('input', { type: 'file', name: 'file', accept: 'application/pdf,image/*' }))
        : null,
      h('div', { class: 'sheet-actions' },
        existing
          ? h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => { state.editingItem = null; state.tripItems = state.tripItems.filter((x) => x.id !== existing.id); render(); save(() => store.deleteTripItem(existing.id)); },
            }, icon('trash', 'icon tiny'), 'Delete')
          : h('span', {}),
        h('button', { class: 'btn primary' }, 'Save'))));
}

function TripRefCard(m) {
  const t = state.trips.find((x) => x.id === m.ref_id);
  if (!t) return h('div', { class: 'ref-card gone' }, 'This trip was deleted');
  return h('a', { class: 'ref-card trip-ref', href: '#trip-' + t.id },
    h('span', { class: 'ref-band', style: tripBanner(t) }),
    h('span', { class: 'ref-kind' }, icon('trips', 'icon tiny'), 'Trip'),
    h('span', { class: 'ref-title' }, t.name),
    h('span', { class: 'ref-meta' }, [t.destination, tripWhen(t), tripCountdown(t)].filter(Boolean).join(' · ')));
}
