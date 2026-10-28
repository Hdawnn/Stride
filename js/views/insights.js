import { cumulativeByYear, efficiencySeries, fitnessSeries, intensityBins, monthBuckets, totals, weekBuckets } from '../analytics.js';
import { feelByForm } from '../journal.js';
import { totalSteps } from '../steps.js';
import { barChart, calendarChart, donut, lineChart } from '../charts.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { profile, state, visible } from '../state.js';
import { card, empty, legend, labelWithHelp } from '../ui.js';
import { addDays, dayKey, fmtDate, h, put, startOfWeek } from '../util.js';

const WD = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const YEAR_COLORS = ['#fc4c02', '#2f80ed', '#a7a39b', '#7c9a2d'];

export function insights(root) {
  const acts = visible();
  if (!acts.length) return put(root, card('Analyses', null, empty('Aucune activité.')));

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
  const bins = intensityBins(acts, profile().hrMax);
  const binTot = bins.reduce((t, b) => t + b.sec, 0);
  const binBox = h('div', { class: 'donut-row' });

  // Efficacité
  const eff = efficiencySeries(acts);
  const effBox = h('div');

  // Course à pied : répartition des distances et plus longue sortie par mois
  const runs = acts.filter((a) => a.sport === 'run');
  const distBox = h('div');
  const longBox = h('div');
  const BINS = [['< 5 km', 0, 5], ['5–8', 5, 8], ['8–12', 8, 12], ['12–16', 12, 16], ['16–21', 16, 21], ['21–30', 21, 30], ['30+', 30, Infinity]];
  const distBins = BINS.map(([label, lo, hi]) => ({ label, value: runs.filter((a) => a.dist / 1000 >= lo && a.dist / 1000 < hi).length }));
  const longest = monthBuckets(runs, 12).map((m) => ({ label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(m.start), value: Math.max(0, ...m.items.map((a) => a.dist)), tip: m.items.length ? `<b>${new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(m.start)}</b><br>Plus longue : ${F.dist(Math.max(...m.items.map((a) => a.dist)), 1)}` : '' }));

  put(root, 
    card('Régularité', 'Temps d’activité par jour sur les 12 derniers mois · clique un jour pour ouvrir la sortie', h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Calendrier d’activité (défilable)' }, calBox)),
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
      card('Répartition de l’intensité', `D’après la FC moyenne de chaque sortie (FCmax ${profile().hrMax}) — approximation`, binTot ? binBox : empty('Aucune donnée de fréquence cardiaque.'))
    ),
    eff.length > 2 && card(labelWithHelp('Efficacité aérobie (course)', 'efficiency'), 'Vitesse (m/min) par battement de cœur, moyenne mensuelle. Une hausse indique que tu cours plus vite à la même FC.', effBox),
    runs.length > 4 && h('div', { class: 'grid cols-2' },
      card('Distances de course', 'Nombre de sorties par tranche de distance (km)', distBox),
      card('Plus longue sortie par mois', 'Course à pied, 12 derniers mois', longBox)),
    stepsCard(acts),
    feelCard(),
    gearCard(acts)
  );

  requestAnimationFrame(() => {
    calendarChart(calBox, {
      values, start, weeks: 53, keyOf: dayKey, format: (v) => `${F.hm(v)} d’activité`,
      // un clic sur un jour ouvre la première sortie de la journée
      onSelect: (k) => {
        const a = acts.find((x) => dayKey(x.ts) === k);
        if (a) location.hash = `#/activite/${a.id}`;
      },
    });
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
    if (runs.length > 4) {
      barChart(distBox, { height: 180, format: (v) => `${v} sorties`, tickFormat: (v) => v, data: distBins });
      barChart(longBox, { height: 180, format: (v) => `${F.num(F.distVal(v), 1)} ${F.distUnit()}`, tickFormat: (v) => F.num(F.distVal(v)), data: longest });
    }
    if (eff.length > 2) {
      lineChart(effBox, { height: 200, series: [{ name: 'Efficacité', color: '#2f80ed', points: eff, area: true }], xFormat: (t) => new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(t)), yFormat: (v) => v.toFixed(2).replace('.', ',') });
    }
  });
}

// Pas calculés par semaine (course et marche), 12 dernières semaines.
function stepsCard(acts) {
  const weeks = weekBuckets(acts, 12).map((w) => ({ w, t: totalSteps(w.items) }));
  const all = totalSteps(acts.filter((a) => a.ts >= Date.now() - 84 * 864e5));
  if (!all.steps) return null;
  const box = h('div');
  requestAnimationFrame(() =>
    barChart(box, {
      height: 190, format: (v) => `${F.num(v, 0)} pas`, tickFormat: (v) => (v >= 1000 ? `${F.num(v / 1000, 0)} k` : v),
      data: weeks.map(({ w, t }) => ({ label: fmtDate(w.start, 'short'), value: t.steps, tip: `<b>Semaine du ${fmtDate(w.start, 'short')}</b><br>≈ ${F.num(t.steps, 0)} pas · ${t.count} sortie${t.count > 1 ? 's' : ''}` })),
    }));
  return card(labelWithHelp('Pas par semaine', 'steps'), `Course et marche, 12 dernières semaines : ≈ ${F.num(Math.round(all.steps / 12), 0)} pas par semaine en moyenne (${Math.round((all.measured / all.steps) * 100)} % issus de la cadence mesurée par ta montre)`, box);
}

// Ressenti moyen selon la fraîcheur du jour : montre à quel état de forme tu te sens le mieux.
function feelCard() {
  const res = feelByForm(state.journal, state.all, fitnessSeries(state.all));
  const need = 8;
  if (res.total < need) {
    return card('Ressenti et forme', `${res.total} sortie${res.total > 1 ? 's' : ''} notée${res.total > 1 ? 's' : ''} sur ${need} nécessaires`,
      h('p', { class: 'muted', style: 'font-size:13.5px' }, 'Ouvre une activité et choisis un ressenti de 1 à 5 : à partir de 8 sorties notées, Stride montre dans quel état de fraîcheur tu te sens le mieux.'));
  }
  const box = h('div');
  const best = res.buckets.filter((b) => b.n >= 2).sort((x, y) => y.avg - x.avg)[0];
  requestAnimationFrame(() =>
    barChart(box, {
      height: 190, format: (v) => `${v.toFixed(1).replace('.', ',')} / 5`, tickFormat: (v) => v.toFixed(0),
      data: res.buckets.map((b) => ({ label: b.label, value: b.avg || 0, tip: `<b>${b.label}</b> (${b.hint})<br>${b.n ? `${b.avg.toFixed(1).replace('.', ',')} / 5 sur ${b.n} sortie${b.n > 1 ? 's' : ''}` : 'aucune sortie notée'}` })),
    }));
  return card('Ressenti et forme', `Ressenti moyen (1 à 5) selon ta fraîcheur le jour de la sortie, sur ${res.total} sorties notées`, box,
    best && h('p', { style: 'margin-top:10px;font-size:13.5px' }, `Tu te sens le mieux quand tu es « ${best.label.toLowerCase()} » (${best.hint}) : ${best.avg.toFixed(1).replace('.', ',')} / 5.`));
}

function gearCard(acts) {
  const map = new Map();
  for (const a of acts) if (a.gear) map.set(a.gear, (map.get(a.gear) || 0) + a.dist);
  if (!map.size) return null;
  const rows = [...map.entries()]
    .map(([id, d]) => {
      const g = state.gear[id];
      // Strava cumule aussi les kilomètres saisis à la main : on retient la plus grande des deux valeurs.
      return { id, g, km: Math.max(d / 1000, (g && g.km) || 0), shoe: g ? g.kind === 'shoe' : id[0] === 'g' };
    })
    .sort((x, y) => y.km - x.km);
  const max = rows[0].km || 1;
  return card('Équipement', 'Kilométrage cumulé par paire de chaussures et par vélo (les chaussures s’usent vers 600–800 km)',
    rows.map(({ id, g, km, shoe }) => {
      const warn = shoe && km > 700;
      return h('div', { style: 'margin-bottom:12px' },
        h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;gap:8px' },
          h('b', null, g ? g.name : id, g && g.retired && h('span', { class: 'pill ok', style: 'margin-left:8px' }, 'Retiré')),
          h('span', { class: 'num' }, F.dist(km * 1000, 0), warn && h('span', { class: 'pill warn', style: 'margin-left:8px' }, 'À remplacer ?'))),
        h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: `width:${(km / max) * 100}%;${warn ? 'background:var(--warn)' : ''}` })));
    })
  );
}
