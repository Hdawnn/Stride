import { normalize } from './analytics.js';
import * as store from './store.js';

export class AuthError extends Error {}

export const rate = { u15: 0, uDay: 0 };

export async function getSession() {
  try {
    const r = await fetch('/api/session', { credentials: 'same-origin' });
    if (!r.ok) return { configured: false, authenticated: false };
    return await r.json();
  } catch {
    return { configured: false, authenticated: false, offline: true };
  }
}

export async function strava(path, params = {}) {
  const q = new URLSearchParams({ path, ...params });
  const r = await fetch(`/api/strava?${q}`, { credentials: 'same-origin' });
  const usage = r.headers.get('x-ratelimit-usage');
  if (usage) {
    const [a, b] = usage.split(',').map(Number);
    rate.u15 = a || 0;
    rate.uDay = b || 0;
  }
  if (r.status === 401) throw new AuthError('Session expirée');
  if (r.status === 429) {
    rate.u15 = 100;
    throw Object.assign(new Error('Limite de requêtes Strava atteinte : réessaie dans quelques minutes.'), { rateLimited: true });
  }
  if (!r.ok) throw Object.assign(new Error(`Erreur Strava (${r.status})`), { status: r.status });
  return r.json();
}

export async function logout() {
  await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
}

export const loadCached = () => store.all('activities');
export const loadDetails = () => store.all('details');

export async function resetCache() {
  await store.clear('activities');
  await store.clear('details');
  await store.metaSet('gear', null);
  await store.metaSet('zones', null);
}

// Synchronisation incrémentale : seules les activités plus récentes que le cache sont demandées.
export async function sync({ full = false, onProgress = () => {} } = {}) {
  if (full) await resetCache();
  const cached = full ? [] : await store.all('activities');
  const latest = cached.reduce((m, a) => Math.max(m, a.ts), 0);
  const after = latest ? Math.floor(latest / 1000) - 2 * 86400 : 0;
  const fresh = [];
  for (let page = 1; ; page++) {
    const rows = await strava('/athlete/activities', { per_page: 200, page, ...(after ? { after } : {}) });
    fresh.push(...rows.map(normalize));
    onProgress(cached.length + fresh.length);
    if (rows.length < 200) break;
  }
  if (fresh.length) await store.putMany('activities', fresh);
  const map = new Map(cached.map((a) => [a.id, a]));
  fresh.forEach((a) => map.set(a.id, a));
  return [...map.values()];
}

export async function loadGear() {
  const meta = await store.metaGet('gear');
  if (meta && Date.now() - meta.at < 864e5) return meta.gear;
  try {
    const a = await strava('/athlete');
    const gear = {};
    [...(a.shoes || []), ...(a.bikes || [])].forEach((g) => (gear[g.id] = { name: g.name || [g.brand_name, g.model_name].filter(Boolean).join(' ') || g.id, retired: g.retired }));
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
  if (meta && Date.now() - meta.at < 7 * 864e5) return meta.zones;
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
  splits_metric: d.splits_metric || [],
  best_efforts: (d.best_efforts || []).map((b) => ({ name: b.name, distance: b.distance, elapsed_time: b.elapsed_time, pr_rank: b.pr_rank || null })),
  poly: (d.map && (d.map.polyline || d.map.summary_polyline)) || '',
  ...extra,
});

// Détail d'une activité (meilleurs efforts, splits). Utilisé par l'analyse approfondie.
export async function fetchDetail(id) {
  const d = await strava(`/activities/${id}`);
  const prev = await store.get('details', id);
  const out = slim(d, prev && prev.streams ? { streams: prev.streams } : {});
  await store.putMany('details', [out]);
  return out;
}

// Détail + flux (FC, altitude, vitesse…) d'une activité, mis en cache.
export async function activityDetail(act) {
  let det = await store.get('details', act.id);
  if (!det || !det.full) det = await fetchDetail(act.id);
  if (!det.streams) {
    let flat = {};
    try {
      const streams = await strava(`/activities/${act.id}/streams`, { keys: 'time,distance,heartrate,altitude,velocity_smooth,cadence,watts', key_by_type: 'true' });
      for (const [k, v] of Object.entries(streams || {})) if (v && v.data) flat[k] = v.data;
    } catch (e) {
      if (e instanceof AuthError || e.rateLimited) throw e;
    }
    det = { ...det, streams: flat };
    await store.putMany('details', [det]);
  }
  return det;
}
