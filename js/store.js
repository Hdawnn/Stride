// Cache local (IndexedDB) pour ne pas redemander tout l'historique à Strava à chaque visite.
const mem = { activities: new Map(), details: new Map(), meta: new Map() };
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('no idb'));
    const r = indexedDB.open('stride', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('activities', { keyPath: 'id' });
      d.createObjectStore('details', { keyPath: 'id' });
      d.createObjectStore('meta');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function run(store, mode, fn) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('abort'));
    });
  } catch {
    return undefined;
  }
}

export async function all(store) {
  const r = await run(store, 'readonly', (s) => s.getAll());
  return r || [...mem[store].values()];
}

export async function putMany(store, items) {
  items.forEach((i) => mem[store].set(i.id, i));
  await run(store, 'readwrite', (s) => {
    items.forEach((i) => s.put(i));
  });
}

export async function get(store, key) {
  const r = await run(store, 'readonly', (s) => s.get(key));
  return r ?? mem[store].get(key);
}

export async function clear(store) {
  mem[store].clear();
  await run(store, 'readwrite', (s) => s.clear());
}

export async function metaGet(key) {
  const r = await run('meta', 'readonly', (s) => s.get(key));
  return r ?? mem.meta.get(key);
}

export async function metaSet(key, value) {
  mem.meta.set(key, value);
  await run('meta', 'readwrite', (s) => s.put(value, key));
}

export async function removeMany(store, ids) {
  ids.forEach((id) => mem[store].delete(id));
  await run(store, 'readwrite', (s) => {
    ids.forEach((id) => s.delete(id));
  });
}
