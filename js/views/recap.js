import { between, totals } from '../analytics.js';
import { barChart } from '../charts.js';
import { totalSteps } from '../steps.js';
import * as F from '../format.js';
import { SPORTS } from '../sports.js';
import { pref, setPref } from '../prefs.js';
import { visible } from '../state.js';
import { activityItem, card, delta, empty, kpi, seg } from '../ui.js';
import { addDays, dayKey, fmtDate, h, icon, put, startOfDay, startOfWeek, toast } from '../util.js';

let kind = pref('recapKind', 'month');
let offset = 0;

function bounds(minTs) {
  const now = new Date();
  if (kind === 'all') {
    const s = startOfDay(new Date(minTs));
    return { s, e: addDays(startOfDay(now), 1), ps: s, pe: s, label: 'Toutes les activités' };
  }
  if (kind === 'week') {
    const s = addDays(startOfWeek(now), offset * 7);
    return { s, e: addDays(s, 7), ps: addDays(s, -7), pe: s, label: `Semaine du ${fmtDate(s, 'short')} au ${fmtDate(addDays(s, 6), 'med')}` };
  }
  if (kind === 'year') {
    const y = now.getFullYear() + offset;
    return { s: new Date(y, 0, 1), e: new Date(y + 1, 0, 1), ps: new Date(y - 1, 0, 1), pe: new Date(y, 0, 1), label: String(y) };
  }
  const s = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return { s, e: new Date(s.getFullYear(), s.getMonth() + 1, 1), ps: new Date(s.getFullYear(), s.getMonth() - 1, 1), pe: s, label: new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(s) };
}

// Calendrier du mois : une case par jour, pastilles par sport et distance.
function calendarCard(b, items) {
  const today = dayKey(new Date());
  const first = startOfWeek(b.s);
  const days = [];
  for (let d = first; d < b.e || d.getDay() !== 1; d = addDays(d, 1)) days.push(d);
  return card('Calendrier', null,
    h('div', { class: 'cal-grid' },
      ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((n) => h('div', { class: 'cal-h' }, n)),
      days.map((d) => {
        const its = between(items, d, addDays(d, 1));
        const dist = its.reduce((t, a) => t + a.dist, 0);
        const out = d < b.s || d >= b.e;
        return h(its.length && !out ? 'a' : 'div', { class: `cal-d${out ? ' out' : ''}${dayKey(d) === today ? ' today' : ''}`, href: its.length && !out ? `#/activite/${its[0].id}` : null, title: its.map((a) => a.name).join(', ') },
          !out && h('span', { class: 'n' }, d.getDate()),
          !out && its.length > 0 && h('span', { class: 'dots' }, its.slice(0, 4).map((a) => h('span', { class: 'dot', style: `background:${SPORTS[a.sport].color}` }))),
          !out && its.length > 0 && h('span', { class: 'k' }, dist ? F.num(F.distVal(dist), 1) : F.hm(its.reduce((t, a) => t + a.moving, 0))));
      })));
}

export function recap(root) {
  const all = visible();
  const wrap = h('div', { class: 'view' });
  const body = h('div', { class: 'view' });

  const minTs = all.reduce((m, a) => Math.min(m, a.ts), Date.now());
  const draw = () => {
    const b = bounds(minTs);
    const items = between(all, b.s, b.e);
    const prev = between(all, b.ps, b.pe);
    const t = totals(items), p = totals(prev);
    const cmp = kind === 'all' ? '' : kind === 'week' ? 'vs sem. préc.' : kind === 'month' ? 'vs mois préc.' : 'vs année préc.';
    const activeDays = new Set(items.map((a) => dayKey(a.ts))).size;
    const longest = items.reduce((m, a) => (a.dist > (m ? m.dist : 0) ? a : m), null);
    const climb = items.reduce((m, a) => (a.elev > (m ? m.elev : 0) ? a : m), null);
    const prs = items.reduce((n, a) => n + a.prs, 0);
    const st = totalSteps(items);
    const bySport = Object.keys(SPORTS).map((s) => ({ s, ...totals(items.filter((a) => a.sport === s)) })).filter((x) => x.count);
    const top = [...items].sort((x, y) => (y.load || 0) - (x.load || 0)).slice(0, 3);

    const buckets = [];
    if (kind === 'week') for (let i = 0; i < 7; i++) buckets.push({ label: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i], s: addDays(b.s, i), e: addDays(b.s, i + 1) });
    else if (kind === 'month') for (let d = new Date(b.s); d < b.e; d = addDays(d, 7)) buckets.push({ label: fmtDate(d, 'short'), s: d, e: addDays(d, 7) > b.e ? b.e : addDays(d, 7) });
    else if (kind === 'all') {
      // jusqu'à deux ans : un point par mois ; au-delà : un point par année
      const now = new Date();
      const months = (now.getFullYear() - b.s.getFullYear()) * 12 + now.getMonth() - b.s.getMonth() + 1;
      if (months <= 24) for (let i = 0; i < months; i++) buckets.push({ unit: 'month', label: new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(b.s.getFullYear(), b.s.getMonth() + i, 1)), s: new Date(b.s.getFullYear(), b.s.getMonth() + i, 1), e: new Date(b.s.getFullYear(), b.s.getMonth() + i + 1, 1) });
      else for (let y = b.s.getFullYear(); y <= now.getFullYear(); y++) buckets.push({ unit: 'year', label: String(y), s: new Date(y, 0, 1), e: new Date(y + 1, 0, 1) });
    } else for (let m = 0; m < 12; m++) buckets.push({ label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(b.s.getFullYear(), m, 1)), s: new Date(b.s.getFullYear(), m, 1), e: new Date(b.s.getFullYear(), m + 1, 1) });
    const chart = h('div');

    const summary = [
      `Bilan ${b.label}`,
      `${t.count} séances · ${F.dist(t.dist, 0)} · ${F.hm(t.moving)} · ${F.elev(t.elev)} de D+`,
      st.steps ? `≈ ${F.num(st.steps, 0)} pas (course et marche)` : '',
      longest ? `Plus longue sortie : ${longest.name}, ${F.dist(longest.dist, 1)}` : '',
      p.dist ? `${t.dist >= p.dist ? '+' : '−'}${Math.abs(Math.round(((t.dist - p.dist) / p.dist) * 100))} % de distance ${cmp}` : '',
    ].filter(Boolean).join('\n');

    // Un clic sur une barre descend d'un niveau : année → mois → semaine → activité du jour.
    const dive = (k) => {
      if (kind === 'all') {
        const now = new Date();
        if (k.unit === 'year') {
          offset = k.s.getFullYear() - now.getFullYear();
          kind = 'year';
        } else {
          offset = (k.s.getFullYear() - now.getFullYear()) * 12 + (k.s.getMonth() - now.getMonth());
          kind = 'month';
        }
      } else if (kind === 'year') {
        const now = new Date();
        offset = (k.s.getFullYear() - now.getFullYear()) * 12 + (k.s.getMonth() - now.getMonth());
        kind = 'month';
      } else if (kind === 'month') {
        offset = Math.round((startOfWeek(k.s) - startOfWeek(new Date())) / (7 * 864e5));
        kind = 'week';
      } else {
        const its = between(all, k.s, k.e);
        if (its.length) location.hash = `#/activite/${its[0].id}`;
        return;
      }
      build();
    };

    body.replaceChildren(
      h('div', { class: 'card-head' },
        h('h2', { style: 'font-size:20px;text-transform:capitalize' }, b.label),
        h('div', { class: 'toolbar' },
          h('button', { class: 'btn sm', onclick: async () => { try { await navigator.clipboard.writeText(summary); toast('Résumé copié.'); } catch { toast('Copie impossible.'); } } }, 'Copier le résumé'),
          h('div', { class: 'nav-arrows' },
            h('button', { class: 'btn sm', 'aria-label': 'Période précédente', disabled: kind === 'all', onclick: () => { offset--; draw(); } }, '←'),
            h('button', { class: 'btn sm', 'aria-label': 'Période suivante', disabled: kind === 'all' || offset >= 0, onclick: () => { offset++; draw(); } }, '→')))
      ),
      !items.length
        ? empty('Aucune activité sur cette période.')
        : h('div', { class: 'view' },
          h('div', { class: 'grid cols-4' },
            kpi({ label: 'Distance', value: F.num(F.distVal(t.dist), 1), unit: F.distUnit(), sub: kind === 'all' ? null : delta(t.dist, p.dist, cmp) }),
            kpi({ label: 'Temps', value: F.hm(t.moving), sub: kind === 'all' ? null : delta(t.moving, p.moving, cmp) }),
            kpi({ label: 'Dénivelé', value: F.num(F.elevVal(t.elev)), unit: F.elevUnit(), sub: kind === 'all' ? null : delta(t.elev, p.elev, cmp) }),
            kpi({ label: 'Séances', value: t.count, sub: kind === 'all' ? null : delta(t.count, p.count, cmp) })
          ),
          kind === 'month' && calendarCard(b, items),
          h('div', { class: 'grid cols-32' },
            card('Répartition', `Distance par ${kind === 'week' ? 'jour' : kind === 'month' ? 'semaine' : kind === 'all' ? (buckets[0] && buckets[0].unit === 'year' ? 'année' : 'mois') : 'mois'} · clique une barre pour zoomer`, chart),
            card('Faits marquants', null,
              h('p', { style: 'margin-bottom:8px' }, h('b', null, activeDays), ` jour${activeDays > 1 ? 's' : ''} actif${activeDays > 1 ? 's' : ''}`),
              longest && h('p', { style: 'margin-bottom:8px' }, 'Plus longue sortie : ', h('a', { href: `#/activite/${longest.id}` }, longest.name), ` (${F.dist(longest.dist, 1)})`),
              climb && climb.elev > 0 && h('p', { style: 'margin-bottom:8px' }, 'Plus gros dénivé : ', h('a', { href: `#/activite/${climb.id}` }, climb.name), ` (${F.elev(climb.elev)})`),
              st.steps > 0 && h('p', { style: 'margin-bottom:8px' }, h('b', null, `≈ ${F.num(st.steps, 0)}`), ' pas en course et marche', ` (${Math.round((st.measured / st.steps) * 100)} % mesurés par ta montre)`),
              prs > 0 && h('p', { style: 'margin-bottom:8px', html: `<span style="color:var(--warn-text)">${icon('medal', 14)}</span> <b>${prs}</b> record${prs > 1 ? 's' : ''} Strava battu${prs > 1 ? 's' : ''}` }),
              h('div', { class: 'legend', style: 'margin-top:12px' }, bySport.map((x) => h('span', null, h('span', { class: 'dot', style: `background:${SPORTS[x.s].color}` }), `${SPORTS[x.s].label} · ${x.count} · ${F.dist(x.dist, 0)}`))))
          ),
          card('Séances les plus intenses', 'Classées par charge estimée', top.map(activityItem))
        )
    );
    if (items.length) {
      requestAnimationFrame(() =>
        barChart(chart, {
          height: 210, format: (v) => `${F.num(F.distVal(v), 1)} ${F.distUnit()}`, tickFormat: (v) => F.num(F.distVal(v)),
          onSelect: (d) => dive(d.k),
          data: buckets.map((k) => {
            const its = between(items, k.s, k.e);
            return { k, label: k.label, value: totals(its).dist, tip: `<b>${k.label}</b><br>${F.dist(totals(its).dist, 1)} · ${its.length} séance${its.length > 1 ? 's' : ''}` };
          }),
        })
      );
    }
  };

  const build = () => {
    wrap.replaceChildren(
      h('div', { class: 'toolbar' }, seg([['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année'], ['all', 'Tout']], kind, (v) => { kind = v; setPref('recapKind', v); offset = 0; draw(); })),
      card(null, null, body)
    );
    draw();
  };
  put(root, wrap);
  build();
}
