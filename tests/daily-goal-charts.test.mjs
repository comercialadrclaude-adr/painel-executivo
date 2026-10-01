import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Vendas e Implantação ganharam um gráfico de realizado por dia com as linhas
// da meta diária, e o gráfico de Termos ganhou só as linhas. A meta diária é a
// meta do mês dividida pelos dias úteis do mês (segunda a sexta), uma linha
// para Comercial/Serviços e outra para VCG.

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

test("draws one daily goal line per front on the three production charts", () => {
  const charts = [...source.matchAll(/<DailyGoalChart[\s\S]*?\/>/g)].map((match) => match[0]);
  assert.equal(charts.length, 2);
  assert.match(charts[0], /data=\{model\.salesDailyProduction\}/);
  assert.match(charts[0], /dailyGoals=\{model\.dailyGoals\.venda\}/);
  assert.match(charts[0], /total: model\.salesTotal/);
  assert.match(charts[1], /data=\{model\.implantationDailyProduction\}/);
  assert.match(charts[1], /dailyGoals=\{model\.dailyGoals\.implantacao\}/);
  assert.match(charts[1], /total: model\.implantationTotal/);

  // No gráfico de Termos entram só as linhas.
  const termos = source.slice(
    source.indexOf('title="Produção diária por frente"'),
    source.indexOf("</Panel>", source.indexOf('title="Produção diária por frente"')),
  );
  assert.match(
    termos,
    /\{dailyGoalLines\(model\.dailyGoals\.termos, "Serviços", "VCG"\)\}/,
  );

  const linhas = source.slice(
    source.indexOf("function dailyGoalLines"),
    source.indexOf("function DailyGoalFooter"),
  );
  assert.match(linhas, /<ReferenceLine/);
  assert.match(linhas, /goal: goals\.services,\s+label: servicesLabel/);
  assert.match(linhas, /goal: goals\.vcg,\s+label: vcgLabel/);
  assert.match(linhas, /Meta diária \$\{label\}: \$\{brDecimal\(goal\)\}/);

  // Colunas lado a lado (sem empilhar), para cada uma se comparar com a
  // linha da sua frente.
  const grafico = source.slice(
    source.indexOf("function DailyGoalChart"),
    source.indexOf("function Panel("),
  );
  assert.doesNotMatch(grafico, /stackId/);
  assert.match(grafico, /dailyGoalLines\(dailyGoals, servicesLabel, vcgLabel\)/);
});
