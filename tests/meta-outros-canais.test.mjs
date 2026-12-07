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
// A meta de Outros Canais é só de Vendas. Em 15/10/2026 ela ficava FORA da meta total, como a própria Venda Outros
// Canais; em 21/10/2026 o usuário pediu "Pode juntar vendas de outros canais nos totais igual ao pdf" e ela passou a
// somar na meta total do painel (Comercial + VCG + Outros canais = 295), como já era nos PDFs. A soma só das
// frentes de campo (200 + 80 = 280), que o PDF e a matriz "por dia" seguem usando, é `goalTotalValue(..., false)`.
// Antes, essa linha caía na frente "Total" (o painel não conhecia "Outros Canais") e a meta total de Vendas
// passava a ser 15 em vez de Comercial + VCG.
//
// Depois ele pediu "E uma linha de total = 295" e "Não coloque outros canais separado nos pdf. Coloque como
// uma linha comum igual ao Comercial e VCG": nos dois PDFs, Outros canais é uma linha comum do quadro e o Total
// soma as três (200 + 80 + 15 = 295 de meta; 93 + 21 + 2 = 116 de realizado). No painel (selo da aba Vendas),
// o Total era Comercial + VCG e o selo ganhava "Total geral 295"; desde 21/10/2026 o Total do selo já é 295.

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
const treeModel = run(treeModelSource);
const { buildSalesTree } = treeModel;
const { SalesTreeView } = run(treeViewSource, (name) =>
  name === "@/components/implantation-tree"
    ? baseView
    : name === "react"
      ? React
      : name === "@/lib/sales-tree"
        ? treeModel
        : {},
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

test("reads the Outros Canais goal as its own front, and counts it in the total goal (field-only with withOther = false)", () => {
  const entries = helpers.goalEntriesFromRows(PLANILHA);
  assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Outros canais"), 15);
  assert.equal(helpers.goalValue(entries, "2026-10", "venda", "Outros canais"), 15);
  // O erro de antes: a linha caía no "Total" e a meta total de Vendas virava 15.
  assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Total"), null);
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 253 + 80 + 15);
  assert.equal(helpers.goalTotalValue(entries, "2026-10", "venda"), 200 + 80 + 15);
  // Só as frentes de campo (o que o PDF e a matriz "por dia" usam): sem a meta de Outros Canais.
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda", false), 253 + 80);
  assert.equal(helpers.goalTotalValue(entries, "2026-10", "venda", false), 200 + 80);
  // Comercial e VCG seguem os do Metas.xlsx; a meta zero continua zero.
  assert.equal(helpers.goalValue(entries, "2026-10", "venda", "Comercial"), 200);
  assert.equal(helpers.goalValue(entries, "2026-12", "venda", "VCG"), 0);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda"), 253 + 0 + 15);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda", false), 253 + 0);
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
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda", false), 400);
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
  assert.equal(helpers.goalTotalValue(largo, "2026-09", "venda"), 390);
  assert.equal(helpers.goalTotalValue(largo, "2026-09", "venda", false), 375);
  for (const escrita of ["Outros canais", "OUTROS CANAIS", "Outro Canal", "Outros"]) {
    const entries = helpers.goalEntriesFromRows([
      row({ "Mês": "set/26", Indicador: "Venda", Frente: escrita, Meta: 15 }),
      row({ "Mês": "set/26", Indicador: "Venda", Frente: "Comercial", Meta: 295 }),
    ]);
    assert.equal(helpers.goalValue(entries, "2026-09", "venda", "Outros canais"), 15, escrita);
    assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 310, escrita);
    assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda", false), 295, escrita);
  }
  // A linha que só diz "Outros Canais" (sem a palavra Venda) também é de vendas.
  const soCanais = helpers.goalEntriesFromRows([
    row({ "Mês": "set/26", Indicador: "Outros Canais", Meta: 15 }),
  ]);
  assert.equal(helpers.goalValue(soCanais, "2026-09", "venda", "Outros canais"), 15);
});

test("reads the real Metas.xlsx shape: the Outros Canais rows of out/26 and dez/26 come with the month as an Excel date", () => {
  // No Metas.xlsx do usuário (15/10/2026) a linha "Venda | Outros Canais" de set/26 tem o mês em texto
  // ("set/26"), mas as de out/26 e dez/26 têm uma DATA do Excel na coluna Mês (01/10/2026 e 01/12/2026, que o
  // painel recebe como Date). As três têm de cair no mês certo.
  const entries = helpers.goalEntriesFromRows([
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "Comercial", Meta: 200 }),
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "VCG", Meta: 80 }),
    row({ "Mês": "set/26", Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
    row({ "Mês": "out/26", Indicador: "Venda", Frente: "Comercial", Meta: 200 }),
    row({ "Mês": "out/26", Indicador: "Venda", Frente: "VCG", Meta: 80 }),
    row({ "Mês": new Date(2026, 9, 1), Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
    row({ "Mês": "nov/26", Indicador: "Venda", Frente: "Comercial", Meta: 253 }),
    row({ "Mês": "nov/26", Indicador: "Venda", Frente: "VCG", Meta: 80 }),
    row({ "Mês": "dez/26", Indicador: "Venda", Frente: "Comercial", Meta: 253 }),
    row({ "Mês": "dez/26", Indicador: "Venda", Frente: "VCG", Meta: 0 }),
    row({ "Mês": new Date(2026, 11, 1), Indicador: "Venda", Frente: "Outros Canais", Meta: 15 }),
  ]);
  const meta = (mes, frente) => helpers.goalValue(entries, mes, "venda", frente);
  assert.equal(meta("2026-09", "Outros canais"), 15);
  assert.equal(meta("2026-10", "Outros canais"), 15);
  assert.equal(meta("2026-12", "Outros canais"), 15);
  // nov/26 não tem a linha de Outros Canais: sem meta, e o PDF fica como era.
  assert.equal(meta("2026-11", "Outros canais"), null);
  // A meta total do painel soma Outros Canais quando o mês tem a linha: 295 em set e out; só as frentes de campo
  // (Comercial + VCG) seguem 280 com `withOther = false`.
  assert.equal(helpers.goalTotalValue(entries, "2026-09", "venda"), 295);
  assert.equal(helpers.goalTotalValue(entries, "2026-10", "venda"), 295);
  assert.equal(helpers.goalTotalValue(entries, "2026-10", "venda", false), 280);
  assert.equal(helpers.goalTotalValue(entries, "2026-11", "venda"), 333);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda"), 268);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda", false), 253);
});

test("the model gives the Outros Canais goal to the Vendas tab and to the PDFs, and the PDFs keep the field-only total goal", () => {
  assert.match(
    dashboard,
    /other:\s*indicator === "venda"\s*\? goalValue\(goalEntries, goalReferenceMonth, indicator, "Outros canais"\)\s*: null/,
  );
  assert.match(dashboard, /otherChannelGoal: model\.goalReferenceFronts\.venda\.other/);
  assert.match(dashboard, /other=\{model\.goalReferenceFronts\.venda\.other\}/);
  assert.match(dashboard, /otherGoal=\{model\.goalReferenceFronts\.venda\.other\}/);
  // A meta total do painel soma a de Outros canais; só as frentes de campo ficam de fora com `withOther = false`.
  assert.match(dashboard, /\(withOther \|\| entry\.front !== "Outros canais"\)/);
  // O PDF e a matriz "por dia" seguem na meta só de Comercial + VCG (o PDF soma Outros canais por conta própria).
  assert.match(dashboard, /const salesFieldGoal = goalTotalValue\(goalEntries, goalReferenceMonth, "venda", false\);/);
  assert.match(dashboard, /sales: model\.salesFieldGoal,/);
});

test("the Vendas tab badge shows the Outros Canais goal as one more front, already inside the total", () => {
  // O Total do selo é a meta total do painel, que já soma Outros canais (200 + 80 + 15 = 295).
  const goals = { services: 200, vcg: 80, total: 295 };
  const props = { name: "Venda", monthText: "out/26", goals, labels: ["Comercial", "VCG"], tone: "sky" };
  const com = textOf(renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, other: 15 })));
  assert.equal(com, "Meta de Venda (out/26) Comercial 200 VCG 80 Outros canais 15 Total 295");
  assert.doesNotMatch(com, /fora do total|Total geral/);
  // Sem meta de outros canais, o selo é o de antes (o Total é Comercial + VCG).
  const semGoals = { services: 200, vcg: 80, total: 280 };
  const sem = textOf(
    renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, goals: semGoals, other: null })),
  );
  assert.equal(sem, "Meta de Venda (out/26) Comercial 200 VCG 80 Total 280");
  assert.doesNotMatch(
    renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, goals: semGoals })),
    /data-goal-other|data-goal-general/,
  );
  // A meta zero de Outros Canais aparece como 0 (não some).
  assert.match(
    textOf(renderToStaticMarkup(React.createElement(GoalSplitBadge, { ...props, goals: semGoals, other: 0 }))),
    /Outros canais 0 Total 280$/,
  );
});

test("the Venda Outros Canais card of the sales tree shows the goal and what is left", () => {
  const tree = buildSalesTree({
    total: 103,
    commercial: 85,
    faturable: { total: 16, billed: 2, social: 8, backlog: 6, stages: [] },
    otherChannels: 2,
  });
  const html = (otherGoal) => renderToStaticMarkup(React.createElement(SalesTreeView, { tree, otherGoal }));
  const com = html(15);
  assert.match(com, /data-other-goal/);
  assert.match(textOf(com), /Venda Outros Canais 2 \+ soma no total Meta 15 · A realizar 13 \(86,7%\)/);
  // Meta atingida (realizado igual ou acima da meta).
  assert.match(textOf(html(2)), /Meta 2 · Meta atingida/);
  assert.match(textOf(html(1)), /Meta 1 · Meta atingida/);
  // Sem meta cadastrada, o cartão é o de antes; o total e a árvore não mudam.
  const sem = html(null);
  assert.doesNotMatch(sem, /data-other-goal/);
  assert.match(textOf(sem), /^Venda Outros Canais 2 \+ soma no total TOTAL DE VENDAS/);
  assert.equal(tree.total, 103);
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

test("PDF 1 shows Outros canais as a regular row, like Comercial and VCG, and the Total adds the three", () => {
  const html = report.buildSummaryReportHtml(dados({ otherChannelGoal: 15 }), "t");
  assert.equal(
    quadroDeVendas(html),
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Outros canais 2 15 13 86,7% Total 116 390 274 70,3%",
  );
  // A mesma linha das frentes (sem "fora do total", sem traço pontilhado): o Total vem logo depois dela e soma
  // as três, no realizado (93 + 21 + 2 = 116) e na meta (295 + 80 + 15 = 390).
  assert.match(html, /<tr><td>Outros canais<\/td><td class="n">2<\/td><td class="n goal">15<\/td><td class="n v">13<\/td><td class="n">86,7%<\/td><\/tr><tr class="total"><td>Total<\/td><td class="n">116<\/td><td class="n goal">390<\/td><td class="n v">274<\/td><td class="n">70,3%<\/td><\/tr>/);
  assert.equal(93 + 21 + 2, 116);
  assert.equal(295 + 80 + 15, 390);
  // Nada separado: nem a frase solta, nem "fora do total", nem as linhas à parte de antes.
  assert.doesNotMatch(html, /<p class="outros">|fora do total|<tr class="apart">|<tr class="grand">|Total geral/);
  // Só Vendas tem outros canais: Implantações e Termos ficam como estavam.
  assert.equal((html.match(/Outros canais/g) ?? []).length, 1);
});

test("PDF 1 without the Outros canais goal is the same as before", () => {
  for (const meta of [undefined, null]) {
    const html = report.buildSummaryReportHtml(dados({ otherChannelGoal: meta }), "t");
    assert.doesNotMatch(html, /<tr class="apart">|<tr class="grand">/);
    assert.match(html, /<\/table><p class="outros">Outros canais: <b>2<\/b> · fora do total<\/p>/);
    assert.equal(
      quadroDeVendas(html),
      "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Total 114 375 261 69,6%",
    );
  }
});

test("a reached Outros canais goal says Meta atingida, and a zero goal shows 0", () => {
  const atingida = report.buildSummaryReportHtml(dados({ otherChannelGoal: 2 }), "t");
  assert.match(quadroDeVendas(atingida), /Outros canais 2 2 0 Meta atingida Total 116 377 261 69,2%$/);
  const acima = report.buildSummaryReportHtml(dados({ otherChannelSales: 20, otherChannelGoal: 15 }), "t");
  assert.match(quadroDeVendas(acima), /Outros canais 20 15 0 Meta atingida Total 134 390 256 65,6%$/);
  // Meta zero: mostra 0 e, como nas frentes, não há o que realizar.
  const zero = report.buildSummaryReportHtml(dados({ otherChannelGoal: 0 }), "t");
  assert.match(quadroDeVendas(zero), /Outros canais 2 0 — — Total 116 375 259 69,1%$/);
});

test("PDF 2 has the same table under the tree, and the 'fora do total' card goes away when Outros canais is a row", () => {
  const html = report.buildSummaryReportTreesHtml(comArvores({ otherChannelGoal: 15 }), "t");
  const quadros = [...html.matchAll(/<table class="goals-only">.*?<\/table>/gs)].map((m) => textOf(m[0]));
  assert.equal(quadros.length, 3);
  assert.match(quadros[0], /Faturável \(VCG\) 21 80 59 73,8% Outros canais 2 15 13 86,7% Total 116 390 274 70,3%$/);
  // O mesmo quadro de Vendas do PDF 1.
  assert.equal(quadros[0], quadroDeVendas(report.buildSummaryReportHtml(dados({ otherChannelGoal: 15 }), "t")));
  // Nada separado: o cartão "Venda Outros Canais · fora do total" sai (o número já está na linha do quadro).
  assert.doesNotMatch(html, /<p class="outros">|class="t-apart"|fora do total/);
  // Sem a meta, o PDF 2 é o de antes: o cartão ao lado do quadro, e o quadro sem a linha.
  const sem = report.buildSummaryReportTreesHtml(comArvores({}), "t");
  assert.match(sem, /class="t-apart"/);
  assert.match(textOf(sem), /Venda Outros Canais 2 fora do total/);
  assert.doesNotMatch(sem, /<td>Outros canais<\/td>/);
});

test("with the real Metas.xlsx numbers the Total of the PDFs is 295: 200 + 80 + 15", () => {
  // Os números do Metas.xlsx de out/26 do usuário: Comercial 200, VCG 80, Outros Canais 15 ("Total: 295").
  // Realizado do print: 93 + 21 = 114 e 2 em outros canais.
  const out = {
    goals: { ...base.production.goals, sales: 280 },
    frontGoals: { ...base.production.frontGoals, sales: { services: 200, vcg: 80 } },
    otherChannelGoal: 15,
  };
  const um = report.buildSummaryReportHtml(dados(out), "t");
  assert.equal(
    quadroDeVendas(um),
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 200 107 53,5% Faturável (VCG) 21 80 59 73,8% Outros canais 2 15 13 86,7% Total 116 295 179 60,7%",
  );
  assert.equal(200 + 80 + 15, 295);
  assert.equal(295 - 116, 179);
  // O PDF 2 tem o mesmo quadro.
  const dois = report.buildSummaryReportTreesHtml(comArvores(out), "t");
  assert.equal([...dois.matchAll(/<table class="goals-only">.*?<\/table>/gs)].map((m) => textOf(m[0]))[0], quadroDeVendas(um));
  // Sem a meta do Total, a linha de Outros canais segue e o Total diz Sem meta.
  const semTotal = report.buildSummaryReportHtml(dados({ ...out, goals: { ...base.production.goals, sales: null } }), "t");
  assert.match(quadroDeVendas(semTotal), /Outros canais 2 15 13 86,7% Total 116 Sem meta — —$/);
});

test("the WhatsApp text follows the PDF: with the Outros canais goal it is a row of the result and adds up in the Total", () => {
  // Pedido do usuário (21/10/2026): "Pode juntar vendas de outros canais nos totais igual ao pdf". Com a meta no
  // Metas.xlsx o texto faz o mesmo que o quadro do PDF: Outros canais é uma linha, soma no Total (93 + 21 + 2 = 116)
  // e a meta total soma a dele (295 + 80 + 15 = 390).
  const texto = loadSummaryText().buildSummaryText(dados({ otherChannelGoal: 15 })).replace(/\u00a0/g, " ");
  const vendas = texto.slice(texto.indexOf("*VENDAS*"), texto.indexOf("\n\n", texto.indexOf("*VENDAS*"))).split("\n");
  assert.deepEqual(vendas, [
    "*VENDAS*",
    "*Comercial:* 93",
    "*Faturável (VCG):* 21",
    "*Outros canais:* 2",
    "*Total:* 116",
    "*Meta:* Comercial 295 · Faturável (VCG) 80 · Outros canais 15 · Total 390",
    "*A Realizar:* 274 (70,3%)",
  ]);
  assert.doesNotMatch(texto, /fora do total/);
  // Sem a meta de Outros canais, o texto é o de antes: Total só de campo e a linha "fora do total".
  const semMeta = loadSummaryText().buildSummaryText(dados()).replace(/\u00a0/g, " ");
  const vendasSem = semMeta.slice(semMeta.indexOf("*VENDAS*"), semMeta.indexOf("\n\n", semMeta.indexOf("*VENDAS*"))).split("\n");
  assert.ok(vendasSem.includes("*Total:* 114"));
  assert.ok(vendasSem.includes("*Outros canais (fora do total):* 2"));
});

test("the docs record the Outros Canais goal", () => {
  assert.match(claude, /Meta das vendas de Outros Canais/);
  assert.match(claude, /Outros canais é uma linha\s+comum, igual a Comercial e VCG/);
  assert.match(claude, /Total 116 · 295 · 179 · 60,7%/);
  assert.match(claude, /`goalTotalValue` não a soma/);
  assert.match(readme, /Outros Canais é uma linha comum do\s+quadro Resultado de Vendas/);
});
