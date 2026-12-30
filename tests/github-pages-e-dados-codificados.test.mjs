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

test("the coded O.S. and matrículas still match the real ones through their keys", async () => {
  const [dashboard, terms] = await Promise.all([read("app/dashboard-client.tsx"), read("lib/non-billing-terms.ts")]);
  assert.match(dashboard, /FORM_ADDRESS_FIX_CODES\.includes\(attendanceUserCode\(matricula\)\)/);
  assert.match(terms, /super\.has\(os\) \|\| NON_BILLING_TERM_KEYS\.has\(codedKey\(os\)\)/);
  const h = loadDashboardHelpers(["attendanceUserCode"]);
  // A mesma conta nos dois lugares (base 36 no painel, base 16 na lista de termos).
  assert.equal(parseInt(h.attendanceUserCode("9000001"), 36), parseInt(codedKey("9000001"), 16));
});
