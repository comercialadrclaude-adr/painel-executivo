// A pasta vem da Central de links (pedido do usuário, 30/12/2026): sem "Conectar pasta" nem "Trocar pasta" no painel, a
// subpasta é achada pelo nome, e embaixo do nome aparece a data do arquivo mais recente carregado.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import "../lib/pasta-do-painel.js";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const modulo = await readFile(new URL("../lib/pasta-do-painel.js", import.meta.url), "utf8");
const P = globalThis.PastaDoPainel;
const pasta = (name, ...filhos) => ({ kind: "directory", name, async *entries() { for (const f of filhos) yield [f.name, f]; } });

test("the folder comes from the Central de links, with no folder picker in the dashboard", () => {
  assert.doesNotMatch(dashboard, /showDirectoryPicker|webkitdirectory|Conectar pasta|Trocar pasta/);
  assert.match(modulo, /BANCO = "aguas_central_pasta", LOJA = "pasta", CHAVE = "raiz"/);
  assert.match(modulo, /indexedDB\.open\(BANCO, 1\)/);
  // A pasta que o painel guardava antes é só reserva: a da Central vem primeiro.
  const raiz = dashboard.slice(dashboard.indexOf("async function getRootDirectoryHandle()"));
  assert.match(raiz.slice(0, 400), /raizDaCentral\(\)[\s\S]*if \(central\) return central;[\s\S]*getSavedDirectoryHandle\(\)/);
});

test("the panel folder is found by name, and the Book Executivo DRE is not mistaken for it", async () => {
  const acha = async (raiz) => (await P.acha(raiz, "executivo"))?.caminho;
  assert.equal(await acha(pasta("OneDrive", pasta("Book Executivo DRE"), pasta("Painel Executivo Interior"))), "Painel Executivo Interior");
  assert.equal(await acha(pasta("OneDrive", pasta("Interior", pasta("Dashboard Executivo Interior")))), "Interior/Dashboard Executivo Interior");
  assert.equal(await acha(pasta("Dashboard Executivo Interior", pasta("Leste"))), "");
  assert.equal(await acha(pasta("OneDrive", pasta("Book Executivo DRE"))), undefined);
});

test("a renamed folder keeps the monthly closing saved under the old name", () => {
  const bloco = dashboard.slice(dashboard.indexOf("function carryClosedImplantationSnapshots("), dashboard.indexOf("function saveClosedImplantationSnapshots("));
  assert.match(bloco, /if \(saved && !window\.localStorage\.getItem\(to\)\) window\.localStorage\.setItem\(to, saved\);/);
  assert.doesNotMatch(bloco, /removeItem/);
  assert.match(dashboard, /carryClosedImplantationSnapshots\(existing\.meta\?\.rootName \?\? "", rootName, region\);/);
});

test("the date of the newest loaded file is shown below the dashboard name", () => {
  assert.match(dashboard, /<\/h1>\s*\{store\.newestFile \? \(\s*<p\s*id="dadosAtualizados"/);
  assert.deepEqual(P.maisRecente([{ nome: "a/x.xlsx", modificado: 5 }, { nome: "b/y.xlsx", modificado: 9 }]), { quando: 9, nome: "y.xlsx" });
});
