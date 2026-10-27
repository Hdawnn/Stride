import { between, fitnessSeries, formAdvice, goalProgress, recentPRs, streaks, totals, weekBuckets } from '../analytics.js';
import { barChart, sparkline } from '../charts.js';
import { nextSession } from '../coach.js';
import { buildPlan, currentPlanWeek } from '../plan.js';
import { EFFORTS, currentVdot, timeForVdot } from '../running.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { state, visible } from '../state.js';
import { activityItem, card, delta, empty, kpi, legend, progress } from '../ui.js';
import { addDays, dayKey, fmtDate, h, startOfDay, startOfWeek } from '../util.js';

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

function weekStrip(acts) {
  const now = new Date();
  const start = startOfWeek(now);
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const names = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  return h('div', { class: 'weekstrip' }, days.map((d, i) => {
    const items = between(acts, d, addDays(d, 1));
    const dist = items.reduce((t, a) => t + a.dist, 0);
    const future = d > now;
    return h(items.length ? 'a' : 'div', { class: `wday ${dayKey(d) === today ? 'today' : ''} ${future ? 'future' : ''}`, href: items.length ? `#/activite/${items[0].id}` : null, title: items.map((a) => a.name).join(', ') },
      h('span', { class: 'wn' }, names[i]),
      h('span', { class: 'wd' }, d.getDate()),
      h('span', { class: 'wdots' }, items.slice(0, 3).map((a) => h('span', { class: 'dot', style: `background:${SPORTS[a.sport].color}` }))),
      h('span', { class: 'wk' }, dist ? F.num(F.distVal(dist), 1) : items.length ? '•' : ''));
  }));
}

function raceCard() {
  const r = state.settings.race;
  if (!r) return null;
  const date = new Date(`${r.date}T00:00:00`);
  const days = Math.round((date - startOfDay(new Date())) / 864e5);
  if (days < 0) return null;
  const vdot = currentVdot(state.all, state.details);
  const pred = vdot ? timeForVdot(vdot.v, r.distance) : null;
  return card(r.name, fmtDate(date, 'full'),
    h('div', { style: 'display:flex;align-items:baseline;gap:10px;flex-wrap:wrap' },
      h('span', { style: 'font-size:34px;font-weight:850;letter-spacing:-.03em' }, days === 0 ? 'Jour J' : `J−${days}`),
      h('span', { class: 'muted' }, [F.dist(r.distance, r.distance % 1000 ? 1 : 0), r.target ? `objectif ${F.clock(r.target)}` : pred ? `niveau actuel ${F.clock(pred)}` : ''].filter(Boolean).join(' · '))),
    h('p', { style: 'margin-top:8px;font-size:13px' }, h('a', { href: '#/objectifs' }, 'Voir le plan d’entraînement →')));
}

function prCard() {
  const prs = recentPRs(state.all, state.details, 90).slice(0, 5);
  if (!prs.length) return null;
  return card('Records récents', 'Meilleurs efforts battus ces 90 derniers jours',
    prs.map((p) => h('a', { class: 'item', href: `#/activite/${p.act.id}` },
      h('div', null, h('div', { class: 't' }, `🏅 ${(EFFORTS.find((e) => e.name === p.name) || { label: p.name }).label} en ${F.clock(p.t)}`), h('div', { class: 's' }, `${fmtDate(p.act.ts, 'short')} · ${p.act.name}`)),
      h('div', { class: 'r' }, F.speed(p.d / p.t, 'run')))));
}

function coachCard() {
  const vdot = currentVdot(state.all, state.details);
  const race = state.settings.race;
  const plan = race ? buildPlan({ race, acts: state.all, vdot }) : null;
  const s = nextSession(state.all, vdot, new Date(), currentPlanWeek(plan));
  if (!s) return null;
  return card('Séance conseillée aujourd’hui', 'Règles simples d’après ta fraîcheur, tes derniers jours et ta semaine',
    h('div', { class: `callout ${s.kind}` }, h('b', null, s.title), h('span', null, s.detail)),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:10px' }, s.why.join(' · ')));
}

export function dashboard(root) {
  const acts = visible();
  if (!acts.length) {
    root.append(card('Aucune activité', null, empty('Aucune activité dans cette discipline.')));
    return;
  }
  const now = new Date();
  const wStart = startOfWeek(now);
  const pStart = addDays(wStart, -7);
  const cur = totals(between(acts, wStart, addDays(wStart, 7)));
  const prev = totals(between(acts, pStart, new Date(pStart.getTime() + (now - wStart))));
  const weeks = weekBuckets(acts, 12);
  const sp = (f) => sparkline(weeks.map(f));

  const side = Boolean(state.settings.race) || recentPRs(state.all, state.details, 90).length > 0;
  const volume = (() => {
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
  })();

  root.append(
    h('div', { class: 'grid cols-4' },
      kpi({ label: 'Distance (semaine)', value: F.num(F.distVal(cur.dist), 1), unit: F.distUnit(), sub: delta(cur.dist, prev.dist), spark: sp((w) => w.dist) }),
      kpi({ label: 'Temps (semaine)', value: F.hm(cur.moving), sub: delta(cur.moving, prev.moving), spark: sp((w) => w.moving) }),
      kpi({ label: 'Dénivelé (semaine)', value: F.num(F.elevVal(cur.elev)), unit: F.elevUnit(), sub: delta(cur.elev, prev.elev), spark: sp((w) => w.elev) }),
      kpi({ label: 'Séances (semaine)', value: cur.count, sub: delta(cur.count, prev.count), spark: sp((w) => w.count) })
    ),
    h('div', { class: 'grid cols-32', style: 'align-items:start' },
      h('div', { class: 'stack' },
        card('Cette semaine', null, weekStrip(acts)),
        card('Volume hebdomadaire', '12 dernières semaines', volume),
        card('Dernières activités', null, acts.slice(0, side ? 9 : 7).map(activityItem), h('div', { class: 'more' }, h('a', { class: 'btn sm', href: '#/activites' }, 'Toutes les activités')))),
      h('div', { class: 'stack' }, formCard(), coachCard(), raceCard(), prCard(), regularityCard(acts), goalsCard(state.all))
    )
  );
}

function regularityCard(acts) {
  const st = streaks(acts);
  const last30 = acts.filter((a) => a.ts >= Date.now() - 30 * 864e5);
  const cell = (v, k) => h('div', null, h('div', { style: 'font-size:24px;font-weight:800;letter-spacing:-.02em' }, v), h('div', { class: 'muted', style: 'font-size:12.5px' }, k));
  return card('Régularité', null, h('div', { class: 'grid cols-3' }, cell(st.week, st.week > 1 ? 'semaines d’affilée' : 'semaine active'), cell(st.day, st.day > 1 ? 'jours d’affilée' : 'jour d’affilée'), cell(last30.length, 'séances / 30 j')));
}
