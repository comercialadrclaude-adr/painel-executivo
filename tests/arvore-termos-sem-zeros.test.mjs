import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (07/12/2026), com o print da árvore dos termos da aba Termos (Serviços 50 com 28 Sem Status e 22 Isento e
// as outras quatro situações em 0; VCG 1 com cinco zeros): "Quero que aplique a regra de que só aparece se tiver dados nas
// árvores de termos também. Veja que tem muito espaço zerado." A árvore da tela mostra só as frentes e as situações com algum
// termo; a conta (buildTermTree), a conferência e a árvore do PDF 2 não mudam.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const run = (code, require = () => ({})) => {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.exports;
};
const treeModule = run(await read("lib/term-tree.ts"));
const viewModule = run(await read("components/implantation-tree.tsx"), (name) => (name === "react" ? React : {}));
const { TermTreeView } = run(await read("components/term-tree.tsx"), (name) =>
  name === "@/components/implantation-tree" ? viewModule : name === "@/lib/term-tree" ? treeModule : {},
);
const dashboard = await read("app/dashboard-client.tsx");
const plain = (value) => JSON.parse(JSON.stringify(value));
const front = (overrides = {}) => ({
  total: 0, billed: 0, waitingOnTime: 0, waitingExpired: 0, noStatus: 0, cancelled: 0, nonBillable: 0, ...overrides,
});
// O print do usuário (dez/26 da Lagos): Serviços 50, Recuperação de Cortados 10, VCG 1, sem nenhuma frente zerada; e um mês com
// a VCG zerada, para a frente inteira sair.
const DEZ = {
  services: front({ total: 50, noStatus: 28, nonBillable: 22 }),
  recovery: front({ total: 10, billed: 6, noStatus: 1, cancelled: 2, nonBillable: 1 }),
  vcg: front({ total: 1, nonBillable: 1 }),
};

test("the screen tree keeps only the fronts and the situations with some term", () => {
  const tree = treeModule.buildTermTree(DEZ);
  const shown = treeModule.visibleTermTree(tree);
  assert.deepEqual(
    plain(shown.branches.map((branch) => [branch.key, branch.value, branch.leaves.map((leaf) => [leaf.label, leaf.value])])),
    [
      ["services", 50, [["Sem Status", 28], ["Isento", 22]]],
      ["recovery", 10, [["Faturado", 6], ["Sem Status", 1], ["Cancelado", 2], ["Isento", 1]]],
      ["vcg", 1, [["Isento", 1]]],
    ],
  );
  // O total e a conferência são os mesmos (o que saiu é zero).
  assert.equal(shown.total, 61);
  assert.equal(shown.consistent, true);
  // A frente sem nenhum termo sai inteira.
  const semVcg = treeModule.visibleTermTree(treeModule.buildTermTree({ ...DEZ, vcg: front() }));
  assert.deepEqual(plain(semVcg.branches.map((branch) => branch.key)), ["services", "recovery"]);
  // A conta não mudou: o modelo segue com as seis situações de cada frente, zeros inclusive (a árvore do PDF 2 lê ele).
  assert.equal(tree.branches[0].leaves.length, 6);
  assert.deepEqual(plain(tree.branches.map((branch) => branch.key)), ["services", "recovery", "vcg"]);
});

test("the Termos tab draws the tree without the zero lines", async () => {
  const html = renderToStaticMarkup(
    React.createElement(TermTreeView, { tree: treeModule.buildTermTree({ ...DEZ, vcg: front() }), label: "TERMOS APLICADOS" }),
  );
  assert.match(html, /TERMOS APLICADOS/);
  assert.match(html, /data-leaf="noStatus"/);
  assert.match(html, /data-leaf="nonBillable"/);
  // Serviços não tem Faturado nem Aguardando; a Recuperação tem Faturado; ninguém tem Aguardando.
  assert.equal((html.match(/data-leaf="billed"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /data-leaf="waitingOnTime"|data-leaf="waitingExpired"/);
  // A VCG zerada não aparece.
  assert.doesNotMatch(html, />VCG</);
  // O PDF 2 continua lendo a árvore inteira do modelo (o desenho do papel não mudou).
  assert.match(dashboard, /terms: treeForReport\(model\.termTree, "TERMOS APLICADOS"\),/);
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "2026-12-07-arvore-termos-sem-zeros";/);
  assert.match(await read("CLAUDE.md"), /Veja que tem muito espaço\s+zerado/);
});
