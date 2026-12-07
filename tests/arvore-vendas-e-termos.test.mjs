import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (14/10/2026), com os prints dos cards das abas Vendas e Termos:
// "Transforme esses cartões em árvore e pode retirar a aba árvore do painel pois não é
// mais necessária."
//
// - Aba Vendas e Implantação: os quatro cards (Total de vendas, Venda comercial, Base
//   Faturável, Venda Outros Canais) viram uma árvore: TOTAL DE VENDAS → Comercial e Base
//   Faturável → Faturadas, Social e Backlog (com as três etapas do Backlog). A Venda
//   Outros Canais fica à parte, fora do total. Os detalhes da Base Faturável (onde estão
//   as Social e as Faturadas, Venda × Tratativa cadastral, por que o Backlog ainda não
//   faturou) seguem logo abaixo da árvore.
// - Aba Termos: os três cards (Termos aplicados, Serviços, VCG) viram a árvore dos termos
//   (TERMOS APLICADOS → Serviços e VCG → a situação de cada termo), que estava na aba Árvore.
// - A aba Árvore sai do painel.
// Nenhum número mudou: as árvores só reúnem os números dos cards.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [modelSource, viewSource, baseViewSource, dashboard, readme, claude] = await Promise.all([
  read("lib/sales-tree.ts"),
  read("components/sales-tree.tsx"),
  read("components/implantation-tree.tsx"),
  read("app/dashboard-client.tsx"),
  read("README.md"),
  read("CLAUDE.md"),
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
const treeModel = run(modelSource);
const { buildSalesTree } = treeModel;
const baseView = run(baseViewSource, (name) => (name === "react" ? React : {}));
const { SalesTreeView } = run(viewSource, (name) =>
  name === "@/components/implantation-tree"
    ? baseView
    : name === "react"
      ? React
      : name === "@/lib/sales-tree"
        ? treeModel
        : {},
);
const plain = (value) => JSON.parse(JSON.stringify(value));

// Os números do print de out/26: Total 103 = Comercial 85 + Base Faturável 16 + Venda Outros Canais 2 (a Venda Outros
// Canais soma no total desde 21/10/2026: "Pode juntar vendas de outros canais nos totais igual ao pdf"); a Base abre em
// Faturadas 2, Social 8 e Backlog 6 (3 pendentes de implantação, 3 de tratativa, 0 aguardando).
const STAGES = [
  { key: "pendingImplantation", label: "Pendente de Implantação", value: 3 },
  { key: "pendingTreatment", label: "Pendente de Tratativa", value: 3 },
  { key: "awaitingBilling", label: "Aguardando faturamento", value: 0 },
];
const EXEMPLO = {
  total: 103,
  commercial: 85,
  faturable: { total: 16, billed: 2, social: 8, backlog: 6, stages: STAGES },
  otherChannels: 2,
};

test("builds TOTAL DE VENDAS from the card numbers: Comercial + Base Faturável + Venda Outros Canais", () => {
  const tree = plain(buildSalesTree(EXEMPLO));
  assert.equal(tree.label, "TOTAL DE VENDAS");
  assert.equal(tree.total, 103);
  assert.deepEqual(tree.commercial, { label: "Venda comercial", value: 85, cities: [] });
  assert.equal(tree.faturable.label, "Base Faturável");
  assert.equal(tree.faturable.value, 16);
  assert.deepEqual(
    tree.faturable.leaves.map((leaf) => [leaf.key, leaf.label, leaf.value]),
    [
      ["billed", "Faturadas", 2],
      ["social", "Social", 8],
      ["backlog", "Backlog", 6],
    ],
  );
  // As etapas ficam só embaixo do Backlog, na ordem em que a matrícula caminha até a cobrança.
  assert.deepEqual(tree.faturable.leaves[0].stages, []);
  assert.deepEqual(tree.faturable.leaves[1].stages, []);
  assert.deepEqual(
    tree.faturable.leaves[2].stages.map((stage) => [stage.label, stage.value]),
    [
      ["Pendente de Implantação", 3],
      ["Pendente de Tratativa", 3],
      ["Aguardando faturamento", 0],
    ],
  );
  // A Venda Outros Canais soma no total (antes ficava à parte, fora dele).
  assert.deepEqual(tree.otherChannels, { label: "Venda Outros Canais", value: 2, cities: [] });
  assert.equal(tree.total, tree.commercial.value + tree.faturable.value + tree.otherChannels.value);
  assert.equal(tree.consistent, true);
});

test("checks by itself that every part adds up, and says which one does not", () => {
  const ok = plain(buildSalesTree(EXEMPLO));
  assert.deepEqual(ok.checks, {
    frontsAddUpToTotal: true,
    boxesAddUpToFaturable: true,
    stagesAddUpToBacklog: true,
    citiesAddUp: true,
  });
  // Comercial + Base + Outros Canais não dá o total.
  const totalErrado = plain(buildSalesTree({ ...EXEMPLO, total: 104 }));
  assert.equal(totalErrado.checks.frontsAddUpToTotal, false);
  assert.equal(totalErrado.consistent, false);
  // Faturadas + Social + Backlog não dá a Base.
  const caixinhas = plain(
    buildSalesTree({ ...EXEMPLO, faturable: { ...EXEMPLO.faturable, billed: 3 } }),
  );
  assert.equal(caixinhas.checks.boxesAddUpToFaturable, false);
  assert.equal(caixinhas.consistent, false);
  // As etapas não dão o Backlog.
  const etapas = plain(
    buildSalesTree({
      ...EXEMPLO,
      faturable: { ...EXEMPLO.faturable, stages: [{ ...STAGES[0], value: 2 }, STAGES[1], STAGES[2]] },
    }),
  );
  assert.equal(etapas.checks.stagesAddUpToBacklog, false);
  assert.equal(etapas.consistent, false);
  // Tudo zerado também fecha (mês sem venda).
  const vazio = plain(
    buildSalesTree({
      total: 0,
      commercial: 0,
      faturable: {
        total: 0,
        billed: 0,
        social: 0,
        backlog: 0,
        stages: STAGES.map((stage) => ({ ...stage, value: 0 })),
      },
      otherChannels: 0,
    }),
  );
  assert.equal(vazio.consistent, true);
});

test("draws the tree in the same visual language as the other trees, with names and numbers only", () => {
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree: buildSalesTree(EXEMPLO) }));
  assert.match(html, /role="group" aria-label="Árvore das vendas"/);
  for (const texto of [
    "TOTAL DE VENDAS",
    "Venda comercial",
    "Base Faturável",
    "Faturadas",
    "Social",
    "Backlog",
    "Pendente de Implantação",
    "Pendente de Tratativa",
    "Aguardando faturamento",
    "Venda Outros Canais",
    "soma no total",
  ])
    assert.ok(html.includes(texto), texto);
  assert.match(html, /data-sales-total/);
  assert.match(html, /data-branch="commercial"/);
  assert.match(html, /data-branch="faturable"/);
  for (const folha of ["billed", "social", "backlog"]) assert.match(html, new RegExp(`data-leaf="${folha}"`));
  for (const etapa of ["pendingImplantation", "pendingTreatment", "awaitingBilling"])
    assert.match(html, new RegExp(`data-backlog-stage="${etapa}"`));
  assert.match(html, /data-other-channels/);
  // A etapa vazia aparece (com 0) em vez de sumir.
  assert.match(html, /Aguardando faturamento<\/span><span[^>]*>0<\/span>/);
  // Sem percentuais nem explicações: só nome e número (como as outras árvores).
  assert.doesNotMatch(html, /%/);
  // Os números do print.
  for (const numero of ["103", "85", "16"]) assert.ok(html.includes(`>${numero}<`), numero);
  assert.doesNotMatch(html, /fora do total/);
});

test("the Vendas tab shows the tree instead of the four cards, with the Base Faturável details right below it", () => {
  const secao = dashboard.slice(
    dashboard.indexOf('id="sales-section-title"'),
    dashboard.indexOf('title="Vendas por dia"'),
  );
  assert.ok(secao.length > 0, "a seção de Vendas foi encontrada");
  assert.doesNotMatch(secao, /<KpiCard/);
  assert.match(secao, /<SalesTreeView\s+tree=\{region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\}/);
  // A árvore diz quando não fecha (como a mini árvore das implantações).
  assert.match(secao, /model\.salesTree\.consistent \? null/);
  // Os detalhes da Base Faturável ficam embaixo, na mesma ordem de antes.
  const detalhe = secao.slice(secao.indexOf("data-sales-tree-detail"));
  const ordem = ["<SocialSplitNote", "<BilledSplitNote", "<FaturableKinds", "<FaturableBacklogReasons"].map((parte) =>
    detalhe.indexOf(parte),
  );
  assert.ok(ordem.every((posicao) => posicao >= 0), "todos os detalhes seguem na aba");
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem);
  // Os números são os dos cards (nenhum com fonte própria) e a Conferências confere a soma.
  assert.match(
    dashboard,
    /indicator: "Árvore das vendas",\s*displayed: salesTotal,\s*recalculated:\s*salesTree\.commercial\.value \+\s*salesTree\.faturable\.leaves\.reduce\(/,
  );
  // O PDF segue lendo só o que as equipes de campo venderam (Comercial + Base Faturável): ele soma Outros Canais
  // por conta própria, na linha do quadro Resultado.
  assert.match(dashboard, /total: model\.commercial \+ model\.vcgSales,/);
});

test("the Termos tab shows the term tree instead of the three cards, named TERMOS APLICADOS", () => {
  const secao = dashboard.slice(
    dashboard.indexOf('id="terms-production-title"'),
    dashboard.indexOf('title="Produção diária por frente"'),
  );
  assert.ok(secao.length > 0, "a seção de Termos foi encontrada");
  assert.doesNotMatch(secao, /<KpiCard/);
  assert.match(secao, /<TermTreeView\s+tree=\{model\.termTree\}\s+label="TERMOS APLICADOS"\s*\/>/);
  // Só aparece aviso quando a árvore não fecha com os Termos aplicados.
  assert.match(
    secao,
    /model\.termTree\.consistent &&\s*model\.termTree\.total === model\.termsProduced \? null/,
  );
  // O modelo da árvore segue o de sempre (as mesmas listas dos cards da aba).
  assert.match(dashboard, /const termTree = buildTermTree\(\{/);
  // Os campos que os outros lugares leem continuam no modelo (Excel e resumo).
  assert.match(dashboard, /termServices: appliedTotal - appliedVcg,/);
  assert.match(dashboard, /termVcg,/);
});

test("the Árvore tab is gone: no trigger, no panel, no label, five tabs in the navigation", () => {
  assert.doesNotMatch(dashboard, /value="arvore"/);
  assert.doesNotMatch(dashboard, /arvore: "Árvore"/);
  assert.doesNotMatch(dashboard, /<Network \/>/);
  assert.doesNotMatch(dashboard, /import \{[^}]*\bNetwork\b/);
  assert.match(dashboard, /sm:grid-cols-3 lg:grid-cols-5/);
  assert.doesNotMatch(dashboard, /lg:grid-cols-6/);
  // As cinco abas que ficam.
  const abas = [...dashboard.matchAll(/<TabsTrigger\s+value="([a-z]+)"/g)].map((match) => match[1]);
  assert.deepEqual(abas, ["resumo", "vendas", "termos", "vcg", "insights"]);
  // O que a aba tinha segue no painel: a árvore das implantações (mini árvore, com o "+" por
  // cidade) e a dos termos (na aba Termos), e a nota das matrículas repetidas só quando há repetida.
  assert.match(dashboard, /ariaLabel="Mini árvore das implantações"/);
  assert.match(dashboard, /hasRepeatedImplantations\(model\.implantationDuplicates\)/);
  assert.match(dashboard, /function hasRepeatedImplantations\(/);
  // Os modelos que as conferências usam seguem.
  assert.match(dashboard, /indicator: "Árvore dos termos"/);
  assert.match(dashboard, /const implantationTree = buildImplantationTree\(/);
});

test("the new tree reuses the shared drawing primitives, with the \"+\" by city of the other trees", () => {
  assert.match(viewSource, /from "@\/components\/implantation-tree"/);
  assert.match(viewSource, /BRANCH_STYLES,\s+CityList,\s+CityToggle,\s+Link,\s+TONES,\s+TreeScope,\s+count,\s+toggleTreeNode,/);
  assert.equal(existsSync(new URL("../lib/sales-tree.ts", import.meta.url).pathname), true);
});

// ---- O "+" por cidade (pedido do usuário, 14/10/2026): em cada número, menos na Base Faturável
// ("Faturável não precisa pois sabemos que são todas de Rio Bonito").
const CIDADES = {
  total: [
    { name: "Cordeiro", value: 42 },
    { name: "Rio Bonito", value: 61 },
  ],
  commercial: [
    { name: "Cordeiro", value: 40 },
    { name: "Rio Bonito", value: 45 },
  ],
  otherChannels: [{ name: "Cordeiro", value: 2 }],
};
const COM_CIDADES = { ...EXEMPLO, cities: CIDADES };

test("opens the Total, the Comercial and the Outros Canais by city, ordered from the biggest, and checks they add up", () => {
  const tree = plain(buildSalesTree(COM_CIDADES));
  assert.deepEqual(tree.cities, [
    { name: "Rio Bonito", value: 61 },
    { name: "Cordeiro", value: 42 },
  ]);
  assert.deepEqual(tree.commercial.cities, [
    { name: "Rio Bonito", value: 45 },
    { name: "Cordeiro", value: 40 },
  ]);
  assert.deepEqual(tree.otherChannels.cities, [{ name: "Cordeiro", value: 2 }]);
  // A Base Faturável não abre por cidade: o modelo nem a carrega.
  assert.equal("cities" in tree.faturable, false);
  assert.ok(tree.faturable.leaves.every((leaf) => !("cities" in leaf)));
  assert.equal(tree.checks.citiesAddUp, true);
  assert.equal(tree.consistent, true);
  // Cidade com zero fica de fora e o empate vai pelo nome.
  const empate = plain(
    buildSalesTree({
      ...EXEMPLO,
      cities: {
        total: [{ name: "B", value: 50 }, { name: "A", value: 50 }, { name: "Zero", value: 0 }],
        commercial: [{ name: "Vazia", value: 0 }, ...CIDADES.commercial],
        otherChannels: CIDADES.otherChannels,
      },
    }),
  );
  assert.deepEqual(empate.cities.map((city) => city.name), ["A", "B"]);
  assert.ok(!empate.commercial.cities.some((city) => city.name === "Vazia"));
});

test("says so when the cities do not add up to a number (a sale without city is not hidden)", () => {
  const faltando = plain(
    buildSalesTree({
      ...EXEMPLO,
      cities: { ...CIDADES, total: [{ name: "Rio Bonito", value: 60 }, { name: "Cordeiro", value: 42 }] },
    }),
  );
  assert.equal(faltando.checks.citiesAddUp, false);
  assert.equal(faltando.consistent, false);
  // Sem cidades informadas, os nós só não abrem por cidade e nada reclama.
  assert.equal(plain(buildSalesTree(EXEMPLO)).checks.citiesAddUp, true);
});

test("draws the \"+\" on Total, Comercial and Outros Canais only, never on the Base Faturável or its boxes", () => {
  const tree = buildSalesTree(COM_CIDADES);
  const fechada = renderToStaticMarkup(React.createElement(SalesTreeView, { tree }));
  assert.match(fechada, /data-city-toggle="total"/);
  assert.match(fechada, /data-city-toggle="commercial"/);
  assert.match(fechada, /data-city-toggle="otherChannels"/);
  assert.doesNotMatch(fechada, /data-city-toggle="faturable/);
  assert.equal((fechada.match(/data-city-toggle=/g) ?? []).length, 3);
  // Fechada, nenhuma lista de cidades aparece; aberta, aparece no lugar do nó.
  assert.doesNotMatch(fechada, /data-cities=/);
  const aberta = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree, defaultOpen: ["total", "commercial", "otherChannels"] }),
  );
  for (const id of ["total", "commercial", "otherChannels"])
    assert.match(aberta, new RegExp(`data-cities="${id}"`));
  assert.match(aberta, /Rio Bonito/);
  assert.match(aberta, /Cordeiro/);
  // Os ids têm prefixo próprio, para não repetir com as árvores das outras abas.
  assert.match(aberta, /id="tree-cities-vendas-total"/);
  assert.match(aberta, /aria-controls="tree-cities-vendas-total"/);
  // Os números dos cards seguem iguais com o nó aberto.
  for (const numero of ["103", "85", "16"]) assert.ok(aberta.includes(`>${numero}<`), numero);
});

test("puts the Venda Outros Canais card at the top of the tree, beside the fronts, instead of in a row of its own below it", () => {
  // Pedido do usuário (19/10/2026): "Mova esse card para cima para ganharmos espaço".
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree: buildSalesTree(EXEMPLO), otherGoal: 15 }));
  const grupo = html.slice(html.indexOf('role="group"'));
  const outros = grupo.indexOf("data-other-channels");
  const total = grupo.indexOf("data-sales-total");
  const frentes = grupo.indexOf('data-branch="commercial"');
  // Está dentro da linha da árvore, antes do TOTAL e das frentes (no pé da árvore não sobra nada).
  assert.ok(outros > 0 && outros < total && total < frentes, "Outros Canais vem antes do TOTAL e das frentes");
  assert.doesNotMatch(html, /<div class="space-y-4" data-sales-tree>/);
  // Em tela estreita (sem espaço a ganhar) ele segue no fim da pilha, e o traço do TOTAL sai do meio do TOTAL.
  assert.match(html, /class="order-last [^"]*lg:order-none[^"]*" data-other-channels/);
  // Aberto, o cartão traz as cidades no lugar e o TOTAL continua inteiro.
  const aberta = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree: buildSalesTree(COM_CIDADES), defaultOpen: ["otherChannels"] }),
  );
  assert.ok(aberta.indexOf('data-cities="otherChannels"') < aberta.indexOf("data-sales-total"));
  assert.match(aberta, /data-sales-total/);
});

test("feeds the cities from the same records as the sales ranking by city, and a check in Conferências", () => {
  // As cidades do total são as do ranking mais as da Venda Outros Canais, que soma no total.
  assert.match(
    dashboard,
    /total: cityCountsOf\(\[\s*\.\.\.countedSalesRecords\.map\(\(record\) => record\.city\),\s*\.\.\.otherInTotalCities,\s*\]\),/,
  );
  assert.match(dashboard, /commercial: cityCountsOf\(commercialSalesRecords\.map\(\(record\) => record\.city\)\),/);
  assert.match(dashboard, /interiorCityLabel\(val\(row, "LOCALIDADE"\)\) \|\| "Cidade não informada"/);
  assert.match(
    dashboard,
    /indicator: "Árvore das vendas: cidades somam o total",\s*displayed: salesTotal,\s*recalculated: salesTree\.cities\.reduce\(/,
  );
  // As mesmas cidades do ranking, sem o corte do top 10.
  assert.match(dashboard, /const salesByCity = rankedSales\(countedSalesRecords, "city"\)\.slice\(0, 10\);/);
});

test("the docs say the Árvore tab is gone and that the sales tree is the cards' tree", () => {
  assert.match(claude, /aba Árvore saiu do painel/);
  assert.match(claude, /Árvore das vendas/);
  assert.match(readme, /Árvore das vendas/);
});
