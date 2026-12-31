// Painel offline (pedido do usuário, 30/10/2026: "notei que o painel executivo ele fica offline quando estou
// sem internet" e, entre as ideias, "Pode fazer a opção 1"). Este service worker guarda no navegador uma cópia
// da última versão do painel para ele abrir sem internet.
//
// A regra é uma só: COM INTERNET, TUDO VEM DA REDE, como antes (a versão nova sempre ganha, e o HTML continua
// sem cache do navegador); a cópia guardada só é usada quando a rede FALHA. Uma resposta da rede com erro
// (500, redirecionamento do login) passa como veio: a cópia não a substitui.
//
// O que é guardado: a página e os arquivos dela (JavaScript, CSS, a biblioteca do Excel, os ícones). Nunca as
// planilhas (o painel as lê da pasta do OneDrive, no próprio computador) nem nada de /api/ (aviso de
// atualização e trocas de matrícula, que continuam indo à rede e já sabem ficar pendentes sem internet).
//
// A página só é trocada na cópia quando TODOS os arquivos dela foram guardados; senão fica a versão anterior
// inteira (uma página nova sem os arquivos dela não abriria offline). Os arquivos de versões antigas saem
// quando a página nova entra (o Next dá nome novo a cada arquivo a cada versão).

const CACHE_PREFIX = "painel-offline-";
const CACHE_NAME = `${CACHE_PREFIX}v1`;
// "/" em produção; com o painel num subcaminho (GitHub Pages), o subcaminho.
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const PAGE_KEY = SCOPE_PATH;
const ASSET_LIST_KEY = `${SCOPE_PATH}__painel-offline-arquivos`;
const EXTRA_FILES = [
  "vendor/xlsx.full.min.js",
  "leitor.worker.js",
  "favicon.svg",
  "favicon-leste.svg",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
].map((file) => SCOPE_PATH + file);

function sameOriginPath(input) {
  const url = new URL(input, self.location.origin);
  return url.origin === self.location.origin ? url.pathname + url.search : null;
}

function shouldHandle(request) {
  if (request.method !== "GET") return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  return !url.pathname.startsWith(`${SCOPE_PATH}api/`);
}

// Os arquivos do Next que a página carrega: <script src="…"> e <link href="…"> (CSS, preload, fontes).
function assetPathsFromHtml(html) {
  const paths = new Set();
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)) {
    const path = sameOriginPath(match[1].replace(/&amp;/g, "&"));
    if (path?.startsWith(`${SCOPE_PATH}_next/`)) paths.add(path);
  }
  return [...paths].sort();
}

async function readAssetList(cache) {
  const saved = await cache.match(ASSET_LIST_KEY);
  if (!saved) return [];
  try {
    return await saved.json();
  } catch {
    return [];
  }
}

// Guarda um arquivo que ainda não está na cópia (os do Next nunca mudam de conteúdo sem mudar de nome; a
// biblioteca do Excel e os ícones são atualizados quando a página os pede com internet, em handleFile).
async function saveMissing(cache, path) {
  if (await cache.match(path)) return;
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`Não foi possível guardar ${path} (${response.status}).`);
  await cache.put(path, response);
}

// Troca a página da cópia pela que veio da rede, se todos os arquivos dela couberem na cópia.
async function savePage(response) {
  const cache = await caches.open(CACHE_NAME);
  const html = await response.clone().text();
  const assets = assetPathsFromHtml(html);
  await Promise.all(assets.map((path) => saveMissing(cache, path)));
  // A biblioteca do Excel e os ícones também vão, mas a falta de um deles não segura a página.
  await Promise.allSettled(EXTRA_FILES.map((path) => saveMissing(cache, path)));
  const previous = await readAssetList(cache);
  await cache.put(PAGE_KEY, response);
  await cache.put(
    ASSET_LIST_KEY,
    new Response(JSON.stringify(assets), { headers: { "content-type": "application/json" } }),
  );
  if (previous.join("\n") === assets.join("\n")) return;
  const keep = new Set(assets);
  for (const request of await cache.keys()) {
    const path = sameOriginPath(request.url);
    if (path?.startsWith(`${SCOPE_PATH}_next/`) && !keep.has(path)) await cache.delete(request);
  }
}

function offlineWithoutCopy() {
  return new Response(
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Painel Executivo sem internet</title>' +
      '<body style="font-family:system-ui,sans-serif;padding:32px;color:#0B3B66">' +
      "<h1>Sem internet</h1><p>Este computador ainda não tem a cópia do painel. Abra o painel uma vez com " +
      "internet; depois disso ele abre também sem internet.</p></body></html>",
    { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

async function handlePage(event) {
  let response;
  try {
    response = await fetch(event.request);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(PAGE_KEY)) ?? offlineWithoutCopy();
  }
  if (response.ok && (response.headers.get("content-type") ?? "").includes("text/html"))
    event.waitUntil(savePage(response.clone()).catch(() => {}));
  return response;
}

async function handleFile(event) {
  let response;
  try {
    response = await fetch(event.request);
  } catch (error) {
    const cache = await caches.open(CACHE_NAME);
    const saved = await cache.match(event.request);
    if (saved) return saved;
    throw error;
  }
  if (response.ok && response.type === "basic") {
    const copy = response.clone();
    event.waitUntil(
      caches
        .open(CACHE_NAME)
        .then((cache) => cache.put(event.request, copy))
        .catch(() => {}),
    );
  }
  return response;
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    fetch(PAGE_KEY, { cache: "no-store" })
      .then((response) =>
        response.ok && (response.headers.get("content-type") ?? "").includes("text/html")
          ? savePage(response)
          : undefined,
      )
      .catch(() => {}),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  if (!shouldHandle(event.request)) return;
  event.respondWith(event.request.mode === "navigate" ? handlePage(event) : handleFile(event));
});
