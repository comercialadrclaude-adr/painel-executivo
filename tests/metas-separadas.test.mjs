import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import {
  loadSummaryReport,
  loadSummaryText,
  reportData,
} from "./support/summary-report-fixture.mjs";

// Pedido do usuário (14/10/2026): "Separe as metas. Exemplo: Implantação: Serviços = 215
// VCG = 270 Total Meta: 485. Faça em todos os lugares que aparecem as metas."
//
// A meta do mês de cada frente já existe no Metas.xlsx (os cards de meta do Resumo e a meta
// diária das matrizes já a usam); o que mudou é que os lugares que mostravam só o total (o
// selo de cada aba, o cabeçalho das matrizes por dia e o texto do WhatsApp) passaram a mostrar
// Serviços (ou Comercial) + VCG + Total. O PDF NÃO foi mexido: o usuário disse que não deu aval
// para mudar o PDF (14/10/2026), então ele segue como estava até ele ver a prévia.
//
// Também neste pedido: o faturamento total em destaque no card das implantações (valor,
// lançamentos e, embaixo e menor, o valor das realizadas no período) e a "Verificação
// cadastral do VCG" na aba Cadastro - VCG (a posição está em sales-implantation-layout.test.mjs).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [badgeSource, baseViewSource, dashboard, claude] = await Promise.all([
  read("components/goal-split-badge.tsx"),
  read("components/implantation-tree.tsx"),
  read("app/dashboard-client.tsx"),
  read("CLAUDE.md"),
]);
const matrixSource = await read("lib/daily-matrix.ts");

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
const baseView = run(baseViewSource, (name) => (name === "react" ? React : {}));
const palette = run(matrixSource);
const { GoalSplitBadge } = run(badgeSource, (name) =>
  name === "@/components/implantation-tree"
    ? baseView
    : name === "@/lib/daily-matrix"
      ? palette
      : {},
);
const render = (props) => renderToStaticMarkup(React.createElement(GoalSplitBadge, props));
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("the badge separates the goal by front and closes with the total: Serviços 215 · VCG 270 · Total 485", () => {
  const html = render({
    name: "Implantação",
    monthText: "out/26",
    goals: { services: 215, vcg: 270, total: 485 },
    labels: ["Serviços", "VCG"],
    tone: "emerald",
  });
  assert.equal(textOf(html), "Meta de Implantação (out/26) Serviços 215 VCG 270 Total 485");
  assert.match(html, /data-goal-split="Implantação"/);
  assert.match(html, /data-goal-front="Serviços"/);
  assert.match(html, /data-goal-front="VCG"/);
  assert.match(html, /data-goal-total/);
  // As frentes levam as cores das matrizes (azul claro e verde claro).
  assert.ok(html.includes(palette.MATRIX_PALETTE.services.accent));
  assert.ok(html.includes(palette.MATRIX_PALETTE.vcg.accent));
});

test("a front without goal says so, a zero goal is shown as zero and only-total spreadsheets show only the total", () => {
  // Vendas: o VCG tem meta zero no Metas.xlsx, e o Comercial carrega o total.
  const vendas = render({
    name: "Venda",
    monthText: "out/26",
    goals: { services: 253, vcg: 0, total: 253 },
    labels: ["Comercial", "VCG"],
    tone: "sky",
  });
  assert.equal(textOf(vendas), "Meta de Venda (out/26) Comercial 253 VCG 0 Total 253");
  // Uma frente sem linha na planilha: "sem meta" (como as matrizes por dia dizem).
  const semVcg = render({
    name: "Termos",
    monthText: "out/26",
    goals: { services: 354, vcg: null, total: 354 },
    labels: ["Serviços", "VCG"],
    tone: "sky",
  });
  assert.equal(textOf(semVcg), "Meta de Termos (out/26) Serviços 354 VCG sem meta Total 354");
  // A planilha só com a meta total do indicador: só o total, como era.
  const soTotal = render({
    name: "Termos",
    monthText: "out/26",
    goals: { services: null, vcg: null, total: 354 },
    labels: ["Serviços", "VCG"],
    tone: "sky",
  });
  assert.equal(textOf(soTotal), "Meta de Termos (out/26) Total 354");
  assert.doesNotMatch(soTotal, /data-goal-front/);
  // Sem meta nenhuma no mês, o selo some (como o de antes).
  assert.equal(
    render({
      name: "Termos",
      monthText: "out/26",
      goals: { services: null, vcg: null, total: null },
      labels: ["Serviços", "VCG"],
      tone: "sky",
    }),
    "",
  );
});

test("the three tabs show the split badge, fed by the per-front goals of the model (Metas.xlsx, never a fixed value)", () => {
  // Venda: Comercial + VCG; Implantação e Termos: Serviços + VCG.
  assert.match(
    dashboard,
    /<GoalSplitBadge\s+name="Venda"[\s\S]{0,200}labels=\{\["Comercial", "VCG"\]\}/,
  );
  assert.match(
    dashboard,
    /<GoalSplitBadge\s+name="Implantação"[\s\S]{0,200}labels=\{\["Serviços", "VCG"\]\}/,
  );
  assert.match(
    dashboard,
    /<GoalSplitBadge\s+name="Termos"[\s\S]{0,200}labels=\{\["Serviços", "VCG"\]\}/,
  );
  // Os selos de uma meta só (Badge com "Meta de X: total") não existem mais.
  assert.doesNotMatch(dashboard, /Meta de Venda \(\{monthLabel/);
  assert.doesNotMatch(dashboard, /Meta de Implantação \(\{monthLabel/);
  assert.doesNotMatch(dashboard, /Meta de Termos \(\{monthLabel/);
  // O modelo: a meta de cada frente sai do Metas.xlsx e é a mesma da meta diária.
  const bloco = dashboard.slice(
    dashboard.indexOf("const goalFronts = (indicator: GoalIndicator"),
    dashboard.indexOf("const dailyGoals = {"),
  );
  assert.match(bloco, /goalValue\(\s*goalEntries,\s*goalReferenceMonth,\s*indicator,\s*servicesFront,\s*\)/);
  assert.match(bloco, /goalValue\(goalEntries, goalReferenceMonth, indicator, "VCG"\)/);
  assert.match(bloco, /total: goalReferenceTotals\[indicator\]/);
  assert.match(bloco, /venda: goalFronts\("venda", "Comercial"\)/);
  assert.match(bloco, /implantacao: goalFronts\("implantacao", "Serviços"\)/);
  assert.match(bloco, /termos: goalFronts\("termos", "Serviços"\)/);
  // A meta diária continua saindo dessas mesmas metas (nada mudou na conta).
  assert.match(bloco, /frontDailyGoals\(goalFronts\(indicator, servicesFront\), goalReferenceMonth\)/);
  assert.match(dashboard, /goalReferenceFronts,\n/);
  assert.doesNotMatch(dashboard, /goalReferenceTotals\.(venda|implantacao|termos) = \d/);
});

test("the matrices by day say the goal by front before dividing the total by the business days", () => {
  // Cada matriz recebe a meta do mês de cada frente.
  assert.match(matrixSource, /frontMonthGoals\?: \{ services: number \| null; vcg: number \| null; recovery\?: number \| null \}/);
  for (const indicador of ["venda", "implantacao"])
    assert.match(dashboard, new RegExp(`goalReferenceFronts\\.${indicador},\\n      \\),`));
  // Os Termos: Serviços, Recuperação de Cortados (linha própria desde 07/12/2026) e VCG.
  assert.match(dashboard, /goalReferenceFronts\.termos,\n        "Recuperação de Cortados",\n      \),/);
  assert.match(dashboard, /frontMonthGoals,\n      \.\.\.\(recoveryLabel \? \{ recoveryLabel \} : \{\}\),\n    \}\);/);
  // O cabeçalho: "Meta de out/26: Serviços 215 · VCG 270 · Total 485." e depois a divisão.
  const matriz = dashboard.slice(
    dashboard.indexOf("function DailyGoalMatrix("),
    dashboard.indexOf("{bands.length ? ("),
  );
  assert.match(matriz, /data-goal-split-line/);
  assert.match(matriz, /chart\.servicesLabel/);
  assert.match(matriz, /chart\.vcgLabel/);
  assert.match(matriz, /Total \{brNumber\(summary\.monthGoal\)\}/);
  // Sem a meta por frente (planilha só com o total), a frase de antes continua.
  assert.match(matriz, /`Meta de \$\{chart\.goalMonthLabel\}:`/);
  assert.match(matriz, /cada dia útil precisa render/);
});

test("the WhatsApp text separates the goals too; without per-front goals it stays as it was", () => {
  const { buildSummaryText } = loadSummaryText();
  const base = reportData();
  const antes = buildSummaryText(base);
  assert.match(antes, /\*Meta:\* 543/);
  assert.doesNotMatch(antes, /\*Meta:\* Serviços/);

  const comMetas = buildSummaryText(
    reportData({
      production: {
        ...base.production,
        frontGoals: {
          sales: { services: 253, vcg: 0 },
          implantation: { services: 215, vcg: 270 },
          terms: { services: null, vcg: null },
        },
      },
    }),
  );
  const linhas = comMetas.split("\n").filter((linha) => linha.startsWith("*Meta:*"));
  assert.deepEqual(linhas, [
    "*Meta:* Comercial 253 · Faturável (VCG) 0 · Total 253",
    "*Meta:* Serviços 215 · VCG 270 · Total 543",
    // Planilha só com a meta total do indicador: só o total, como era.
    "*Meta:* 354",
  ]);
  // O resto do texto não mudou: só as linhas da meta.
  const semMeta = (texto) => texto.split("\n").filter((linha) => !linha.startsWith("*Meta:*")).join("\n");
  assert.equal(semMeta(comMetas), semMeta(antes));
  // Uma frente sem meta não aparece na linha.
  const semVcg = buildSummaryText(
    reportData({
      production: {
        ...base.production,
        frontGoals: {
          sales: { services: null, vcg: null },
          implantation: { services: 543, vcg: null },
          terms: { services: null, vcg: null },
        },
      },
    }),
  );
  assert.match(semVcg, /\*Meta:\* Serviços 543 · Total 543/);
});

test("the PDF separates the goals too (the user asked for it on 14/10/2026), one row per front since 15/10/2026", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const base = reportData();
  const antes = buildSummaryReportHtml(base, "t");
  const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  // O quadro Resultado de cada serviço (a primeira tabela depois do título), em texto.
  const quadro = (html, nome) => {
    const inicio = html.indexOf(`<h2>${nome}</h2>`);
    const tabela = html.slice(html.indexOf("<table", inicio), html.indexOf("</table>", html.indexOf("<table", inicio)));
    return textOf(tabela);
  };
  // Sem meta por frente (planilha só com o total do indicador): as frentes dizem "Sem meta" e não têm "A Realizar";
  // o Total traz a meta total e o que falta.
  assert.equal(quadro(antes, "Vendas"), "Frente Realizado Meta A Realizar A Realizar (%) Comercial 215 Sem meta — — Faturável (VCG) 62 Sem meta — — Total 277 253 0 Meta atingida");
  assert.match(quadro(antes, "Implantações"), /Serviços 214 Sem meta — — VCG 141 Sem meta — — Total 355 543 188 34,6%$/);
  assert.doesNotMatch(antes, /goals-split|th class="n goal|Meta<small>/);

  const comFrentes = reportData({
    production: {
      ...base.production,
      frontGoals: {
        sales: { services: 253, vcg: 0 },
        implantation: { services: 215, vcg: 270 },
        terms: { services: null, vcg: null },
      },
    },
    daily: {
      sales: { ...base.daily.sales, frontMonthGoals: { services: 253, vcg: 0 } },
      implantation: { ...base.daily.implantation, frontMonthGoals: { services: 215, vcg: 270 } },
      terms: { ...base.daily.terms, frontMonthGoals: { services: null, vcg: null } },
    },
  });
  const html = buildSummaryReportHtml(comFrentes, "t");
  // Vendas: Comercial 253 (faltam 38 = 15,0%), VCG 0 (meta zero: mostra 0 e não tem "A Realizar") e o Total.
  assert.equal(
    quadro(html, "Vendas"),
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 215 253 38 15,0% Faturável (VCG) 62 0 — — Total 277 253 0 Meta atingida",
  );
  // Implantações: Serviços 215 e VCG 270, cada uma com o que falta, e o total do indicador (543 no exemplo).
  assert.match(quadro(html, "Implantações"), /Serviços 214 215 1 0,5% VCG 141 270 129 47,8% Total 355 543 188 34,6%$/);
  // Termos: a planilha só traz a meta total, então as frentes dizem "Sem meta".
  assert.match(quadro(html, "Termos"), /Serviços 334 Sem meta — — VCG 50 Sem meta — — Total 384 354 0 Meta atingida$/);
  // A frente sem meta diz "Sem meta" e fica sem "A Realizar".
  const semVcg = buildSummaryReportHtml(
    reportData({
      production: {
        ...base.production,
        frontGoals: { ...comFrentes.production.frontGoals, implantation: { services: 543, vcg: null } },
      },
    }),
    "t",
  );
  assert.match(quadro(semVcg, "Implantações"), /Serviços 214 543 329 60,6% VCG 141 Sem meta — — Total 355 543 188 34,6%$/);

  // O cabeçalho das matrizes por dia ("Meta de set/26: Serviços 215 · VCG 270 · Total 543 ÷ 22 dias úteis") saiu
  // dos PDFs em 15/10/2026 junto com as matrizes ("Nos pdf, tire o acompanhamento por dia"); segue no painel.
  assert.doesNotMatch(html, /Meta de set\/26|÷ 22 dias úteis|por dia útil/);
  assert.doesNotMatch(antes, /Meta de set\/26|÷ 22 dias úteis|por dia útil/);

  // E o código do PDF só lê os campos novos nos lugares da meta (o quadro Resultado).
  return read("lib/summary-report.ts").then((fonte) => {
    assert.match(fonte, /frontGoals\?\.sales/);
    assert.doesNotMatch(fonte, /frontMonthGoals/);
  });
});

test("the summary data carries the per-front goals from the same model as the badges", () => {
  const corpo = dashboard.slice(dashboard.indexOf("function summaryReportData()"));
  assert.match(corpo, /frontGoals: \{\s*sales: \{\s*services: model\.goalReferenceFronts\.venda\.services,\s*vcg: model\.goalReferenceFronts\.venda\.vcg,/);
  assert.match(corpo, /model\.goalReferenceFronts\.implantacao\.services/);
  assert.match(corpo, /recovery: model\.goalReferenceFronts\.termos\.recovery,/);
  assert.match(corpo, /model\.goalReferenceFronts\.termos\.vcg/);
});

test("the implantation card puts the total billed in highlight, with the launches, and the smaller realized value below", () => {
  const card = dashboard.slice(
    dashboard.indexOf("data-billed-highlight"),
    dashboard.indexOf("data-billing-trees-section"),
  );
  assert.ok(card.length > 0, "o card foi encontrado");
  const ordem = [
    "Implantações Faturadas no Mês",
    "Total faturado no período, incluindo implantações de",
    "brCurrency(model.billedValue)",
    "lançamentos",
    "Faturamento deste mês",
    "implantações realizadas no período selecionado",
    "brCurrency(model.realizedBilledValue)",
  ].map((parte) => card.indexOf(parte));
  assert.ok(ordem.every((posicao) => posicao >= 0), `partes do card: ${JSON.stringify(ordem)}`);
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "a ordem de leitura do card");
  // O total é o número grande (3xl/4xl) e o das realizadas é o menor (lg).
  const total = card.slice(card.indexOf("text-3xl"), card.indexOf("brCurrency(model.billedValue)"));
  assert.match(total, /sm:text-4xl/);
  const menor = card.slice(card.indexOf("text-lg"), card.indexOf("brCurrency(model.realizedBilledValue)"));
  assert.match(menor, /text-lg font-bold/);
  // A quantidade de lançamentos é a do total (model.billed), não a das realizadas.
  assert.match(card, /\{brNumber\(model\.billed\)\} lançamentos/);
  // Em "todos os meses" a legenda do valor menor segue a de antes.
  assert.match(card, /"Faturamento das realizadas"/);
});

test("the docs record the split goals and the moved card", () => {
  assert.match(claude, /Metas separadas/);
  assert.match(claude, /Verificação cadastral do VCG/);
});
