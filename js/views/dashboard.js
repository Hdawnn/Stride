import { between, fitnessSeries, formAdvice, goalProgress, recentPRs, streaks, totals, weekBuckets } from '../analytics.js';
import { barChart, ring } from '../charts.js';
import { nextSession } from '../coach.js';
import * as F from '../format.js';
import { buildPlan, currentPlanWeek } from '../plan.js';
import { EFFORTS, currentVdot, timeForVdot } from '../running.js';
import { SPORTS } from '../sports.js';
import { state, visible } from '../state.js';
import { pref, setPref } from '../prefs.js';
import { gearSummary } from '../gear.js';
import { totalSteps } from '../steps.js';
import { activityItem, card, empty, labelWithHelp, legend, progress, topo } from '../ui.js';
import { addDays, dayKey, fmtDate, h, icon, put, startOfDay, startOfWeek } from '../util.js';

export function formCard() {
  const series = fitnessSeries(state.all);
  const last = series[series.length - 1];
  if (!last) return card('Forme du jour', null, empty('Pas encore de données.'));
  const wk = series[series.length - 8] || series[0];
  const acwr = last.ctl > 5 ? last.atl / last.ctl : 0;
  const lastAct = state.all[0];
  const daysOff = lastAct ? Math.floor((Date.now() - lastAct.ts) / 864e5) : 0;
  const adv = formAdvice(last.tsb, acwr, daysOff);
  const stat = (k, v, hint) => h('div', null,
    h('div', { class: 'muted', style: 'font-size:12.5px;font-weight:600' }, k),
    h('div', { style: 'font-size:28px;font-weight:700;letter-spacing:-.045em;line-height:1.15;font-variant-numeric:tabular-nums' }, v),
    h('div', { class: 'muted', style: 'font-size:12px' }, hint));
  return card(
    'Forme du jour',
    'Toutes disciplines confondues',
    h('div', { class: 'trio', style: 'margin-bottom:16px' },
      stat(labelWithHelp('Fitness', 'ctl'), Math.round(last.ctl), `${last.ctl - wk.ctl >= 0 ? '+' : '−'}${F.num(Math.abs(last.ctl - wk.ctl), 1)} sur 7 j`),
      stat(labelWithHelp('Fatigue', 'atl'), Math.round(last.atl), 'charge 7 j'),
      stat(labelWithHelp('Fraîcheur', 'tsb'), `${last.tsb > 0 ? '+' : ''}${Math.round(last.tsb)}`, 'fitness − fatigue')
    ),
    h('div', { class: `callout ${adv.tone}` }, h('b', null, adv.title), h('span', null, adv.text), adv.flags.length > 0 && h('ul', null, adv.flags.map((f) => h('li', null, f)))),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, h('a', { href: '#/charge' }, 'Détails de la charge d’entraînement →'))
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
      h('div', { style: 'margin-bottom:16px' },
        h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:8px;gap:8px' }, h('b', null, `${SPORTS[sp].label} ${now.getFullYear()}`), h('span', { class: 'num muted' }, `${F.num(F.distVal(done))} / ${F.num(F.distVal(g.year * 1000))} ${F.distUnit()}`)),
        progress(p.pct, p.expected / p.goal),
        h('div', { class: 'muted', style: 'font-size:12.5px;margin-top:6px' }, `Rythme actuel : ${F.num(F.distVal(p.projected))} ${F.distUnit()} en fin d’année`)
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
    h('div', { style: 'display:flex;align-items:baseline;gap:12px;flex-wrap:wrap' },
      h('span', { style: 'font-size:42px;line-height:1;font-weight:700;letter-spacing:-.05em;font-variant-numeric:tabular-nums' }, days === 0 ? 'Jour J' : `J−${days}`),
      h('span', { class: 'muted' }, [F.dist(r.distance, r.distance % 1000 ? 1 : 0), r.target ? `objectif ${F.clock(r.target)}` : pred ? `niveau actuel ${F.clock(pred)}` : ''].filter(Boolean).join(' · '))),
    h('p', { style: 'margin-top:12px;font-size:13px' }, h('a', { href: '#/objectifs' }, 'Voir le plan d’entraînement →')));
}

function prCard() {
  const prs = recentPRs(state.all, state.details, 90).slice(0, 5);
  if (!prs.length) return null;
  return card('Records récents', 'Meilleurs efforts battus ces 90 derniers jours',
    prs.map((p) => h('a', { class: 'item', href: `#/activite/${p.act.id}` },
      h('span', { class: 'thumb', style: 'color:var(--warn-text)', html: icon('medal', 20) }),
      h('div', null, h('div', { class: 't' }, `${(EFFORTS.find((e) => e.name === p.name) || { label: p.name }).label} en ${F.clock(p.t)}`), h('div', { class: 's' }, `${fmtDate(p.act.ts, 'short')} · ${p.act.name}`)),
      h('div', { class: 'r' }, F.speed(p.d / p.t, 'run')))));
}

function coachCard(s) {
  if (!s) return null;
  return card('Séance conseillée aujourd’hui', 'Règles simples d’après ta fraîcheur, tes derniers jours et ta semaine',
    h('div', { class: `callout ${s.kind}` }, h('b', null, s.title), h('span', null, s.detail)),
    h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:12px' }, s.why.join(' · ')));
}

// Guide de démarrage : disparaît quand toutes les étapes sont faites ou sur demande.
function onboardingCard() {
  if (pref('onboardDone', false)) return null;
  const g = state.settings.goals || {};
  const steps = [
    { label: 'Fixe ta prochaine course', hint: 'Plan semaine par semaine', href: '#/objectifs', done: Boolean(state.settings.race) },
    { label: 'Définis tes objectifs de kilomètres', hint: 'Annuels et mensuels', href: '#/objectifs', done: ['run', 'ride', 'swim'].some((k) => g[k] && g[k].year > 0) },
    { label: 'Vérifie ta FC max', hint: state.hrMaxAuto ? `Estimée à ${state.hrMaxAuto} bpm` : 'Pour des zones précises', href: '#/reglages', done: state.settings.hrMax > 0 },
    { label: 'Découvre ton niveau', hint: 'Questionnaire, indice sur 100, projections', href: '#/niveau', done: Boolean(state.settings.profileQ) },
    { label: 'Ouvre l’une de tes sorties', hint: 'Carte, zones, parcours similaires', href: `#/activite/${state.all[0].id}`, done: pref('seenActivity', false) },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) {
    setPref('onboardDone', true);
    return null;
  }
  const c = card('Pour bien démarrer', `${done} étape${done > 1 ? 's' : ''} sur ${steps.length}`,
    progress(done / steps.length),
    h('div', { class: 'onboard-steps', style: 'margin-top:14px' }, steps.map((s) =>
      h('a', { class: `ob-step${s.done ? ' done' : ''}`, href: s.href },
        h('span', { class: 'tick-c', html: s.done ? icon('check', 14) : '' }),
        h('span', null, s.label, h('small', null, s.hint))))),
    h('div', { class: 'more', style: 'padding-top:12px' }, h('button', { class: 'btn sm', type: 'button', onclick: () => { setPref('onboardDone', true); c.remove(); } }, 'Masquer ce guide')));
  return c;
}

// Alerte discrète quand une paire de chaussures ou un vélo approche de sa limite d'usure.
function gearCard() {
  const worn = gearSummary(state.all, state.gear, state.settings).filter((g) => g.status === 'soon' || g.status === 'over');
  if (!worn.length) return null;
  return card('Matériel à surveiller', null,
    worn.slice(0, 3).map((g) => h('div', { class: `callout ${g.status === 'over' ? 'bad' : 'warn'}`, style: 'margin-bottom:10px' }, h('b', null, g.name), h('span', { style: 'font-size:13.5px' }, `${F.num(F.distVal(g.km * 1000), 0)} ${F.distUnit()} sur ${F.num(F.distVal(g.limit * 1000), 0)} (${Math.round(g.pct * 100)} %)`))),
    h('a', { href: '#/materiel', class: 'muted', style: 'font-size:12.5px' }, 'Voir le matériel →'));
}

function regularityCard(acts) {
  const st = streaks(acts);
  const last30 = acts.filter((a) => a.ts >= Date.now() - 30 * 864e5);
  const cell = (v, k) => h('div', null, h('div', { style: 'font-size:30px;font-weight:700;letter-spacing:-.045em;line-height:1.15;font-variant-numeric:tabular-nums' }, v), h('div', { class: 'muted', style: 'font-size:12.5px' }, k));
  return card('Régularité', null, h('div', { class: 'trio' }, cell(st.week, st.week > 1 ? 'semaines d’affilée' : 'semaine active'), cell(st.day, st.day > 1 ? 'jours d’affilée' : 'jour d’affilée'), cell(last30.length, 'séances / 30 j')));
}

// Héros : salutation, état du jour et anneaux de la semaine (objectif = moyenne des 4 semaines précédentes).
function hero(acts, coach) {
  const now = new Date();
  const wk = weekBuckets(acts, 5, now);
  const cur = wk[4];
  const prev = wk.slice(0, 4);
  const avg = (k) => prev.reduce((s, w) => s + w[k], 0) / 4;
  const name = state.athlete && state.athlete.firstname;
  const hour = now.getHours();
  const week = (() => {
    const t = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  })();
  const series = fitnessSeries(state.all);
  const last = series[series.length - 1];
  const lastAct = state.all[0];
  const adv = last ? formAdvice(last.tsb, last.ctl > 5 ? last.atl / last.ctl : 0, lastAct ? Math.floor((Date.now() - lastAct.ts) / 864e5) : 0) : null;

  const weekSteps = totalSteps(cur.items);
  const sub = cur.count
    ? `${cur.count} sortie${cur.count > 1 ? 's' : ''} cette semaine : ${F.dist(cur.dist, 1)}, ${F.hm(cur.moving)}${cur.elev ? `, ${F.elev(cur.elev)} de dénivelé` : ''}${weekSteps.steps ? `, ≈ ${F.num(weekSteps.steps, 0)} pas` : ''}.`
    : 'Aucune sortie cette semaine pour l’instant.';

  const timeParts = cur.moving >= 3600 ? [`${Math.floor(cur.moving / 3600)}:${String(Math.round((cur.moving % 3600) / 60)).padStart(2, '0')}`, 'h'] : [String(Math.round(cur.moving / 60)), 'min'];
  const item = (label, color, value, centerBig, centerSmall, target, targetText) =>
    h('div', { class: 'ring-item' },
      ring({ value: target > 0 ? value / target : cur.count ? 1 : 0, color, center: [centerBig, centerSmall] }),
      h('div', { class: 'ring-label' }, label),
      h('div', { class: 'ring-meta' }, target > 0 ? [h('span', null, `${Math.round((value / target) * 100)} % de ta moyenne`), h('span', null, `(${targetText} par semaine)`)] : h('span', null, 'pas encore de moyenne')));

  return h('section', { class: 'card hero-card' },
    topo(3, 12),
    h('div', null,
      h('div', { class: 'eyebrow' }, `Semaine ${week}`),
      h('h2', { class: 'hello' }, hour >= 18 || hour < 4 ? 'Bonsoir' : 'Bonjour', name ? [' ', h('span', { class: 'serif' }, name)] : '', '.'),
      adv && coach && h('a', { class: 'hero-note', href: '#/charge', html: `${icon('pulse', 16)}<span>Forme <b>${adv.title.toLowerCase()}</b> · ${coach.title.toLowerCase()} conseillée</span>` }),
      h('p', { class: 'hero-sub' }, sub)),
    h('div', { class: 'rings' },
      item('Distance', 'var(--accent)', cur.dist, F.num(F.distVal(cur.dist), 1), F.distUnit(), avg('dist'), `${F.num(F.distVal(avg('dist')), 0)} ${F.distUnit()}`),
      item('Temps', '#3b82f6', cur.moving, timeParts[0], timeParts[1], avg('moving'), F.hm(avg('moving'))),
      item('Séances', '#10b0a0', cur.count, String(cur.count), cur.count > 1 ? 'séances' : 'séance', avg('count'), `${F.num(avg('count'), 1)}`)));
}

export function dashboard(root) {
  const acts = visible();
  if (!acts.length) {
    put(root, card('Aucune activité', null, empty('Aucune activité dans cette discipline.')));
    return;
  }
  const weeks = weekBuckets(acts, 12);
  const vdot = currentVdot(state.all, state.details);
  const race = state.settings.race;
  const plan = race ? buildPlan({ race, acts: state.all, vdot }) : null;
  const coach = nextSession(state.all, vdot, new Date(), currentPlanWeek(plan));
  const side = Boolean(race) || recentPRs(state.all, state.details, 90).length > 0;

  const volume = (() => {
    const box = h('div');
    const used = [...new Set(weeks.flatMap((w) => Object.keys(w.bySport)))];
    requestAnimationFrame(() =>
      barChart(box, {
        height: 236,
        format: (v) => `${F.num(F.distVal(v), 1)} ${F.distUnit()}`,
        tickFormat: (v) => F.num(F.distVal(v)),
        data: weeks.map((w) => ({
          label: fmtDate(w.start, 'short'),
          value: w.dist,
          parts: used.map((s) => ({ value: w.bySport[s] || 0, color: SPORTS[s].color })),
          tip: `<div class="tt-h">Semaine du ${fmtDate(w.start, 'short')}</div>` +
            Object.entries(w.bySport).map(([s, v]) => `<div class="tt-r"><span class="dot" style="background:${SPORTS[s].color}"></span>${SPORTS[s].label}<b>${F.dist(v)}</b></div>`).join('') +
            `<div class="tt-r" style="margin-top:4px;opacity:.7">${F.hm(w.moving)} · ${w.count} séance${w.count > 1 ? 's' : ''}</div>`,
        })),
      })
    );
    return h('div', null, box, legend(used.map((s) => [SPORTS[s].label, SPORTS[s].color])));
  })();

  put(root, 
    hero(acts, coach),
    ...[onboardingCard()].filter(Boolean),
    h('div', { class: 'grid cols-32', style: 'align-items:start' },
      h('div', { class: 'stack' },
        card('Cette semaine', null, weekStrip(acts)),
        card('Volume hebdomadaire', '12 dernières semaines', volume),
        card('Dernières activités', null, acts.slice(0, side ? 9 : 7).map(activityItem), h('div', { class: 'more' }, h('a', { class: 'btn sm', href: '#/activites' }, 'Toutes les activités')))),
      h('div', { class: 'stack' }, formCard(), coachCard(coach), raceCard(), prCard(), gearCard(), regularityCard(acts), goalsCard(state.all))
    )
  );
}
