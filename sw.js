// Gjør at appen virker uten nett. Filene hentes alltid ferske når nettet er der, kopien brukes ellers.
// Lydpakkene er store og endres nesten aldri, så de hentes bare én gang. Endres en av dem, må tallet i SOUNDS økes.
const APP = 'beatlab-app', SOUNDS = 'beatlab-lyder-1';
const FILES = ['./', 'app.js', 'audio.js', 'style.css', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png'];
const PACKS = ['acoustic', 'brass', 'choir', 'ebass', 'grand', 'guitar', 'marimba', 'orchhit', 'rhodes', 'rockgtr', 'sax', 'shaku', 'slap', 'strings', 'tr808', 'tr909'].map(x => `sounds/${x}.js`);
const fresh = url => new Request(url, { cache: 'no-cache' });

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(Promise.all(FILES.map(p => fetchAndStore(p))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Andre sider på samme adresse kan ha egne lagre, så bare våre gamle ryddes bort
  for (const k of await caches.keys()) if (k.startsWith('beatlab-') && k !== APP && k !== SOUNDS) await caches.delete(k);
  await self.clients.claim();
})()));

// Henter en fil og lagrer den. Er den endret, kjører sidene som alt er åpne en gammel versjon, og får beskjed.
// upToDate er siden som akkurat nå laster den nye filen, og som derfor ikke trenger beskjeden
async function fetchAndStore(path, upToDate) {
  const res = await fetch(fresh(path));
  if (!res.ok) throw new Error(res.status);
  const cache = await caches.open(APP), old = await cache.match(path);
  const changed = !!old && !same(await old.arrayBuffer(), await res.clone().arrayBuffer());
  if (!old || changed) await cache.put(path, res.clone());
  if (changed) for (const c of await self.clients.matchAll({ includeUncontrolled: true })) if (c.id !== upToDate?.()) c.postMessage('ny-versjon');
  return { res, changed };
}
function same(a, b) {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}
self.addEventListener('message', e => {
  if (e.data === 'se-etter-ny') e.waitUntil(Promise.all(FILES.map(p => fetchAndStore(p))).then(
    all => { if (!all.some(x => x.changed)) e.source.postMessage('ingen-ny'); },
    () => e.source.postMessage('ingen-kontakt')));
});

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
  let usedSaved = false;
  const net = fetchAndStore(path, () => usedSaved ? null : e.clientId || e.resultingClientId).then(x => x.res);
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(path);
  if (!saved) return net;
  // Med svært dårlig dekning er det bedre å starte med kopien enn å vente
  // Har én fil ventet forgjeves, slipper de neste å gjøre det
  if (Date.now() < slowUntil) { usedSaved = true; return saved; }
  return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(() => { slowUntil = Date.now() + 15000; usedSaved = true; r(saved); }, 4000))]);
}
