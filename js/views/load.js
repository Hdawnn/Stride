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
    put(root, card('Training load', null, empty('At least two weeks of activities are needed to compute load.')));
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
      h('h2', { class: 'card-h' }, 'Fitness, fatigue and form'),
      a,
      legend([['Fitness (CTL, 42 d)', C.ctl], ['Fatigue (ATL, 7 d)', C.atl]]),
      h('h2', { class: 'card-h', style: 'margin-top:22px' }, 'Form (TSB)'),
      b,
      h('h2', { class: 'card-h', style: 'margin-top:22px' }, 'Weekly load'),
      c
    );
    lineChart(a, { ...common, height: 240, yMin: 0, series: [{ name: 'Fitness', color: C.ctl, points: x('ctl'), area: true, width: 2.4 }, { name: 'Fatigue', color: C.atl, points: x('atl'), width: 1.8 }] });
    lineChart(b, { ...common, height: 190, zeroLine: true, bands: [{ from: -30, to: -10, color: '#1f9d6b', label: 'Productive zone' }, { from: 5, to: 25, color: '#2f80ed', label: 'Ready to perform' }, { from: -80, to: -30, color: '#d93a3f', label: 'High fatigue' }], series: [{ name: 'Form', color: C.tsb, points: x('tsb'), area: true }] });
    const weeks = weekBuckets(state.all, Math.max(8, Math.round((range || (Date.now() - series[0].t) / 864e5) / 7)));
    barChart(c, {
      height: 170,
      format: (v) => `${Math.round(v)} pts`,
      tickFormat: (v) => Math.round(v),
      data: weeks.map((w) => ({ label: fmtDate(w.start, 'short'), value: w.load, tip: `<b>Week of ${fmtDate(w.start, 'short')}</b><br>Load ${Math.round(w.load)} pts · ${w.count} session${w.count > 1 ? 's' : ''}` })),
    });
  };

  const lastAct = state.all[0];
  const adv = formAdvice(last.tsb, acwr, lastAct ? Math.floor((Date.now() - lastAct.ts) / 864e5) : 0);
  const risk = acwr > 1.5 ? ['bad', 'High'] : acwr > 1.3 ? ['warn', 'Caution'] : acwr >= 0.8 ? ['good', 'Optimal'] : ['ok', 'Underload'];

  put(root, 
    h('div', { class: 'grid cols-4' },
      kpi({ label: labelWithHelp('Fitness (CTL)', 'ctl'), value: Math.round(last.ctl), sub: h('span', { class: 'delta ' + (last.ctl >= wk.ctl ? 'up' : 'down') }, `${last.ctl >= wk.ctl ? '↑' : '↓'} ${F.num(Math.abs(last.ctl - wk.ctl), 1)} over 7 d`) }),
      kpi({ label: labelWithHelp('Fatigue (ATL)', 'atl'), value: Math.round(last.atl), sub: h('span', { class: 'delta flat' }, '7-day average') }),
      kpi({ label: labelWithHelp('Form (TSB)', 'tsb'), value: `${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, sub: h('span', { class: `pill ${adv.tone}` }, adv.title) }),
      kpi({ label: labelWithHelp('Acute/chronic ratio', 'acwr'), value: acwr.toFixed(2), sub: h('span', { class: `pill ${risk[0]}` }, risk[1]) })
    ),
    h('div', { class: 'grid cols-32' },
      card(null, null,
        h('div', { class: 'card-head', style: 'margin-bottom:10px' }, h('div'), seg([[90, '3 months'], [180, '6 months'], [365, '1 year'], [730, '2 years'], [0, 'All']], range, (v) => { range = v; setPref('chargeRange', v); draw(); })),
        charts
      ),
      h('div', { class: 'stack' }, formCard(), explain())
    )
  );
  draw();
}

function explain() {
  const row = (c, t, d) => h('p', { style: 'margin-bottom:8px;font-size:13.5px' }, h('span', { class: 'dot', style: `background:${c}` }), h('b', null, t), ' — ', d);
  return card('How to read these curves', null,
    row(C.ctl, 'Fitness', 'your average load over 42 days: it rises when you train regularly.'),
    row(C.atl, 'Fatigue', 'your average load over 7 days: it reacts fast to a big week.'),
    row(C.tsb, 'Form', 'fitness − fatigue. Between −10 and −30: productive block. Above +5: ready to perform.'),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, `Load estimated per session from average HR (max HR ${profile().hrMax}, resting ${profile().hrRest}), or from power if FTP is set, otherwise from duration. Adjust these values in Settings to refine. Banister/TSS-like model: indicative, not medical.`)
  );
}
