import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// A aba "Árvore das implantações": LNA → Serviços e VCG → a situação de cada
// matrícula, com os números reais do painel. As folhas são exclusivas e somam a
// frente. A matrícula Social conta só como Social (não há "Social faturado"), e
// "Com serviço adicional" não é uma folha: em Serviços ele entra no Backlog e na
// VCG entra em Clientes sem cadastro.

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

// Os números do painel de set/26 (print do usuário): LNA 344, Serviços 210 e VCG
// 134, com 2 e 6 implantações com serviço adicional. A Social que já faturou
// (1 na VCG) conta só como Social: Faturado 19 e Social 19.
const front = (overrides) => ({
  implanted: 0,
  billed: 0,
  social: 0,
  backlog: 0,
  additionalService: 0,
  withoutRegistration: 0,
  ...overrides,
});
const exemplo = () => ({
  services: front({ implanted: 210, billed: 118, social: 80, backlog: 10, additionalService: 2 }),
  vcg: front({
    implanted: 134,
    billed: 19,
    social: 19,
    additionalService: 6,
    withoutRegistration: 90,
  }),
});

test("builds LNA from the two fronts and each front from its situations", () => {
  const tree = buildImplantationTree(exemplo());
  assert.equal(tree.label, "LNA");
  assert.equal(tree.total, 344);
  assert.deepEqual(
    plain(tree.branches.map((branch) => [branch.key, branch.label, branch.value])),
    [
      ["services", "Serviços", 210],
      ["vcg", "VCG", 134],
    ],
  );
  const leaves = (index) =>
    plain(tree.branches[index].leaves.map((leaf) => [leaf.label, leaf.value]));
  // O desenho do time: Serviços tem Faturado, Social e Backlog. Os 2 com
  // serviço adicional ficam no Backlog: 10 + 2.
  assert.deepEqual(leaves(0), [
    ["Faturado", 118],
    ["Social", 80],
    ["Backlog", 12],
  ]);
  // A VCG tem Faturado, Social, Base faturável (clientes com cadastro) e
  // Clientes sem cadastro. Os 6 com serviço adicional ficam em Clientes sem
  // cadastro: 90 + 6.
  assert.deepEqual(leaves(1), [
    ["Faturado", 19],
    ["Social", 19],
    ["Base faturável (clientes com cadastro)", 0],
    ["Clientes sem cadastro", 96],
  ]);
});

test("never draws Com serviço adicional: it joins the Backlog in Serviços and the sem cadastro in the VCG", () => {
  const tree = buildImplantationTree(exemplo());
  assert.equal(
    tree.branches.some((branch) => branch.leaves.some((leaf) => leaf.key === "additionalService")),
    false,
  );
  // Nada se perde: 118 + 80 + 12 = 210 e 19 + 19 + 0 + 96 = 134.
  assert.deepEqual(plain(tree.branches.map((branch) => branch.sum)), [210, 134]);
  assert.equal(tree.consistent, true);
  // Só o serviço adicional muda de lugar: sem ele, cada folha é a própria situação.
  const sem = buildImplantationTree({
    services: front({ implanted: 20, billed: 10, social: 5, backlog: 5 }),
    vcg: front({ implanted: 10, billed: 4, social: 3, backlog: 3 }),
  });
  assert.deepEqual(plain(sem.branches.map((branch) => branch.leaves[2].value)), [5, 3]);
  assert.equal(sem.branches[1].leaves[3].value, 0);
  // Clientes sem cadastro: sempre na VCG, e em Serviços só quando tem número.
  assert.equal(
    sem.branches[0].leaves.some((leaf) => leaf.key === "withoutRegistration"),
    false,
  );
  const comSemCadastro = buildImplantationTree({
    services: front({ implanted: 20, billed: 10, social: 5, backlog: 2, withoutRegistration: 3 }),
    vcg: front({ implanted: 10, billed: 4, social: 3, backlog: 1, additionalService: 2 }),
  });
  assert.deepEqual(
    plain(comSemCadastro.branches[0].leaves.map((leaf) => leaf.key)),
    ["billed", "social", "backlog", "withoutRegistration"],
  );
  assert.deepEqual(plain(comSemCadastro.branches[1].leaves.map((leaf) => leaf.value)), [4, 3, 1, 2]);
  assert.equal(comSemCadastro.consistent, true);
});

test("the situations add up to each front and the fronts add up to the LNA", () => {
  const tree = buildImplantationTree(exemplo());
  assert.deepEqual(plain(tree.branches.map((branch) => branch.sum)), [210, 134]);
  assert.equal(tree.branches.every((branch) => branch.consistent), true);
  assert.equal(tree.consistent, true);
  // Uma situação que falta aparece como inconsistência, não é escondida.
  const quebrada = buildImplantationTree({
    ...exemplo(),
    services: front({ implanted: 210, billed: 118, social: 80, backlog: 9, additionalService: 2 }),
  });
  assert.equal(quebrada.branches[0].consistent, false);
  assert.equal(quebrada.consistent, false);
});

test("has no Social faturado: Faturado and Social are separate leaves and nothing hangs from them", () => {
  const tree = buildImplantationTree(exemplo());
  // Cada folha é só nome, valor e cor: nenhuma carrega uma "parte".
  for (const leaf of tree.branches.flatMap((branch) => branch.leaves))
    assert.deepEqual(Object.keys(leaf).sort(), ["key", "label", "tone", "value"]);
  // A Social que faturou conta no Social (19) e não no Faturado (19).
  assert.equal(tree.branches[1].leaves[0].value, 19);
  assert.equal(tree.branches[1].leaves[1].value, 19);
  assert.doesNotMatch(treeSource, /socialBilled|part:/);
  assert.doesNotMatch(viewSource, /leaf\.part|data-part/);
});

test("an empty front does not break the tree", () => {
  const vazia = buildImplantationTree({ services: front({}), vcg: front({}) });
  assert.equal(vazia.total, 0);
  assert.equal(vazia.consistent, true);
  assert.equal(vazia.branches[0].leaves[0].value, 0);
});

test("draws the tree: LNA, the two fronts and every situation with its count, nothing else", () => {
  const html = renderToStaticMarkup(
    React.createElement(ImplantationTreeView, { tree: buildImplantationTree(exemplo()) }),
  );
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.match(
    text,
    /^LNA 344 Serviços 210 Faturado 118 Social 80 Backlog 12 VCG 134 Faturado 19 Social 19 Base faturável \(clientes com cadastro\) 0 Clientes sem cadastro 96$/,
  );
  // Só nomes e números, como no desenho: sem percentuais, sem legenda, sem
  // "Com serviço adicional" e sem "Social faturado".
  assert.doesNotMatch(text, /%|do total|Com serviço adicional|Social faturado|já contado/);
  // Uma folha por situação do desenho (3 em Serviços, 4 na VCG), e a árvore é acessível.
  assert.equal((html.match(/data-leaf=/g) ?? []).length, 7);
  assert.match(html, /role="group" aria-label="Árvore das implantações"/);
  // A situação zerada fica esmaecida, mas continua na árvore.
  assert.match(html, /opacity-55" data-leaf="backlog"/);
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
