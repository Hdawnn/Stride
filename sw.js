// Service worker : le cache répond tout de suite, le réseau revalide en arrière-plan (voir /sw-core.js).
const CACHE = 'stride-v5';
importScripts('/sw-core.js');
makeWorker({ cache: CACHE, prefix: 'stride-', entry: '/' });
