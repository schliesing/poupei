// PouPei — service worker: funciona offline e mostra lembretes guardados pela página.
const VERSAO = 'poupei-v22';
const ARQUIVOS = [
  './', './index.html', './styles.css', './app.js', './manifest.json', './vendor/xlsx.full.min.js',
  './icons/logo.webp', './icons/heroi.webp', './pub/img/ilu-assinar.webp',
  './icons/3d/agua.webp',
  './icons/3d/alarme.webp',
  './icons/3d/alvo.webp',
  './icons/3d/broto.webp',
  './icons/3d/bussola.webp',
  './icons/3d/caixa.webp',
  './icons/3d/calendario.webp',
  './icons/3d/carro.webp',
  './icons/3d/cartao.webp',
  './icons/3d/carteira.webp',
  './icons/3d/casa.webp',
  './icons/3d/check.webp',
  './icons/3d/cofrinho.webp',
  './icons/3d/dinheiro.webp',
  './icons/3d/engrenagem.webp',
  './icons/3d/escudo.webp',
  './icons/3d/estrela.webp',
  './icons/3d/festa.webp',
  './icons/3d/fogo.webp',
  './icons/3d/foguete.webp',
  './icons/3d/grafico.webp',
  './icons/3d/internet.webp',
  './icons/3d/livros.webp',
  './icons/3d/luz.webp',
  './icons/3d/mercado.webp',
  './icons/3d/moedas.webp',
  './icons/3d/planilha.webp',
  './icons/3d/presente.webp',
  './icons/3d/saude.webp',
  './icons/3d/sino.webp',
  './icons/3d/trofeu.webp',
  './icons/3d/tv.webp'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO && k !== 'cofre-dados').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Imagens, ícones, fontes e a biblioteca do Excel: usa a cópia do aparelho (abre na hora) e atualiza em segundo plano.
// Página, código e estilos: rede primeiro, para pegar versões novas; sem internet, usa a cópia.
const ESTATICO = /\.(webp|png|jpg|svg|ico|woff2?)$|\/vendor\/|fonts\.(googleapis|gstatic)\.com/;
function guardar(req, resp) {
  if (resp && resp.ok && !resp.redirected && (resp.type === 'basic' || resp.type === 'cors')) { const c = resp.clone(); caches.open(VERSAO).then((x) => x.put(req, c)); }
  return resp;
}
self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  // Login (/oauth2/), entrar, área do dono, dados e páginas públicas passam direto, sem cache.
  // Ícones de instalação e manifesto vão sempre direto ao servidor (o iPhone precisa da versão real).
  if (e.request.method !== 'GET' || /__lembretes|\/oauth2\/|\/entrar\/|\/admin\/|\/api\/|apple-touch|favicon|manifest\.json|\/icons\/(icon|pr)-|og-poupei/.test(url)) return;
  if (ESTATICO.test(url)) {
    e.respondWith(caches.match(e.request).then((cache) => {
      const rede = fetch(e.request).then((r) => guardar(e.request, r)).catch(() => cache);
      return cache || rede;
    }));
    return;
  }
  e.respondWith(
    fetch(e.request).then((r) => guardar(e.request, r))
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});

// A página grava os lembretes pendentes em cache; aqui eles viram notificação.
async function mostrarLembretes() {
  const c = await caches.open('cofre-dados');
  const r = await c.match('./__lembretes');
  if (!r) return;
  const dados = await r.json();
  const hoje = new Date().toISOString().slice(0, 10);
  if (!dados.itens || !dados.itens.length || dados.avisadoEm === hoje) return;
  await self.registration.showNotification('PouPei', {
    body: dados.itens[0] + (dados.itens.length > 1 ? ` (+${dados.itens.length - 1})` : ''),
    icon: '/icons/pr-192.png', badge: '/icons/pr-192.png', tag: 'cofre-lembrete'
  });
  dados.avisadoEm = hoje;
  await c.put('./__lembretes', new Response(JSON.stringify(dados)));
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'cofre-lembretes') e.waitUntil(mostrarLembretes());
});

self.addEventListener('message', (e) => {
  if (e.data === 'lembrar-agora') e.waitUntil(mostrarLembretes());
});

// Lembrete vindo do servidor (Web Push).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'PouPei 🐷', {
    body: d.texto || 'Bora lançar os gastos de hoje?', icon: '/icons/pr-192.png', badge: '/icons/pr-192.png',
    tag: 'poupei-lembrete', renotify: false, data: { link: d.link || '/' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const aberto = cs.find((c) => new URL(c.url).origin === self.location.origin);
    if (aberto) { aberto.navigate(link).catch(() => {}); return aberto.focus(); }
    return self.clients.openWindow(link);
  }));
});
