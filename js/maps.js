// Leaflet chargé à la demande (CDN) + fond de carte OpenStreetMap (adouci en clair, inversé en sombre).
let promise = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (promise) return promise;
  promise = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
    js.onload = () => resolve(window.L);
    js.onerror = () => {
      promise = null;
      reject(new Error('Impossible de charger la carte.'));
    };
    document.head.append(js);
  });
  return promise;
}

const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
};

export async function createMap(el, opts = {}) {
  const L = await loadLeaflet();
  const map = L.map(el, { preferCanvas: true, zoomControl: true, attributionControl: true, ...opts });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: isDark() ? 'tiles-dark' : 'tiles-soft',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return { L, map };
}
