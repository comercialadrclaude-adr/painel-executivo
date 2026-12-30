import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// A árvore dos termos (aba "Árvore", logo abaixo da das implantações): TERMOS →
// Serviços e VCG → a situação de cada termo, no mesmo desenho da árvore das
// implantações, com o "+" por cidade em cada número. Ela só reúne as MESMAS listas dos
// cards da aba Termos (Faturado > Cancelado > Isento > prazo), então tem de bater com
// eles: cada termo numa situação só, as situações somam a frente, as frentes somam os
// Termos aplicados e as cidades somam cada número.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [treeSource, termViewSource, viewSource, dashboard] = await Promise.all([
  read("lib/term-tree.ts"),
  read("components/term-tree.tsx"),
  read("components/implantation-tree.tsx"),
  read("app/dashboard-client.tsx"),
]);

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
const { buildTermTree } = run(treeSource);
const viewModule = run(viewSource, (name) => (name === "react" ? React : {}));
const treeModule = run(treeSource);
const { TermTreeView } = run(termViewSource, (name) =>
  name === "@/components/implantation-tree" ? viewModule : name === "@/lib/term-tree" ? treeModule : {},
);
const plain = (value) => JSON.parse(JSON.stringify(value));

const front = (overrides) => ({
  total: 0,
  billed: 0,
  waitingOnTime: 0,
  waitingExpired: 0,
  noStatus: 0,
  cancelled: 0,
  nonBillable: 0,
  ...overrides,
});
// Serviços 18 (9 + 2 + 3 + 1 + 1 + 2) e VCG 40 (20 + 4 + 6 + 3 + 2 + 5).
const SERVICES = front({
  total: 18, billed: 9, waitingOnTime: 2, waitingExpired: 3, noStatus: 1, cancelled: 1, nonBillable: 2,
});
const VCG = front({
  total: 40, billed: 20, waitingOnTime: 4, waitingExpired: 6, noStatus: 3, cancelled: 2, nonBillable: 5,
});
// As mesmas contas abertas por cidade; a soma das cidades dá cada número.
const CIDADES = [
  {
    city: "Cordeiro",
    services: front({ total: 10, billed: 5, waitingOnTime: 1, waitingExpired: 2, noStatus: 1, cancelled: 0, nonBillable: 1 }),
    vcg: front(),
  },
  {
    city: "Sem cidade",
    services: front({ total: 8, billed: 4, waitingOnTime: 1, waitingExpired: 1, noStatus: 0, cancelled: 1, nonBillable: 1 }),
    vcg: front(),
  },
  { city: "Rio Bonito", services: front(), vcg: VCG },
];
const exemplo = () => ({ services: SERVICES, vcg: VCG, byCity: CIDADES });

test("TERMOS opens into Serviços and VCG, and each into the seven situations of the Termos tab", () => {
  const tree = buildTermTree(exemplo());
  assert.equal(tree.label, "TERMOS");
  assert.equal(tree.total, 58);
  assert.deepEqual(
    plain(tree.branches.map((branch) => [branch.key, branch.label, branch.value])),
    [["services", "Serviços", 18], ["vcg", "VCG", 40]],
  );
  // As mesmas situações e a mesma ordem da aba Termos (Faturado primeiro, como nas Implantações).
  const folhas = plain(tree.branches[1].leaves.map((leaf) => [leaf.key, leaf.label, leaf.value]));
  assert.deepEqual(folhas, [
    ["billed", "Faturado", 20],
    ["negotiatedNotBilled", "Negociado sem faturamento", 0],
    ["waitingOnTime", "Aguardando no prazo", 4],
    ["waitingExpired", "Aguardando vencido", 6],
    ["noStatus", "Sem Status", 3],
    ["cancelled", "Cancelado", 2],
    ["nonBillable", "Isento", 5],
  ]);
  assert.deepEqual(
    plain(tree.branches[0].leaves.map((leaf) => leaf.value)),
    [9, 0, 2, 3, 1, 1, 2],
  );
});

test("the situations add up to each front, the fronts to the total, and the cities to every number", () => {
  const tree = buildTermTree(exemplo());
  assert.equal(tree.consistent, true);
  for (const branch of tree.branches) {
    assert.equal(branch.sum, branch.value);
    assert.equal(branch.consistent, true);
    // Cada folha, aberta por cidade, soma o número dela.
    for (const leaf of branch.leaves)
      assert.equal(
        leaf.cities.reduce((sum, city) => sum + city.value, 0),
        leaf.value,
        `${branch.key}:${leaf.key}`,
      );
    assert.equal(
      branch.cities.reduce((sum, city) => sum + city.value, 0),
      branch.value,
    );
  }
  assert.equal(
    tree.cities.reduce((sum, city) => sum + city.value, 0),
    tree.total,
  );
  // Maior primeiro; a cidade sem termos naquele nó fica de fora.
  assert.deepEqual(plain(tree.branches[1].cities), [{ name: "Rio Bonito", value: 40 }]);
  assert.deepEqual(
    plain(tree.branches[0].cities.map((city) => city.name)),
    ["Cordeiro", "Sem cidade"],
  );
});

test("a term that fell in no situation is not hidden: the tree says it does not add up", () => {
  const faltando = buildTermTree({
    services: SERVICES,
    vcg: { ...VCG, billed: 19 }, // um termo da VCG sumiu das situações
    byCity: CIDADES,
  });
  assert.equal(faltando.branches[1].sum, 39);
  assert.equal(faltando.branches[1].value, 40);
  assert.equal(faltando.branches[1].consistent, false);
  assert.equal(faltando.consistent, false);
});

test("a front with nothing keeps its seven situations at zero instead of vanishing", () => {
  const vazio = buildTermTree({ services: front(), vcg: VCG, byCity: [{ city: "Rio Bonito", services: front(), vcg: VCG }] });
  assert.equal(vazio.total, 40);
  assert.equal(vazio.branches[0].leaves.length, 7);
  assert.deepEqual(plain(vazio.branches[0].leaves.map((leaf) => leaf.value)), [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(vazio.consistent, true);
  // Sem cidades informadas, os nós só não abrem por cidade.
  assert.equal(buildTermTree({ services: SERVICES, vcg: VCG }).consistent, true);
});

test("the drawing is the implantation tree's, with its own name, text and ids", () => {
  const tree = buildTermTree(exemplo());
  const html = renderToStaticMarkup(
    React.createElement(TermTreeView, { tree, defaultOpen: ["lna", "services:billed"] }),
  );
  assert.match(html, /aria-label="Árvore dos termos"/);
  for (const nome of ["TERMOS", "Serviços", "VCG", "Faturado", "Aguardando no prazo", "Aguardando vencido", "Sem Status", "Cancelado", "Isento"])
    assert.ok(html.includes(nome), nome);
  // Os números e os "+" por cidade, como na árvore das implantações.
  assert.match(html, /data-city-toggle="lna"/);
  assert.match(html, /data-leaf="waitingExpired"/);
  assert.match(html, /Cordeiro/);
  // Duas árvores na mesma página não podem repetir ids: a dos termos tem prefixo.
  assert.match(html, /id="tree-cities-termos-lna"/);
  assert.match(html, /aria-controls="tree-cities-termos-lna"/);
  assert.doesNotMatch(html, /id="tree-cities-lna"/);
  // E a das implantações segue com os ids de sempre.
  const implantacoes = renderToStaticMarkup(
    React.createElement(viewModule.ImplantationTreeView, {
      tree: { label: "LNA", total: 1, branches: [], cities: [{ name: "Cordeiro", value: 1 }] },
      defaultOpen: ["lna"],
    }),
  );
  assert.match(implantacoes, /id="tree-cities-lna"/);
  assert.match(implantacoes, /aria-label="Árvore das implantações"/);
});

test("with nothing opened by city, the term tree says termos, not implantações", () => {
  const tree = buildTermTree({ services: front(), vcg: front(), byCity: [] });
  const html = renderToStaticMarkup(
    React.createElement(TermTreeView, { tree, defaultOpen: ["lna"] }),
  );
  assert.match(html, /Nenhum termo por cidade\./);
  assert.doesNotMatch(html, /Nenhuma implantação por cidade/);
});

test("the dashboard builds the tree from the SAME lists as the Termos cards, front by front and city by city", () => {
  const bloco = dashboard.slice(
    dashboard.indexOf("    const termTreeFront = ("),
    dashboard.indexOf("    const termNonBillableReasons = ["),
  );
  assert.ok(bloco.includes("buildTermTree"), "trecho não encontrado");
  // As listas dos cards, uma a uma.
  for (const lista of [
    "termDashboardNegotiated",
    "termDashboardNegotiatedNotBilled",
    "termDashboardWaitingOnTime",
    "termDashboardWaitingExpired",
    "termDashboardNoStatus",
    "termDashboardCancelled",
    "termDashboardNonBillable",
  ])
    assert.ok(bloco.includes(`count(${lista})`), lista);
  assert.ok(bloco.includes("total: count(termCases)"));

  // Roda o trecho de verdade com termos de exemplo.
  const termo = (front, city, extra = {}) => ({ front, city, ...extra });
  const termCases = [
    termo("VCG", "Rio Bonito"),
    termo("VCG", "Rio Bonito"),
    termo("VCG", "Rio Bonito"),
    termo("Serviços", "Cordeiro"),
    termo("Serviços", ""),
  ];
  const lists = {
    termDashboardNegotiated: [termCases[0], termCases[3]],
    termDashboardNegotiatedNotBilled: [],
    termDashboardWaitingOnTime: [termCases[1]],
    termDashboardWaitingExpired: [],
    termDashboardNoStatus: [termCases[4]],
    termDashboardCancelled: [],
    termDashboardNonBillable: [termCases[2]],
  };
  // A Recuperação de Cortados sai de Serviços pela equipe (04/12/2026); estes termos de exemplo não têm equipe dela.
  const context = vm.createContext({ termCases, ...lists, buildTermTree, isRecoveryTeam: (team) => String(team ?? "").startsWith("RIORCD") });
  vm.runInContext(
    ts.transpileModule(bloco + "\nglobalThis.__out = termTree;", {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    }).outputText,
    context,
  );
  const tree = plain(context.__out);
  assert.equal(tree.total, 5);
  assert.equal(tree.consistent, true);
  assert.deepEqual(plain(tree.branches.map((branch) => [branch.key, branch.value])), [["services", 2], ["recovery", 0], ["vcg", 3]]);
  // O termo sem cidade não some: entra como "Sem cidade" e as cidades somam o número.
  assert.deepEqual(
    plain(tree.cities).sort((a, b) => a.name.localeCompare(b.name)),
    [
      { name: "Cordeiro", value: 1 },
      { name: "Rio Bonito", value: 3 },
      { name: "Sem cidade", value: 1 },
    ],
  );
});

test("the Termos tab shows the term tree in place of the three cards, checked against the Termos aplicados", () => {
  // A aba Árvore saiu em 14/10/2026 e os cards Termos aplicados, Serviços e VCG viraram esta árvore.
  assert.doesNotMatch(dashboard, /<TabsContent value="arvore"/);
  const secao = dashboard.slice(
    dashboard.indexOf('id="terms-production-title"'),
    dashboard.indexOf('title="Produção diária por frente"'),
  );
  assert.ok(secao.length > 0, "a seção foi encontrada");
  assert.doesNotMatch(secao, /<KpiCard/);
  assert.match(secao, /<TermTreeView\s+tree=\{model\.termTree\}\s+label="TERMOS APLICADOS"\s*\/>/);
  assert.match(secao, /model\.termTree\.total === model\.termsProduced/);
  assert.match(secao, /data-term-tree-check/);
  // A conferência na aba Conferências.
  assert.match(
    dashboard,
    /indicator: "Árvore dos termos",\s*displayed: appliedTotal,\s*recalculated: termTree\.branches\.reduce\(/,
  );
});

test("the term tree view can rename the root node (the Termos tab uses TERMOS APLICADOS) and keeps TERMOS by default", () => {
  const tree = buildTermTree(exemplo());
  const renomeada = renderToStaticMarkup(
    React.createElement(TermTreeView, { tree, label: "TERMOS APLICADOS" }),
  );
  assert.ok(renomeada.includes("TERMOS APLICADOS"));
  assert.match(renomeada, /aria-label="Árvore dos termos"/);
  const padrao = renderToStaticMarkup(React.createElement(TermTreeView, { tree }));
  assert.ok(!padrao.includes("TERMOS APLICADOS"));
  assert.ok(padrao.includes("TERMOS"));
  // O modelo não muda com o nome: só o texto do nó da esquerda.
  assert.equal(tree.label, "TERMOS");
});
