'use strict';

// ----- task -----
const byDue = (a, b) => (a.due || '9999') .localeCompare(b.due || '9999') || (a.created_at > b.created_at ? 1 : -1);
const byDoneAt = (a, b) => String(b.done_at || '').localeCompare(String(a.done_at || ''));

function filterTask(t) {
  if (state.filter === 'mine') return t.assignee === state.me.id;
  if (state.filter === 'theirs') return other() && t.assignee === other().id;
  if (state.filter === 'either') return !t.assignee;
  return true;
}

function TaskRow(t, showList = false) {
  const list = state.lists.find((l) => l.id === t.list_id);
  const who = state.members.find((m) => m.id === t.assignee);
  const t0 = todayISO();
  const dueCls = !t.done && t.due && t.due < t0 ? ' late' : t.due === t0 ? ' today' : '';
  return h('li', { class: 'task' + (t.done ? ' done' : '') },
    h('button', { class: 'check', 'aria-label': t.done ? `Mark “${t.title}” not done` : `Mark “${t.title}” done`, onclick: () => toggleTask(t) },
      t.done ? icon('check') : null),
    h('button', { class: 'task-body', onclick: () => { state.editing = t.id; render(); } },
      h('span', { class: 'task-title' }, t.title),
      h('span', { class: 'task-meta' },
        showList && list ? h('span', { class: 'tag' }, list.name) : null,
        t.due ? h('span', { class: 'tag' + dueCls }, fmtDue(t.due)) : null,
        who ? h('span', { class: 'who' }, h('i', { class: 'dot', style: `background:${safeColor(who.color)}` }), memberName(who)) : null,
        t.repeat_rule ? h('span', { class: 'tag repeat-tag' }, icon('repeat', 'icon tiny'), repeatLabel(t.repeat_rule)) : null,
        t.notes ? icon('note', 'icon tiny') : null)));
}

function toggleTask(t) {
  if (!t.done && t.repeat_rule) {
    const prev = t.due;
    const next = nextDue(t.repeat_rule, t.due);
    t.due = next;
    render();
    save(() => store.updateTask(t.id, { due: next }));
    showToast(`Done. Next: ${fmtDue(next)}`, {
      label: 'Undo',
      run: () => { t.due = prev; save(() => store.updateTask(t.id, { due: prev })); },
    });
    return;
  }
  const patch = { done: !t.done, done_at: !t.done ? new Date().toISOString() : null };
  Object.assign(t, patch); // instant feedback
  render();
  save(() => store.updateTask(t.id, patch));
  if (patch.done) showToast(`Done: ${t.title}`, { label: 'Undo', run: () => toggleTask(t) });
}

function TodoView() {
  if (!state.lists.some((l) => l.id === state.activeList)) state.activeList = state.lists[0]?.id || null;
  const list = state.lists.find((l) => l.id === state.activeList);
  const all = state.tasks.filter((t) => t.list_id === state.activeList);
  const shown = all.filter(filterTask);
  const open = shown.filter((t) => !t.done).sort(byDue);
  const done = shown.filter((t) => t.done).sort(byDoneAt);
  const o = other();
  const filters = [['all', 'All'], ['mine', 'Mine'], o ? ['theirs', `${o.name}’s`] : null, ['either', 'Either']].filter(Boolean);

  return [
    Header('Tasks'),
    h('div', { class: 'chips', role: 'tablist', 'aria-label': 'Lists' },
      state.lists.map((l) =>
        h('button', {
          class: 'chip' + (l.id === state.activeList ? ' active' : ''), role: 'tab', 'aria-selected': String(l.id === state.activeList),
          onclick: () => { state.activeList = l.id; state.confirmDeleteList = null; render(); },
        }, l.name, h('span', { class: 'count' }, String(state.tasks.filter((t) => t.list_id === l.id && !t.done).length)))),
      state.addingList
        ? h('form', { class: 'chip-form', onsubmit: addList },
            h('input', { name: 'name', placeholder: 'New list name', 'data-keep': 'new-list', maxlength: 40, required: true }),
            h('button', { class: 'chip active' }, 'Add'),
            h('button', { type: 'button', class: 'chip', onclick: () => { state.addingList = false; render(); } }, 'Cancel'))
        : h('button', { class: 'chip ghost', onclick: () => { state.addingList = true; render(); focusKeep('new-list'); } }, icon('plus', 'icon tiny'), 'List')),
    h('div', { class: 'seg-row', role: 'group', 'aria-label': 'Show' },
      filters.map(([v, label]) =>
        h('button', { class: 'seg-btn' + (state.filter === v ? ' active' : ''), onclick: () => { state.filter = v; render(); } }, label))),
    list
      ? [
          h('form', { class: 'add-task', onsubmit: addTask },
            h('input', { name: 'title', placeholder: `Add to ${list.name}…`, 'data-keep': 'new-task', autocomplete: 'off', maxlength: 200, 'aria-label': 'New task' }),
            h('button', { class: 'btn primary', 'aria-label': 'Add task' }, icon('plus'))),
          open.length
            ? h('ul', { class: 'tasks' }, open.map((t) => TaskRow(t)))
            : Empty(all.some((t) => !t.done) ? 'Nothing here with this filter.' : 'All done. Nice.'),
          done.length
            ? [
                h('button', { class: 'link done-toggle', onclick: () => { state.showDone = !state.showDone; render(); } },
                  `${state.showDone ? 'Hide' : 'Show'} completed (${done.length})`),
                state.showDone ? h('ul', { class: 'tasks' }, done.map((t) => TaskRow(t))) : null,
              ]
            : null,
          h('div', { class: 'list-actions' },
            state.confirmDeleteList === list.id
              ? [
                  h('span', { class: 'muted' }, `Delete “${list.name}” and its ${all.length} task${all.length === 1 ? '' : 's'}?`),
                  h('button', { class: 'btn danger', onclick: () => deleteList(list.id) }, 'Delete'),
                  h('button', { class: 'btn', onclick: () => { state.confirmDeleteList = null; render(); } }, 'Cancel'),
                ]
              : h('button', { class: 'link muted', onclick: () => { state.confirmDeleteList = list.id; render(); } }, 'Delete this list')),
        ]
      : Empty('No lists yet. Add one above.'),
  ];
}

function focusKeep(key) {
  const el = document.querySelector(`[data-keep="${key}"]`);
  if (el) el.focus();
}

async function addList(e) {
  e.preventDefault();
  const input = e.target.elements.name;
  const name = input.value.trim();
  if (!name) return;
  input.value = '';
  state.addingList = false;
  try {
    const l = await store.createList(name);
    state.activeList = l.id;
  } catch (err) { showToast(err.message); }
  scheduleRefresh();
}

async function deleteList(id) {
  state.confirmDeleteList = null;
  await save(() => store.deleteList(id));
}

// Typing a name and pressing Enter (or +) opens the full form so the date, who it's for,
// repeat and notes can be set before saving.
function addTask(e) {
  e.preventDefault();
  const input = e.target.elements.title;
  const title = input.value.trim();
  input.value = '';
  const assignee = state.filter === 'mine' ? state.me.id : state.filter === 'theirs' && other() ? other().id : null;
  state.draftTask = { title, list_id: state.activeList, assignee, due: null, notes: '', repeat_rule: null };
  state.editing = 'new';
  render();
  setTimeout(() => { if (!title) focusKeep('ed-title'); }, 30);
}

function TaskEditor() {
  const isNew = state.editing === 'new';
  const t = isNew ? state.draftTask : state.tasks.find((x) => x.id === state.editing);
  if (!t) { state.editing = null; return null; }
  const close = () => { state.editing = null; render(); };
  const choices = [['', 'Either'], ...state.members.map((m) => [m.id, memberName(m)])];
  return h('div', {
      class: 'sheet-backdrop',
      onclick: (e) => { if (e.target === e.currentTarget) close(); },
      onkeydown: (e) => { if (e.key === 'Escape') close(); },
    },
    h('form', {
        class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Edit task',
        onsubmit: (e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const patch = {
            title: String(f.get('title') || '').trim() || t.title,
            notes: String(f.get('notes') || ''),
            due: f.get('due') || null,
            assignee: f.get('assignee') || null,
            list_id: f.get('list') || t.list_id,
            repeat_rule: f.get('repeat') === 'custom' ? ruleFromForm(e.target) : f.get('repeat') || null,
          };
          if (patch.repeat_rule && !patch.due) patch.due = todayISO(); // repeating tasks need a date to repeat from
          if (patch.repeat_rule && alignsWith(patch.repeat_rule)) patch.due = firstOnOrAfter(patch.repeat_rule, patch.due); // e.g. move to the next Tuesday
          state.editing = null;
          if (isNew) {
            if (!String(f.get('title') || '').trim()) { showToast('Give the task a name'); return; }
            if (patch.list_id !== state.activeList) state.activeList = patch.list_id;
            state.tasks = [...state.tasks, { ...patch, id: 'tmp-' + uid(), done: false, created_at: new Date().toISOString() }];
            render();
            save(() => store.createTask(patch));
            return;
          }
          Object.assign(t, patch);
          render();
          save(() => store.updateTask(t.id, patch));
        },
      },
      h('div', { class: 'sheet-head' },
        h('h2', {}, isNew ? 'New task' : 'Edit task'),
        h('button', { type: 'button', class: 'icon-btn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
      h('label', { class: 'field' }, h('span', {}, 'Task'),
        h('input', { name: 'title', value: t.title, 'data-keep': 'ed-title', required: true, maxlength: 200 })),
      h('label', { class: 'field' }, h('span', {}, 'Notes'),
        h('textarea', { name: 'notes', rows: 3, 'data-keep': 'ed-notes', value: t.notes || '' })),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, 'Due'),
          h('input', { type: 'date', name: 'due', value: t.due || '', 'data-keep': 'ed-due' })),
        h('label', { class: 'field' }, h('span', {}, 'List'),
          h('select', { name: 'list' }, state.lists.map((l) => h('option', { value: l.id, selected: l.id === t.list_id }, l.name))))),
      h('label', { class: 'field' }, h('span', {}, 'Repeat'),
        h('select', {
            name: 'repeat',
            onchange: (e) => {
              // pick a start date automatically if none is set
              const form = e.target.form;
              if (e.target.value && !form.elements.due.value) form.elements.due.value = todayISO();
              form.querySelector('.repeat-custom').hidden = e.target.value !== 'custom';
              updateRepeatSummary(form);
            },
          },
          REPEATS.map(([v, label]) => h('option', { value: v, selected: v === 'custom' ? !!t.repeat_rule && !REPEATS.some(([p]) => p === t.repeat_rule) : (t.repeat_rule || '') === v }, label)))),
      RepeatBuilder(t),
      h('fieldset', { class: 'field' },
        h('legend', {}, 'Who'),
        h('div', { class: 'seg-row' },
          choices.map(([v, label]) =>
            h('label', { class: 'seg-opt' },
              h('input', { type: 'radio', name: 'assignee', value: v, checked: (t.assignee || '') === v }),
              h('span', { class: 'seg-btn' }, label))))),
      h('div', { class: 'sheet-actions' },
        isNew
          ? h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel')
          : h('button', {
              type: 'button', class: 'btn danger-text',
              onclick: () => { state.editing = null; state.tasks = state.tasks.filter((x) => x.id !== t.id); render(); save(() => store.deleteTask(t.id)); },
            }, icon('trash', 'icon tiny'), 'Delete'),
        isNew ? null : h('button', {
          type: 'button', class: 'btn',
          onclick: () => { state.editing = null; sendChat({ ref_type: 'task', ref_id: t.id }); location.hash = '#messages'; },
        }, icon('messages', 'icon tiny'), 'Send to chat'),
        h('button', { class: 'btn primary' }, isNew ? 'Add task' : 'Save'))));
}
