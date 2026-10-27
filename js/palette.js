// Palette de commandes (Ctrl/Cmd+K ou « / ») : navigation rapide et recherche d'activités.
import { state } from './state.js';
import { typeLabel } from './sports.js';
import * as F from './format.js';
import { dayKey, fmtDate, fold, h } from './util.js';

let open = false;

export function openPalette({ pages, actions }) {
  if (open) return;
  open = true;
  const prev = document.activeElement;
  const input = h('input', { type: 'text', placeholder: 'Aller à une page, chercher une activité…', 'aria-label': 'Rechercher', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false' });
  const ul = h('ul', { id: 'pal-list', role: 'listbox', 'aria-label': 'Résultats', tabindex: '-1' });
  const back = h('div', { class: 'pal-back', onclick: (e) => e.target === back && close() }, h('div', { class: 'pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Recherche' }, input, ul));
  let items = [];
  let sel = 0;

  const close = () => {
    open = false;
    document.removeEventListener('keydown', onKey, true);
    back.remove();
    if (prev && prev.isConnected) prev.focus();
  };

  const compute = () => {
    const q = fold(input.value.trim());
    const tokens = q.split(/\s+/).filter(Boolean);
    const match = (s) => {
      const f = fold(s);
      return tokens.every((t) => f.includes(t));
    };
    const out = [];
    const pg = pages.filter((p) => match(p.label.toLowerCase()));
    if (pg.length) out.push({ group: 'Pages' }, ...pg.map((p) => ({ label: p.label, hint: 'Page', run: () => (location.hash = p.hash) })));
    const ac = actions.filter((a) => match(a.label.toLowerCase()));
    if (ac.length && q) out.push({ group: 'Actions' }, ...ac.map((a) => ({ label: a.label, hint: 'Action', run: a.run })));
    if (q) {
      const acts = state.all
        .filter((a) => match(`${a.name} ${typeLabel(a.type)} ${fmtDate(a.ts, 'med')} ${dayKey(a.ts)}`.toLowerCase()))
        .slice(0, 8);
      if (acts.length) out.push({ group: 'Activités' }, ...acts.map((a) => ({ label: a.name, hint: `${fmtDate(a.ts, 'short')} · ${a.dist ? F.dist(a.dist, 1) : F.hm(a.moving)}`, run: () => (location.hash = `#/activite/${a.id}`) })));
    } else {
      const rec = state.all.slice(0, 5);
      if (rec.length) out.push({ group: 'Dernières activités' }, ...rec.map((a) => ({ label: a.name, hint: `${fmtDate(a.ts, 'short')} · ${a.dist ? F.dist(a.dist, 1) : F.hm(a.moving)}`, run: () => (location.hash = `#/activite/${a.id}`) })));
    }
    items = out;
    sel = Math.max(0, out.findIndex((x) => !x.group));
    draw();
  };

  const draw = () => {
    ul.replaceChildren(...items.map((it, i) =>
      it.group
        ? h('li', { class: 'grp', role: 'presentation' }, it.group)
        : h('li', { id: `pal-opt-${i}`, role: 'option', 'aria-selected': String(i === sel), onmousemove: () => { if (sel !== i) { sel = i; draw(); } }, onclick: () => run(it) }, it.label, h('small', null, it.hint))
    ));
    const cur = ul.querySelector('[aria-selected="true"]');
    if (cur) input.setAttribute('aria-activedescendant', cur.id);
    cur?.scrollIntoView({ block: 'nearest' });
  };
  const run = (it) => {
    close();
    it.run();
  };
  const move = (dir) => {
    let i = sel;
    do i = (i + dir + items.length) % items.length;
    while (items[i] && items[i].group);
    sel = i;
    draw();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[sel] && !items[sel].group) run(items[sel]); }
    else if (e.key === 'Tab') e.preventDefault();
  };
  document.addEventListener('keydown', onKey, true);
  input.addEventListener('input', compute);
  document.body.append(back);
  input.focus();
  compute();
}
