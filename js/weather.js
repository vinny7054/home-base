'use strict';

// ----- Weather buddies: original characters dressed for the weather -----
// Each buddy shares the same pose (body at x=160, head at y=82), so outfits fit them all.
const CRITTERS = {
  mouse: {
    name: 'Mouse', fur: '#b9b1aa', belly: '#ebe3db', skin: '#f2b3bf',
    tail: `<path d="M180 134 C 210 146 222 116 240 122 C 250 126 248 136 239 135" fill="none" stroke="#e7a9b5" stroke-width="3" stroke-linecap="round"/>`,
    earsBack: `<circle cx="133" cy="58" r="16" fill="#b9b1aa"/><circle cx="133" cy="58" r="10" fill="#f2b3bf"/><circle cx="187" cy="58" r="16" fill="#b9b1aa"/><circle cx="187" cy="58" r="10" fill="#f2b3bf"/>`,
    faceOver: `<ellipse cx="142" cy="90" rx="5" ry="3" fill="#f4a7b5" opacity=".65"/><ellipse cx="178" cy="90" rx="5" ry="3" fill="#f4a7b5" opacity=".65"/><ellipse cx="160" cy="91" rx="3.6" ry="2.8" fill="#e07b8d"/><path d="M156 95 Q160 99 164 95" fill="none" stroke="#6b5a55" stroke-width="1.4" stroke-linecap="round"/><path d="M152 92 L128 87 M152 93 L128 96 M168 92 L192 87 M168 93 L192 96" stroke="#8c817a" stroke-width=".8"/>`,
  },
  monkey: {
    name: 'Monkey', note: 'For Punch', fur: '#9c8b7b', belly: '#c9b8a6', skin: '#e3a39c',
    tail: `<path d="M179 138 q10 2 12 -6" fill="none" stroke="#8a7a6b" stroke-width="5" stroke-linecap="round"/>`,
    earsBack: `<circle cx="131" cy="84" r="9" fill="#9c8b7b"/><circle cx="131" cy="84" r="5.5" fill="#e3a39c"/><circle cx="189" cy="84" r="9" fill="#9c8b7b"/><circle cx="189" cy="84" r="5.5" fill="#e3a39c"/>`,
    faceUnder: `<path d="M142 60 Q150 52 160 58 Q170 52 178 60" fill="#8a7a6b"/><path d="M160 66 C 146 62 138 72 140 84 C 141 98 150 104 160 104 C 170 104 179 98 180 84 C 182 72 174 62 160 66 Z" fill="#e8aaa2"/>`,
    faceOver: `<ellipse cx="157" cy="91" rx="1.3" ry="1.6" fill="#7a4d48"/><ellipse cx="163" cy="91" rx="1.3" ry="1.6" fill="#7a4d48"/><path d="M155 97 Q160 100 165 97" fill="none" stroke="#7a4d48" stroke-width="1.4" stroke-linecap="round"/>`,
    carry: `<g><ellipse cx="128" cy="132" rx="11" ry="13" fill="#e0843f"/><circle cx="126" cy="114" r="9" fill="#e0843f"/><ellipse cx="126" cy="117" rx="5.5" ry="4.5" fill="#f4c69f"/><circle cx="123" cy="112" r="1.2" fill="#3b2a22"/><circle cx="129" cy="112" r="1.2" fill="#3b2a22"/><path d="M124 118 q2 1.5 4 0" stroke="#3b2a22" stroke-width="1" fill="none"/><path d="M118 124 q-6 8 -2 16 M136 124 q8 4 6 12" stroke="#cf7232" stroke-width="5" stroke-linecap="round" fill="none"/></g>`,
  },
  pig: {
    name: 'Piglet', fur: '#f5b9c4', belly: '#fbd6dd', skin: '#ee9fb0',
    tail: `<path d="M181 132 q10 -4 10 3 q0 6 -6 4 q-4 -2 0 -6 q6 -5 10 2" fill="none" stroke="#ee9fb0" stroke-width="2.5" stroke-linecap="round"/>`,
    earsBack: `<path d="M136 66 L130 44 L152 58 Z" fill="#ee9fb0"/><path d="M184 66 L190 44 L168 58 Z" fill="#ee9fb0"/><path d="M138 62 L134 50 L147 58 Z" fill="#f9cbd4"/><path d="M182 62 L186 50 L173 58 Z" fill="#f9cbd4"/>`,
    faceOver: `<ellipse cx="141" cy="91" rx="5" ry="3" fill="#ef8fa3" opacity=".6"/><ellipse cx="179" cy="91" rx="5" ry="3" fill="#ef8fa3" opacity=".6"/><ellipse cx="160" cy="93" rx="10.5" ry="7.5" fill="#f19bb0"/><ellipse cx="156.5" cy="93" rx="1.8" ry="2.8" fill="#b65a70"/><ellipse cx="163.5" cy="93" rx="1.8" ry="2.8" fill="#b65a70"/><path d="M155 103 Q160 106 165 103" fill="none" stroke="#a5566a" stroke-width="1.4" stroke-linecap="round"/>`,
  },
  dog: {
    name: 'Puppy', fur: '#d9a066', belly: '#f5e6d3', skin: '#6b4a3a',
    tail: `<path class="wxs-wag" d="M180 128 Q198 122 200 104" fill="none" stroke="#c98d55" stroke-width="6" stroke-linecap="round"/>`,
    faceUnder: `<ellipse cx="170" cy="76" rx="9" ry="8" fill="#b57a45" opacity=".75"/><ellipse cx="160" cy="94" rx="14" ry="10.5" fill="#f5e6d3"/>`,
    earsFront: `<path d="M138 64 C 124 66 120 92 128 102 C 134 108 140 96 142 84 Z" fill="#9a6338"/><path d="M182 64 C 196 66 200 92 192 102 C 186 108 180 96 178 84 Z" fill="#9a6338"/>`,
    faceOver: `<ellipse cx="160" cy="89" rx="4.6" ry="3.4" fill="#2b2523"/><path d="M160 92 V96 M154 96 Q160 101 166 96" fill="none" stroke="#5a4036" stroke-width="1.4" stroke-linecap="round"/><path d="M158 99 q2 6 4 0" fill="#e2727f"/>`,
  },
};
const critterOf = (id) => CRITTERS[id] || CRITTERS.mouse;

function wxKind(code) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code <= 1) return 'clear';
  return 'cloudy';
}
function weatherScene(code, isDay, temp, unit, critterId) {
  const cr = critterOf(critterId);
  const kind = wxKind(code);
  const f = unit === 'C' ? temp * 9 / 5 + 32 : temp;
  const night = !isDay;
  const wet = kind === 'rain' || kind === 'storm';
  const outfit = wet ? 'rain' : kind === 'snow' || f < 40 ? 'winter' : night ? 'night' : f >= 82 && kind === 'clear' ? 'hot' : kind === 'clear' && f >= 60 ? 'sunny' : f < 62 ? 'cardigan' : 'tee';
  const SKY = {
    clear: night ? ['#1d2a52', '#3d4c80'] : ['#8fcdf3', '#dff1fc'], cloudy: night ? ['#262f4a', '#4a5470'] : ['#b3c1cf', '#e6ebf0'],
    rain: night ? ['#222a3a', '#46506a'] : ['#8796a6', '#cbd3db'], storm: ['#4a5262', '#8a93a0'],
    snow: night ? ['#2a3550', '#5a6886'] : ['#c4d3e2', '#eef3f8'], fog: night ? ['#3a4150', '#6a7180'] : ['#cfd4d8', '#eef0f1'],
  }[kind];
  const ground = kind === 'snow' ? (night ? '#c9d3e6' : '#f6f9fc') : night ? '#4d6a4a' : wet ? '#7fa274' : '#9cc58a';
  const cloud = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><circle cx="0" cy="0" r="12"/><circle cx="14" cy="-6" r="15"/><circle cx="30" cy="0" r="11"/><rect x="-12" y="0" width="54" height="11" rx="5.5"/></g>`;
  const cloudC = night ? '#6b7593' : kind === 'storm' ? '#7b8390' : wet ? '#9aa6b2' : '#ffffff';
  let back = '';
  if (kind === 'clear' || (kind === 'cloudy' && code === 2)) {
    back += night
      ? `<circle cx="262" cy="36" r="14" fill="#f6e9b8"/><circle cx="269" cy="31" r="12" fill="${SKY[0]}"/>` + [[40, 30], [90, 18], [130, 40], [200, 22], [300, 60], [60, 66], [230, 70]].map(([x, y], i) => `<circle class="wxs-star" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="1.4" fill="#fff8d6"/>`).join('')
      : `<circle cx="262" cy="38" r="26" fill="#ffd45c" opacity=".25"/><circle class="wxs-sun" cx="262" cy="38" r="16" fill="#ffd45c"/>`;
  }
  if (kind !== 'clear') back += cloud(40, 34, 1, cloudC) + cloud(226, 28, 1.15, cloudC) + (kind === 'cloudy' && code === 2 ? '' : cloud(120, 18, .8, cloudC));
  if (kind === 'storm') back += `<path class="wxs-bolt" d="M246 46 l-10 20 h9 l-7 18 l18 -24 h-9 l7 -14 z" fill="#ffd93b"/>`;
  if (wet) back += [...Array(16)].map((_, i) => `<line class="wxs-drop" style="animation-delay:${(i * 0.13) % 1}s" x1="${12 + i * 19}" y1="${44 + (i % 4) * 9}" x2="${8 + i * 19}" y2="${54 + (i % 4) * 9}" stroke="#dbe7f2" stroke-width="1.6" stroke-linecap="round"/>`).join('');
  if (kind === 'snow') back += [...Array(18)].map((_, i) => `<circle class="wxs-flake" style="animation-delay:${(i * 0.37) % 3}s" cx="${10 + i * 17.5}" cy="${30 + (i % 5) * 12}" r="${i % 3 ? 2 : 2.6}" fill="#fff"/>`).join('');
  if (kind === 'fog') back += `<g fill="#fff" opacity=".55"><rect x="0" y="62" width="200" height="9" rx="4.5"/><rect x="120" y="82" width="200" height="9" rx="4.5"/><rect x="20" y="104" width="150" height="8" rx="4"/></g>`;

  const fur = cr.fur, skin = cr.skin, ink = '#2b2523';
  const coat = { rain: '#f2c230', winter: '#4f7cac', cardigan: '#8fb3a0', night: '#9fb0e6' }[outfit];
  const sleeve = coat || fur;
  const leftHandBusy = !!cr.carry;
  let m = cr.tail || '';
  if (outfit === 'rain') m += `<ellipse cx="160" cy="80" rx="35" ry="32" fill="#f2c230"/>`;
  m += cr.earsBack || '';
  m += `<ellipse cx="160" cy="123" rx="22" ry="24" fill="${fur}"/>`;
  if (coat) {
    m += `<path d="M138 116 Q138 98 160 98 Q182 98 182 116 L184 140 Q160 150 136 140 Z" fill="${coat}"/>`;
    if (outfit === 'cardigan') m += `<path d="M152 100 L160 128 L168 100 Z" fill="#efe7dc"/><circle cx="160" cy="133" r="1.8" fill="#5d7a6a"/><circle cx="160" cy="140" r="1.8" fill="#5d7a6a"/>`;
    else if (outfit === 'night') m += `<path d="M140 112 H180 M139 122 H181 M138 132 H182" stroke="#fff" stroke-width="3" opacity=".6"/>`;
    else m += `<line x1="160" y1="102" x2="160" y2="145" stroke="#00000022" stroke-width="1.5"/><circle cx="165" cy="114" r="2" fill="#00000040"/><circle cx="165" cy="126" r="2" fill="#00000040"/><circle cx="165" cy="138" r="2" fill="#00000040"/>`;
  } else {
    m += `<ellipse cx="160" cy="128" rx="14" ry="16" fill="${cr.belly}"/>`;
    if (outfit === 'tee' || outfit === 'sunny' || outfit === 'hot') m += `<path d="M139 112 Q139 100 160 100 Q181 100 181 112 L181 126 Q160 132 139 126 Z" fill="${outfit === 'hot' ? '#f28b6b' : '#f3d36b'}"/>`;
  }
  if (outfit === 'rain') m += `<ellipse cx="160" cy="151" rx="34" ry="5" fill="#a9c3d6" opacity=".8"/><rect x="142" y="138" width="14" height="12" rx="3" fill="#d9472f"/><rect x="164" y="138" width="14" height="12" rx="3" fill="#d9472f"/>`;
  else if (outfit === 'winter') m += `<rect x="142" y="139" width="14" height="10" rx="4" fill="#6b4a3a"/><rect x="164" y="139" width="14" height="10" rx="4" fill="#6b4a3a"/>`;
  else m += `<ellipse cx="150" cy="147" rx="8" ry="4" fill="${skin}"/><ellipse cx="170" cy="147" rx="8" ry="4" fill="${skin}"/>`;
  m += `<ellipse cx="139" cy="121" rx="6" ry="11" transform="rotate(18 139 121)" fill="${sleeve}"/><ellipse cx="181" cy="121" rx="6" ry="11" transform="rotate(-18 181 121)" fill="${sleeve}"/>`;
  const hand = outfit === 'winter' ? '#d9534f' : skin;
  m += `<circle cx="135" cy="131" r="${outfit === 'winter' ? 5.5 : 4.2}" fill="${hand}"/><circle cx="185" cy="131" r="${outfit === 'winter' ? 5.5 : 4.2}" fill="${hand}"/>`;
  if (outfit === 'winter') m += `<rect x="135" y="100" width="50" height="11" rx="5.5" fill="#d9534f"/><rect x="166" y="104" width="10" height="24" rx="3" fill="#d9534f"/><path d="M166 112 h10 M166 119 h10" stroke="#f3efe8" stroke-width="2.5"/>`;
  m += `<ellipse cx="160" cy="82" rx="28" ry="25" fill="${fur}"/>`;
  m += cr.faceUnder || '';
  m += outfit === 'sunny' || outfit === 'hot'
    ? `<rect x="141" y="75" width="15" height="10" rx="4" fill="${ink}"/><rect x="164" y="75" width="15" height="10" rx="4" fill="${ink}"/><path d="M156 79 H164" stroke="${ink}" stroke-width="2"/><path d="M144 77 l4 0" stroke="#fff" stroke-width="1.4" opacity=".7"/>`
    : night && outfit !== 'rain' && outfit !== 'winter'
      ? `<path d="M146 81 Q150 84 154 81 M166 81 Q170 84 174 81" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`
      : `<ellipse cx="150" cy="80" rx="3.4" ry="4.2" fill="${ink}"/><ellipse cx="170" cy="80" rx="3.4" ry="4.2" fill="${ink}"/><circle cx="151.2" cy="78.4" r="1.2" fill="#fff"/><circle cx="171.2" cy="78.4" r="1.2" fill="#fff"/>`;
  m += cr.faceOver || '';
  m += cr.earsFront || '';
  if (outfit === 'winter') m += `<path d="M134 70 Q134 44 160 44 Q186 44 186 70 Z" fill="#d9534f"/><rect x="132" y="64" width="56" height="9" rx="4.5" fill="#b8403c"/><circle cx="160" cy="42" r="6.5" fill="#f3efe8"/>`;
  if (outfit === 'sunny' || outfit === 'hot') m += `<ellipse cx="160" cy="62" rx="44" ry="8" fill="#e8c37a"/><path d="M140 62 Q140 43 160 43 Q180 43 180 62 Z" fill="#f0d08f"/><rect x="140" y="55" width="40" height="5" fill="#d0675a"/>`;
  if (outfit === 'night') m += `<path d="M136 66 Q150 34 198 38 Q180 48 184 66 Z" fill="#6c7fd1"/><circle cx="199" cy="38" r="5" fill="#fff"/><rect x="134" y="61" width="52" height="8" rx="4" fill="#fff"/>`;
  if (outfit === 'rain') m += `<path d="M194 40 L194 129" stroke="#5b4b46" stroke-width="2.5"/><path d="M194 129 q0 7 -6 6.5" fill="none" stroke="#5b4b46" stroke-width="2.5" stroke-linecap="round"/><circle cx="188" cy="131" r="4.2" fill="${skin}"/><path d="M144 42 Q194 -6 244 42 Q231 35 219 42 Q207 35 194 42 Q181 35 169 42 Q157 35 144 42 Z" fill="#e35d6a"/><path d="M194 42 V2 M169 42 Q178 10 194 2 M219 42 Q210 10 194 2" fill="none" stroke="#c9434f" stroke-width="1.5"/>`;
  if (outfit === 'hot' && !leftHandBusy) m += `<path d="M130 128 L140 128 L135 143 Z" fill="#d9a35b"/><circle cx="135" cy="124" r="6.5" fill="#f6a8c0"/>`;
  if (kind === 'fog' && !leftHandBusy) m += `<circle cx="131" cy="140" r="16" fill="#fff3b0" opacity=".55"/><path d="M135 131 V133" stroke="#5b4b46" stroke-width="2"/><rect x="125" y="133" width="12" height="15" rx="3" fill="#e9b949" stroke="#5b4b46" stroke-width="1.5"/>`;
  m += cr.carry || '';
  const gid = `wxsky-${kind}-${night ? 'n' : 'd'}`;
  return `<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="presentation">
<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKY[0]}"/><stop offset="1" stop-color="${SKY[1]}"/></linearGradient></defs>
<rect width="320" height="160" fill="url(#${gid})"/>${back}
<path d="M0 140 Q80 128 160 137 T320 132 V160 H0 Z" fill="${ground}"/>
<g class="wxs-mouse">${m}</g></svg>`;
}
function MouseScene(code, isDay, temp, unit, big) {
  const el = h('div', { class: 'wx-scene' + (big ? ' big' : ''), 'aria-hidden': 'true' });
  el.innerHTML = weatherScene(code, isDay, temp, unit, wxPrefs().critter);
  return el;
}
function BuddyPicker(code, isDay, temp, unit) {
  const cur = wxPrefs().critter || 'mouse';
  return [
    h('h3', { class: 'theme-group' }, 'Weather buddy'),
    h('div', { class: 'buddy-grid' }, Object.entries(CRITTERS).map(([id, c]) => {
      const pic = h('span', { class: 'buddy-pic', 'aria-hidden': 'true' });
      pic.innerHTML = weatherScene(code, isDay, temp, unit, id);
      return h('button', { class: 'buddy' + (cur === id ? ' on' : ''), 'aria-pressed': String(cur === id), onclick: () => { saveWxPrefs({ critter: id }); render(); } },
        pic, h('span', { class: 'buddy-name' }, c.name), c.note ? h('span', { class: 'buddy-note' }, c.note) : null);
    })),
  ];
}
