// Import de l'archive d'export de données Strava (Réglages › Mon compte › Télécharger ou supprimer votre compte) :
// lit activities.csv (directement ou dans le ZIP) et produit des activités au même format que l'API.
import { normalize } from './analytics.js';
import { readZip } from './zip.js';

export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'").trim();

// CSV : guillemets, guillemets doublés, retours à la ligne dans un champ, séparateur « , » ou « ; ».
export function parseCsv(text) {
  const src = text.replace(/^﻿/, '');
  const first = src.slice(0, src.search(/\r?\n/) < 0 ? undefined : src.search(/\r?\n/));
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cur = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
      } else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

// Intitulés connus (anglais et français), comparés sans accents ni majuscules.
const COLUMNS = {
  id: ['activity id', "id de l'activite", 'id activite', 'identifiant de l\'activite'],
  date: ['activity date', "date de l'activite", 'date activite'],
  name: ['activity name', "nom de l'activite", 'nom activite'],
  type: ['activity type', "type d'activite", 'type activite'],
  elapsed: ['elapsed time', 'temps ecoule', 'temps total'],
  moving: ['moving time', 'temps de deplacement', 'temps en mouvement', 'duree de deplacement'],
  distance: ['distance'],
  maxSpeed: ['max speed', 'vitesse maximale', 'vitesse max'],
  avgSpeed: ['average speed', 'vitesse moyenne'],
  elev: ['elevation gain', 'denivele positif', 'gain d\'altitude', 'denivele'],
  avgHr: ['average heart rate', 'frequence cardiaque moyenne', 'fc moyenne'],
  maxHr: ['max heart rate', 'frequence cardiaque maximale', 'frequence cardiaque max', 'fc max'],
  avgWatts: ['average watts', 'puissance moyenne', 'watts moyens'],
  np: ['weighted average power', 'puissance moyenne ponderee', 'puissance normalisee'],
  cadence: ['average cadence', 'cadence moyenne'],
  gear: ['activity gear', 'equipement de l\'activite', 'materiel de l\'activite', 'equipement', 'materiel'],
  commute: ['commute', 'trajet domicile-travail', 'trajet'],
};

// Pour chaque champ, les indices de colonnes correspondantes (certains intitulés apparaissent deux fois).
export function resolveColumns(header) {
  const names = header.map(fold);
  const map = {};
  for (const [key, syns] of Object.entries(COLUMNS)) map[key] = names.flatMap((n, i) => (syns.includes(n) ? [i] : []));
  return map;
}

export function num(v) {
  if (v == null) return NaN;
  const s = String(v).replace(/\s| /g, '').replace(',', '.');
  return s === '' ? NaN : Number(s);
}

const MONTHS = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, aou: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

// Date de l'export (UTC) → millisecondes ; formats anglais (« Oct 27, 2026, 8:55:00 AM »), français (« 27 oct. 2026, 08:55:00 »), ISO, jj/mm/aaaa.
export function parseExportDate(str) {
  const s = String(str ?? '').trim();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return Date.parse(s.replace(' ', 'T').replace(/Z?$/, 'Z'));
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp])?\.?[Mm]?\.?/);
  if (!t) return NaN;
  let hh = Number(t[1]);
  if (t[4]) hh = (hh % 12) + (/[Pp]/.test(t[4]) ? 12 : 0);
  const rest = s.replace(t[0], ' ');
  const year = rest.match(/\b(19|20)\d{2}\b/);
  if (!year) return NaN;
  let month, day;
  const word = rest.match(/[A-Za-zÀ-ÿ]{3,}/);
  if (word) {
    const w = fold(word[0]);
    month = w.startsWith('jui') ? (w.startsWith('juil') ? 7 : 6) : MONTHS[w.slice(0, 3)];
    day = Number((rest.replace(year[0], ' ').match(/\b(\d{1,2})\b/) || [])[1]);
  } else {
    const d = rest.match(/(\d{1,2})[/.-](\d{1,2})[/.-](?:19|20)\d{2}/);
    if (!d) return NaN;
    const [a, b] = [Number(d[1]), Number(d[2])];
    [day, month] = b > 12 ? [b, a] : [a, b];
  }
  if (!month || !day) return NaN;
  return Date.UTC(Number(year[0]), month - 1, day, hh, Number(t[2]), Number(t[3] || 0));
}

// Type d'activité de l'export (anglais ou français) → sport_type de l'API.
export function sportTypeOf(label) {
  const f = fold(label);
  const virtual = /virtual|virtuel/.test(f);
  if (/trail/.test(f)) return 'TrailRun';
  if (/\brun\b|course|running/.test(f) && !/ride|velo/.test(f)) return virtual ? 'VirtualRun' : 'Run';
  if (/ride|velo|cyclisme|bike|biking/.test(f)) return virtual ? 'VirtualRide' : /gravel/.test(f) ? 'GravelRide' : /mountain|vtt/.test(f) ? 'MountainBikeRide' : /e-?bike|electri/.test(f) ? 'EBikeRide' : 'Ride';
  if (/swim|natation|nage/.test(f)) return 'Swim';
  if (/hike|randonn/.test(f)) return 'Hike';
  if (/walk|marche/.test(f)) return 'Walk';
  return String(label || 'Workout').trim() || 'Workout';
}

const pad = (n) => String(n).padStart(2, '0');
const localIso = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}Z`;
};

// Lignes du CSV → activités normalisées. Lève une erreur claire si les colonnes essentielles sont introuvables.
export function activitiesFromCsv(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('Le fichier ne contient aucune activité.');
  const [header, ...body] = rows;
  const col = resolveColumns(header);
  const missing = ['date', 'type'].filter((k) => !col[k].length);
  if (missing.length) throw new Error(`Colonnes introuvables (${missing.join(', ')}). Intitulés lus : ${header.slice(0, 12).join(' | ')}…`);
  const last = (r, k) => (col[k].length ? r[col[k][col[k].length - 1]] : undefined);
  const out = [];
  const seen = new Set();
  for (const r of body) {
    const utc = parseExportDate(r[col.date[0]]);
    if (!Number.isFinite(utc)) continue;
    const type = sportTypeOf(r[col.type[0]]);
    const elapsed = num(last(r, 'elapsed')) || 0;
    const moving = num(last(r, 'moving')) || elapsed;
    let dist = num(last(r, 'distance'));
    // une seule colonne de distance : en kilomètres dans l'export (valeurs courtes), en mètres sinon
    if (col.distance.length === 1 && Number.isFinite(dist) && dist < 1000) dist *= 1000;
    dist = Number.isFinite(dist) ? dist : 0;
    const speed = num(last(r, 'avgSpeed'));
    let id = num(r[col.id[0]]);
    if (!Number.isFinite(id)) id = Math.abs([...`${utc}${r[col.name[0]] || ''}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7));
    if (seen.has(id)) continue;
    seen.add(id);
    const hr = num(last(r, 'avgHr'));
    out.push(normalize({
      id,
      name: (col.name.length && r[col.name[0]]) || 'Sans titre',
      sport_type: type,
      start_date_local: localIso(utc),
      distance: dist,
      moving_time: moving,
      elapsed_time: elapsed || moving,
      total_elevation_gain: num(last(r, 'elev')) || 0,
      average_speed: Number.isFinite(speed) && speed > 0 ? speed : moving > 0 ? dist / moving : 0,
      max_speed: num(last(r, 'maxSpeed')) || 0,
      average_heartrate: hr > 0 ? hr : 0,
      max_heartrate: num(last(r, 'maxHr')) || 0,
      average_watts: num(last(r, 'avgWatts')) || 0,
      weighted_average_watts: num(last(r, 'np')) || 0,
      average_cadence: num(last(r, 'cadence')) || 0,
      commute: /^(1|true|oui|yes)$/i.test(String(last(r, 'commute') ?? '').trim()),
      gear_id: (last(r, 'gear') || '').trim() ? `imp:${last(r, 'gear').trim()}` : null,
      kudos_count: 0,
      map: { summary_polyline: '' },
    }));
  }
  if (!out.length) throw new Error('Aucune activité lisible dans ce fichier (dates non reconnues).');
  return out;
}

// Fichier choisi par l'utilisateur : archive .zip ou activities.csv.
export async function readArchive(file) {
  if (/\.csv$/i.test(file.name)) return activitiesFromCsv(await file.text());
  const entries = await readZip(file);
  const e = entries.find((x) => /(^|\/)activities\.csv$/i.test(x.name));
  if (!e) throw new Error('activities.csv est introuvable dans cette archive : choisis le ZIP envoyé par Strava.');
  return activitiesFromCsv(new TextDecoder().decode(await e.read()));
}
