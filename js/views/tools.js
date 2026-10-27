// Outils de course : calculateur d'allure, plan d'allure kilomètre par kilomètre, équivalences, zones de FC.
import { zoneBounds } from '../analytics.js';
import * as F from '../format.js';
import { currentVdot, pacingPlan, timeForVdot, trainingPaces, vdotOf } from '../running.js';
import { profile, state } from '../state.js';
import { card } from '../ui.js';
import { h, put, toast } from '../util.js';
import { parseTime } from './race.js';

const DISTANCES = [['5 km', 5000], ['10 km', 10000], ['15 km', 15000], ['10 miles', 16093.4], ['Semi-marathon', 21097.5], ['Marathon', 42195]];
const ZONE_INFO = [
  ['Z1', 'Récupération', 'Très facile, on peut tenir une conversation sans effort'],
  ['Z2', 'Endurance', 'Facile, base aérobie, sorties longues'],
  ['Z3', 'Tempo', 'Soutenu mais contrôlé, allure marathon'],
  ['Z4', 'Seuil', 'Dur, quelques mots seulement, 20–60 min maxi'],
  ['Z5', 'Maximale', 'Très dur, intervalles courts'],
];

const paceStr = (secPerKm) => `${F.clock(secPerKm)} /km`;

export function tools(root) {
  const vdot = currentVdot(state.all, state.details);
  const c = { d: 10000, t: vdot ? Math.round(timeForVdot(vdot.v, 10000) / 10) * 10 : 3000, strategy: 'even' };

  // ---- Calculateur
  const sel = h('select', { 'aria-label': 'Distance' }, [...DISTANCES.map(([l, d]) => h('option', { value: d, selected: d === c.d }, l)), h('option', { value: 'custom' }, 'Autre (km)…')]);
  const custom = h('input', { type: 'number', min: 0.4, step: 0.1, placeholder: 'km', style: 'display:none;width:90px', 'aria-label': 'Distance en km' });
  const time = h('input', { type: 'text', value: F.clock(c.t), inputmode: 'numeric', 'aria-label': 'Temps' });
  const pace = h('input', { type: 'text', value: F.clock(c.t / (c.d / 1000)), inputmode: 'numeric', 'aria-label': 'Allure par kilomètre' });
  const speedEl = h('span', { class: 'muted' });
  const out = h('div', { class: 'stack' });

  const setDistance = () => {
    c.d = sel.value === 'custom' ? Number(custom.value) * 1000 || 0 : Number(sel.value);
    custom.style.display = sel.value === 'custom' ? '' : 'none';
  };
  const sync = (from) => {
    if (!(c.d > 0)) return;
    if (from === 'time') {
      const t = parseTime(time.value);
      // saisie en cours (« 1:3 » lu comme 63 s) : un temps plus rapide que 43 km/h est ignoré
      if (t && c.d / t <= 12) { c.t = t; pace.value = F.clock(t / (c.d / 1000)); }
    } else if (from === 'pace') {
      const p = parseTime(pace.value);
      if (p && 1000 / p <= 12) { c.t = p * (c.d / 1000); time.value = F.clock(c.t); }
    } else {
      pace.value = F.clock(c.t / (c.d / 1000));
    }
    speedEl.textContent = `${F.num((c.d / 1000 / c.t) * 3600, 2)} km/h`;
    render();
  };
  sel.addEventListener('change', () => { setDistance(); sync(); });
  custom.addEventListener('input', () => { setDistance(); sync(); });
  time.addEventListener('input', () => sync('time'));
  pace.addEventListener('input', () => sync('pace'));

  const render = () => {
    if (!(c.d > 0 && c.t > 0)) return out.replaceChildren();
    const v = vdotOf(c.d, c.t);
    const strategy = h('select', { 'aria-label': 'Stratégie', onchange: (e) => { c.strategy = e.target.value; render(); } },
      [['even', 'Allure régulière'], ['negative', 'Négatif (finir plus vite)'], ['positive', 'Positif (partir plus vite)']].map(([k, l]) => h('option', { value: k, selected: c.strategy === k }, l)));
    const plan = pacingPlan(c.d, c.t, c.strategy);
    const text = plan.map((p) => `${p.len < 1000 ? F.num(p.len / 1000, 2) : p.n} km\t${F.clock(p.time)}\t${F.clock(p.cum)}`).join('\n');
    const paces = trainingPaces(v);
    const eq = DISTANCES.filter(([, d]) => Math.abs(d - c.d) > 1).map(([l, d]) => [l, d, timeForVdot(v, d)]);
    out.replaceChildren(
      card('Plan d’allure', `${c.strategy === 'even' ? 'Allure constante' : c.strategy === 'negative' ? 'Deuxième moitié ±2 % plus rapide que la première' : 'Première moitié ±2 % plus rapide que la seconde'}`,
        h('div', { class: 'toolbar', style: 'margin-bottom:10px' }, strategy, h('button', { class: 'btn sm', onclick: async () => { try { await navigator.clipboard.writeText(text); toast('Plan copié.'); } catch { toast('Copie impossible.'); } } }, 'Copier')),
        h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Plan d’allure (défilable)', style: 'max-height:360px;overflow-y:auto' }, h('table', { class: 'laps' },
          h('thead', null, h('tr', null, h('th', null, 'Km'), h('th', null, 'Allure'), h('th', null, 'Tronçon'), h('th', null, 'Cumul'))),
          h('tbody', null, plan.map((p) => h('tr', null, h('td', null, p.len < 1000 ? F.num(p.len / 1000, 2) : p.n), h('td', null, paceStr(p.pace)), h('td', null, F.clock(p.time)), h('td', null, F.clock(p.cum)))))))),
      h('div', { class: 'grid cols-2' },
        card('Équivalences', `Performance équivalente selon le modèle VDOT (${F.num(v, 1)})`,
          h('div', { class: 'tool-grid' }, eq.map(([l, d, t]) => h('div', { class: 'rec' }, h('span', { class: 'k' }, l), h('span', { class: 'v' }, F.clock(t)), h('span', { class: 'w' }, paceStr(t / (d / 1000))))))),
        card('Allures d’entraînement', 'Pour ce niveau',
          h('table', { class: 'pace-table' }, h('tbody', null, [['Facile', paces.easy], ['Marathon', paces.marathon], ['Seuil', paces.threshold], ['Intervalles', paces.interval], ['Répétitions', paces.repetition]].map(([n, p]) => h('tr', null, h('td', null, n), h('td', null, `${F.clock(1000 / p.slow)} – ${F.clock(1000 / p.fast)} /km`)))))))
    );
  };

  const zones = zoneBounds(state.zones, profile().hrMax);
  put(root, 
    card('Calculateur d’allure', 'Modifie le temps ou l’allure : l’autre se met à jour.',
      h('div', { class: 'grid cols-3' },
        h('label', { class: 'field' }, 'Distance', h('div', { class: 'toolbar' }, sel, custom)),
        h('label', { class: 'field' }, 'Temps (h:mm:ss)', time),
        h('label', { class: 'field' }, 'Allure (min/km)', pace)),
      h('p', { style: 'margin-top:10px;font-size:13.5px' }, 'Vitesse : ', speedEl)),
    out,
    card('Zones de fréquence cardiaque', state.zones ? 'Tes zones définies dans Strava' : `Estimées à partir de ta FC max (${profile().hrMax} bpm) : modifie-la dans Réglages`,
      h('table', { class: 'pace-table' }, h('tbody', null, zones.map((z, i) => h('tr', null, h('td', null, `${ZONE_INFO[i][0]} · ${ZONE_INFO[i][1]}`, h('small', null, ZONE_INFO[i][2])), h('td', null, `${Math.round(z.min)} – ${z.max === Infinity ? '+' : Math.round(z.max)} bpm`))))))
  );
  setDistance();
  sync();
}
