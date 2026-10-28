import { fitnessSeries, formAdvice, weekBuckets } from '../analytics.js';
import { barChart, lineChart } from '../charts.js';
import * as F from '../format.js';
import { profile, state } from '../state.js';
import { setPref, pref } from '../prefs.js';
import { card, empty, kpi, labelWithHelp, legend, seg } from '../ui.js';
import { fmtDate, h, put } from '../util.js';
import { formCard } from './dashboard.js';

let range = pref('chargeRange', 180);
const C = { ctl: '#2f80ed', atl: '#fc4c02', tsb: '#1f9d6b' };

export function load(root) {
  const series = fitnessSeries(state.all);
  if (series.length < 14) {
    put(root, card('Charge d’entraînement', null, empty('Il faut au moins deux semaines d’activités pour calculer la charge.')));
    return;
  }
  const last = series[series.length - 1];
  const wk = series[series.length - 8] || series[0];
  const acwr = last.ctl > 5 ? last.atl / last.ctl : 0;

  const charts = h('div');
  const draw = () => {
    const cut = range ? Date.now() - range * 864e5 : 0; // 0 = tout l'historique
    const view = series.filter((p) => p.t >= cut);
    const x = (k) => view.map((p) => ({ x: p.t, y: p[k] }));
    const f1 = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(0));
    const common = { xFormat: (t) => fmtDate(new Date(t), range === 0 || range > 365 ? 'med' : 'short'), yFormat: (v, tt) => (tt ? F.num(v, 1) : f1(v)) };
    const a = h('div'), b = h('div'), c = h('div');
    charts.replaceChildren(
      h('h2', { class: 'card-h' }, 'Fitness, fatigue et fraîcheur'),
      a,
      legend([['Fitness (CTL, 42 j)', C.ctl], ['Fatigue (ATL, 7 j)', C.atl]]),
      h('h2', { class: 'card-h', style: 'margin-top:22px' }, 'Fraîcheur (TSB)'),
      b,
      h('h2', { class: 'card-h', style: 'margin-top:22px' }, 'Charge hebdomadaire'),
      c
    );
    lineChart(a, { ...common, height: 240, yMin: 0, series: [{ name: 'Fitness', color: C.ctl, points: x('ctl'), area: true, width: 2.4 }, { name: 'Fatigue', color: C.atl, points: x('atl'), width: 1.8 }] });
    lineChart(b, { ...common, height: 190, zeroLine: true, bands: [{ from: -30, to: -10, color: '#1f9d6b', label: 'Zone productive' }, { from: 5, to: 25, color: '#2f80ed', label: 'Prêt à performer' }, { from: -80, to: -30, color: '#d93a3f', label: 'Fatigue élevée' }], series: [{ name: 'Fraîcheur', color: C.tsb, points: x('tsb'), area: true }] });
    const weeks = weekBuckets(state.all, Math.max(8, Math.round((range || (Date.now() - series[0].t) / 864e5) / 7)));
    barChart(c, {
      height: 170,
      format: (v) => `${Math.round(v)} pts`,
      tickFormat: (v) => Math.round(v),
      data: weeks.map((w) => ({ label: fmtDate(w.start, 'short'), value: w.load, tip: `<b>Semaine du ${fmtDate(w.start, 'short')}</b><br>Charge ${Math.round(w.load)} pts · ${w.count} séance${w.count > 1 ? 's' : ''}` })),
    });
  };

  const lastAct = state.all[0];
  const adv = formAdvice(last.tsb, acwr, lastAct ? Math.floor((Date.now() - lastAct.ts) / 864e5) : 0);
  const risk = acwr > 1.5 ? ['bad', 'Élevé'] : acwr > 1.3 ? ['warn', 'Attention'] : acwr >= 0.8 ? ['good', 'Optimal'] : ['ok', 'Sous-charge'];

  put(root, 
    h('div', { class: 'grid cols-4' },
      kpi({ label: labelWithHelp('Fitness (CTL)', 'ctl'), value: Math.round(last.ctl), sub: h('span', { class: 'delta ' + (last.ctl >= wk.ctl ? 'up' : 'down') }, `${last.ctl >= wk.ctl ? '↑' : '↓'} ${F.num(Math.abs(last.ctl - wk.ctl), 1)} sur 7 j`) }),
      kpi({ label: labelWithHelp('Fatigue (ATL)', 'atl'), value: Math.round(last.atl), sub: h('span', { class: 'delta flat' }, 'moyenne 7 jours') }),
      kpi({ label: labelWithHelp('Fraîcheur (TSB)', 'tsb'), value: `${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, sub: h('span', { class: `pill ${adv.tone}` }, adv.title) }),
      kpi({ label: labelWithHelp('Ratio aigu/chronique', 'acwr'), value: acwr.toFixed(2).replace('.', ','), sub: h('span', { class: `pill ${risk[0]}` }, risk[1]) })
    ),
    h('div', { class: 'grid cols-32' },
      card(null, null,
        h('div', { class: 'card-head', style: 'margin-bottom:10px' }, h('div'), seg([[90, '3 mois'], [180, '6 mois'], [365, '1 an'], [730, '2 ans'], [0, 'Tout']], range, (v) => { range = v; setPref('chargeRange', v); draw(); })),
        charts
      ),
      h('div', { class: 'stack' }, formCard(), explain())
    )
  );
  draw();
}

function explain() {
  const row = (c, t, d) => h('p', { style: 'margin-bottom:8px;font-size:13.5px' }, h('span', { class: 'dot', style: `background:${c}` }), h('b', null, t), ' — ', d);
  return card('Comment lire ces courbes', null,
    row(C.ctl, 'Fitness', 'ta charge moyenne sur 42 jours : elle monte quand tu t’entraînes régulièrement.'),
    row(C.atl, 'Fatigue', 'ta charge moyenne sur 7 jours : elle réagit vite à une grosse semaine.'),
    row(C.tsb, 'Fraîcheur', 'fitness − fatigue. Entre −10 et −30 : bloc productif. Au-dessus de +5 : prêt à performer.'),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, `Charge estimée par séance à partir de la FC moyenne (FCmax ${profile().hrMax}, repos ${profile().hrRest}), ou de la puissance si FTP renseigné, sinon de la durée. Ajuste ces valeurs dans Réglages pour affiner. Modèle de type Banister/TSS : indicatif, pas médical.`)
  );
}
