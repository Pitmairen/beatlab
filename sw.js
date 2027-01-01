// Gjør at appen virker uten nett. Filene hentes alltid ferske når nettet er der, kopien brukes ellers.
// Lydpakkene er store og endres nesten aldri, så de hentes bare én gang. Endres en av dem, må tallet i SOUNDS økes.
const APP = 'beatlab-app', SOUNDS = 'beatlab-lyder-1';
const FILES = ['./', 'app.js', 'audio.js', 'style.css', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
const PACKS = ['acoustic', 'brass', 'choir', 'ebass', 'grand', 'guitar', 'rockgtr', 'strings', 'tr808', 'tr909'].map(x => `sounds/${x}.js`);
const fresh = url => new Request(url, { cache: 'no-cache' });

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(fresh))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Andre sider på samme adresse kan ha egne lagre, så bare våre gamle ryddes bort
  for (const k of await caches.keys()) if (k.startsWith('beatlab-') && k !== APP && k !== SOUNDS) await caches.delete(k);
  await self.clients.claim();
})()));

// Siden ber om lydpakkene når den er ferdig lastet, så de ikke forsinker oppstarten
self.addEventListener('message', e => {
  if (e.data === 'hent-lyder') e.waitUntil((async () => {
    const cache = await caches.open(SOUNDS);
    let added = 0;
    for (const p of PACKS) if (!await cache.match(p)) { await cache.add(p); added++; }
    if (added) e.source.postMessage('klar-uten-nett');
  })().catch(() => { /* mistet nettet; resten hentes neste gang */ }));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (PACKS.includes(path)) e.respondWith(sound(path));
  else if (path === 'index.html' || FILES.includes(path || './')) e.respondWith(appFile(e, path === 'index.html' ? './' : path || './'));
});
async function sound(path) {
  const cache = await caches.open(SOUNDS), hit = await cache.match(path);
  if (hit) return hit;
  const res = await fetch(path);
  if (res.ok) await cache.put(path, res.clone());
  return res;
}
let slowUntil = 0;
async function appFile(e, path) {
  const cache = await caches.open(APP);
  const net = fetch(fresh(path)).then(async res => {
    if (!res.ok) throw new Error(res.status);
    await cache.put(path, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(path);
  if (!saved) return net;
  // Med svært dårlig dekning er det bedre å starte med kopien enn å vente
  // Har én fil ventet forgjeves, slipper de neste å gjøre det
  if (Date.now() < slowUntil) return saved;
  return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(() => { slowUntil = Date.now() + 15000; r(saved); }, 4000))]);
}
