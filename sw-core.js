// Cœur commun des service workers (mise en cache).
//
// Le cache répond tout de suite ; le réseau revalide en arrière-plan (requête conditionnelle,
// 304 si rien n'a changé). Quand un fichier a changé (ETag différent), tout le cache est
// reconstruit depuis la page d'entrée : la prochaine ouverture reçoit une version complète et
// cohérente, sans mélange d'anciens et de nouveaux modules.
// Hors ligne : le cache sert de secours, comme avant.
/* global importScripts */
self.makeWorker = function makeWorker({ cache: CACHE, prefix, entry, own = () => true, extra = [] }) {
  const base = new URL(entry, self.location.origin);
  const checked = new Map();
  let warming = null;
  let lastRebuild = 0;
  let gate = null;

  // Exécute fn sur chaque élément, avec au plus n opérations en parallèle.
  const pool = async (items, n, fn) => {
    const it = items[Symbol.iterator]();
    await Promise.all(Array.from({ length: n }, async () => { for (const x of it) await fn(x); }));
  };
  // Les vérifications attendent que la page ait fini de démarrer : ses propres requêtes passent d'abord.
  const afterBoot = () => (gate ||= new Promise((ok) => setTimeout(() => { gate = null; ok(); }, 1200)));

  // Remplit le cache à partir de la page d'entrée : elle-même, ses feuilles de style, ses
  // scripts et ses modulepreload. Le reste est mis en cache à la première utilisation.
  async function precache(rebuild) {
    const page = await fetch(base.href, { cache: 'reload' });
    if (!page.ok || page.redirected) return;
    const html = await page.clone().text();
    const urls = new Set();
    for (const [tag] of html.matchAll(/<(?:link|script)\b[^>]*>/g)) {
      const href = /(?:href|src)="([^"]+)"/.exec(tag)?.[1];
      if (!href) continue;
      const rel = /rel="([^"]+)"/.exec(tag)?.[1] || '';
      if (tag.startsWith('<script') || /preload|stylesheet|manifest|icon/.test(rel)) urls.add(new URL(href, base).href);
    }
    for (const x of extra) urls.add(new URL(x, base).href);
    if (rebuild) await caches.delete(CACHE);
    const cache = await caches.open(CACHE);
    await cache.put(base.href, page);
    await pool([...urls].filter((u) => new URL(u).origin === self.location.origin && u !== base.href), 6, async (u) => {
      try {
        const r = await fetch(u, { cache: 'reload' });
        if (r.ok && !r.redirected) await cache.put(u, r);
      } catch {}
    });
  }

  const rebuild = () => {
    // Au plus une reconstruction par minute, au cas où un ETag changerait sans cesse.
    if (warming || Date.now() - lastRebuild < 60000) return warming || Promise.resolve();
    lastRebuild = Date.now();
    warming = precache(true).catch(() => {}).finally(() => (warming = null));
    return warming;
  };

  const changed = (a, b) => {
    const [ea, eb] = [a.headers.get('etag'), b.headers.get('etag')];
    if (ea && eb) return ea !== eb;
    const [la, lb] = [a.headers.get('last-modified'), b.headers.get('last-modified')];
    return Boolean(la && lb && la !== lb);
  };

  // Les vérifications passent une par une (3 en parallèle) : jamais de rafale de requêtes au démarrage.
  const slots = { n: 0, wait: [] };
  const acquire = () => (slots.n < 3 ? (slots.n++, Promise.resolve()) : new Promise((ok) => slots.wait.push(ok)));
  const release = () => (slots.wait.length ? slots.wait.shift()() : slots.n--);

  async function revalidate(url, hit) {
    const now = Date.now();
    if (now - (checked.get(url) || 0) < 60000) return;
    checked.set(url, now);
    await afterBoot();
    await acquire();
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (res.ok && !res.redirected && changed(hit, res)) await rebuild();
    } catch {} finally {
      release();
    }
  }

  async function answer(e, r, u) {
    const nav = r.mode === 'navigate';
    const cache = await caches.open(CACHE);
    // Une navigation avec paramètres (?code=… au retour de Strava) reçoit la même page statique.
    const hit = await cache.match(r, { ignoreSearch: nav });
    if (hit) {
      e.waitUntil(revalidate(nav ? u.origin + u.pathname : u.href, hit.clone()));
      return hit;
    }
    try {
      const res = await fetch(r);
      if (res.ok && !res.redirected && !(nav && u.search)) {
        const copy = res.clone();
        e.waitUntil(cache.put(r, copy).catch(() => {}));
      }
      return res;
    } catch {
      return (nav ? await cache.match(base.href) : null) || new Response('Hors ligne', { status: 503 });
    }
  }

  self.addEventListener('install', (e) => {
    self.skipWaiting();
    e.waitUntil(precache(false).catch(() => {}));
  });
  self.addEventListener('activate', (e) =>
    e.waitUntil(
      (async () => {
        for (const k of await caches.keys()) if (k.startsWith(prefix) && k !== CACHE) await caches.delete(k);
        await self.clients.claim();
      })()
    )
  );
  self.addEventListener('fetch', (e) => {
    const r = e.request;
    const u = new URL(r.url);
    if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.startsWith('/api/') || r.headers.has('range') || !own(u)) return;
    e.respondWith(answer(e, r, u));
  });
};
