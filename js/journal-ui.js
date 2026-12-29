import { FEELS, feelLabel, setEntry } from './journal.js';
import { state } from './state.js';
import { h } from './util.js';

// Pastille de ressenti (et de note) à afficher à côté d'une activité ; null s'il n'y a rien.
export function feelBadge(id) {
  const e = state.journal[id];
  if (!e) return null;
  const emoji = (FEELS.find(([k]) => k === e.feel) || [])[1] || '';
  const txt = `${emoji}${(e.note || '').trim() ? '📝' : ''}`;
  return txt ? h('span', { class: 'feel', title: `${e.feel ? `Feeling: ${feelLabel(e.feel)}` : 'Note'}${(e.note || '').trim() ? ' · note saved' : ''}` }, txt) : null;
}

// Carte « Mon ressenti » : cinq boutons et une note, enregistrés au fil de la saisie.
export function journalCard(id) {
  const cur = { ...(state.journal[id] || {}) };
  const status = h('span', { class: 'muted', role: 'status', style: 'font-size:12px;margin-left:auto' });
  let timer;
  const saved = (p) => {
    setEntry(id, p);
    status.textContent = 'Saved on this device';
    clearTimeout(timer);
    timer = setTimeout(() => (status.textContent = ''), 2500);
  };
  const buttons = FEELS.map(([v, emoji, label]) =>
    h('button', {
      type: 'button', class: 'feel-btn', title: label, 'aria-label': `Feeling ${v} out of 5: ${label}`,
      onclick: () => {
        cur.feel = cur.feel === v ? 0 : v;
        paint();
        saved({ feel: cur.feel });
      },
    }, emoji));
  const paint = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(cur.feel === FEELS[i][0])));
  paint();
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'How it felt, weather, fatigue…', 'aria-label': 'Note about this outing', oninput: (e) => { cur.note = e.target.value; saved({ note: cur.note }); } }, cur.note || '');
  return h('section', { class: 'card journal' },
    h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, h('h2', { style: 'margin:0' }, 'How I felt'), status),
    h('p', { class: 'card-sub', style: 'margin:4px 0 12px' }, 'Only visible here: Stride compares your feeling with your form in Insights.'),
    h('div', { class: 'feel-row', role: 'group', 'aria-label': 'How the outing felt' }, buttons),
    note);
}
