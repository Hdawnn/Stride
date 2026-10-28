// Matériel : kilométrage par paire de chaussures ou par vélo, usure et projection.
const DAY = 864e5;
export const DEFAULT_LIMITS = { shoe: 700, bike: 3000 };

const nameOf = (id, gear) => (gear[id] && gear[id].name) || (String(id).startsWith('imp:') ? String(id).slice(4) : String(id));

// `gear` : { id: { kind, name, retired, km } } fourni par l'API ; `settings` : { gearLimits, gearAside }.
export function gearSummary(acts, gear = {}, settings = {}, now = Date.now()) {
  const groups = new Map();
  for (const a of acts) {
    if (!a.gear) continue;
    if (!groups.has(a.gear)) groups.set(a.gear, []);
    groups.get(a.gear).push(a);
  }
  const limits = settings.gearLimits || {};
  const aside = settings.gearAside || {};
  const out = [];
  for (const [id, list] of groups) {
    const g = gear[id];
    const own = list.reduce((s, a) => s + a.dist, 0) / 1000;
    const kind = g ? g.kind : list.filter((a) => a.sport === 'ride').length > list.length / 2 ? 'bike' : 'shoe';
    const km = Math.max(own, (g && g.km) || 0);
    const recent = list.filter((a) => a.ts >= now - 90 * DAY);
    const km90 = recent.reduce((s, a) => s + a.dist, 0) / 1000;
    const limit = limits[id] > 0 ? limits[id] : DEFAULT_LIMITS[kind];
    const pct = km / limit;
    const ts = list.map((a) => a.ts);
    const perWeek = km90 / (90 / 7);
    const weeksLeft = km >= limit ? 0 : perWeek > 0.5 ? (limit - km) / perWeek : null;
    const isAside = Boolean(aside[id] || (g && g.retired));
    out.push({
      id, name: nameOf(id, gear), kind, km, own, km90, sessions: list.length, first: Math.min(...ts), last: Math.max(...ts), limit, pct,
      weeksLeft, aside: isAside, custom: limits[id] > 0,
      status: isAside ? 'aside' : pct >= 1 ? 'over' : pct >= 0.85 ? 'soon' : 'ok',
      hours: list.reduce((s, a) => s + a.moving, 0) / 3600,
    });
  }
  return out.sort((x, y) => Number(x.aside) - Number(y.aside) || y.last - x.last);
}

// Répartition de la course entre les paires actives des 90 derniers jours (rotation conseillée dès deux paires).
export function rotation(summary) {
  const act = summary.filter((s) => s.kind === 'shoe' && !s.aside && s.km90 > 0);
  const tot = act.reduce((s, x) => s + x.km90, 0);
  return act.map((s) => ({ id: s.id, name: s.name, share: tot ? s.km90 / tot : 0, km90: s.km90 })).sort((a, b) => b.share - a.share);
}
