import { cumulativeByYear, efficiencySeries, intensityBins, monthBuckets, totals } from '../analytics.js';
import { barChart, calendarChart, donut, lineChart } from '../charts.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { state, visible } from '../state.js';
import { card, empty, legend } from '../ui.js';
import { addDays, dayKey, fmtDate, h, startOfWeek } from '../util.js';

const WD = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const YEAR_COLORS = ['#fc4c02', '#2f80ed', '#a7a39b', '#7c9a2d'];

export function insights(root) {
  const acts = visible();
  if (!acts.length) return root.append(card('Analyses', null, empty('Aucune activité.')));

  // Calendrier : 53 semaines
  const calBox = h('div');
  const start = addDays(startOfWeek(new Date()), -52 * 7);
  const values = new Map();
  for (const a of acts) values.set(dayKey(a.ts), (values.get(dayKey(a.ts)) || 0) + a.moving);

  // Jour de semaine / heure
  const wd = WD.map((l, i) => ({ label: l, items: acts.filter((a) => (new Date(a.ts).getDay() + 6) % 7 === i) }));
  const wdBox = h('div');
  const hrs = Array.from({ length: 24 }, (_, i) => ({ label: `${i} h`, value: acts.filter((a) => new Date(a.ts).getHours() === i).length }));
  const hourBox = h('div');

  // Mensuel
  const months = monthBuckets(acts, 12);
  const monthBox = h('div');

  // Cumul annuel
  const nowY = new Date().getFullYear();
  const years = [nowY, nowY - 1, nowY - 2].filter((y) => acts.some((a) => new Date(a.ts).getFullYear() === y));
  const cum = cumulativeByYear(acts, years);
  const cumBox = h('div');

  // Répartition
  const bySport = Object.keys(SPORTS).map((s) => ({ label: SPORTS[s].label, color: SPORTS[s].color, value: acts.filter((a) => a.sport === s).reduce((t, a) => t + a.moving, 0) })).filter((x) => x.value > 0);
  const sportBox = h('div', { class: 'donut-row' });
  const bins = intensityBins(acts, state.settings.hrMax);
  const binTot = bins.reduce((t, b) => t + b.sec, 0);
  const binBox = h('div', { class: 'donut-row' });

  // Efficacité
  const eff = efficiencySeries(acts);
  const effBox = h('div');

  root.append(
    card('Régularité', 'Temps d’activité par jour sur les 12 derniers mois', h('div', { class: 'scroll-x' }, calBox)),
    h('div', { class: 'grid cols-2' },
      card('Volume mensuel', '12 derniers mois', monthBox),
      card(`Cumul annuel (${F.distUnit()})`, 'Compare ton année en cours aux précédentes', cumBox, legend(cum.map((c, i) => [String(c.year), YEAR_COLORS[i]])))
    ),
    h('div', { class: 'grid cols-2' },
      card('Jours de la semaine', 'Nombre de séances par jour', wdBox),
      card('Heure de la journée', 'Nombre de séances par heure de départ', hourBox)
    ),
    h('div', { class: 'grid cols-2' },
      card('Répartition par discipline', 'En temps d’activité', sportBox),
      card('Répartition de l’intensité', `D’après la FC moyenne de chaque sortie (FCmax ${state.settings.hrMax}) — approximation`, binTot ? binBox : empty('Aucune donnée de fréquence cardiaque.'))
    ),
    eff.length > 2 && card('Efficacité aérobie (course)', 'Vitesse (m/min) par battement de cœur, moyenne mensuelle. Une hausse indique que tu cours plus vite à la même FC.', effBox),
    gearCard(acts)
  );

  requestAnimationFrame(() => {
    calendarChart(calBox, { values, start, weeks: 53, keyOf: dayKey, format: (v) => `${F.hm(v)} d’activité` });
    barChart(monthBox, {
      height: 200, format: (v) => `${F.num(F.distVal(v), 0)} ${F.distUnit()}`, tickFormat: (v) => F.num(F.distVal(v)),
      data: months.map((m) => ({ label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(m.start), value: m.dist, tip: `<b>${new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(m.start)}</b><br>${F.dist(m.dist, 0)} · ${F.hm(m.moving)} · ${m.count} séances` })),
    });
    lineChart(cumBox, {
      height: 200, yMin: 0,
      series: cum.map((c, i) => ({ name: String(c.year), color: YEAR_COLORS[i], points: c.points.map((p) => ({ x: p.x, y: F.distVal(p.y) })), width: i ? 1.6 : 2.4 })),
      xFormat: (d) => fmtDate(new Date(nowY, 0, Math.round(d)), 'short'),
      yFormat: (v) => F.num(v),
    });
    barChart(wdBox, { height: 180, format: (v) => `${v} séances`, tickFormat: (v) => v, data: wd.map((d) => ({ label: d.label, value: d.items.length, tip: `<b>${d.label}</b><br>${d.items.length} séances · ${F.dist(totals(d.items).dist, 0)}` })) });
    barChart(hourBox, { height: 180, format: (v) => `${v} séances`, tickFormat: (v) => v, labelEvery: 3, data: hrs });
    donut(sportBox, { slices: bySport, format: F.hm, center: F.hm(bySport.reduce((t, x) => t + x.value, 0)) });
    sportBox.append(h('ul', null, bySport.map((x) => h('li', null, h('span', { class: 'dot', style: `background:${x.color}` }), x.label, h('b', null, F.hm(x.value))))));
    if (binTot) {
      donut(binBox, { slices: bins.map((b) => ({ label: b.label, color: b.color, value: b.sec })), format: F.hm, center: [`${Math.round(((bins[0].sec + bins[1].sec) / binTot) * 100)} %`, 'sous 80 % FCmax'] });
      binBox.append(h('ul', null, bins.map((b) => h('li', null, h('span', { class: 'dot', style: `background:${b.color}` }), `${b.label} `, h('span', { class: 'muted' }, b.hint), h('b', null, `${Math.round((b.sec / binTot) * 100)} %`)))));
    }
    if (eff.length > 2) {
      lineChart(effBox, { height: 200, series: [{ name: 'Efficacité', color: '#2f80ed', points: eff, area: true }], xFormat: (t) => new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(t)), yFormat: (v) => v.toFixed(2).replace('.', ',') });
    }
  });
}

function gearCard(acts) {
  const map = new Map();
  for (const a of acts) if (a.gear) map.set(a.gear, (map.get(a.gear) || 0) + a.dist);
  if (!map.size) return null;
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const max = rows[0][1];
  return card('Équipement', 'Kilométrage cumulé par chaussures / vélo (les chaussures s’usent vers 600–800 km)',
    rows.map(([id, d]) => {
      const g = state.gear[id];
      const warn = g && !/Gravel|Canyon|vélo|bike/i.test(g.name) && d > 700000;
      return h('div', { style: 'margin-bottom:12px' },
        h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px' }, h('b', null, g ? g.name : id), h('span', { class: 'num' }, F.dist(d, 0), warn && h('span', { class: 'pill warn', style: 'margin-left:8px' }, 'À remplacer ?'))),
        h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${(d / max) * 100}%` })));
    })
  );
}
