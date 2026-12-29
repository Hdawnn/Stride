import * as F from '../format.js';
import { SPORTS, typeLabel } from '../sports.js';
import { stepsOf } from '../steps.js';
import { profile, state, visible } from '../state.js';
import { setPref } from '../prefs.js';
import { journalCard } from '../journal-ui.js';
import { dot, empty, labelWithHelp, stravaLink } from '../ui.js';
import { fmtDate, h, icon } from '../util.js';

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

export function activityModal(id, close) {
  const a = state.all.find((x) => String(x.id) === String(id));
  const prevFocus = document.activeElement;
  setPref('seenActivity', true);
  const back = h('div', { class: 'modal-back', onclick: (e) => e.target === back && close() });
  const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title', tabindex: '-1' });
  back.append(modal);

  const list = visible();
  const idx = a ? list.findIndex((x) => x.id === a.id) : -1;
  const go = (i) => list[i] && (location.hash = `#/activite/${list[i].id}`);
  const onKey = (e) => {
    if (e.key === 'Escape') return close();
    if (e.key === 'Tab') {
      const f = [...modal.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modal)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowLeft') go(idx + 1);
    if (e.key === 'ArrowRight') go(idx - 1);
  };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  const dispose = () => {
    document.removeEventListener('keydown', onKey);
    document.body.style.overflow = '';
    back.remove();
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  };
  const closeBtn = h('button', { class: 'btn sm close', onclick: close, 'aria-label': 'Fermer', html: icon('close', 16) });

  if (!a) {
    modal.append(closeBtn, h('h2', { id: 'modal-title' }, 'Activité'), empty('Activité introuvable.'));
    document.body.append(back);
    modal.focus({ preventScroll: true });
    return dispose;
  }

  const sp = a.sport;
  const d = new Date(a.ts);
  const stat = (k, v) => v && h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v));
  const big = (k, v, unit) => h('div', { class: 'big-stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v, unit && h('small', null, unit)));
  const bigStats = h('div', { class: 'big-stats' },
    ...(a.dist
      ? [big('Distance', F.num(F.distVal(a.dist), 2), F.distUnit()), big('Durée', F.clock(a.moving)), big(`${F.speedLabel(sp)} moy.`, F.speed(a.speed, sp, false), F.speedUnit(sp))]
      : [big('Durée', F.clock(a.moving)), a.hr > 0 ? big('FC moyenne', Math.round(a.hr), 'bpm') : big('Dénivelé +', F.num(F.elevVal(a.elev)), F.elevUnit()), big('Charge estimée', Math.round(a.load || 0), 'pts')]));
  const steps = stepsOf(a);
  const statsEl = h('div', { class: 'stats' },
    a.elapsed - a.moving > 60 && stat('Temps total', F.clock(a.elapsed)),
    a.maxSpeed > 0 && a.dist && stat(sp === 'run' || sp === 'walk' ? 'Allure max' : 'Vitesse max', F.speed(a.maxSpeed, sp)),
    a.elev > 0 && a.dist && stat('Dénivelé +', F.elev(a.elev)),
    a.hr > 0 && a.dist && stat('FC moyenne', `${Math.round(a.hr)} bpm`),
    a.maxHr > 0 && stat('FC max', `${Math.round(a.maxHr)} bpm`),
    a.cadence > 0 && stat('Cadence', `${Math.round(a.cadence)} ${sp === 'run' ? 'pas/min' : 'tr/min'}`),
    steps && stat(labelWithHelp('Pas', 'steps'), `${F.num(steps.steps, 0)}${steps.measured ? '' : ' (estimés)'}`),
    a.watts > 0 && stat('Puissance moy.', `${Math.round(a.watts)} W`),
    a.np > 0 && stat('Puissance norm.', `${Math.round(a.np)} W`),
    a.dist > 0 && stat('Charge estimée', `${Math.round(a.load || 0)} pts`),
    a.kudos > 0 && stat('Kudos', a.kudos)
  );
  const metaEl = h('p', { class: 'muted' }, dot(sp), `${typeLabel(a.type)} · ${fmtDate(d, 'full')} à ${fmtDate(d, 'time')}`);

  modal.append(
    h('div', { class: 'modal-bar' },
      h('div', { class: 'nav-arrows' },
        h('button', { class: 'btn sm', disabled: idx < 0 || idx >= list.length - 1, onclick: () => go(idx + 1), 'aria-label': 'Activité précédente' }, '← Précédente'),
        h('button', { class: 'btn sm', disabled: idx <= 0, onclick: () => go(idx - 1), 'aria-label': 'Activité suivante' }, 'Suivante →')),
      closeBtn),
    h('div', { style: 'margin-top:6px' },
      h('h2', { id: 'modal-title' }, a.name),
      metaEl,
      h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px' },
        a.race && h('span', { class: 'pill good', html: `${icon('flag', 12)} Compétition` }),
        a.prs > 0 && h('span', { class: 'pill warn', html: `${icon('medal', 12)} ${a.prs} record${a.prs > 1 ? 's' : ''} Strava` }),
        stravaLink(a.id),
        h('a', { class: 'strava-link', href: `#/comparer/${a.id}` }, 'Comparer avec une autre sortie'))
    ),
    h('div', null, bigStats, statsEl),
    h('div', { style: 'margin-top:18px' }, journalCard(a.id))
  );
  document.body.append(back);
  modal.focus({ preventScroll: true });

  // Balayage horizontal (tactile) : sortie suivante ou précédente, hors graphiques, carte et tableaux défilables.
  let swipe = null;
  modal.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    swipe = e.touches.length === 1 && !e.target.closest('svg.chart,input,select') ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  modal.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
    if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - swipe.at < 600) go(dx < 0 ? idx - 1 : idx + 1);
    swipe = null;
  }, { passive: true });

  return dispose;
}
