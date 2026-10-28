import { FEELS, feelLabel, setEntry } from './journal.js';
import { state } from './state.js';
import { h } from './util.js';

// Pastille de ressenti (et de note) à afficher à côté d'une activité ; null s'il n'y a rien.
export function feelBadge(id) {
  const e = state.journal[id];
  if (!e) return null;
  const emoji = (FEELS.find(([k]) => k === e.feel) || [])[1] || '';
  const txt = `${emoji}${(e.note || '').trim() ? '📝' : ''}`;
  return txt ? h('span', { class: 'feel', title: `${e.feel ? `Ressenti : ${feelLabel(e.feel)}` : 'Note'}${(e.note || '').trim() ? ' · note enregistrée' : ''}` }, txt) : null;
}

// Carte « Mon ressenti » : cinq boutons et une note, enregistrés au fil de la saisie.
export function journalCard(id) {
  const cur = { ...(state.journal[id] || {}) };
  const status = h('span', { class: 'muted', role: 'status', style: 'font-size:12px;margin-left:auto' });
  let timer;
  const saved = (p) => {
    setEntry(id, p);
    status.textContent = 'Enregistré sur cet appareil';
    clearTimeout(timer);
    timer = setTimeout(() => (status.textContent = ''), 2500);
  };
  const buttons = FEELS.map(([v, emoji, label]) =>
    h('button', {
      type: 'button', class: 'feel-btn', title: label, 'aria-label': `Ressenti ${v} sur 5 : ${label}`,
      onclick: () => {
        cur.feel = cur.feel === v ? 0 : v;
        paint();
        saved({ feel: cur.feel });
      },
    }, emoji));
  const paint = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(cur.feel === FEELS[i][0])));
  paint();
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Sensations, météo, fatigue, matériel…', 'aria-label': 'Note sur cette sortie', oninput: (e) => { cur.note = e.target.value; saved({ note: cur.note }); } }, cur.note || '');
  return h('section', { class: 'card journal' },
    h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, h('h2', { style: 'margin:0' }, 'Mon ressenti'), status),
    h('p', { class: 'card-sub', style: 'margin:4px 0 12px' }, 'Visible seulement ici : Stride croise ton ressenti avec ta fraîcheur dans Analyses.'),
    h('div', { class: 'feel-row', role: 'group', 'aria-label': 'Ressenti de la sortie' }, buttons),
    note);
}
