// Leaflet chargé à la demande (CDN) + fond de carte OpenStreetMap (adouci en clair, inversé en sombre).
let promise = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (promise) return promise;
  promise = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
    css.integrity = 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H';
    css.crossOrigin = 'anonymous';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js';
    js.integrity = 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH';
    js.crossOrigin = 'anonymous';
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

const EXPAND_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';

// Bouton « agrandir » : mode 'full' = plein écran, 'tall' = carte plus haute sur toute la largeur.
export function addExpand(L, map, el, mode = 'full') {
  const cls = mode === 'full' ? 'map-full' : 'map-tall';
  let onKey = null;
  let btn;
  let slot = null;
  const off = () => set(false);
  const set = (on) => {
    // plein écran : la carte passe sous <body> (un parent animé ou flouté piégerait position: fixed)
    if (mode === 'full' && on && !slot) {
      slot = document.createComment('map');
      el.replaceWith(slot);
      document.body.append(el);
    } else if (mode === 'full' && !on && slot) {
      if (slot.parentNode) slot.replaceWith(el);
      else el.remove();
      slot = null;
    }
    el.classList.toggle(cls, on);
    btn.title = btn.ariaLabel = on ? 'Réduire la carte' : 'Agrandir la carte';
    btn.setAttribute('aria-label', btn.title);
    if (on && mode === 'full') {
      window.addEventListener('hashchange', off);
      onKey = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          set(false);
        }
      };
      document.addEventListener('keydown', onKey, true);
    } else if (onKey) {
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', off);
      onKey = null;
    }
    setTimeout(() => map.invalidateSize(), 60);
  };
  const Ctl = L.Control.extend({
    onAdd() {
      btn = L.DomUtil.create('button', 'map-fs');
      btn.type = 'button';
      btn.innerHTML = EXPAND_SVG;
      btn.title = 'Agrandir la carte';
      btn.setAttribute('aria-label', 'Agrandir la carte');
      L.DomEvent.disableClickPropagation(btn);
      L.DomEvent.on(btn, 'click', () => set(!el.classList.contains(cls)));
      return btn;
    },
  });
  new Ctl({ position: 'topright' }).addTo(map);
}
