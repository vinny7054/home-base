'use strict';

// =====================================================================
// RETIREMENT
// =====================================================================
const RT_LOC = [
  { n: 'Montevideo, Uruguay', living: 2200, hPre: 200, h65: 200, tax: 12 },
  { n: 'Santiago, Chile', living: 1800, hPre: 300, h65: 300, tax: 12 },
  { n: 'Buenos Aires, Argentina', living: 1800, hPre: 250, h65: 250, tax: 12 },
  { n: 'Chiang Mai, Thailand', living: 1500, hPre: 200, h65: 250, tax: 12 },
  { n: 'New York City, USA', living: 4500, hPre: 900, h65: 450, tax: 15 },
];
const rtCouple = (L) => Math.round(L.living * 1.5 / 50) * 50;
const RT_ADV = [
  ['age', 'Current age'], ['b403', '403(b) balance now ($)'], ['roth', 'Roth IRA balance now ($)'],
  ['rothC', 'Roth contributions per year now ($)'], ['salary', 'Salary now ($)'], ['c0', '403(b) contribution now (%)'],
  ['cInc', 'Contribution increase per year (%)'], ['cCap', 'Contribution cap (% of salary)'], ['raise', 'Raise after inflation, next 2 years (%)'],
  ['ret', 'Investment return after inflation (%)'], ['ssCut', 'Social Security cut per year stopped before 62 (%)'], ['ss67', 'Social Security at 67, SSA estimate ($/mo)'],
  ['p55', 'Pension if retiring at 55 ($/mo)'], ['p60', 'Pension if retiring at 60 ($/mo)'], ['p65', 'Pension if retiring at 65 ($/mo)'],
  ['lim403', '403(b) yearly limit, 50+ ($)'], ['limRoth', 'Roth IRA yearly limit, 50+ ($)'],
];
const RT_DEF = {
  age: 50, b403: 50000, roth: 0, rothC: 0, salary: 60000, c0: 6, cInc: 0, cCap: 15, raise: 0, ret: 4, ssCut: 1.5, ss67: 2000,
  p55: 0, p60: 0, p65: 0, lim403: 32500, limRoth: 8600, retire: 62, ssAge: 67, living: null, x403: 0, xRoth: 0, sample: true,
};
const rtUsd = (v) => '$' + Math.round(v).toLocaleString('en-US');
const rtBig = (v) => (v >= 999500 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 10000 ? '$' + Math.round(v / 1000) + 'k' : rtUsd(v));

function rtPension(a, p) {
  if (a >= 65) return p.p65;
  if (a >= 60) return p.p60 + (p.p65 - p.p60) * (a - 60) / 5;
  if (a >= 55) return p.p55 + (p.p60 - p.p55) * (a - 55) / 5;
  return 0;
}
function rtSocial(p) {
  const m = (67 - p.ssAge) * 12;
  const f = p.ssAge < 67 ? 1 - (Math.min(36, m) * 5 / 900 + Math.max(0, m - 36) * 5 / 1200) : 1 + 0.08 * (p.ssAge - 67);
  return p.ss67 * (1 - p.ssCut / 100 * Math.max(0, 62 - p.retire)) * f;
}
function rtDraw(s, spend, gross, t) {
  const need = Math.max(0, (spend - gross * (1 - t)) * 12);
  const w4 = Math.min(s.e, need / (1 - t));
  const wR = Math.min(s.f, need - w4 * (1 - t));
  return { w4, wR, sh: Math.max(0, need - w4 * (1 - t) - wR), inc: gross * (1 - t) + (w4 * (1 - t) + wR) / 12 };
}
function rtMine(p, L) {
  const r = p.ret / 100, t = L.tax / 100, pen = rtPension(p.retire, p), ss = rtSocial(p), y0 = new Date().getFullYear();
  const s = { e: p.b403, f: p.roth };
  let out = null, atRet = null;
  const rows = [];
  for (let a = p.age + 1; a <= 95; a++) {
    const w = a < p.retire;
    const sal = w ? p.salary * (1 + p.raise / 100) ** Math.min(a - p.age, 2) : 0;
    const c4 = w ? Math.min(sal * Math.min((p.c0 + p.cInc * (a - p.age - 1)) / 100, p.cCap / 100) + p.x403, p.lim403) : 0;
    const cR = w ? Math.min(p.rothC + p.xRoth, p.limRoth) : 0;
    const spend = w ? 0 : p.living + (a >= 65 ? L.h65 : L.hPre);
    const P = w ? 0 : pen, SS = !w && a >= p.ssAge ? ss : 0;
    const d = w ? { w4: 0, wR: 0, sh: 0, inc: 0 } : rtDraw(s, spend, P + SS, t);
    if (a === p.retire) atRet = s.e + s.f;
    s.e = (s.e - d.w4 + c4) * (1 + r);
    s.f = (s.f - d.wR + cR) * (1 + r);
    if (d.sh > 1 && out === null) out = a;
    rows.push({ x: a, y: y0 + a - p.age, w, c4, cR, spend, P, SS, ...d, e: s.e, f: s.f });
  }
  return { rows, out, atRet, pen, ss, left: s.e + s.f };
}
const rtProjection = (p, res) => ({
  b403: p.b403, roth: p.roth,
  years: res.rows.map((d) => ({ y: d.y, w: d.w ? 1 : 0, o65: d.x >= 65 ? 1 : 0, c403: Math.round(d.c4), cR: Math.round(d.cR), pen: Math.round(d.P), ss: Math.round(d.SS) })),
});
function rtCombine(projs) {
  const by = {};
  for (const pr of projs) for (const y of pr.years || []) {
    const t = (by[y.y] ||= { y: y.y, n: 0, w: 0, o65: 0, c403: 0, cR: 0, pen: 0, ss: 0 });
    t.n++; for (const k of ['w', 'o65', 'c403', 'cR', 'pen', 'ss']) t[k] += y[k];
  }
  return {
    plans: projs.length,
    b403: projs.reduce((a, x) => a + x.b403, 0), roth: projs.reduce((a, x) => a + x.roth, 0),
    years: Object.values(by).sort((a, b) => a.y - b.y),
  };
}
function rtTogether(c, living, L, ret) {
  const r = ret / 100, t = L.tax / 100, s = { e: c.b403, f: c.roth };
  let out = null, atRet = null, firstAll = null;
  const rows = [];
  for (const y of c.years.filter((y) => y.n === c.plans)) {
    const all = y.w === 0;
    if (all && firstAll === null) { firstAll = y.y; atRet = s.e + s.f; }
    const spend = all ? living + y.o65 * L.h65 + (y.n - y.o65) * L.hPre : 0;
    const P = all ? y.pen : 0, SS = all ? y.ss : 0;
    const d = all ? rtDraw(s, spend, P + SS, t) : { w4: 0, wR: 0, sh: 0, inc: 0 };
    s.e = (s.e - d.w4 + y.c403) * (1 + r);
    s.f = (s.f - d.wR + y.cR) * (1 + r);
    if (d.sh > 1 && out === null) out = y.y;
    rows.push({ x: y.y, y: y.y, w: !all, c4: y.c403, cR: y.cR, spend, P, SS, ...d, e: s.e, f: s.f });
  }
  return { rows, out, atRet, firstAll, left: s.e + s.f };
}

const rtState = () => (state.retire ||= { tab: 'mine', plan: null, hh: null, combined: null, adv: false, loaded: false });
const rtLoc = () => RT_LOC[Math.min(RT_LOC.length - 1, Math.max(0, rtState().hh?.loc ?? 0))];
const rtPlan = () => {
  const p = { ...RT_DEF, ...(rtState().plan || {}) };
  if (p.living == null) p.living = rtLoc().living;
  return p;
};
const rtHH = () => {
  const hh = { loc: 0, living: null, ...(rtState().hh || {}) };
  if (hh.living == null) hh.living = rtCouple(rtLoc());
  return hh;
};

async function rtLoad() {
  const rs = rtState();
  try {
    const [plan, hh] = await Promise.all([store.retirePlan(), store.retireHousehold()]);
    rs.plan = plan; rs.hh = hh; rs.missing = false;
    rs.combined = await store.retireCombined();
  } catch { rs.missing = true; }
  rs.loaded = true;
  if (state.route === 'retire') render();
}

let rtSaveTimer = null;
function rtSaveSoon() {
  clearTimeout(rtSaveTimer);
  rtSaveTimer = setTimeout(async () => {
    const rs = rtState(), p = rtPlan();
    try {
      if (rs.plan && !rs.plan.sample) await store.saveRetirePlan(rs.plan, rtProjection(p, rtMine(p, rtLoc())));
      if (rs.hh) await store.saveRetireHousehold(rs.hh);
      rs.combined = await store.retireCombined();
      if (rs.tab === 'together' && state.route === 'retire') render();
    } catch (e) { showToast(e.message || 'Couldn’t save your plan'); }
  }, 600);
}
function rtSet(patch) {
  const rs = rtState();
  rs.plan = { ...rtPlan(), ...patch, sample: false };
  rtSaveSoon();
}
function rtSetHH(patch) {
  const rs = rtState();
  rs.hh = { ...rtHH(), ...patch };
  rtSaveSoon();
}

function rtRefresh() {
  const old = document.getElementById('rt-out');
  if (old) old.replaceWith(rtState().tab === 'together' ? RetireTogetherOut() : RetireMineOut());
}

function rtSlider(id, label, value, min, max, step, fmt, onset) {
  return h('label', { class: 'rt-slider' },
    h('span', { class: 'rt-sl-top' }, h('span', {}, label), h('output', { id: 'rt-o-' + id }, fmt(value))),
    h('input', {
      type: 'range', id: 'rt-' + id, min, max, step, value,
      oninput: (e) => { const v = +e.target.value; document.getElementById('rt-o-' + id).textContent = fmt(v); onset(v); rtRefresh(); },
    }));
}

function RetireView() {
  const rs = rtState();
  if (!rs.loaded) { rtLoad(); return [Header('Retirement'), Empty('Loading…')]; }
  if (rs.missing) return [Header('Retirement'), Card('One more setup step', h('p', {}, 'The retirement tables aren’t in the database yet. Run the “Retirement planner” section of supabase/schema.sql in Supabase.'))];
  const partner = other();
  return [
    Header('Retirement', 'Today’s dollars. Your numbers are only visible to you.'),
    h('div', { class: 'seg-row', role: 'tablist' },
      [['mine', 'My plan'], ['together', partner ? 'Together' : 'Combined']].map(([v, l]) =>
        h('button', { class: 'seg-btn' + (rs.tab === v ? ' active' : ''), role: 'tab', 'aria-selected': String(rs.tab === v), onclick: () => { rs.tab = v; rs.adv = false; render(); } }, l))),
    rs.tab === 'together' ? RetireTogether() : RetireMine(),
  ];
}

function rtLocPicker() {
  return h('label', { class: 'field' }, h('span', {}, 'Where we retire (shared)'),
    h('select', { onchange: (e) => { const i = +e.target.value; rtSetHH({ loc: i, living: rtCouple(RT_LOC[i]) }); rtState().plan = { ...rtPlan(), living: RT_LOC[i].living }; rtSaveSoon(); render(); } },
      RT_LOC.map((l, i) => h('option', { value: i, selected: i === rtHH().loc }, l.n))));
}

function RetireMine() {
  const rs = rtState(), p = rtPlan();
  return [
    p.sample ? h('p', { class: 'rt-note' }, 'These are sample numbers. Tap the cogwheel to enter yours: balances, salary, pension and your Social Security estimate.') : null,
    h('div', { class: 'card rt-controls' },
      h('div', { class: 'rt-ctl-top' }, rtLocPicker(),
        h('button', { class: 'icon-btn rt-gear' + (rs.adv ? ' active' : ''), 'aria-label': 'My numbers and assumptions', title: 'My numbers and assumptions', 'aria-expanded': String(rs.adv), onclick: () => { rs.adv = !rs.adv; render(); } }, icon('settings'))),
      rs.adv ? h('div', { class: 'rt-adv' },
        RT_ADV.map(([k, l]) => h('label', { class: 'field' }, h('span', {}, l),
          h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: p[k], 'data-keep': 'rt-' + k,
            onchange: (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { rtSet({ [k]: v }); render(); } } })))) : null,
      h('div', { class: 'rt-sliders' },
        rtSlider('retire', 'Retire at age', p.retire, Math.max(55, p.age + 1), 70, 1, String, (v) => rtSet({ retire: v })),
        rtSlider('ssAge', 'Start Social Security at', p.ssAge, 62, 70, 1, String, (v) => rtSet({ ssAge: v })),
        rtSlider('living', 'My living costs per month', p.living, 800, 8000, 50, rtUsd, (v) => rtSet({ living: v })),
        rtSlider('x403', 'Extra into 403(b) per year', p.x403, 0, 10000, 250, rtUsd, (v) => rtSet({ x403: v })),
        rtSlider('xRoth', 'Extra into Roth IRA per year', p.xRoth, 0, 7300, 100, rtUsd, (v) => rtSet({ xRoth: v })))),
    RetireMineOut(),
  ];
}

function RetireMineOut() {
  const p = rtPlan(), L = rtLoc(), R = rtMine(p, L), where = L.n.split(',')[0];
  const comp = RT_LOC.map((l, i) => ({ l, i, r: rtMine({ ...p, living: l.living }, l) }));
  return h('div', { id: 'rt-out' },
    h('div', { class: 'card rt-head' },
      h('h2', { class: 'rt-headline' }, R.out ? `Your savings run out at ${R.out} in ${where}` : `Your savings last past 95 in ${where}`),
      h('div', { class: 'rt-figs' },
        rtFig(rtBig(R.atRet || 0), 'Saved when you retire'),
        rtFig(rtUsd((R.pen + R.ss) * (1 - L.tax / 100)), 'Monthly income once Social Security starts, after tax'),
        rtFig(rtUsd(p.living + L.hPre), 'Monthly spending, with health insurance'),
        rtFig(R.out ? 'Ran out' : rtBig(R.left), 'Left at 95')),
      rtChart(R, 'age', [[p.retire, 'Retire'], [p.ssAge, 'Social Security']])),
    Card('Compare places', h('p', { class: 'muted small' }, 'Same plan, each place’s typical costs for one person.'), rtBars(comp, 'one')),
    Card('Where the monthly money comes from', rtIncome(R, 'Age')),
    rtTable(R, 'Age'));
}

function RetireTogether() {
  const rs = rtState(), c = rs.combined, partner = other(), hh = rtHH();
  const mine = rtState().plan && !rtState().plan.sample;
  const ready = c && c.plans >= 2;
  return [
    h('div', { class: 'card rt-controls' },
      rtLocPicker(),
      h('div', { class: 'rt-sliders' },
        rtSlider('hhLiving', 'Household living costs per month (shared)', hh.living, 1000, 12000, 50, rtUsd, (v) => { rtState().hh = { ...rtHH(), living: v }; rtSaveSoon(); })),
      h('p', { class: 'muted small' }, `Typical for two in ${rtLoc().n.split(',')[0]}: about ${rtUsd(rtCouple(rtLoc()))} (an estimate: 1.5 × one person). Health insurance is added for each of you.`)),
    ready ? RetireTogetherOut()
      : Card('Waiting for both plans',
          h('p', {}, !mine ? 'Set up your own plan first in “My plan”.' : `${partner ? partner.name : 'Your partner'} hasn’t set up a plan yet. The combined view appears once you both have one.`),
          h('p', { class: 'muted small' }, 'Neither of you sees the other’s inputs. This view only gets yearly totals from both plans added together.')),
  ];
}

function RetireTogetherOut() {
  const rs = rtState(), c = rs.combined, hh = rtHH(), L = rtLoc();
  if (!c || c.plans < 2) return h('div', { id: 'rt-out' });
  const ret = rtPlan().ret;
  const R = rtTogether(c, hh.living, L, ret);
  const last = R.rows[R.rows.length - 1];
  const where = L.n.split(',')[0];
  const comp = RT_LOC.map((l, i) => ({ l, i, r: rtTogether(c, rtCouple(l), l, ret) }));
  const endY = last ? last.y : '';
  return h('div', { id: 'rt-out' },
    h('div', { class: 'card rt-head' },
      h('h2', { class: 'rt-headline' }, R.out ? `Your household savings run out in ${R.out} in ${where}` : `Your household savings last through ${endY} in ${where}`),
      h('div', { class: 'rt-figs' },
        rtFig(R.firstAll ? rtBig(R.atRet) : '—', R.firstAll ? `Saved together when you’ve both retired (${R.firstAll})` : 'You’re not both retired within this plan'),
        rtFig(last ? rtUsd((last.P + last.SS) * (1 - L.tax / 100)) : '—', 'Household monthly income in later years, after tax'),
        rtFig(rtUsd(hh.living + c.plans * L.hPre), 'Household monthly spending, with insurance'),
        rtFig(R.out ? 'Ran out' : rtBig(R.left), `Left in ${endY}`)),
      rtChart(R, 'year', R.firstAll ? [[R.firstAll, 'Both retired']] : [])),
    Card('Compare places', h('p', { class: 'muted small' }, 'Same plans, each place’s typical household costs.'), rtBars(comp, 'two')),
    Card('Where the household’s monthly money comes from', rtIncome(R, 'Year')),
    h('p', { class: 'muted small rt-foot' }, 'Years run until the older of you turns 95. Spending starts once you’ve both retired; until then the working salary is assumed to cover costs. Savings, pensions and Social Security are pooled.'),
    rtTable(R, 'Year'));
}

const rtFig = (v, l) => h('div', {}, h('b', {}, v), h('span', {}, l));

function rtBars(comp, who) {
  const rs = rtState();
  const mx = Math.max(1, ...comp.map((c) => (c.r.out ? 0 : c.r.left)));
  return h('div', { class: 'rt-bars' }, comp.map((c) =>
    h('button', { class: 'rt-bar' + (c.i === rtHH().loc ? ' on' : ''), onclick: () => { rtSetHH({ loc: c.i, living: rtCouple(c.l) }); rs.plan = { ...rtPlan(), living: c.l.living }; rtSaveSoon(); render(); } },
      h('span', { class: 'rt-bn' }, c.l.n),
      h('span', { class: 'rt-bt' },
        h('i', { class: c.r.out ? 'out' : '', style: `width:${c.r.out ? 100 : Math.max(4, c.r.left / mx * 100)}%` }),
        h('em', {}, c.r.out ? `Runs out ${who === 'two' ? 'in' : 'at'} ${c.r.out}` : rtBig(c.r.left) + ' left')))));
}

function rtIncome(R, unit) {
  const before = R.rows.find((d) => !d.w && !d.SS), after = R.rows.find((d) => !d.w && d.SS);
  const t = rtLoc().tax / 100;
  const part = (d, title) => {
    if (!d) return null;
    const segs = [['Pension', d.P * (1 - t), 'rt-c1'], ['Social Security', d.SS * (1 - t), 'rt-c2'], ['403(b)', d.w4 * (1 - t) / 12, 'rt-c3'], ['Roth', d.wR / 12, 'rt-c4']].filter((s) => s[1] > 0.5);
    const tot = Math.max(d.spend, segs.reduce((a, s) => a + s[1], 0)) || 1;
    return h('div', { class: 'rt-inc' },
      h('h3', {}, `${title} (${unit.toLowerCase()} ${d.x})`),
      h('div', { class: 'rt-stack' }, segs.map((s) => h('i', { class: s[2], style: `width:${s[1] / tot * 100}%` }))),
      h('div', { class: 'rt-keys' }, segs.map((s) => h('span', {}, h('i', { class: s[2] }), `${s[0]} ${rtUsd(s[1])}`))),
      h('p', { class: 'small' }, d.sh > 1 ? h('b', { class: 'rt-short' }, `Short ${rtUsd(d.sh / 12)} a month`) : `Covers ${rtUsd(d.spend)} of spending${d.inc - d.spend > 1 ? `, with ${rtUsd(d.inc - d.spend)} to spare` : ''}`));
  };
  return [part(before, 'Before Social Security'), part(after, 'With Social Security'), h('p', { class: 'muted small' }, 'After tax. 403(b) withdrawals fill the gap, then the Roth.')];
}

function rtTable(R, unit) {
  return h('details', { class: 'card rt-years' }, h('summary', {}, 'Year by year'),
    h('div', { class: 'rt-scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, [unit, '403(b)', 'Roth', 'Saved', 'Income /mo', 'Spending /mo', 'Short /yr'].map((x) => h('th', {}, x)))),
      h('tbody', {}, R.rows.map((d) => h('tr', { class: d.sh > 1 ? 'short' : '' },
        h('td', {}, String(d.x)), h('td', {}, rtUsd(d.e)), h('td', {}, rtUsd(d.f)),
        h('td', {}, d.w ? rtUsd(d.c4 + d.cR) : ''), h('td', {}, d.w ? '' : rtUsd(d.inc)), h('td', {}, d.w ? '' : rtUsd(d.spend)), h('td', {}, d.sh > 1 ? rtUsd(d.sh) : '')))))));
}

let rtRO = null;
function rtChart(R, unit, marks) {
  const wrap = h('div', { class: 'rt-chart' },
    h('div', { class: 'rt-legend' }, h('span', {}, h('i', { class: 'rt-c2' }), '403(b)'), h('span', {}, h('i', { class: 'rt-c4' }), 'Roth IRA'), h('span', { class: 'muted' }, unit === 'age' ? 'By age' : 'By year')));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'rt-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Savings balance over time');
  const tip = h('div', { class: 'rt-tip' });
  wrap.append(svg, tip);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, rows = R.rows;
    if (!W || !rows.length) return;
    const ml = 56, mr = 10, mt = 12, mb = 26;
    const max = Math.max(1, ...rows.map((d) => d.e + d.f)) * 1.08;
    const a0 = rows[0].x, a1 = rows[rows.length - 1].x || a0 + 1;
    const x = (a) => ml + (a - a0) / Math.max(1, a1 - a0) * (W - ml - mr), y = (v) => mt + (1 - v / max) * (H - mt - mb);
    const step = [50000, 100000, 200000, 500000, 1000000].find((s) => max / s <= 6) || 2000000;
    let g = '';
    for (let v = 0; v <= max; v += step) g += `<line x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}" class="rt-grid"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end" class="rt-ax">${v ? rtBig(v) : '$0'}</text>`;
    const tick = unit === 'age' ? 5 : 10;
    for (let a = Math.ceil(a0 / tick) * tick; a <= a1; a += tick) g += `<text x="${x(a)}" y="${H - 6}" text-anchor="middle" class="rt-ax">${a}</text>`;
    const mid = rows.map((d) => `${x(d.x)},${y(d.e)}`).join(' ');
    const top = rows.map((d) => `${x(d.x)},${y(d.e + d.f)}`).join(' ');
    g += `<polygon points="${mid} ${x(a1)},${y(0)} ${x(a0)},${y(0)}" class="rt-c2"/>`;
    g += `<polygon points="${top} ${rows.slice().reverse().map((d) => `${x(d.x)},${y(d.e)}`).join(' ')}" class="rt-c4"/>`;
    marks.forEach(([a, t], i) => {
      if (a < a0 || a > a1) return;
      g += `<line x1="${x(a)}" x2="${x(a)}" y1="${mt}" y2="${H - mb}" class="rt-mark"/><text x="${x(a) + 5}" y="${mt + 12 + i * 16}" class="rt-mt">${t}</text>`;
    });
    if (R.out) g += `<text x="${x(R.out)}" y="${y(0) - 8}" text-anchor="middle" class="rt-outt">Runs out</text>`;
    g += `<line class="rt-xh" y1="${mt}" y2="${H - mb}" style="display:none"/><rect class="rt-hit" x="${ml}" y="0" width="${W - ml - mr}" height="${H}" fill="transparent"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = g;
    const xh = svg.querySelector('.rt-xh'), hit = svg.querySelector('.rt-hit');
    const move = (ev) => {
      const px = ev.clientX - svg.getBoundingClientRect().left;
      const a = Math.max(a0, Math.min(a1, Math.round(a0 + (px - ml) / Math.max(1, W - ml - mr) * (a1 - a0))));
      const d = rows.find((r) => r.x === a);
      if (!d) return;
      xh.setAttribute('x1', x(a)); xh.setAttribute('x2', x(a)); xh.style.display = '';
      tip.replaceChildren(h('b', {}, `${unit === 'age' ? 'Age' : 'Year'} ${a}`), h('br'), `403(b) ${rtUsd(d.e)}`, h('br'), `Roth ${rtUsd(d.f)}`, h('br'),
        d.w ? `Saving ${rtUsd(d.c4 + d.cR)} a year` : `Income ${rtUsd(d.inc)}/mo · spending ${rtUsd(d.spend)}/mo`);
      tip.style.display = 'block';
      const tw = tip.offsetWidth;
      tip.style.left = (x(a) + 16 + tw > W ? x(a) - tw - 4 : x(a) + 16) + 'px';
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { tip.style.display = 'none'; xh.style.display = 'none'; });
  };
  if (rtRO) rtRO.disconnect();
  rtRO = new ResizeObserver(draw);
  rtRO.observe(svg);
  return wrap;
}

// Make sure the saved look, genre and theme all agree once the app loads.
applyStyle(currentStyle());
