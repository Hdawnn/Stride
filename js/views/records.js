import { predictions, records } from '../analytics.js';
import * as F from '../format.js';
import { state, visible } from '../state.js';
import { card, empty } from '../ui.js';
import { fmtDate, h } from '../util.js';

function rec(label, value, a, extra) {
  if (!a) return h('div', { class: 'rec empty' }, h('span', { class: 'k' }, label), h('span', { class: 'v' }, '—'));
  return h('button', { class: 'rec', type: 'button', onclick: () => (location.hash = `#/activite/${a.id}`) },
    h('span', { class: 'k' }, label), h('span', { class: 'v' }, value), h('span', { class: 'w' }, extra || `${a.name} · ${fmtDate(a.ts, 'med')}`));
}

export function recordsView(root) {
  const acts = visible();
  if (!acts.length) return root.append(card('Records', null, empty('Aucune activité.')));
  const sport = state.sport;
  const r = records(acts, sport);
  const runs = acts.filter((a) => a.sport === 'run');
  const rr = runs.length ? records(runs, 'run') : null;
  const fastLabel = sport === 'ride' ? 'Vitesse moyenne max. (≥ 20 km)' : 'Meilleure allure (≥ 5 km)';

  root.append(
    card('Records personnels', 'Calculés sur tes activités complètes (la distance de la sortie, pas un segment)',
      h('div', { class: 'grid cols-3' },
        rec('Plus longue distance', r.longest ? F.dist(r.longest.dist, 2) : '', r.longest),
        rec('Plus longue durée', r.longestTime ? F.hm(r.longestTime.moving) : '', r.longestTime),
        rec('Plus gros dénivelé', r.climb ? F.elev(r.climb.elev) : '', r.climb),
        rec(fastLabel, r.fastest ? F.speed(r.fastest.speed, r.fastest.sport) : '', r.fastest),
        rec('Semaine la plus chargée', r.bestWeek ? F.dist(r.bestWeek.dist, 1) : '', r.bestWeek && r.bestWeek.dist ? r.bestWeek.items[0] : null, r.bestWeek ? `Semaine du ${fmtDate(r.bestWeek.start, 'med')} · ${r.bestWeek.count} séances` : ''),
        rec('Mois le plus chargé', r.bestMonth ? F.dist(r.bestMonth.dist, 0) : '', r.bestMonth && r.bestMonth.dist ? r.bestMonth.items[0] : null, r.bestMonth ? new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(r.bestMonth.start) : '')
      )
    ),
    rr && card('Course à pied — distances clés', 'Meilleure sortie dont la distance est proche de la distance cible ; temps ramené à la distance exacte',
      h('div', { class: 'grid cols-4' }, rr.windows.map((w) => rec(w.label, w.time ? F.clock(w.time) : '', w.activity, w.activity ? `${F.speed(w.activity.speed, 'run')} · ${fmtDate(w.activity.ts, 'med')}` : ''))),
      h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Pour les vrais meilleurs temps sur segment (ex. 5 km au sein d’une sortie plus longue), ouvre une activité : Strava y fournit les « meilleurs efforts ».')
    ),
    runs.length > 0 && predictionsCard(runs)
  );
}

function predictionsCard(all) {
  const p = predictions(all);
  return card('Prédictions de course', 'Formule de Riegel appliquée à ta meilleure sortie récente (120 jours) de distance comparable',
    h('div', { class: 'grid cols-4' }, p.map((x) =>
      x.time
        ? h('button', { class: 'rec', type: 'button', onclick: () => (location.hash = `#/activite/${x.from.id}`) }, h('span', { class: 'k' }, x.label), h('span', { class: 'v' }, F.clock(x.time)), h('span', { class: 'w' }, `${F.speed(x.d / x.time, 'run')} · d’après ${fmtDate(x.from.ts, 'short')}`))
        : h('div', { class: 'rec empty' }, h('span', { class: 'k' }, x.label), h('span', { class: 'v' }, '—'), h('span', { class: 'w' }, 'Pas de sortie comparable'))
    )),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, 'Estimation prudente : une sortie d’entraînement est rarement un effort maximal. Confiance moyenne, plus fiable pour 5–10 km que pour le marathon.')
  );
}
