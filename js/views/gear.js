// Matériel : kilométrage, usure et rotation des chaussures et des vélos.
import * as F from '../format.js';
import { gearSummary, rotation } from '../gear.js';
import { saveSettings, state } from '../state.js';
import { card, empty, progress } from '../ui.js';
import { fmtDate, h, put } from '../util.js';

const KIND = { shoe: 'Chaussures', bike: 'Vélo' };
const STATUS = { ok: ['ok', 'En bon état'], soon: ['warn', 'Bientôt à remplacer'], over: ['bad', 'Limite dépassée'], aside: ['ok', 'Mis de côté'] };

export function gearView(root) {
  const holder = h('div', { class: 'stack' });

  const draw = () => {
    const sum = gearSummary(state.all, state.gear, state.settings);
    if (!sum.length) {
      holder.replaceChildren(card('Matériel', null, empty('Aucun équipement trouvé. Associe tes chaussures et tes vélos à tes activités dans Strava (ou garde la colonne « Activity Gear » dans l’archive importée) : Stride suit alors leur usure.')));
      return;
    }
    const active = sum.filter((s) => !s.aside);
    const alerts = active.filter((s) => s.status !== 'ok');
    const setLimit = (id, v) => {
      const cur = { ...(state.settings.gearLimits || {}) };
      if (v > 0) cur[id] = v;
      else delete cur[id];
      saveSettings({ gearLimits: cur });
      draw();
    };
    const toggleAside = (id) => {
      const cur = { ...(state.settings.gearAside || {}) };
      if (cur[id]) delete cur[id];
      else cur[id] = true;
      saveSettings({ gearAside: cur });
      draw();
    };
    const tile = (s) => {
      const [tone, label] = STATUS[s.status];
      const when = s.status === 'over' ? 'La limite est dépassée.' : s.weeksLeft != null ? `À ton rythme (${F.num(F.distVal(s.km90 * 1000), 0)} ${F.distUnit()} sur 90 jours), limite dans environ ${s.weeksLeft < 2 ? 'moins de 2 semaines' : s.weeksLeft < 9 ? `${Math.round(s.weeksLeft)} semaines` : `${Math.round(s.weeksLeft / 4.35)} mois`}.` : 'Peu utilisé récemment : pas de projection.';
      return h('div', { class: `card gear-tile${s.aside ? ' off' : ''}` },
        h('div', { class: 'lv-head' }, h('b', null, s.name), h('span', { class: `pill ${tone === 'ok' ? 'ok' : tone}` }, label)),
        h('p', { class: 'muted', style: 'font-size:12.5px;margin:-6px 0 10px' }, KIND[s.kind]),
        h('div', { class: 'gear-km' }, h('b', null, F.num(F.distVal(s.km * 1000), 0)), h('span', null, ` ${F.distUnit()} sur ${F.num(F.distVal(s.limit * 1000), 0)}`)),
        progress(Math.min(1, s.pct)),
        h('p', { class: 'muted', style: 'font-size:13px;margin-top:8px' }, s.aside ? 'Cet équipement n’est plus pris en compte dans les alertes.' : when),
        h('p', { class: 'muted', style: 'font-size:12.5px;margin-top:6px' }, `${s.sessions} sortie${s.sessions > 1 ? 's' : ''} · ${F.hm(s.hours * 3600)} · du ${fmtDate(s.first, 'med')} au ${fmtDate(s.last, 'med')}`),
        h('div', { class: 'toolbar', style: 'margin-top:12px' },
          h('label', { class: 'field', style: 'flex-direction:row;align-items:center;gap:8px' }, s.kind === 'bike' ? 'Entretien à' : 'Remplacer à',
            h('input', { type: 'number', min: 50, step: 50, style: 'width:90px', value: Math.round(F.distVal(s.limit * 1000)), 'aria-label': `Limite en ${F.distUnit()} pour ${s.name}`, onchange: (e) => setLimit(s.id, F.isImperial() ? Number(e.target.value) * 1.609344 : Number(e.target.value)) }), F.distUnit()),
          h('button', { class: 'btn sm', type: 'button', onclick: () => toggleAside(s.id) }, s.aside ? 'Remettre en service' : 'Mettre de côté')));
    };

    const rot = rotation(sum);
    holder.replaceChildren(...[
      alerts.length
        ? card('À surveiller', null, h('div', { class: 'stack' }, alerts.map((s) => h('div', { class: `callout ${s.status === 'over' ? 'bad' : 'warn'}` }, h('b', null, s.status === 'over' ? `${s.name} a dépassé sa limite` : `${s.name} approche de sa limite`), h('span', { style: 'font-size:13.5px' }, `${F.num(F.distVal(s.km * 1000), 0)} ${F.distUnit()} pour une limite de ${F.num(F.distVal(s.limit * 1000), 0)} ${F.distUnit()} (${Math.round(s.pct * 100)} %). ${s.kind === 'shoe' ? 'Les chaussures de course s’usent en général entre 600 et 800 km.' : 'Pense à vérifier chaîne, pneus et freins.'}`)))))
        : h('div', { class: 'callout good' }, h('b', null, 'Matériel en bon état'), h('span', { style: 'font-size:13.5px' }, 'Aucun équipement n’approche de sa limite.')),
      h('div', { class: 'grid cols-2' }, active.map(tile)),
      rot.length >= 2 && card('Rotation des chaussures', '90 derniers jours : alterner deux paires ou plus répartit les contraintes sur les pieds et prolonge la durée de vie',
        h('div', { class: 'stack' }, rot.map((x) => h('div', null,
          h('div', { style: 'display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px;gap:8px' }, h('b', null, x.name), h('span', { class: 'num' }, `${Math.round(x.share * 100)} % · ${F.num(F.distVal(x.km90 * 1000), 0)} ${F.distUnit()}`)),
          progress(x.share))))),
      sum.some((s) => s.aside) && h('details', { class: 'lv-facts' }, h('summary', null, `Équipement mis de côté (${sum.filter((s) => s.aside).length})`), h('div', { class: 'grid cols-2', style: 'margin-top:12px' }, sum.filter((s) => s.aside).map(tile))),
      h('p', { class: 'muted', style: 'font-size:12.5px' }, 'Le kilométrage retient la plus grande valeur entre tes activités synchronisées et le total indiqué par Strava (qui inclut les kilomètres saisis à la main). Les limites sont des repères modifiables.'),
    ].filter(Boolean));
  };

  put(root, holder);
  draw();
}
