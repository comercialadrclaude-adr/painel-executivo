import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// A aba "Árvore": primeiro a árvore das vendas e, logo embaixo, a das implantações,
// no MESMO desenho: Vendas à esquerda → Comercial, "Faturáveis - Venda" e "Faturáveis -
// Cadastro Completo" no meio → Faturadas, Social e Backlog à direita. Em cada caixinha,
// "Onde está": a folha da árvore de implantação onde a matrícula foi implantada no mês
// ou o motivo de ainda estar fora dela. A árvore de implantação diz em cada folha
// quantas implantações vêm de vendas. Se não faturou e não é Social, a árvore diz onde
// está. Os Faturáveis da VCG não abrem por cidade (é só Rio Bonito).

const salesSource = await readFile(new URL("../lib/sales-tree.ts", import.meta.url), "utf8");
const implSource = await readFile(new URL("../lib/implantation-tree.ts", import.meta.url), "utf8");
const implViewSource = await readFile(new URL("../components/implantation-tree.tsx", import.meta.url), "utf8");
const viewSource = await readFile(new URL("../components/sales-tree.tsx", import.meta.url), "utf8");
const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");

function run(code, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.exports;
}
const { buildSalesTree, salesInImplantation } = run(salesSource);
const { buildImplantationTree } = run(implSource);
const implView = run(implViewSource, (name) => (name === "react" ? React : {}));
const { SalesTreeView } = run(viewSource, (name) => {
  if (name === "react") return React;
  if (name === "@/components/implantation-tree") return implView;
  return {};
});
const plain = (value) => JSON.parse(JSON.stringify(value));

const destino = (id, label, inImplantation) => ({ id, label, inImplantation });
const NA_IMPL = destino("in:Serviços:backlog", "Implantação · Serviços · Backlog", true);
const FATURADO = destino("in:Serviços:billed", "Implantação · Serviços · Faturado", true);
const SOCIAL_VCG = destino("in:VCG:social", "Implantação · VCG · Social", true);
const SEM_IMPL = destino("out:noImplantation", "Sem implantação", false);
const PARALISADA = destino("out:attemptPaused", "Implantação paralisada", false);
const venda = (front, kind, box, city, dest) => ({ front, kind, box, city, destination: dest });

// Um mês pequeno, com tudo o que a árvore mostra.
const AMOSTRA = [
  venda("comercial", "sale", "billed", "Rio Bonito", FATURADO),
  venda("comercial", "sale", "billed", "Cantagalo", FATURADO),
  venda("comercial", "sale", "backlog", "Rio Bonito", NA_IMPL),
  venda("comercial", "sale", "backlog", "Rio Bonito", SEM_IMPL),
  venda("comercial", "sale", "backlog", "Cantagalo", SEM_IMPL),
  venda("comercial", "sale", "backlog", "", PARALISADA),
  venda("vcg", "sale", "social", "Rio Bonito", SOCIAL_VCG),
  venda("vcg", "sale", "backlog", "Rio Bonito", SEM_IMPL),
  venda("vcg", "cadastral", "billed", "Rio Bonito", destino("in:VCG:billed", "Implantação · VCG · Faturado", true)),
  venda("vcg", "cadastral", "social", "Rio Bonito", SEM_IMPL),
];

test("builds Vendas → Comercial, Faturáveis - Venda and Faturáveis - Cadastro Completo → Faturadas, Social and Backlog, like the implantation tree", () => {
  const tree = plain(buildSalesTree({ sales: AMOSTRA }));
  assert.equal(tree.label, "Vendas");
  assert.equal(tree.total, 10);
  assert.deepEqual(tree.branches.map((b) => [b.key, b.label, b.value]), [
    ["comercial", "Comercial", 6],
    ["vcgSale", "Faturáveis - Venda", 2],
    ["vcgCadastral", "Faturáveis - Cadastro Completo", 2],
  ]);
  const [comercial, venda, cadastro] = tree.branches;
  // As três caixinhas, na mesma ordem, em cada frente.
  assert.deepEqual(comercial.leaves.map((l) => [l.label, l.value]), [["Faturadas", 2], ["Social", 0], ["Backlog", 4]]);
  assert.deepEqual(venda.leaves.map((l) => [l.label, l.value]), [["Faturadas", 0], ["Social", 1], ["Backlog", 1]]);
  assert.deepEqual(cadastro.leaves.map((l) => [l.label, l.value]), [["Faturadas", 1], ["Social", 1], ["Backlog", 0]]);
  // Venda + Cadastro Completo são a Faturável VCG dos cards (4), e não sobra nem falta nenhuma.
  assert.equal(venda.value + cadastro.value, 4);
  assert.equal(comercial.value + venda.value + cadastro.value, tree.total);
});

test("says where a sale that did not bill and is not Social is: in the implantation tree or outside it, with the reason", () => {
  const tree = plain(buildSalesTree({ sales: AMOSTRA }));
  const backlog = tree.branches[0].leaves[2];
  // Primeiro o que já está na árvore de implantação, depois o que ainda está fora, do maior para o menor.
  assert.deepEqual(
    backlog.destinations.map((d) => [d.label, d.value, d.inImplantation]),
    [["Implantação · Serviços · Backlog", 1, true], ["Sem implantação", 2, false], ["Implantação paralisada", 1, false]],
  );
  // Faturadas e Social também dizem onde estão.
  assert.deepEqual(tree.branches[0].leaves[0].destinations.map((d) => [d.label, d.value]), [["Implantação · Serviços · Faturado", 2]]);
  assert.equal(tree.inImplantation, 5);
  assert.equal(tree.outsideImplantation, 5);
  assert.equal(tree.inImplantation + tree.outsideImplantation, tree.total);
});

test("the caixinhas add up to the front, the fronts to the total, the destinations to the caixinha and the cities to each number", () => {
  const tree = plain(buildSalesTree({ sales: AMOSTRA }));
  assert.equal(tree.consistent, true);
  const soma = (itens) => itens.reduce((total, item) => total + item.value, 0);
  assert.equal(soma(tree.branches), tree.total);
  assert.equal(soma(tree.cities), tree.total);
  for (const ramo of tree.branches) {
    assert.equal(soma(ramo.leaves), ramo.value, `${ramo.key}: as caixinhas somam a frente`);
    assert.equal(soma(ramo.cities), ramo.value, `${ramo.key}: as cidades somam a frente`);
    for (const folha of ramo.leaves) {
      assert.equal(soma(folha.destinations), folha.value, `${ramo.key}:${folha.key}: os destinos somam a caixinha`);
      assert.equal(soma(folha.cities), folha.value, `${ramo.key}:${folha.key}: as cidades somam a caixinha`);
    }
  }
  // Cidade em branco vira "Cidade não informada", e a maior cidade vem primeiro.
  assert.deepEqual(tree.cities.map((c) => [c.name, c.value]), [["Rio Bonito", 7], ["Cantagalo", 2], ["Cidade não informada", 1]]);
  assert.deepEqual(buildSalesTree({ sales: [] }).total, 0);
  assert.equal(buildSalesTree({ sales: [] }).consistent, true);
});

test("the Faturáveis da VCG do not open by city, since it is only Rio Bonito", () => {
  const tree = plain(buildSalesTree({ sales: AMOSTRA }));
  assert.deepEqual(tree.branches.map((b) => [b.key, b.byCity]), [["comercial", true], ["vcgSale", false], ["vcgCadastral", false]]);
});

test("tells the implantation tree how many of each leaf come from sales", () => {
  const sales = [
    ...AMOSTRA,
    // Faturada em referência posterior: continua apontando para a folha de lá.
    venda("comercial", "sale", "billed", "Rio Bonito", destino("in:Serviços:backlog:later", "Implantação · Serviços · Backlog (cobrança em referência posterior)", true)),
  ];
  const fromSales = plain(salesInImplantation(sales));
  assert.deepEqual(fromSales, {
    services: { billed: 2, social: 0, backlog: 2, withoutRegistration: 0 },
    vcg: { billed: 1, social: 1, backlog: 0, withoutRegistration: 0 },
  });

  const front = (o) => ({ implanted: 0, billed: 0, social: 0, backlog: 0, withoutRegistration: 0, ...o });
  const arvore = plain(
    buildImplantationTree({
      services: front({ implanted: 118, billed: 100, social: 10, backlog: 8 }),
      vcg: front({ implanted: 30, billed: 5, social: 5, withoutRegistration: 20 }),
      fromSales,
    }),
  );
  assert.equal(arvore.consistent, true);
  const folha = (ramo, chave) => arvore.branches.find((b) => b.key === ramo).leaves.find((l) => l.key === chave);
  assert.equal(folha("services", "billed").fromSales, 2);
  assert.equal(folha("services", "backlog").fromSales, 2);
  assert.equal(folha("vcg", "social").fromSales, 1);
  // Sem a árvore de vendas, as folhas não dizem nada de vendas.
  const sem = plain(buildImplantationTree({ services: front({ implanted: 1, backlog: 1 }), vcg: front() }));
  assert.equal(sem.branches[0].leaves[0].fromSales, undefined);
});

test("flags it when a leaf has more sales than implantations", () => {
  const front = (o) => ({ implanted: 0, billed: 0, social: 0, backlog: 0, withoutRegistration: 0, ...o });
  const demais = { services: { billed: 3 }, vcg: {} };
  const arvore = plain(buildImplantationTree({ services: front({ implanted: 2, billed: 2 }), vcg: front(), fromSales: demais }));
  assert.equal(arvore.consistent, false);
  // Nem uma folha escondida pode ter vendas.
  const escondida = plain(buildImplantationTree({ services: front({ implanted: 2, billed: 2 }), vcg: front(), fromSales: { services: { withoutRegistration: 1 }, vcg: {} } }));
  assert.equal(escondida.consistent, false);
});

test("draws the tree like the implantation one: root, three boxes, three caixinhas each with where the sales are", () => {
  const tree = buildSalesTree({ sales: AMOSTRA });
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree }));
  assert.match(html, /aria-label="Árvore das vendas"/);
  // Comercial, Faturáveis - Venda e Faturáveis - Cadastro Completo, com as três caixinhas de cada um.
  assert.deepEqual([...html.matchAll(/data-branch="([^"]+)"/g)].map((m) => m[1]), ["comercial", "vcgSale", "vcgCadastral"]);
  assert.match(html, />Faturáveis - Venda</);
  assert.match(html, />Faturáveis - Cadastro Completo</);
  assert.equal([...html.matchAll(/data-leaf="([^"]+)"/g)].length, 9);
  // "Onde está" só nas caixinhas que têm venda (3 das 9 estão vazias).
  assert.equal([...html.matchAll(/data-destinations="([^"]+)"/g)].length, 9 - 3);
  assert.match(html, /Onde está:/);
  // O selo diz se a venda já está na árvore de implantação ou ainda está fora dela.
  assert.match(html, /data-destination="in"[^>]*>.*?Implantação · Serviços · Backlog/);
  assert.match(html, /data-destination="out"[^>]*>.*?Sem implantação/);
  // A VCG já vem aberta em venda e cadastro completo: não há legenda de "Venda 2 · Tratativa".
  assert.doesNotMatch(html, /Tratativa cadastral \d/);
  // "+" só no total e no Comercial (a frente e as três caixinhas): 1 + 1 + 3 = 5; a VCG não tem.
  const mais = [...html.matchAll(/data-city-toggle="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(mais, ["sales", "comercial", "comercial:billed", "comercial:social", "comercial:backlog"]);
  assert.ok(html.includes('aria-expanded="false"'));
  // A lista por cidade abre no lugar, no Comercial e no total; na VCG não há lista.
  const aberto = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree, defaultOpen: ["comercial", "vcgSale", "vcgCadastral", "vcgSale:backlog", "comercial:backlog"] }),
  );
  assert.match(aberto, /data-cities="comercial"/);
  assert.match(aberto, /data-cities="comercial:backlog"/);
  assert.match(aberto, /Cantagalo/);
  assert.doesNotMatch(aberto, /data-cities="vcg/);
});

const h = loadDashboardHelpers([
  "norm",
  "implantationLeaf",
  "countImplantationSituations",
  "saleDestination",
  "implantationTrailByConnection",
  "backlogReason",
  "faturableBox",
]);

test("the leaf of an implantation is the one countImplantationSituations counts", () => {
  const statuses = ["Faturada", "Não faturada — Social", "Backlog", "Com serviço adicional", "Clientes sem cadastro"];
  const folhaDaContagem = (contagem) =>
    contagem.billed ? "billed" : contagem.social ? "social" : contagem.backlog ? "backlog" : contagem.withoutRegistration ? "withoutRegistration" : null;
  for (const status of statuses)
    for (const social of [false, true])
      for (const front of ["Serviços", "VCG"]) {
        const registro = { status, social, front };
        const contagem = plain(h.countImplantationSituations([registro]));
        assert.equal(h.implantationLeaf(registro), folhaDaContagem(contagem), JSON.stringify(registro));
      }
});

test("a sale lands on the implantation leaf where its matrícula is, or on the reason it is still outside", () => {
  const destino = (entrada) => plain(h.saleDestination({ saleMonth: "2026-09", box: "backlog", implantation: undefined, trail: undefined, consulta: undefined, ...entrada }));
  // Implantada no mês: aponta para a folha da árvore de implantação.
  const dentro = destino({ implantation: { front: "Serviços", leaf: "backlog" } });
  assert.deepEqual([dentro.id, dentro.label, dentro.inImplantation], ["in:Serviços:backlog", "Implantação · Serviços · Backlog", true]);
  // Faturada em referência posterior ao mês: a folha de lá ainda é Backlog, e a árvore diz isso.
  const depois = destino({ box: "billed", implantation: { front: "VCG", leaf: "withoutRegistration" } });
  assert.equal(depois.id, "in:VCG:withoutRegistration:later");
  assert.match(depois.label, /cobrança em referência posterior/);
  // Faturada e implantada no mês: sem o aviso.
  assert.equal(destino({ box: "billed", implantation: { front: "VCG", leaf: "billed" } }).id, "in:VCG:billed");
  // Fora da implantação do mês: implantada em outro mês, ou o motivo de sempre.
  assert.equal(destino({ trail: { finalizedAt: new Date(2026, 9, 2), attempt: null } }).id, "out:implantedOtherMonth");
  assert.equal(destino({ trail: { finalizedAt: null, attempt: { date: new Date(2026, 8, 30), status: "PARALISADA" } } }).id, "out:attemptPaused");
  assert.equal(destino({}).id, "out:noImplantation");
  assert.equal(destino({}).inImplantation, false);
});

test("the Árvore tab shows the sales tree first, with the implantation tree right below it", () => {
  const aba = dashboard.slice(dashboard.indexOf('<TabsContent value="arvore"'), dashboard.indexOf('<TabsContent\n              value="termos"'));
  const vendas = aba.indexOf("<SalesTreeView tree={model.salesTree} />");
  const implantacoes = aba.indexOf("<ImplantationTreeView tree={model.implantationTree} />");
  assert.ok(vendas > 0 && implantacoes > vendas, "a árvore de vendas vem antes da de implantação");
  assert.match(aba, /title="Árvore das vendas"/);
  assert.match(aba, /title="Árvore das implantações"/);
  // O total da árvore é o Total de vendas dos cards, e ela diz quando não fecha.
  assert.match(aba, /model\.salesTree\.total === model\.salesTotal/);
  assert.match(dashboard, /indicator: "Árvore das vendas",\s*displayed: salesTotal,\s*recalculated: salesTree\.total,/);
});

test("the sales tree reads the same sales and the same classification as the cards", () => {
  // O Comercial e a Faturável VCG são as mesmas vendas do Total de vendas.
  assert.match(dashboard, /commercialSalesRecords\.forEach\(\(record, index\) =>/);
  assert.match(dashboard, /resolvedFaturableSalesRecords\.forEach\(\(record\) =>/);
  // A caixinha vem da mesma conta dos cards, e o destino, das implantações do mês.
  assert.match(dashboard, /const box = faturableBox\(\s*faturableStatus\(\s*connection,/);
  assert.match(dashboard, /const box = faturableBox\(item\.status\);/);
  assert.match(dashboard, /implantation: implantationByConnection\.get\(connection\)/);
  assert.match(dashboard, /leaf: implantationLeaf\(record\)/);
  // A árvore de implantação recebe quantas das suas folhas vêm de vendas.
  assert.match(dashboard, /fromSales: salesFromImplantation,/);
  // Outros canais fica fora, como no Total de vendas.
  const bloco = dashboard.slice(dashboard.indexOf("const treeSales: SalesTreeSale[] = [];"), dashboard.indexOf("const salesTree = buildSalesTree"));
  assert.doesNotMatch(bloco, /otherSalesRecords/);
});
