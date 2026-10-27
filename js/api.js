import { normalize } from './analytics.js';
import { demoActivities, demoAthlete, demoDetail, demoGear } from './demo.js';
import * as store from './store.js';
import { state } from './state.js';

export class AuthError extends Error {}

export async function getSession() {
  try {
    const r = await fetch('/api/session', { credentials: 'same-origin' });
    if (!r.ok) return { configured: false, authenticated: false };
    return await r.json();
  } catch {
    return { configured: false, authenticated: false };
  }
}

async function strava(path, params = {}) {
  const q = new URLSearchParams({ path, ...params });
  const r = await fetch(`/api/strava?${q}`, { credentials: 'same-origin' });
  if (r.status === 401) throw new AuthError('Session expirée');
  if (r.status === 429) throw new Error('Limite de requêtes Strava atteinte : réessaie dans 15 minutes.');
  if (!r.ok) throw new Error(`Erreur Strava (${r.status})`);
  return r.json();
}

export async function logout() {
  await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
}

export async function loadCached() {
  const rows = await store.all('activities');
  return rows;
}

export async function resetCache() {
  await store.clear('activities');
  await store.clear('details');
  await store.metaSet('gear', null);
}

// Synchronise les activités (incrémental par défaut : seulement ce qui est plus récent que le cache).
export async function sync({ full = false, onProgress = () => {} } = {}) {
  let cached = full ? [] : await store.all('activities');
  if (full) await resetCache();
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
    [...(a.shoes || []), ...(a.bikes || [])].forEach((g) => (gear[g.id] = { name: g.name || [g.brand_name, g.model_name].filter(Boolean).join(' '), retired: g.retired }));
    await store.metaSet('gear', { at: Date.now(), gear });
    return gear;
  } catch {
    return meta ? meta.gear : {};
  }
}

// Détails d'une activité (splits, meilleurs efforts) + flux (FC, altitude, vitesse) ; mis en cache.
export async function activityDetail(act) {
  if (state.mode === 'demo') {
    const raw = demoActivities().find((a) => a.id === act.id);
    return demoDetail(raw);
  }
  const hit = await store.get('details', act.id);
  if (hit) return hit;
  const [detail, streams] = await Promise.all([
    strava(`/activities/${act.id}`),
    strava(`/activities/${act.id}/streams`, { keys: 'time,distance,heartrate,altitude,velocity_smooth,cadence,watts', key_by_type: 'true' }).catch(() => ({})),
  ]);
  const flat = {};
  for (const [k, v] of Object.entries(streams || {})) if (v && v.data) flat[k] = v.data;
  const out = {
    id: act.id,
    description: detail.description || '',
    calories: detail.calories || 0,
    splits_metric: detail.splits_metric || [],
    best_efforts: detail.best_efforts || [],
    map: { polyline: (detail.map && (detail.map.polyline || detail.map.summary_polyline)) || act.poly },
    streams: flat,
  };
  await store.putMany('details', [out]);
  return out;
}

export const demo = {
  activities: () => demoActivities().map(normalize),
  athlete: demoAthlete,
  gear: demoGear,
};
