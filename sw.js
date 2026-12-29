// Service worker: the cache answers first, the network revalidates in the background (see /sw-core.js).
const CACHE = 'stride-v10';
importScripts('/sw-core.js');
makeWorker({ cache: CACHE, prefix: '', entry: '/' });
