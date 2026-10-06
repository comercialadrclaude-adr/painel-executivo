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
// "Com serviço adicional" não é uma folha: a contagem do painel já o põe no
// Backlog de Serviços e em Clientes sem cadastro na VCG, então a árvore bate com
// os cards. Cada número abre por cidade (o "+"): a soma das cidades dá o número
// do nó.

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
const { ImplantationTreeView, toggleTreeNode } = run(viewSource, (name) => {
  if (name === "react") return React;
  return {};
});
const plain = (value) => JSON.parse(JSON.stringify(value));

// Os números do painel de set/26: LNA 344, Serviços 210 e VCG 134. O Backlog de
// Serviços (12) já traz as 2 com serviço adicional (10 + 2) e os Clientes sem
// cadastro da VCG (89) já trazem as 6 (83 + 6), como nos cards. A Social que já
// faturou conta só como Social, e os 7 casos da VCG guardados como sem cadastro
// já são Social (26).
const front = (overrides) => ({
  implanted: 0,
  billed: 0,
  social: 0,
  backlog: 0,
  withoutRegistration: 0,
  ...overrides,
});
const exemplo = () => ({
  services: front({ implanted: 210, billed: 118, social: 80, backlog: 12 }),
  vcg: front({ implanted: 134, billed: 19, social: 26, withoutRegistration: 89 }),
});
// As mesmas implantações abertas por cidade: a soma das cidades dá cada número.
const cidades = () => [
  {
    city: "Itaocara",
    services: front({ implanted: 100, billed: 50, social: 40, backlog: 10 }),
    vcg: front({}),
  },
  {
    city: "Rio Bonito",
    services: front({ implanted: 70, billed: 40, social: 28, backlog: 2 }),
    vcg: front({ implanted: 100, billed: 15, social: 20, withoutRegistration: 65 }),
  },
  {
    city: "Aperibé",
    services: front({ implanted: 40, billed: 28, social: 12 }),
    vcg: front({}),
  },
  {
    city: "Cachoeiras de Macacu",
    services: front({}),
    vcg: front({ implanted: 34, billed: 4, social: 6, withoutRegistration: 24 }),
  },
];
const exemploComCidades = () => ({ ...exemplo(), byCity: cidades() });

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
  // O desenho do time: Serviços tem Faturado, Social e Backlog (o mesmo 12 dos cards).
  assert.deepEqual(leaves(0), [
    ["Faturado", 118],
    ["Social", 80],
    ["Backlog", 12],
  ]);
  // A VCG tem Faturado, Social, Base faturável (clientes com cadastro) e
  // Clientes sem cadastro (o mesmo 89 dos cards).
  assert.deepEqual(leaves(1), [
    ["Faturado", 19],
    ["Social", 26],
    ["Base faturável (clientes com cadastro)", 0],
    ["Clientes sem cadastro", 89],
  ]);
});

test("never draws Com serviço adicional: the Backlog and the sem cadastro already carry it, as in the cards", () => {
  const tree = buildImplantationTree(exemplo());
  assert.equal(
    tree.branches.some((branch) => branch.leaves.some((leaf) => leaf.key === "additionalService")),
    false,
  );
  assert.doesNotMatch(treeSource, /additionalService/);
  // Nada se perde: 118 + 80 + 12 = 210 e 19 + 26 + 0 + 89 = 134.
  assert.deepEqual(plain(tree.branches.map((branch) => branch.sum)), [210, 134]);
  assert.equal(tree.consistent, true);
  // O número de cada folha é o que a árvore recebe, sem conta própria.
  assert.deepEqual(plain(tree.branches.map((branch) => branch.leaves[2].value)), [12, 0]);
  // Clientes sem cadastro: sempre na VCG, e em Serviços só quando tem número.
  const sem = buildImplantationTree({
    services: front({ implanted: 20, billed: 10, social: 5, backlog: 5 }),
    vcg: front({ implanted: 10, billed: 4, social: 3, backlog: 3 }),
  });
  assert.equal(
    sem.branches[0].leaves.some((leaf) => leaf.key === "withoutRegistration"),
    false,
  );
  assert.equal(sem.branches[1].leaves[3].value, 0);
  const comSemCadastro = buildImplantationTree({
    services: front({ implanted: 20, billed: 10, social: 5, backlog: 2, withoutRegistration: 3 }),
    vcg: front({ implanted: 10, billed: 4, social: 3, backlog: 1, withoutRegistration: 2 }),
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
    services: front({ implanted: 210, billed: 118, social: 80, backlog: 11 }),
  });
  assert.equal(quebrada.branches[0].consistent, false);
  assert.equal(quebrada.consistent, false);
});

test("has no Social faturado: Faturado and Social are separate leaves and nothing hangs from them", () => {
  const tree = buildImplantationTree(exemplo());
  // Cada folha é só nome, valor e cor: nenhuma carrega uma "parte".
  for (const leaf of tree.branches.flatMap((branch) => branch.leaves))
    assert.deepEqual(Object.keys(leaf).sort(), ["cities", "key", "label", "tone", "value"]);
  // A Social que faturou conta no Social (26) e não no Faturado (19).
  assert.equal(tree.branches[1].leaves[0].value, 19);
  assert.equal(tree.branches[1].leaves[1].value, 26);
  assert.doesNotMatch(treeSource, /socialBilled|part:/);
  assert.doesNotMatch(viewSource, /leaf\.part|data-part/);
});

test("opens every number by city, and the cities add up to the number of each node", () => {
  const tree = buildImplantationTree(exemploComCidades());
  const lista = (cities) => plain(cities.map((city) => [city.name, city.value]));
  // O maior primeiro; só as cidades com número entram.
  assert.deepEqual(lista(tree.cities), [
    ["Rio Bonito", 170],
    ["Itaocara", 100],
    ["Aperibé", 40],
    ["Cachoeiras de Macacu", 34],
  ]);
  assert.deepEqual(lista(tree.branches[0].cities), [
    ["Itaocara", 100],
    ["Rio Bonito", 70],
    ["Aperibé", 40],
  ]);
  assert.deepEqual(lista(tree.branches[1].cities), [
    ["Rio Bonito", 100],
    ["Cachoeiras de Macacu", 34],
  ]);
  const folha = (ramo, chave) => tree.branches[ramo].leaves.find((leaf) => leaf.key === chave);
  assert.deepEqual(lista(folha(0, "billed").cities), [["Itaocara", 50], ["Rio Bonito", 40], ["Aperibé", 28]]);
  // O Backlog de Serviços (10 em Itaocara, 2 em Rio Bonito) e os sem cadastro da
  // VCG (65 em Rio Bonito, 24 em Cachoeiras de Macacu) já trazem o serviço adicional.
  assert.deepEqual(lista(folha(0, "backlog").cities), [["Itaocara", 10], ["Rio Bonito", 2]]);
  assert.deepEqual(lista(folha(1, "withoutRegistration").cities), [["Rio Bonito", 65], ["Cachoeiras de Macacu", 24]]);
  // Uma folha sem nada não lista cidade nenhuma.
  assert.deepEqual(lista(folha(1, "backlog").cities), []);
  // A soma das cidades dá o número de cada nó, do LNA às folhas.
  const soma = (cities) => cities.reduce((total, city) => total + city.value, 0);
  assert.equal(soma(tree.cities), tree.total);
  for (const branch of tree.branches) {
    assert.equal(soma(branch.cities), branch.value);
    for (const leaf of branch.leaves) assert.equal(soma(leaf.cities), leaf.value, `${branch.key}:${leaf.key}`);
  }
  assert.equal(tree.consistent, true);
  // Uma cidade que não fecha com o número do nó aparece como inconsistência.
  const quebrada = exemploComCidades();
  quebrada.byCity[0].services.implanted = 99;
  assert.equal(buildImplantationTree(quebrada).consistent, false);
  // Empate de número: pelo nome, em ordem alfabética do português.
  const empate = buildImplantationTree({
    services: front({ implanted: 4, billed: 4 }),
    vcg: front({}),
    byCity: [
      { city: "Cantagalo", services: front({ implanted: 2, billed: 2 }), vcg: front({}) },
      { city: "Aperibé", services: front({ implanted: 2, billed: 2 }), vcg: front({}) },
    ],
  });
  assert.deepEqual(lista(empate.cities), [["Aperibé", 2], ["Cantagalo", 2]]);
  // Sem cidades, os nós ficam sem lista e a árvore continua fechando.
  const sem = buildImplantationTree(exemplo());
  assert.deepEqual(plain(sem.cities), []);
  assert.deepEqual(plain(sem.branches[0].leaves[0].cities), []);
  assert.equal(sem.consistent, true);
});

test("an empty front does not break the tree", () => {
  const vazia = buildImplantationTree({ services: front({}), vcg: front({}) });
  assert.equal(vazia.total, 0);
  assert.equal(vazia.consistent, true);
  assert.equal(vazia.branches[0].leaves[0].value, 0);
});

test("draws the tree: LNA, the two fronts and every situation with its count, nothing else", () => {
  const html = renderToStaticMarkup(
    React.createElement(ImplantationTreeView, { tree: buildImplantationTree(exemploComCidades()) }),
  );
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  // Cada número vem com o seu "+" (fechado): nenhuma cidade aparece ainda.
  assert.match(
    text,
    /^LNA 344 \+ Serviços 210 \+ Faturado 118 \+ Social 80 \+ Backlog 12 \+ VCG 134 \+ Faturado 19 \+ Social 26 \+ Base faturável \(clientes com cadastro\) 0 \+ Clientes sem cadastro 89 \+$/,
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

test("puts a + on every number of the tree, closed at first, each one opening that number by city", () => {
  const tree = buildImplantationTree(exemploComCidades());
  const html = renderToStaticMarkup(React.createElement(ImplantationTreeView, { tree }));
  // 1 do LNA + 2 das frentes + 7 das folhas = todos os números da árvore.
  const ids = [...html.matchAll(/data-city-toggle="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids, [
    "lna",
    "services",
    "services:billed",
    "services:social",
    "services:backlog",
    "vcg",
    "vcg:billed",
    "vcg:social",
    "vcg:backlog",
    "vcg:withoutRegistration",
  ]);
  // Fechados: o "+" aparece, o botão se explica a quem usa leitor de tela e
  // nenhuma cidade é desenhada.
  assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 10);
  assert.equal((html.match(/aria-expanded="true"/g) ?? []).length, 0);
  assert.match(html, /aria-label="Abrir Faturado por cidade"/);
  assert.doesNotMatch(html, /data-cities=|Itaocara|Rio Bonito/);

  // Aberto no lugar: a Faturado de Serviços mostra as cidades, o botão vira "−"
  // e os outros nós seguem fechados.
  const aberto = renderToStaticMarkup(
    React.createElement(ImplantationTreeView, { tree, defaultOpen: ["services:billed", "lna"] }),
  );
  assert.equal((aberto.match(/aria-expanded="true"/g) ?? []).length, 2);
  assert.equal((aberto.match(/data-cities=/g) ?? []).length, 2);
  assert.match(aberto, /aria-label="Fechar Faturado por cidade"/);
  const textoAberto = aberto.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  // Faturado de Serviços: Itaocara 50, Rio Bonito 40, Aperibé 28 (soma 118).
  assert.match(textoAberto, /Faturado 118 \u2212 Itaocara 50 Rio Bonito 40 Aperibé 28 /);
  // LNA: Rio Bonito 170, Itaocara 100, Aperibé 40, Cachoeiras de Macacu 34 (soma 344).
  assert.match(textoAberto, /LNA 344 \u2212 Rio Bonito 170 Itaocara 100 Aperibé 40 Cachoeiras de Macacu 34 /);
  // Um nó sem implantações não quebra quando aberto.
  const zerado = renderToStaticMarkup(
    React.createElement(ImplantationTreeView, { tree, defaultOpen: ["vcg:backlog"] }),
  );
  assert.match(zerado, /Nenhuma implantação por cidade\./);
});

test("opens and closes one node without touching the others", () => {
  const aberto = ["lna"];
  assert.deepEqual(plain(toggleTreeNode(aberto, "services:billed")), ["lna", "services:billed"]);
  assert.deepEqual(plain(toggleTreeNode(["lna", "services:billed"], "lna")), ["services:billed"]);
  assert.deepEqual(plain(toggleTreeNode([], "vcg")), ["vcg"]);
  // O estado anterior não é alterado.
  assert.deepEqual(plain(aberto), ["lna"]);
  assert.deepEqual(plain(toggleTreeNode(toggleTreeNode([], "vcg"), "vcg")), []);
});

test("the dashboard has the Árvore tab, fed by the numbers of the Implantação tab", () => {
  assert.match(dashboard, /<TabsTrigger\s+value="arvore"/);
  assert.match(dashboard, /<TabsContent value="arvore"/);
  assert.match(dashboard, /Árvore das implantações/);
  // O modelo da árvore sai dos mesmos totais por frente dos cards.
  assert.match(
    dashboard,
    /const implantationTree = buildImplantationTree\(\{\s*services: \{ implanted: implServices, \.\.\.realizedBillingServices \},\s*vcg: \{ implanted: implVcg, \.\.\.realizedBillingVcg \},\s*byCity: implantationTreeCities,\s*\}\);/,
  );
  // As cidades saem dos mesmos registros e da mesma contagem de situações.
  assert.match(
    dashboard,
    /const implantationTreeCities = \[\s*\.\.\.new Set\(realizedBillingRecords\.map\(\(record\) => record\.city\)\),\s*\]\.map\(\(city\) => \{[\s\S]*?\.\.\.countImplantationSituations\(items\)/,
  );
  assert.match(dashboard, /<ImplantationTreeView tree=\{model\.implantationTree\} \/>/);
  // O nome da aba é só "Árvore": ela tem a das implantações e a dos termos.
  assert.match(dashboard, /arvore: "Árvore"/);
  assert.match(dashboard, /<Network \/>\s*Árvore\s*<\/TabsTrigger>/);
  assert.doesNotMatch(dashboard, /<Network \/>\s*Árvore das implantações/);
  // Seis abas cabem na faixa de navegação.
  assert.match(dashboard, /sm:grid-cols-3 lg:grid-cols-6/);
});
