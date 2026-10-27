import { between, fitnessSeries, formAdvice, goalProgress, streaks, totals, weekBuckets } from '../analytics.js';
import { barChart, sparkline } from '../charts.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { state, visible } from '../state.js';
import { activityItem, card, delta, empty, kpi, legend, progress } from '../ui.js';
import { addDays, fmtDate, h, startOfWeek } from '../util.js';

export function formCard() {
  const series = fitnessSeries(state.all);
  const last = series[series.length - 1];
  if (!last) return card('Forme du jour', null, empty('Pas encore de données.'));
  const wk = series[series.length - 8] || series[0];
  const acwr = last.ctl > 5 ? last.atl / last.ctl : 0;
  const lastAct = state.all[0];
  const daysOff = lastAct ? Math.floor((Date.now() - lastAct.ts) / 864e5) : 0;
  const adv = formAdvice(last.tsb, acwr, daysOff);
  const stat = (k, v, hint) => h('div', null, h('div', { class: 'muted', style: 'font-size:12.5px;font-weight:600' }, k), h('div', { style: 'font-size:24px;font-weight:800;letter-spacing:-.02em' }, v), h('div', { class: 'muted', style: 'font-size:12px' }, hint));
  return card(
    'Forme du jour',
    'Toutes disciplines confondues',
    h('div', { class: 'grid cols-3', style: 'margin-bottom:14px' },
      stat('Fitness', Math.round(last.ctl), `${last.ctl - wk.ctl >= 0 ? '+' : '−'}${Math.abs(last.ctl - wk.ctl).toFixed(1)} sur 7 j`),
      stat('Fatigue', Math.round(last.atl), 'charge 7 j'),
      stat('Fraîcheur', `${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, 'fitness − fatigue')
    ),
    h('div', { class: `callout ${adv.tone}` }, h('b', null, adv.title), h('span', null, adv.text), adv.flags.length > 0 && h('ul', null, adv.flags.map((f) => h('li', null, f)))),
    h('p', { class: 'muted', style: 'font-size:12px;margin-top:10px' }, h('a', { href: '#/charge' }, 'Détails de la charge d’entraînement →'))
  );
}

function goalsCard(acts) {
  const now = new Date();
  const rows = [];
  for (const sp of ['run', 'ride', 'swim']) {
    const g = state.settings.goals[sp];
    if (!g || !g.year) continue;
    const done = acts.filter((a) => a.sport === sp && new Date(a.ts).getFullYear() === now.getFullYear()).reduce((s, a) => s + a.dist, 0);
    const p = goalProgress(done, g.year * 1000, new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1), now);
    rows.push(
      h('div', { style: 'margin-bottom:14px' },
        h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px' }, h('b', null, `${SPORTS[sp].label} ${now.getFullYear()}`), h('span', { class: 'num' }, `${F.num(F.distVal(done))} / ${F.num(F.distVal(g.year * 1000))} ${F.distUnit()}`)),
        progress(p.pct, p.expected / p.goal),
        h('div', { class: 'muted', style: 'font-size:12.5px;margin-top:5px' }, `Rythme actuel : ${F.num(F.distVal(p.projected))} ${F.distUnit()} en fin d’année`)
      )
    );
  }
  return card('Objectifs annuels', null, rows.length ? rows : empty('Définis tes objectifs dans l’onglet Objectifs.'), h('a', { href: '#/objectifs', class: 'muted', style: 'font-size:12.5px' }, 'Gérer les objectifs →'));
}

export function dashboard(root) {
  const acts = visible();
  if (!acts.length) {
    root.append(card('Aucune activité', null, empty(state.sport === 'all' ? 'Aucune activité trouvée sur ce compte.' : 'Aucune activité dans cette discipline.')));
    return;
  }
  const now = new Date();
  const wStart = startOfWeek(now);
  const pStart = addDays(wStart, -7);
  const cur = totals(between(acts, wStart, addDays(wStart, 7)));
  const prev = totals(between(acts, pStart, new Date(pStart.getTime() + (now - wStart))));
  const weeks = weekBuckets(acts, 12);
  const sp = (f) => sparkline(weeks.map(f));

  root.append(
    h('div', { class: 'grid cols-4' },
      kpi({ label: 'Distance (semaine)', value: F.num(F.distVal(cur.dist), 1), unit: F.distUnit(), sub: delta(cur.dist, prev.dist), spark: sp((w) => w.dist) }),
      kpi({ label: 'Temps (semaine)', value: F.hm(cur.moving), sub: delta(cur.moving, prev.moving), spark: sp((w) => w.moving) }),
      kpi({ label: 'Dénivelé (semaine)', value: F.num(F.elevVal(cur.elev)), unit: F.elevUnit(), sub: delta(cur.elev, prev.elev), spark: sp((w) => w.elev) }),
      kpi({ label: 'Séances (semaine)', value: cur.count, sub: delta(cur.count, prev.count), spark: sp((w) => w.count) })
    ),
    h('div', { class: 'grid cols-32' },
      card('Volume hebdomadaire', '12 dernières semaines', (() => {
        const box = h('div');
        const used = [...new Set(weeks.flatMap((w) => Object.keys(w.bySport)))];
        requestAnimationFrame(() =>
          barChart(box, {
            height: 230,
            format: (v) => `${F.num(F.distVal(v), 1)} ${F.distUnit()}`,
            tickFormat: (v) => F.num(F.distVal(v)),
            data: weeks.map((w) => ({
              label: fmtDate(w.start, 'short'),
              value: w.dist,
              parts: used.map((s) => ({ value: w.bySport[s] || 0, color: SPORTS[s].color })),
              tip: `<b>Semaine du ${fmtDate(w.start, 'short')}</b><br>${F.dist(w.dist)} · ${F.hm(w.moving)} · ${w.count} séance${w.count > 1 ? 's' : ''}` +
                Object.entries(w.bySport).map(([s, v]) => `<br><span class="dot" style="background:${SPORTS[s].color}"></span>${SPORTS[s].label} ${F.dist(v)}`).join(''),
            })),
          })
        );
        return h('div', null, box, legend(used.map((s) => [SPORTS[s].label, SPORTS[s].color])));
      })()),
      formCard()
    ),
    h('div', { class: 'grid cols-32' },
      card('Dernières activités', null, acts.slice(0, 6).map(activityItem), h('div', { class: 'more' }, h('a', { class: 'btn sm', href: '#/activites' }, 'Toutes les activités'))),
      h('div', { class: 'stack' }, regularityCard(acts), goalsCard(state.all))
    )
  );
}

function regularityCard(acts) {
  const st = streaks(acts);
  const last30 = acts.filter((a) => a.ts >= Date.now() - 30 * 864e5);
  const cell = (v, k) => h('div', null, h('div', { style: 'font-size:24px;font-weight:800;letter-spacing:-.02em' }, v), h('div', { class: 'muted', style: 'font-size:12.5px' }, k));
  return card('Régularité', null, h('div', { class: 'grid cols-3' }, cell(st.week, st.week > 1 ? 'semaines d’affilée' : 'semaine active'), cell(st.day, st.day > 1 ? 'jours d’affilée' : 'jour d’affilée'), cell(last30.length, 'séances / 30 j')));
}
