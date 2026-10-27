import { normalize } from './analytics.js';
import * as store from './store.js';

export class AuthError extends Error {}

// Incrémenter quand le format des données en cache change : le cache est alors reconstruit.
export const SCHEMA = 3;
const DAY = 864e5;

// Quotas Strava (lecture) lus dans les en-têtes de chaque réponse.
export const rate = { u15: 0, uDay: 0, l15: 100, lDay: 1000, windowMs: 15 * 60 * 1000 };

export async function getSession() {
  try {
    const r = await fetch('/api/session', { credentials: 'same-origin' });
    if (!r.ok) return { configured: false, authenticated: false };
    return await r.json();
  } catch {
    return { configured: false, authenticated: false, offline: true };
  }
}

function readRate(r) {
  const usage = r.headers.get('x-readratelimit-usage') || r.headers.get('x-ratelimit-usage');
  const limit = r.headers.get('x-readratelimit-limit') || r.headers.get('x-ratelimit-limit');
  if (usage) {
    const [a, b] = usage.split(',').map(Number);
    rate.u15 = a || 0;
    rate.uDay = b || 0;
  }
  if (limit) {
    const [a, b] = limit.split(',').map(Number);
    if (a) rate.l15 = a;
    if (b) rate.lDay = b;
  }
}

async function request(path, params) {
  const q = new URLSearchParams({ path, ...params });
  const r = await fetch(`/api/strava?${q}`, { credentials: 'same-origin' });
  readRate(r);
  if (r.status === 401) throw new AuthError('Session expirée');
  if (r.status === 429) {
    rate.u15 = rate.l15;
    throw Object.assign(new Error('Limite de requêtes Strava atteinte : réessaie dans quelques minutes.'), { rateLimited: true });
  }
  if (!r.ok) throw Object.assign(new Error(`Erreur Strava (${r.status})`), { status: r.status });
  return r.json();
}

// Une requête à la fois : évite que deux appels renouvellent le jeton en parallèle.
let chain = Promise.resolve();
export function strava(path, params = {}) {
  const run = () => request(path, params);
  const p = chain.then(run, run);
  chain = p.then(() => {}, () => {});
  return p;
}

export async function logout(revoke = false) {
  await fetch(`/api/logout${revoke ? '?revoke=1' : ''}`, { method: 'POST', credentials: 'same-origin' }).catch(() => {});
}

export const loadCached = () => store.all('activities');
export const getLastSync = async () => (await store.metaGet('lastSyncAt')) || 0;
export const loadDetails = () => store.all('details');

export async function resetCache() {
  await store.clear('activities');
  await store.clear('details');
  for (const k of ['gear', 'zones', 'lastFull', 'lastSyncAt']) await store.metaSet(k, null);
}

// Reconstruit le cache si le format a changé ou si un autre athlète s'est connecté sur ce navigateur.
export async function prepareCache(athleteId) {
  if ((await store.metaGet('schema')) !== SCHEMA) {
    await resetCache();
    await store.metaSet('schema', SCHEMA);
  }
  if (athleteId != null) {
    const prev = await store.metaGet('athleteId');
    if (prev != null && prev !== athleteId) await resetCache();
    await store.metaSet('athleteId', athleteId);
  }
}

// Synchronisation : incrémentale (nouvelles activités) ; toutes les 3 jours, relecture complète de la liste
// pour répercuter les suppressions et les modifications d'anciennes activités.
export async function sync({ full = false, onProgress = () => {} } = {}) {
  const cached = await store.all('activities');
  const lastFull = (await store.metaGet('lastFull')) || 0;
  const reconcile = full || !cached.length || Date.now() - lastFull > 3 * DAY;
  const latest = cached.reduce((m, a) => Math.max(m, a.ts), 0);
  const after = !reconcile && latest ? Math.floor(latest / 1000) - 2 * 86400 : 0;
  const fresh = [];
  for (let page = 1; page <= 200; page++) {
    const rows = await strava('/athlete/activities', { per_page: 200, page, ...(after ? { after } : {}) });
    fresh.push(...rows.map(normalize).filter((a) => Number.isFinite(a.ts)));
    onProgress((reconcile ? 0 : cached.length) + fresh.length, fresh);
    if (rows.length < 200) break;
  }
  if (reconcile) {
    const keep = new Set(fresh.map((a) => a.id));
    const gone = cached.filter((a) => !keep.has(a.id)).map((a) => a.id);
    if (gone.length) {
      await store.removeMany('activities', gone);
      await store.removeMany('details', gone);
    }
    if (fresh.length) await store.putMany('activities', fresh);
    if (full) {
      // Les données ont bien été reçues : on peut jeter les détails, le matériel et les zones pour les relire.
      await store.clear('details');
      for (const k of ['gear', 'zones']) await store.metaSet(k, null);
    }
    await store.metaSet('lastFull', Date.now());
    await store.metaSet('lastSyncAt', Date.now());
    return fresh;
  }
  if (fresh.length) await store.putMany('activities', fresh);
  const map = new Map(cached.map((a) => [a.id, a]));
  fresh.forEach((a) => map.set(a.id, a));
  await store.metaSet('lastSyncAt', Date.now());
  return [...map.values()];
}

export async function loadGear() {
  const meta = await store.metaGet('gear');
  if (meta && Date.now() - meta.at < DAY) return meta.gear;
  try {
    const a = await strava('/athlete');
    const gear = {};
    const add = (list, kind) => (list || []).forEach((g) => (gear[g.id] = { kind, name: g.name || [g.brand_name, g.model_name].filter(Boolean).join(' ') || g.id, retired: g.retired, km: Math.round((g.distance || 0) / 1000) }));
    add(a.shoes, 'shoe');
    add(a.bikes, 'bike');
    await store.metaSet('gear', { at: Date.now(), gear });
    return gear;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    return meta ? meta.gear : {};
  }
}

// Zones de FC définies dans Strava (nécessite profile:read_all).
export async function loadZones() {
  const meta = await store.metaGet('zones');
  if (meta && Date.now() - meta.at < 7 * DAY) return meta.zones;
  try {
    const z = await strava('/athlete/zones');
    const zones = z && z.heart_rate && z.heart_rate.zones && z.heart_rate.zones.length >= 4 ? z.heart_rate.zones : null;
    await store.metaSet('zones', { at: Date.now(), zones });
    return zones;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    return meta ? meta.zones : null;
  }
}

const slim = (d, extra = {}) => ({
  id: d.id,
  full: true,
  description: d.description || '',
  calories: d.calories || 0,
  device: d.device_name || '',
  gear: d.gear && d.gear.name ? d.gear.name : '',
  splits_metric: (d.splits_metric || []).map((s) => ({ split: s.split, moving_time: s.moving_time, elapsed_time: s.elapsed_time, average_speed: s.average_speed, average_heartrate: s.average_heartrate || 0, elevation_difference: s.elevation_difference || 0 })),
  laps: (d.laps || []).map((l) => ({ i: l.lap_index, d: l.distance, t: l.moving_time, e: l.elapsed_time, v: l.average_speed, hr: l.average_heartrate || 0, mhr: l.max_heartrate || 0, cad: l.average_cadence || 0, elev: l.total_elevation_gain || 0 })),
  best_efforts: (d.best_efforts || []).map((b) => ({ name: b.name, distance: b.distance, elapsed_time: b.elapsed_time, pr_rank: b.pr_rank || null })),
  poly: (d.map && (d.map.polyline || d.map.summary_polyline)) || '',
  ...extra,
});

// Détail d'une activité (meilleurs efforts, tours, splits). Utilisé aussi par l'analyse approfondie.
export async function fetchDetail(id) {
  const d = await strava(`/activities/${id}`);
  const prev = await store.get('details', id);
  const out = slim(d, prev && prev.streams ? { streams: prev.streams } : {});
  await store.putMany('details', [out]);
  return out;
}

// Détail + flux (FC, altitude, vitesse, GPS, pente…) d'une activité, mis en cache.
export async function activityDetail(act) {
  let det = await store.get('details', act.id);
  if (!det || !det.full) det = await fetchDetail(act.id);
  if (!det.streams) {
    const flat = {};
    try {
      const streams = await strava(`/activities/${act.id}/streams`, { keys: 'time,distance,heartrate,altitude,velocity_smooth,cadence,watts,latlng,grade_smooth', key_by_type: 'true', series_type: 'distance', resolution: 'medium' });
      for (const [k, v] of Object.entries(streams || {})) if (v && v.data) flat[k] = v.data;
    } catch (e) {
      if (e instanceof AuthError || e.rateLimited) throw e;
    }
    det = { ...det, streams: flat };
    await store.putMany('details', [det]);
  }
  return det;
}
