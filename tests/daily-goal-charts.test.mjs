import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Vendas, Implantação e Termos mostram o realizado por dia em tabela, com a
// meta diária de cada frente. A meta diária é a meta do mês dividida pelos dias
// úteis do mês (segunda a sexta), uma para Comercial/Serviços e outra para VCG.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const trecho = source.slice(
  source.indexOf("function businessDaysInMonth"),
  source.indexOf("const OTHER_CHANNEL_SERVICES"),
);
const context = vm.createContext({ Map, Number });
vm.runInContext(
  ts.transpileModule(trecho, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText +
    "\nglobalThis.__out = { businessDaysInMonth, dailyGoalValue, frontDailyGoals, dailyProductionSeries };",
  context,
);
const { businessDaysInMonth, dailyGoalValue, frontDailyGoals, dailyProductionSeries } =
  context.__out;

test("counts only Monday to Friday as working days", () => {
  // set/26 começa numa terça e tem 30 dias: 22 dias úteis.
  assert.equal(businessDaysInMonth("2026-09"), 22);
  // fev/26: 28 dias, 20 dias úteis.
  assert.equal(businessDaysInMonth("2026-02"), 20);
  assert.equal(businessDaysInMonth(""), 0);
});

test("divides the month goal by its working days", () => {
  assert.equal(dailyGoalValue(253, "2026-09"), 253 / 22);
  // Sem meta, ou meta zero, não há linha para desenhar.
  assert.equal(dailyGoalValue(null, "2026-09"), null);
  assert.equal(dailyGoalValue(0, "2026-09"), null);
  assert.equal(dailyGoalValue(253, ""), null);
});

test("gives each front its own daily goal, and the total only as a fallback", () => {
  // Venda: meta do Comercial 253 e meta VCG zero — só a linha do Comercial.
  assert.deepEqual(
    { ...frontDailyGoals({ services: 253, vcg: 0, total: 253 }, "2026-09") },
    { services: 253 / 22, vcg: null, total: null },
  );
  // Implantação: uma linha para Serviços e outra para VCG.
  assert.deepEqual(
    { ...frontDailyGoals({ services: 300, vcg: 243, total: 543 }, "2026-09") },
    { services: 300 / 22, vcg: 243 / 22, total: null },
  );
  // Metas.xlsx só com o total do indicador: uma linha única, do total.
  assert.deepEqual(
    { ...frontDailyGoals({ services: null, vcg: null, total: 354 }, "2026-09") },
    { services: null, vcg: null, total: 354 / 22 },
  );
  assert.deepEqual(
    { ...frontDailyGoals({ services: null, vcg: null, total: null }, "2026-09") },
    { services: null, vcg: null, total: null },
  );
});

test("adds each day's items up, and the days add up to the card", () => {
  const serie = dailyProductionSeries([
    { day: "2026-09-02", front: "services" },
    { day: "2026-09-01", front: "vcg" },
    { day: "2026-09-02", front: "vcg" },
    { day: "2026-09-02", front: "services" },
    { day: "", front: "services" },
  ]);
  assert.deepEqual(
    JSON.parse(JSON.stringify(serie)),
    [
      { day: "2026-09-01", services: 0, vcg: 1, total: 1 },
      { day: "2026-09-02", services: 2, vcg: 1, total: 3 },
    ],
  );
});

test("feeds the sales and implantation charts from the same rows as the cards", () => {
  // Venda: comercial por O.S. e faturável por chave única, como os cards.
  const vendas = source.slice(
    source.indexOf("const salesDailyProduction = dailyProductionSeries(["),
    source.indexOf("const firstImplantationDays"),
  );
  assert.match(vendas, /\.\.\.commercialRows\.map/);
  assert.match(vendas, /\.\.\.\[\.\.\.faturableSourceByKey\.values\(\)\]\.map/);
  // Implantação: matrícula distinta, uma vez, no primeiro dia.
  assert.match(source, /firstImplantationDays\(implServicesRows\)/);
  assert.match(source, /firstImplantationDays\(implVcgRows\)/);
  // A meta de cada frente vem do Metas.xlsx, pela frente certa.
  assert.match(source, /venda: frontGoals\("venda", "Comercial"\)/);
  assert.match(source, /implantacao: frontGoals\("implantacao", "Serviços"\)/);
  assert.match(source, /termos: frontGoals\("termos", "Serviços"\)/);
  assert.match(
    source,
    /vcg: goalValue\(goalEntries, goalReferenceMonth, indicator, "VCG"\)/,
  );
});

test("lists the production of the three tabs in tables, not charts", () => {
  const tabelas = [...source.matchAll(/<DailyGoalTable[\s\S]*?\/>/g)].map((match) => match[0]);
  assert.equal(tabelas.length, 3);
  assert.match(tabelas[0], /data=\{model\.salesDailyProduction\}/);
  assert.match(tabelas[0], /dailyGoals=\{model\.dailyGoals\.venda\}/);
  assert.match(tabelas[0], /total: model\.salesTotal/);
  assert.match(tabelas[1], /data=\{model\.implantationDailyProduction\}/);
  assert.match(tabelas[1], /dailyGoals=\{model\.dailyGoals\.implantacao\}/);
  assert.match(tabelas[1], /total: model\.implantationTotal/);
  // Termos: as mesmas séries do gráfico de antes, com os totais dos cards.
  assert.match(tabelas[2], /data=\{model\.termDailyProduction\}/);
  assert.match(tabelas[2], /dailyGoals=\{model\.dailyGoals\.termos\}/);
  assert.match(tabelas[2], /services: model\.termServices/);
  assert.match(tabelas[2], /vcg: model\.termVcg/);
  assert.match(tabelas[2], /total: model\.termsProduced/);

  // Os gráficos de colunas e as linhas tracejadas de meta saíram.
  assert.doesNotMatch(source, /function DailyGoalChart|function dailyGoalLines|function DailyGoalFooter/);
  assert.doesNotMatch(source, /linhas tracejadas/);
  const componente = source.slice(
    source.indexOf("function DailyGoalTable"),
    source.indexOf("function Panel("),
  );
  assert.doesNotMatch(componente, /BarChart|ResponsiveContainer|ReferenceLine/);
});

test("renders the daily table with the card totals, the daily goals and the days that hit them", async () => {
  const componente = source.slice(
    source.indexOf("function DailyGoalTable"),
    source.indexOf("function Panel("),
  );
  const { createElement, Fragment } = React;
  const codigo = ts.transpileModule(componente, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
  const contexto = vm.createContext({
    React: { createElement, Fragment },
    brNumber: (value) => Math.round(value).toLocaleString("pt-BR"),
    brDecimal: (value) =>
      value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    dateLabel: (date) => (date ? date.toLocaleDateString("pt-BR") : "—"),
    parseDate: (value) => new Date(`${value}T12:00:00`),
  });
  vm.runInContext(`${codigo}\nglobalThis.__out = DailyGoalTable;`, contexto);
  const render = (props) => renderToStaticMarkup(createElement(contexto.__out, props));
  const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  const html = render({
    data: [
      { day: "2026-09-01", services: 18, vcg: 5, total: 23 },
      { day: "2026-09-02", services: 8, vcg: 0, total: 8 },
    ],
    servicesLabel: "Comercial",
    vcgLabel: "Faturável",
    dailyGoals: { services: 11.5, vcg: null, total: null },
    totals: { services: 203, vcg: 62, total: 265 },
  });
  const t = texto(html);
  // Cabeçalho, totais do card e meta diária de cada frente — sem meta, diz isso.
  assert.match(t, /Data Comercial Faturável Total/);
  assert.match(t, /Total do período 203 62 265/);
  assert.match(t, /Meta diária 11,5 Sem meta —/);
  assert.match(t, /01\/09\/2026 .* 18 5 23/);
  assert.match(t, /02\/09\/2026 .* 8 0 8/);
  // 18 passa da meta de 11,5 (verde); 8 não. Sem meta na frente, nada fica verde.
  assert.equal((html.match(/title="Atingiu a meta diária"/g) ?? []).length, 1);
  assert.match(html, /bg-emerald-50 font-bold text-emerald-700[^>]*title="Atingiu a meta diária">18</);
  assert.match(t, /Em verde: dia em que a frente atingiu a meta diária\./);

  // Só a meta total do indicador: a coluna Total é que se compara a ela.
  const soTotal = render({
    data: [{ day: "2026-09-01", services: 5, vcg: 5, total: 10 }],
    servicesLabel: "Serviços",
    vcgLabel: "VCG",
    dailyGoals: { services: null, vcg: null, total: 9 },
    totals: { services: 5, vcg: 5, total: 10 },
  });
  assert.match(texto(soTotal), /Meta diária Sem meta Sem meta 9,0/);
  assert.equal((soTotal.match(/title="Atingiu a meta diária"/g) ?? []).length, 1);
  assert.match(soTotal, /title="Atingiu a meta diária">10</);

  // Sem produção no período.
  const vazio = render({
    data: [],
    servicesLabel: "Serviços",
    vcgLabel: "VCG",
    dailyGoals: { services: null, vcg: null, total: null },
    totals: { services: 0, vcg: 0, total: 0 },
  });
  assert.match(texto(vazio), /Sem produção no período\./);
});
