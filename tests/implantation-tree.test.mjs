import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// A aba "Árvore das implantações": LNA → Serviços e VCG → a situação de cada
// matrícula, com os números reais do painel. As folhas são exclusivas e somam a
// frente; o "Social faturado" é a parte das Faturadas que é Social.

const treeSource = await readFile(new URL("../lib/implantation-tree.ts", import.meta.url), "utf8");
const viewSource = await readFile(new URL("../components/implantation-tree.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");

function run(code, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.React,
      },
    }).outputText,
    context,
  );
  return context.exports;
}
const { buildImplantationTree } = run(treeSource);
const { ImplantationTreeView } = run(viewSource, (name) => {
  if (name === "react") return React;
  return {};
});
const plain = (value) => JSON.parse(JSON.stringify(value));

// Os números da árvore que o time montou em set/26: LNA 345, Serviços 211 e VCG 134.
const front = (overrides) => ({
  implanted: 0,
  billed: 0,
  socialBilled: 0,
  social: 0,
  backlog: 0,
  additionalService: 0,
  withoutRegistration: 0,
  ...overrides,
});
const exemplo = () => ({
  services: front({ implanted: 211, billed: 117, socialBilled: 3, social: 81, backlog: 13 }),
  vcg: front({ implanted: 134, billed: 19, social: 9, withoutRegistration: 106 }),
});

test("builds LNA from the two fronts and each front from its situations", () => {
  const tree = buildImplantationTree(exemplo());
  assert.equal(tree.label, "LNA");
  assert.equal(tree.total, 345);
  assert.deepEqual(
    plain(tree.branches.map((branch) => [branch.key, branch.label, branch.value])),
    [
      ["services", "Serviços", 211],
      ["vcg", "VCG", 134],
    ],
  );
  const leaves = (index) =>
    plain(tree.branches[index].leaves.map((leaf) => [leaf.label, leaf.value]));
  assert.deepEqual(leaves(0), [
    ["Faturado", 117],
    ["Social", 81],
    ["Backlog", 13],
    ["Com serviço adicional", 0],
    ["Clientes sem cadastro", 0],
  ]);
  // Na VCG o Backlog é a base faturável: clientes que já têm cadastro.
  assert.deepEqual(leaves(1), [
    ["Faturado", 19],
    ["Social", 9],
    ["Base faturável (clientes com cadastro)", 0],
    ["Com serviço adicional", 0],
    ["Clientes sem cadastro", 106],
  ]);
});

test("the situations add up to each front and the fronts add up to the LNA", () => {
  const tree = buildImplantationTree(exemplo());
  assert.deepEqual(plain(tree.branches.map((branch) => branch.sum)), [211, 134]);
  assert.equal(tree.branches.every((branch) => branch.consistent), true);
  assert.equal(tree.consistent, true);
  // Uma situação que falta aparece como inconsistência, não é escondida.
  const quebrada = buildImplantationTree({
    ...exemplo(),
    services: front({ implanted: 211, billed: 117, social: 81, backlog: 12 }),
  });
  assert.equal(quebrada.branches[0].consistent, false);
  assert.equal(quebrada.consistent, false);
});

test("counts the Social faturado inside the Faturado, never on top of it", () => {
  const tree = buildImplantationTree(exemplo());
  const faturado = tree.branches[0].leaves[0];
  assert.deepEqual(plain(faturado.part), { label: "Social faturado", value: 3 });
  // Ele não entra na soma: 117 já o contém.
  assert.equal(faturado.value, 117);
  assert.equal(tree.branches[0].sum, 211);
  // As outras folhas não têm parte.
  assert.deepEqual(
    plain(tree.branches.flatMap((branch) => branch.leaves.slice(1).map((leaf) => leaf.part))),
    Array(8).fill(null),
  );
});

test("gives each situation its share of the front and each front its share of the total", () => {
  const tree = buildImplantationTree(exemplo());
  assert.equal(tree.branches[0].share, 211 / 345);
  assert.equal(tree.branches[1].share, 134 / 345);
  assert.equal(tree.branches[0].leaves[0].share, 117 / 211);
  assert.equal(tree.branches[1].leaves[4].share, 106 / 134);
  // Frente vazia: nenhuma divisão por zero.
  const vazia = buildImplantationTree({ services: front({}), vcg: front({}) });
  assert.equal(vazia.total, 0);
  assert.equal(vazia.branches[0].share, 0);
  assert.equal(vazia.branches[0].leaves[0].share, 0);
  assert.equal(vazia.consistent, true);
});

test("draws the tree: LNA, the two fronts and every situation with its count", () => {
  const html = renderToStaticMarkup(
    React.createElement(ImplantationTreeView, { tree: buildImplantationTree(exemplo()) }),
  );
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(text, /LNA 345 ligações de água implantadas/);
  assert.match(text, /Serviços 211 61,2% do total/);
  assert.match(text, /VCG 134 38,8% do total/);
  assert.match(text, /Faturado 117 55,5%/);
  assert.match(text, /dos quais Social faturado: 3/);
  assert.match(text, /Social 81 38,4%/);
  assert.match(text, /Backlog 13 6,2%/);
  assert.match(text, /Base faturável \(clientes com cadastro\) 0 0,0%/);
  assert.match(text, /Clientes sem cadastro 106 79,1%/);
  // Uma folha por situação em cada frente, e a árvore é acessível.
  assert.equal((html.match(/data-leaf=/g) ?? []).length, 10);
  assert.match(html, /role="group" aria-label="Árvore das implantações"/);
  // A situação zerada fica esmaecida, mas continua na árvore.
  assert.match(html, /opacity-55" data-leaf="additionalService"/);
});

test("the dashboard has the Árvore tab, fed by the numbers of the Implantação tab", () => {
  assert.match(dashboard, /<TabsTrigger\s+value="arvore"/);
  assert.match(dashboard, /<TabsContent value="arvore"/);
  assert.match(dashboard, /Árvore das implantações/);
  // O modelo da árvore sai dos mesmos totais por frente dos cards.
  assert.match(
    dashboard,
    /const implantationTree = buildImplantationTree\(\{\s*services: \{ implanted: implServices, \.\.\.realizedBillingServices \},\s*vcg: \{ implanted: implVcg, \.\.\.realizedBillingVcg \},\s*\}\);/,
  );
  assert.match(dashboard, /<ImplantationTreeView tree=\{model\.implantationTree\} \/>/);
  assert.match(dashboard, /arvore: "Árvore das implantações"/);
  // Seis abas cabem na faixa de navegação.
  assert.match(dashboard, /sm:grid-cols-3 lg:grid-cols-6/);
});
