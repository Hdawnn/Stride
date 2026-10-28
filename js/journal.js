// Journal : ressenti (1 à 5) et note par sortie, enregistrés dans le navigateur (jamais envoyés à Strava).
import { dayKey } from './util.js';
import * as store from './store.js';
import { state } from './state.js';

export const FEELS = [[1, '😫', 'Épuisé'], [2, '😕', 'Difficile'], [3, '😐', 'Correct'], [4, '🙂', 'Bien'], [5, '😄', 'Excellent']];
export const feelLabel = (v) => (FEELS.find(([k]) => k === v) || [])[2] || '';

export async function loadJournal() {
  return (await store.metaGet('journal')) || {};
}

let chain = Promise.resolve();
// Met à jour l'entrée d'une activité ; une entrée vide est supprimée. Les écritures sont enchaînées.
export function setEntry(id, patch) {
  const j = { ...state.journal };
  const next = { ...(j[id] || {}), ...patch, at: Date.now() };
  if (!next.feel && !(next.note || '').trim()) delete j[id];
  else j[id] = next;
  state.journal = j;
  document.dispatchEvent(new Event('stride:journal')); // la page affichée derrière une fiche doit se redessiner
  chain = chain.then(() => store.metaSet('journal', j)).catch(() => {});
  return chain;
}

// Ressenti moyen selon la fraîcheur (TSB) du jour de la sortie.
export const FORM_BUCKETS = [
  { label: 'Très fatigué', hint: 'TSB < −20', max: -20 },
  { label: 'Fatigué', hint: '−20 à −5', max: -5 },
  { label: 'Équilibré', hint: '−5 à +10', max: 10 },
  { label: 'Frais', hint: '> +10', max: Infinity },
];

export function feelByForm(journal, acts, series) {
  const tsb = new Map(series.map((p) => [dayKey(p.t), p.tsb]));
  const byId = new Map(acts.map((a) => [String(a.id), a]));
  const buckets = FORM_BUCKETS.map((b) => ({ ...b, n: 0, sum: 0 }));
  let total = 0;
  for (const [id, e] of Object.entries(journal)) {
    const a = byId.get(String(id));
    if (!e || !e.feel || !a) continue;
    const v = tsb.get(dayKey(a.ts));
    if (v == null) continue;
    const b = buckets.find((x) => v < x.max);
    b.n++;
    b.sum += e.feel;
    total++;
  }
  return { total, buckets: buckets.map((b) => ({ label: b.label, hint: b.hint, n: b.n, avg: b.n ? b.sum / b.n : null })) };
}
