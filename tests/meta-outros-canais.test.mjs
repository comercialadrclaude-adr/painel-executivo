import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";
import { loadSummaryReport, loadSummaryText, loadSummaryTrees, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (15/10/2026), com o print do Metas.xlsx (Mês | Indicador | Frente | Meta, com a linha
// "Venda | Outros Canais | 15" em set/26, out/26 e dez/26): "Coloquei nas metas também a meta de Vendas de
// Outros canais. Coloque no Painel e nos pdf."
//
// A meta de Outros Canais é só de Vendas e fica FORA da meta total, como a própria Venda Outros Canais.
// Antes, essa linha caía na frente "Total" (o painel não conhecia "Outros Canais") e a meta total de Vendas
// passava a ser 15 em vez de Comercial + VCG.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [badgeSource, treeModelSource, treeViewSource, baseViewSource, matrixSource, dashboard, claude, readme] =
  await Promise.all([
    read("components/goal-split-badge.tsx"),
    read("lib/sales-tree.ts"),
    read("components/sales-tree.tsx"),
    read("components/implantation-tree.tsx"),
    read("lib/daily-matrix.ts"),
    read("app/dashboard-client.tsx"),
    read("CLAUDE.md"),
    read("README.md"),
  ]);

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
const baseView = run(baseViewSource, (name) => (name === "react" ? React : {}));
const palette = run(matrixSource);
const { GoalSplitBadge } = run(badgeSource, (name) =>
  name === "@/components/implantation-tree" ? baseView : name === "@/lib/daily-matrix" ? palette : {},
);
const { buildSalesTree } = run(treeModelSource);
const { SalesTreeView } = run(treeViewSource, (name) =>
  name === "@/components/implantation-tree" ? baseView : name === "react" ? React : {},
);
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const helpers = loadDashboardHelpers(["goalEntriesFromRows", "goalValue", "goalTotalValue", "norm"]);
const row = (record, sheet = "Metas 2026") => {
  const linha = { __FILE: "Metas.xlsx", __SHEET: sheet };
  for (const [key, value] of Object.entries(record)) linha[helpers.norm(key)] = value;
  return linha;
};
// A planilha do print: formato longo, uma linha por mês, indicador e frente.
const PLANILHA = [
  row({ "Mês": "set/26", Indicador: "Venda", Frente: "Comercial", Meta: 253 }),
  row({ "Mês": "set/26", Indicador: "Venda", Frente: "VCG", Meta: 80 }),
  row({ "Mês": "set/26", Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
  row({ "Mês": "set/26", Indicador: "Implantação", Frente: "Serviços", Meta: 253 }),
  row({ "Mês": "set/26", Indicador: "Implantação", Frente: "VCG", Meta: 290 }),
  row({ "Mês": "out/26", Indicador: "Venda", Frente: "Comercial", Meta: 200 }),
  row({ "Mês": "out/26", Indicador: "Venda", Frente: "VCG", Meta: 80 }),
  row({ "Mês": "out/26", Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
  row({ "Mês": "dez/26", Indicador: "Venda", Frente: "Comercial", Meta: 253 }),
  row({ "Mês": "dez/26", Indicador: "Venda", Frente: "VCG", Meta: 0 }),
  row({ "Mês": "dez/26", Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
  // A nota de rodapé da planilha (só texto na primeira coluna) não é meta de nada.
  row({ "Mês": "Mesma meta mensal repetida em todos os meses (placeholder)" }),
];

test("reads the Outros Canais goal as its own front, and keeps it out of the total goal", () => {
  const entries = helpers.goalEntriesFromRows(PLANILHA);
  assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Outros canais"), 15);
  assert.equal(helpers.goalValue(entries, "2026-10", "venda", "Outros canais"), 15);
  // O erro de antes: a linha caía no "Total" e a meta total de Vendas virava 15.
  assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Total"), null);
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 253 + 80);
  assert.equal(helpers.goalTotalValue(entries, "2026-10", "venda"), 200 + 80);
  // Comercial e VCG seguem os do Metas.xlsx; a meta zero continua zero.
  assert.equal(helpers.goalValue(entries, "2026-10", "venda", "Comercial"), 200);
  assert.equal(helpers.goalValue(entries, "2026-12", "venda", "VCG"), 0);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda"), 253 + 0);
  // Os outros indicadores não mudam.
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "implantacao"), 253 + 290);
  // Não existe meta de Outros Canais fora de Vendas.
  assert.equal(helpers.goalValue(entries, "2026-09", "implantacao", "Outros canais"), null);
});

test("an explicit Total row still rules the total goal, with or without Outros Canais", () => {
  const entries = helpers.goalEntriesFromRows([
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "Comercial", Meta: 253 }),
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "Total", Meta: 400 }),
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
  ]);
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 400);
  assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Outros canais"), 15);
});

test("reads Outros Canais in the other spellings (months in columns, singular, only 'Outros')", () => {
  // Meses nas colunas e o nome da frente junto do indicador.
  const largo = helpers.goalEntriesFromRows([
    row({ Indicador: "Venda Comercial", "set/26": 295 }),
    row({ Indicador: "Venda VCG", "set/26": 80 }),
    row({ Indicador: "Venda Outros Canais", "set/26": 15 }),
  ]);
  assert.equal(helpers.goalValue(largo, "2026-09", "venda", "Outros canais"), 15);
  assert.equal(helpers.goalTotalValue(largo, "2026-09", "venda"), 375);
  for (const escrita of ["Outros canais", "OUTROS CANAIS", "Outro Canal", "Outros"]) {
    const entries = helpers.goalEntriesFromRows([
      row({ "Mês": "set/26", Indicador: "Venda", Frente: escrita, Meta: 15 }),
      row({ "Mês": "set/26", Indicador: "Venda", Frente: "Comercial", Meta: 295 }),
    ]);
    assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Outros canais"), 15, escrita);
    assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 295, escrita);
  }
  // A linha que só diz "Outros Canais" (sem a palavra Venda) também é de vendas.
  const soCanais = helpers.goalEntriesFromRows([
    row({ "Mês": "set/26", Indicador: "Outros Canais", Meta: 15 }),
  ]);
  assert.equal(helpers.goalValue(soCanais, "2026-09", "venda", "Outros canais"), 15);
});

test("the model gives the Outros Canais goal to the Vendas tab and to the PDFs, apart from the total", () => {
  assert.match(
    dashboard,
    /other:\s*indicator === "venda"\s*\? goalValue\(goalEntries, goalReferenceMonth, indicator, "Outros canais"\)\s*: null/,
  );
  assert.match(dashboard, /otherChannelGoal: model\.goalReferenceFronts\.venda\.other/);
  assert.match(dashboard, /other=\{model\.goalReferenceFronts\.venda\.other\}/);
  assert.match(dashboard, /otherGoal=\{model\.goalReferenceFronts\.venda\.other\}/);
  // O total da meta continua sendo só Comercial + VCG (a meta de outros canais não entra).
  assert.match(dashboard, /entry\.front !== "Outros canais"/);
});

test("the Vendas tab badge shows the Outros Canais goal, outside the total", () => {
  const goals = { services: 200, vcg: 80, total: 280 };
  const props = { name: "Venda", monthText: "out/26", goals, labels: ["Comercial", "VCG"], tone: "sky" };
  const com = textOf(renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, other: 15 })));
  assert.equal(com, "Meta de Venda (out/26) Comercial 200 VCG 80 Total 280 Outros canais 15 (fora do total)");
  // Sem meta de outros canais, o selo é o de antes.
  const sem = textOf(renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, other: null })));
  assert.equal(sem, "Meta de Venda (out/26) Comercial 200 VCG 80 Total 280");
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(GoalSplitBadge, props)), /data-goal-other/);
  // A meta zero de Outros Canais aparece como 0 (não some).
  assert.match(textOf(renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, other: 0 }))), /Outros canais 0 /);
});

test("the Venda Outros Canais card of the sales tree shows the goal and what is left", () => {
  const tree = buildSalesTree({
    total: 101,
    commercial: 85,
    faturable: { total: 16, billed: 2, social: 8, backlog: 6, stages: [] },
    otherChannels: 2,
  });
  const html = (otherGoal) => renderToStaticMarkup(React.createElement(SalesTreeView, { tree, otherGoal }));
  const com = html(15);
  assert.match(com, /data-other-goal/);
  assert.match(textOf(com), /Venda Outros Canais 2 \+ fora do total Meta 15 · A realizar 13 \(86,7%\)/);
  // Meta atingida (realizado igual ou acima da meta).
  assert.match(textOf(html(2)), /Meta 2 · Meta atingida/);
  assert.match(textOf(html(1)), /Meta 1 · Meta atingida/);
  // Sem meta cadastrada, o cartão é o de antes; o total e a árvore não mudam.
  const sem = html(null);
  assert.doesNotMatch(sem, /data-other-goal/);
  assert.match(textOf(sem), /Venda Outros Canais 2 \+ fora do total$/);
  assert.equal(tree.total, 101);
});

// Os números do print do PDF: Vendas 93 + 21 = 114 de 295 + 80 = 375; outros canais 2 de 15.
const base = reportData();
const dados = (extra = {}) =>
  reportData({
    production: {
      ...base.production,
      sales: { services: 93, vcg: 21, total: 114 },
      otherChannelSales: 2,
      goals: { ...base.production.goals, sales: 375 },
      frontGoals: { ...base.production.frontGoals, sales: { services: 295, vcg: 80 } },
      ...extra,
    },
  });
const report = loadSummaryReport();
const trees = loadSummaryTrees();
const quadroDeVendas = (html) => {
  const inicio = html.indexOf("<h2>Vendas</h2>");
  const abre = html.indexOf("<table", inicio);
  return textOf(html.slice(abre, html.indexOf("</table>", abre)));
};
const comArvores = (extra) => ({
  ...dados(extra),
  trees: {
    sales: trees.salesTreeForReport({
      label: "TOTAL DE VENDAS",
      total: 114,
      commercial: { label: "Venda comercial", value: 93 },
      faturable: { label: "Base Faturável", value: 21, leaves: [{ label: "Faturadas", value: 21, tone: "green", stages: [] }] },
      otherChannels: { label: "Venda Outros Canais", value: 2 },
    }),
    implantation: trees.treeForReport({ label: "IMPLANTAÇÕES TOTAL", total: 355, branches: [] }),
    terms: trees.treeForReport({ label: "TERMOS", total: 384, branches: [] }, "TERMOS APLICADOS"),
  },
});

test("PDF 1 shows the Outros canais goal as a row under the Total, and no longer needs the loose line", () => {
  const html = report.buildSummaryReportHtml(dados({ otherChannelGoal: 15 }), "t");
  assert.equal(
    quadroDeVendas(html),
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Total 114 375 261 69,6% Outros canais fora do total 2 15 13 86,7%",
  );
  // A linha vem depois do Total, fora dele (o Total segue 375 = 295 + 80), e a frase solta some.
  assert.match(html, /<tr class="total"><td>Total<\/td><td class="n">114<\/td><td class="n goal">375<\/td><td class="n v">261<\/td><td class="n">69,6%<\/td><\/tr><tr class="apart"><td>Outros canais <small>fora do total<\/small><\/td><td class="n">2<\/td><td class="n goal">15<\/td><td class="n v">13<\/td><td class="n">86,7%<\/td><\/tr>/);
  assert.doesNotMatch(html, /<p class="outros">/);
  // Só Vendas tem outros canais: Implantações e Termos ficam como estavam.
  assert.equal((html.match(/<tr class="apart">/g) ?? []).length, 1);
});

test("PDF 1 without the Outros canais goal is the same as before", () => {
  for (const meta of [undefined, null]) {
    const html = report.buildSummaryReportHtml(dados({ otherChannelGoal: meta }), "t");
    assert.doesNotMatch(html, /<tr class="apart">/);
    assert.match(html, /<\/table><p class="outros">Outros canais: <b>2<\/b> · fora do total<\/p>/);
    assert.equal(
      quadroDeVendas(html),
      "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Total 114 375 261 69,6%",
    );
  }
});

test("a reached Outros canais goal says Meta atingida, and a zero goal shows 0", () => {
  const atingida = report.buildSummaryReportHtml(dados({ otherChannelGoal: 2 }), "t");
  assert.match(quadroDeVendas(atingida), /Outros canais fora do total 2 2 0 Meta atingida$/);
  const acima = report.buildSummaryReportHtml(dados({ otherChannelSales: 20, otherChannelGoal: 15 }), "t");
  assert.match(quadroDeVendas(acima), /Outros canais fora do total 20 15 0 Meta atingida$/);
  // Meta zero: mostra 0 e, como nas frentes, não há o que realizar.
  const zero = report.buildSummaryReportHtml(dados({ otherChannelGoal: 0 }), "t");
  assert.match(quadroDeVendas(zero), /Outros canais fora do total 2 0 — —$/);
});

test("PDF 2 has the same Outros canais row under the tree, next to the card that already shows the number", () => {
  const html = report.buildSummaryReportTreesHtml(comArvores({ otherChannelGoal: 15 }), "t");
  const quadros = [...html.matchAll(/<table class="goals-only">.*?<\/table>/gs)].map((m) => textOf(m[0]));
  assert.equal(quadros.length, 3);
  assert.match(quadros[0], /Total 114 375 261 69,6% Outros canais fora do total 2 15 13 86,7%$/);
  // O mesmo quadro de Vendas do PDF 1.
  assert.equal(quadros[0], quadroDeVendas(report.buildSummaryReportHtml(dados({ otherChannelGoal: 15 }), "t")));
  assert.doesNotMatch(html, /<p class="outros">/);
  assert.match(textOf(html), /Venda Outros Canais 2 fora do total/);
  // Sem a meta, o quadro do PDF 2 é o de antes (sem a linha).
  const sem = report.buildSummaryReportTreesHtml(comArvores({}), "t");
  assert.doesNotMatch(sem, /<tr class="apart">/);
});

test("the WhatsApp text stays short: it does not take the Outros canais goal", () => {
  const texto = loadSummaryText().buildSummaryText(dados({ otherChannelGoal: 15 }));
  assert.doesNotMatch(texto, /Meta de Outros|Outros canais.*Meta/);
});

test("the docs record the Outros Canais goal", () => {
  assert.match(claude, /Meta das vendas de Outros Canais/);
  assert.match(claude, /fora da meta total/);
  assert.match(readme, /Outros Canais/);
});
