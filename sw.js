// Funciona sem internet: guarda os arquivos do app no aparelho. Mudou um arquivo? Suba a VERSAO.
const VERSAO = "island-v9";
const ARQUIVOS = ["./", "index.html", "app.css", "app.js", "dados.js", "pagamentos.js", "relatorio.js", "logo_island.png", "manifest.webmanifest",
  "island_menu_branco.png", "icone_island.png", "icone_island.svg",
  "fontes/Archivo-Regular.ttf", "fontes/Archivo-Medium.ttf",
  ...["painel", "entradas", "saidas", "reembolso", "absolutos", "alimentacao", "estrutura", "arbitragem",
    "professores", "equipes", "funcionarios", "eventos", "menu", "fechar", "lupa"].map(n => `icones/${n}.svg`)];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks =>
  Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// rede primeiro (pega a versão nova quando há internet); sem rede, usa a cópia guardada
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
