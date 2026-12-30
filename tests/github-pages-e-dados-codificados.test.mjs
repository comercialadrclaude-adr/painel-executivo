import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import { codedKey, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (30/12/2026): "Quero que abre pelo link do repositorio no main root quero que deixe as
// informações sensivel oculta mude para numeros e codigos".

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the root of the repository holds the compiled panel, of the same version as the code", async () => {
  const [index, page, list] = await Promise.all([read("index.html"), read("app/page.tsx"), read("pages-files.json")]);
  const build = page.match(/APP_BUILD = "([^"]+)"/)[1];
  assert.ok(index.includes(build), "rode npm run build:pages: a raiz está numa versão antiga do painel");
  await access(new URL("../.nojekyll", import.meta.url));
  assert.ok(JSON.parse(list).includes("index.html"));
  const files = [...index.matchAll(/(?:src|href)="\/painel-executivo\/([^"?]+)/g)].map((match) => match[1]);
  assert.ok(files.length > 5);
  for (const file of files) await access(new URL(`../${file}`, import.meta.url));
});

test("on the shared github.io address the panel only touches its own caches and service worker", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /if \(ownOrigin && "caches" in window\)/);
  assert.match(page, /if \(!ownOrigin && !item\.scope\.startsWith\(ownScope\)\) return false;/);
});

test("the Lagos team is recognized by the coded key, never by a name written in the code", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  assert.match(dashboard, /EXCLUDED_ATTENDANCE_USER_KEYS\.includes\(codedKey\(user\)\)/);
  const h = loadDashboardHelpers(["norm", "EXCLUDED_ATTENDANCE_USERS"]);
  assert.equal(h.EXCLUDED_ATTENDANCE_USERS.includes(h.norm("Colaborador Lagos Dois")), true);
  assert.equal(h.EXCLUDED_ATTENDANCE_USERS.includes("OUTRA PESSOA"), false);
  assert.equal(codedKey("COLABORADOR LAGOS UM"), "105a8bb69592a5");
});
