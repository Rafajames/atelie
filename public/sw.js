// Service worker do Ateliê: o jogo funciona offline e se atualiza sozinho.
// A página vem sempre da rede quando há internet, então a versão nova chega na
// próxima abertura. O resto fica em cache: os arquivos do build têm hash no nome
// e os modelos, obras e cenário são pedidos com ?v=versão.
const VERSAO = new URL(self.location.href).searchParams.get('v') || '0';
const CACHE = 'atelie-' + VERSAO;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'])));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('atelie-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) (await caches.open(CACHE)).put('./', res.clone());
        return res;
      } catch {
        return (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }
  // Quem pede sem cache (a página conferindo se há versão nova) vai direto à rede.
  if (req.cache === 'no-store') return;
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.status === 200) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  })());
});

// A página avisa quais arquivos ainda não pediu, para o jogo inteiro abrir sem internet.
self.addEventListener('message', e => {
  if (e.data?.tipo !== 'guardar') return;
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const u of e.data.arquivos) if (!(await c.match(u))) await c.add(u).catch(() => {});
  })());
});
