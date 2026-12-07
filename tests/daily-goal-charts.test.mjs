import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Vendas, Implantação e Termos mostram o realizado por dia numa matriz (dias
// nas colunas, uma linha por frente). A meta diária é a meta do mês dividida
// pelos dias úteis do mês (segunda a sexta), uma para Comercial/Serviços e
// outra para VCG; sábado e domingo não têm meta.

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
  // Nos Termos, a Recuperação de Cortados tem a meta diária dela (linha própria da matriz, 07/12/2026).
  assert.match(source, /termos: frontDailyGoals\(goalReferenceFronts\.termos, goalReferenceMonth\)/);
  assert.match(
    source,
    /vcg: goalValue\(goalEntries, goalReferenceMonth, indicator, "VCG"\)/,
  );
});

test("lists the production of the three tabs in a daily matrix, fed by the model", () => {
  const matrizes = [...source.matchAll(/<DailyGoalMatrix[\s\S]*?\/>/g)].map((match) => match[0]);
  assert.equal(matrizes.length, 3);
  assert.match(matrizes[0], /chart=\{model\.dailyCharts\.sales\}/);
  assert.match(matrizes[1], /chart=\{model\.dailyCharts\.implantation\}/);
  assert.match(matrizes[2], /chart=\{model\.dailyCharts\.terms\}/);

  // O modelo monta as três matrizes com as mesmas séries dos cards, a meta
  // diária de cada frente e a meta do mês (Metas.xlsx) com os dias úteis dele.
  const modelo = source.slice(
    source.indexOf("const dailyChart = ("),
    source.indexOf("const selectedGoalFront ="),
  );
  assert.match(modelo, /goalMonth: goalReferenceMonth,/);
  assert.match(modelo, /businessDays: businessDaysInMonth\(goalReferenceMonth\),/);
  // A matriz "por dia" segue na meta só de Comercial + VCG (a meta total do painel soma Outros canais desde 21/10/2026,
  // mas Outros canais não tem produção por dia).
  assert.match(modelo, /salesDailyProduction,\s+dailyGoals\.venda,\s+salesFieldGoal,/);
  assert.match(modelo, /implantationDailyProduction,\s+dailyGoals\.implantacao,\s+goalReferenceTotals\.implantacao,/);
  assert.match(modelo, /termDailyProduction,\s+dailyGoals\.termos,\s+goalReferenceTotals\.termos,/);
  // A meta de cada frente vem do Metas.xlsx, pela frente certa.
  assert.match(source, /venda: frontGoals\("venda", "Comercial"\)/);
  assert.match(source, /implantacao: frontGoals\("implantacao", "Serviços"\)/);
  // Nos Termos, a Recuperação de Cortados tem a meta diária dela (linha própria da matriz, 07/12/2026).
  assert.match(source, /termos: frontDailyGoals\(goalReferenceFronts\.termos, goalReferenceMonth\)/);

  // Os gráficos de colunas, as tabelas de linhas por dia e as linhas
  // tracejadas de meta saíram.
  assert.doesNotMatch(
    source,
    /function DailyGoalChart|function DailyGoalTable|function dailyGoalLines|function DailyGoalFooter/,
  );
  const componente = source.slice(
    source.indexOf("function DailyGoalMatrix"),
    source.indexOf("function Panel("),
  );
  assert.doesNotMatch(componente, /BarChart|ResponsiveContainer|ReferenceLine/);
});

test("renders the daily matrix: red non-business dates (only the numbers and letters), no goal on them", async () => {
  const biblioteca = ts.transpileModule(
    await readFile(new URL("../lib/daily-matrix.ts", import.meta.url), "utf8"),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const matrix = { exports: {} };
  vm.runInContext(biblioteca, vm.createContext(matrix));

  const componente = source.slice(
    source.indexOf("function DailyGoalMatrix"),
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
    ...matrix.exports,
    brNumber: (value) => Math.round(value).toLocaleString("pt-BR"),
    brDecimal: (value) =>
      value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  });
  vm.runInContext(`${codigo}\nglobalThis.__out = DailyGoalMatrix;`, contexto);
  const render = (chart) => renderToStaticMarkup(createElement(contexto.__out, { chart }));
  const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  const chart = {
    servicesLabel: "Serviços",
    vcgLabel: "VCG",
    // 04/09 sexta, 05/09 sábado (com serviço), 06/09 domingo (sem serviço), 07/09 segunda.
    days: [
      { day: "2026-09-04", services: 10, vcg: 3, total: 13 },
      { day: "2026-09-05", services: 2, vcg: 0, total: 2 },
      { day: "2026-09-06", services: 0, vcg: 0, total: 0 },
      { day: "2026-09-07", services: 5, vcg: 1, total: 6 },
    ],
    goals: { services: 13.5, vcg: 2.5, total: null },
    goalMonth: "2026-09",
    goalMonthLabel: "set/26",
    businessDays: 22,
    monthGoal: 354,
  };
  const html = render(chart);
  const t = texto(html);
  // No topo: a meta do mês ÷ dias úteis = o que cada dia útil precisa render.
  assert.match(t, /Meta de set\/26: 354 ÷ 22 dias úteis = cada dia útil precisa render 16,1\s?\./);
  assert.match(t, /Por frente: Serviços 13,5 · VCG 2,5 por dia útil\./);
  // Só as datas com serviço; o domingo sem serviço não aparece.
  assert.match(t, /set\/26 04 S 05 S 07 S Total/);
  assert.doesNotMatch(t, / 06 D /);
  assert.match(t, /Serviços 10 2 5 17 VCG 3 1 4 Total do dia 13 2 6 21/);
  // O sábado com serviço fica em vermelho (cabeçalho) e sem meta. A meta do dia
  // é uma linha só — o valor no rótulo e um ponto em cada dia útil.
  assert.equal((html.match(/title="Dia não útil · sem meta"/g) ?? []).length, 1);
  // O vermelho é só dos números e das letras da data, sem fundo.
  assert.equal((html.match(/style="color:#dc2626"/g) ?? []).length, 1);
  assert.equal((html.match(/style="color:#ef4444"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /background:#dc2626|background:#fee2e2|fee2e2/i);
  assert.doesNotMatch(html, /box-shadow/);
  // O total do dia, numa célula cinza-claro, com o número em negrito.
  assert.match(html, /h-6 rounded bg-slate-100 text-center text-xs font-bold text-slate-700 tabular-nums/);
  assert.match(t, /Meta 16,1\/dia • •/);
  assert.equal((t.match(/Meta \d+,\d\/dia/g) ?? []).length, 1);
  // A frase da legenda saiu do painel.
  assert.doesNotMatch(t, /Quanto mais escura|escala de cada linha|dia não útil \(sábado ou domingo\)/);

  // Sem meta no Metas.xlsx.
  assert.match(texto(render({ ...chart, monthGoal: null })), /Sem meta cadastrada no Metas\.xlsx para set\/26\./);
  // Sem nenhum dia com serviço.
  assert.match(texto(render({ ...chart, days: [] })), /Sem produção no período\./);
});
