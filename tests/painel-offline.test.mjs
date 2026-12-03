import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

// Painel offline (pedido do usuário, 30/10/2026: "notei que o painel executivo ele fica offline quando estou sem
// internet" e "Pode fazer a opção 1"): public/sw.js guarda uma cópia da última versão do painel. Com internet tudo
// vem da rede, como antes; a cópia só entra quando a rede falha. Aqui o sw.js de verdade roda num contexto com a
// rede e o Cache Storage simulados.

const ORIGIN = "https://painel.test";
const swSource = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const manifest = JSON.parse(await readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));

const html = (...files) =>
  `<!DOCTYPE html><html><head>${files
    .map((file) => (file.endsWith(".css") ? `<link rel="stylesheet" href="/_next/static/css/${file}"/>` : `<script src="/_next/static/chunks/${file}" async=""></script>`))
    .join("")}</head><body><h1>painel</h1><script>self.__next_f.push([1,"src=\\"/_next/static/chunks/nao-e-tag.js\\""])</script></body></html>`;
const asset = (file) => (file.endsWith(".css") ? `/_next/static/css/${file}` : `/_next/static/chunks/${file}`);

class FakeCache {
  constructor() {
    this.entries = new Map();
  }
  key(request) {
    return new URL(typeof request === "string" ? request : request.url, ORIGIN).href;
  }
  async match(request) {
    return this.entries.get(this.key(request))?.clone();
  }
  async put(request, response) {
    this.entries.set(this.key(request), response);
  }
  async delete(request) {
    return this.entries.delete(this.key(request));
  }
  async keys() {
    return [...this.entries.keys()].map((url) => ({ url }));
  }
  paths() {
    return [...this.entries.keys()].map((url) => new URL(url).pathname).sort();
  }
}

// Um navegador com o sw.js instalado: rede (com ou sem internet), Cache Storage e os eventos.
function browser() {
  const listeners = {};
  const stores = new Map();
  const network = { online: true, routes: new Map(), requests: [] };
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new FakeCache());
      return stores.get(name);
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name) {
      return stores.delete(name);
    },
  };
  async function fetch(input) {
    const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
    network.requests.push(url.pathname + url.search);
    if (!network.online) throw new TypeError("Failed to fetch");
    const route = network.routes.get(url.pathname);
    if (!route) return new Response("nf", { status: 404 });
    return route();
  }
  const self = {
    registration: { scope: `${ORIGIN}/` },
    location: { origin: ORIGIN },
    addEventListener: (type, listener) => (listeners[type] = listener),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  vm.runInNewContext(swSource, { self, caches, fetch, Response, URL, console });

  const serve = (path, body, type = "application/javascript", status = 200) =>
    network.routes.set(path, () => new Response(body, { status, headers: { "content-type": type } }));
  const publish = (...files) => {
    serve("/", html(...files), "text/html; charset=utf-8");
    for (const file of files) serve(asset(file), `conteúdo de ${file}`, file.endsWith(".css") ? "text/css" : "application/javascript");
  };
  async function extendable(type) {
    const waits = [];
    listeners[type]({ waitUntil: (promise) => waits.push(promise) });
    await Promise.all(waits);
  }
  // Um pedido da página; devolve null quando o service worker não responde (vai direto à rede).
  async function request(path, { mode = "no-cors", method = "GET", origin = ORIGIN } = {}) {
    let responded = null;
    const waits = [];
    listeners.fetch({
      request: { url: origin + path, method, mode },
      respondWith: (promise) => (responded = promise),
      waitUntil: (promise) => waits.push(promise),
    });
    if (!responded) return null;
    const response = await responded;
    await Promise.all(waits);
    return response;
  }
  return {
    network,
    serve,
    publish,
    install: () => extendable("install"),
    activate: () => extendable("activate"),
    navigate: (path = "/") => request(path, { mode: "navigate" }),
    request,
    cache: () => caches.open("painel-offline-v1"),
    stores,
  };
}

test("a instalação guarda a página e todos os arquivos dela, e sem internet o painel abre pela cópia", async () => {
  const b = browser();
  b.publish("app-1.js", "main-1.js", "estilo-1.css");
  b.serve("/vendor/xlsx.full.min.js", "biblioteca do Excel");
  await b.install();
  await b.activate();
  const cache = await b.cache();
  for (const path of ["/", asset("app-1.js"), asset("main-1.js"), asset("estilo-1.css"), "/vendor/xlsx.full.min.js"])
    assert.ok(cache.paths().includes(path), `faltou guardar ${path}`);
  // O texto "src=..." de dentro de um <script> não é arquivo da página.
  assert.ok(!cache.paths().includes(asset("nao-e-tag.js")));

  b.network.online = false;
  // O endereço que o painel usa ao abrir (?_appv=…) também cai na cópia.
  const offlinePage = await b.navigate("/?_appv=2026-10-30-painel-offline");
  assert.equal(offlinePage.status, 200);
  assert.equal(await offlinePage.text(), html("app-1.js", "main-1.js", "estilo-1.css"));
  assert.equal(await (await b.request(asset("main-1.js"))).text(), "conteúdo de main-1.js");
  assert.equal(await (await b.request("/vendor/xlsx.full.min.js")).text(), "biblioteca do Excel");
});

test("com internet tudo vem da rede: a versão nova aparece na hora, vira a cópia e a cópia antiga sai", async () => {
  const b = browser();
  b.publish("app-1.js", "estilo-1.css");
  await b.install();

  b.publish("app-2.js", "estilo-2.css");
  const online = await b.navigate("/?_appv=nova");
  assert.equal(await online.text(), html("app-2.js", "estilo-2.css"), "com internet a página é a da rede");
  const cache = await b.cache();
  assert.ok(cache.paths().includes(asset("app-2.js")) && cache.paths().includes(asset("estilo-2.css")));
  assert.ok(!cache.paths().includes(asset("app-1.js")) && !cache.paths().includes(asset("estilo-1.css")), "os arquivos da versão anterior saem");

  // Um arquivo pedido com internet também vem da rede, mesmo já estando na cópia.
  b.serve(asset("app-2.js"), "app-2 corrigido");
  assert.equal(await (await b.request(asset("app-2.js"))).text(), "app-2 corrigido");

  b.network.online = false;
  assert.equal(await (await b.navigate()).text(), html("app-2.js", "estilo-2.css"));
});

test("se um arquivo da versão nova não pôde ser guardado, a cópia continua inteira na versão anterior", async () => {
  const b = browser();
  b.publish("app-1.js");
  await b.install();

  b.serve("/", html("app-3.js"), "text/html; charset=utf-8"); // app-3.js não existe na rede (404)
  const online = await b.navigate();
  assert.equal(await online.text(), html("app-3.js"), "com internet a página é a da rede, como antes");

  b.network.online = false;
  assert.equal(await (await b.navigate()).text(), html("app-1.js"), "sem internet abre a versão anterior, que está inteira");
  assert.equal(await (await b.request(asset("app-1.js"))).text(), "conteúdo de app-1.js");
});

test("uma resposta da rede com erro passa como veio, e a cópia não muda", async () => {
  const b = browser();
  b.publish("app-1.js");
  await b.install();

  b.serve("/", "erro no servidor", "text/html", 500);
  const response = await b.navigate();
  assert.equal(response.status, 500);
  b.network.online = false;
  assert.equal(await (await b.navigate()).text(), html("app-1.js"));
});

test("o service worker não toca em /api/, em pedidos que não são GET nem em outros sites", async () => {
  const b = browser();
  b.publish("app-1.js");
  await b.install();
  assert.equal(await b.request("/api/dashboard-update"), null);
  assert.equal(await b.request("/api/matriculas-editadas"), null);
  assert.equal(await b.request("/api/matriculas-editadas", { method: "POST" }), null);
  assert.equal(await b.request("/", { method: "POST", mode: "navigate" }), null);
  assert.equal(await b.request("/biblioteca.js", { origin: "https://cdn.exemplo.com" }), null);
  // Nada de /api/ entra na cópia.
  assert.ok(!(await b.cache()).paths().some((path) => path.startsWith("/api/")));
});

test("sem internet e ainda sem cópia, a página explica o que fazer", async () => {
  const b = browser();
  b.network.online = false;
  const response = await b.navigate();
  assert.equal(response.status, 503);
  assert.match(await response.text(), /Abra o painel uma vez com internet/);
});

test("a ativação apaga cópias de outra versão do service worker, e só elas", async () => {
  const b = browser();
  await (b.stores.set("painel-offline-v0", new FakeCache()), b.activate());
  assert.deepEqual([...b.stores.keys()].filter((key) => key.startsWith("painel-offline-")), []);
  b.publish("app-1.js");
  await b.install();
  await b.activate();
  assert.deepEqual([...b.stores.keys()], ["painel-offline-v1"]);
});

test("a página registra o sw.js e deixa de apagar a cópia offline; os outros caches seguem sendo apagados", async () => {
  const script = page.slice(page.indexOf('<Script id="dashboard-cache-reset"'), page.indexOf("</Script>"));
  assert.match(script, /const offlineWorker = "\$\{basePath\}\/sw\.js"/);
  assert.match(script, /navigator\.serviceWorker\.register\(offlineWorker, \{ scope: "\$\{basePath\}\/" \}\)/);
  assert.match(script, /\.filter\(\(key\) => !key\.startsWith\("painel-offline-"\)\)\s*\.map\(\(key\) => caches\.delete\(key\)\)/);
  // Os service workers que não são o do painel offline continuam sendo removidos.
  assert.match(script, /new URL\(worker\.scriptURL\)\.pathname !== offlineWorker/);
  assert.match(script, /\.map\(\(item\) => item\.unregister\(\)\)/);
  // O recarregamento por versão (_appv) continua.
  assert.match(script, /url\.searchParams\.set\("_appv", version\)/);
  assert.match(swSource, /const CACHE_PREFIX = "painel-offline-";/);
});

test("o painel pode ser instalado como aplicativo e avisa quando está sem internet", async () => {
  assert.match(layout, /manifest: `\$\{basePath\}\/manifest\.webmanifest`/);
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.display, "standalone");
  for (const icon of manifest.icons)
    assert.ok((await stat(new URL(`../public/${icon.src}`, import.meta.url))).size > 0, `falta o ícone ${icon.src}`);
  assert.match(dashboard, /setOffline\(!navigator\.onLine\)/);
  assert.match(dashboard, /window\.addEventListener\("offline", updateOffline\)/);
  assert.match(dashboard, /data-offline\s*>\s*Sem internet · usando a cópia guardada do painel/);
});

test("a mudança visível sobe o APP_BUILD e está registrada no CLAUDE.md", async () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  assert.match(claude, /Painel offline \(30\/10\/2026\)/);
});
