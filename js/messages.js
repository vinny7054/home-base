'use strict';

// ----- placeholders for later phases -----
// ----- messages -----
const unreadCount = () => state.messages.filter((m) => m.sender_id !== state.me?.id && !m.read_at && !m.pending).length;

function maybeMarkRead() {
  if (state.route !== 'messages' || !state.threadId || !unreadCount()) return;
  if (document.visibilityState && document.visibilityState !== 'visible') return;
  const now = new Date().toISOString();
  state.messages.forEach((m) => { if (m.sender_id !== state.me.id && !m.read_at) m.read_at = now; });
  save(() => store.markRead(state.threadId));
}

function dayLabel(iso) {
  const t = todayISO();
  if (iso === t) return 'Today';
  if (iso === addDays(t, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const opts = { weekday: 'long', month: 'long', day: 'numeric' };
  if (y !== new Date().getFullYear()) opts.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

function linkify(text) {
  return text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) =>
    i % 2 ? h('a', { href: part, target: '_blank', rel: 'noopener noreferrer' }, part) : part);
}

function messagePreview(m) {
  if (m.body) return m.body;
  if (m.attachment_url) return 'Photo';
  if (m.ref_type === 'task') return 'Shared a task';
  if (m.ref_type === 'trip') return 'Shared a trip';
  return '';
}

// "just now", "5 min ago", "3h ago", "yesterday", "4 days ago"
function agoText(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.round(hr / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

function MessagesCard() {
  const last = state.messages[state.messages.length - 1];
  const n = unreadCount();
  const who = last ? (last.sender_id === state.me.id ? 'You' : state.members.find((x) => x.id === last.sender_id)?.name || '') : '';
  return Card('Messages',
    last
      ? h('a', { href: '#messages', class: 'last-msg' + (n ? ' unread' : '') }, h('b', {}, who + ': '), messagePreview(last))
      : Empty('No messages yet.'),
    last ? h('p', { class: 'msg-meta' },
      n ? h('span', { class: 'unread-note' }, `${n} new`) : null,
      h('span', {}, agoText(last.created_at))) : null,
    h('a', { href: '#messages', class: 'link' }, 'Open chat →'));
}

function PhotoView(path) {
  const url = state.photoUrls[path];
  if (!url) return h('span', { class: 'photo-loading' }, 'Loading photo…');
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'photo' },
    h('img', {
      src: url, alt: 'Photo',
      onload: (e) => {
        const sc = e.target.closest('.chat-scroll');
        if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < e.target.clientHeight + 120) sc.scrollTop = sc.scrollHeight;
      },
    }));
}

function TaskRefCard(m) {
  const t = state.tasks.find((x) => x.id === m.ref_id);
  if (!t) return h('div', { class: 'ref-card gone' }, 'This task was deleted');
  const l = state.lists.find((x) => x.id === t.list_id);
  const who = state.members.find((x) => x.id === t.assignee);
  return h('button', { class: 'ref-card', onclick: () => { state.editing = t.id; render(); } },
    h('span', { class: 'ref-kind' }, icon('todo', 'icon tiny'), l ? l.name : 'Task'),
    h('span', { class: 'ref-title' + (t.done ? ' done' : '') }, t.title),
    t.due || who
      ? h('span', { class: 'ref-meta' }, [t.due ? 'Due ' + fmtDue(t.due) : null, who ? 'for ' + memberName(who) : null].filter(Boolean).join(' · '))
      : null);
}

function MessageBubble(m) {
  const mine = m.sender_id === state.me.id;
  const time = new Date(m.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return h('li', { class: 'msg' + (mine ? ' mine' : '') + (m.pending ? ' pending' : '') },
    h('div', { class: 'bubble-wrap' },
      m.attachment_url ? PhotoView(m.attachment_url) : null,
      m.ref_type === 'task' ? TaskRefCard(m) : null,
      m.ref_type === 'trip' ? TripRefCard(m) : null,
      m.body ? h('div', { class: 'bubble' }, linkify(m.body)) : null,
      h('span', { class: 'msg-time' }, m.pending ? 'Sending…' : time)));
}

function MessagesView() {
  const msgs = state.messages;
  const items = [];
  let lastDay = null;
  for (const m of msgs) {
    const day = isoDate(new Date(m.created_at));
    if (day !== lastDay) { items.push(h('li', { class: 'day-sep' }, dayLabel(day))); lastDay = day; }
    items.push(MessageBubble(m));
  }
  const last = msgs[msgs.length - 1];
  const o = other();
  return [
    Header('Messages', o ? `You and ${o.name}` : null),
    h('div', { class: 'chat' },
      h('ul', { class: 'chat-scroll', 'aria-live': 'polite' },
        msgs.length ? items : h('li', { class: 'empty chat-empty' }, 'No messages yet. Say hi.'),
        last && last.sender_id === state.me.id && last.read_at ? h('li', { class: 'seen' }, 'Seen') : null),
      Composer()),
  ];
}

function Composer() {
  return h('form', { class: 'composer', onsubmit: sendText },
    h('label', { class: 'icon-btn attach', title: 'Send a photo' },
      icon('image'),
      h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', 'aria-label': 'Send a photo', onchange: sendPhoto })),
    h('textarea', {
      name: 'body', rows: 1, placeholder: state.sending ? 'Sending photo…' : 'Message', 'data-keep': 'chat-input', maxlength: 4000, 'aria-label': 'Message',
      oninput: (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px'; },
      onkeydown: (e) => {
        // Enter sends on computers; on phones Enter adds a new line and the button sends.
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) {
          e.preventDefault();
          e.target.form.requestSubmit();
        }
      },
    }),
    h('button', { class: 'btn primary send', 'aria-label': 'Send', disabled: state.sending }, icon('send')));
}

function sendText(e) {
  e.preventDefault();
  const ta = e.target.elements.body;
  const body = ta.value.trim();
  if (!body) return;
  ta.value = '';
  ta.style.height = '';
  sendChat({ body });
}

function sendChat(fields) {
  if (!state.threadId) { showToast('Chat isn’t ready yet. Try again in a moment.'); return; }
  const msg = { thread_id: state.threadId, body: '', attachment_url: null, ref_type: null, ref_id: null, ...fields };
  state.messages = [...state.messages, { ...msg, id: 'tmp-' + uid(), sender_id: state.me.id, read_at: null, created_at: new Date().toISOString(), pending: true }];
  state.stickBottom = true;
  render();
  save(() => store.sendMessage(msg));
}

async function sendPhoto(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  state.sending = true;
  render();
  try {
    const blob = await shrinkImage(file, store.demo ? 900 : 1600, store.demo ? 0.7 : 0.82);
    const path = await store.uploadPhoto(blob);
    state.photoUrls[path] = store.demo ? path : URL.createObjectURL(blob);
    sendChat({ attachment_url: path });
  } catch (err) {
    showToast(err.message || 'Couldn’t send that photo');
  }
  state.sending = false;
  render();
}

// Resize photos before upload so they send fast and don't fill up storage.
function shrinkImage(file, max, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Couldn’t read that photo'))), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn’t read that photo')); };
    img.src = url;
  });
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Couldn’t read that photo'));
    r.readAsDataURL(blob);
  });
}
