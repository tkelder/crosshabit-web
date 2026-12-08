import { defineConfig, type Plugin } from 'vite'
import preact from '@preact/preset-vite'

/**
 * Service worker voor offline gebruik: na de build schrijft deze plugin `sw.js` met de lijst van alle bestanden.
 * Nieuwe build = nieuwe cachenaam, dus de oude cache wordt opgeruimd en de nieuwe versie geladen.
 */
function serviceWorker(): Plugin {
  return {
    name: 'crosshabit-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', ...Object.keys(bundle).map(f => './' + f),
        './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/icon.svg', './fonts/caveat.ttf']
      const version = Date.now().toString(36)
      const src = `const CACHE = 'crosshabit-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then(r => r || fetch(e.request).catch(() => caches.match('./'))));
});
`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src })
    },
  }
}

// base './': de site werkt onder elk pad (tkelder.github.io/crosshabit-web/ en later techpainter.github.io/…)
export default defineConfig({
  base: './',
  plugins: [preact(), serviceWorker()],
  test: { environment: 'node' },
} as any)
