import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// As duas linhas de Meta do gráfico único (Vendas x Implantações) usavam
// tons de âmbar quase iguais (#F2B134 e #C77D1E), difíceis de distinguir.
// Implantações · Meta passou para uma cor totalmente diferente (roxo).
test("gives the combined chart's two Meta lines clearly different colors", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const chartStart = dashboard.indexOf("data={model.salesImplantationTrend}");
  const chartEnd = dashboard.indexOf("</ComposedChart>", chartStart);
  const chart = dashboard.slice(chartStart, chartEnd);

  const salesGoalLine = chart.slice(
    chart.indexOf('dataKey="salesGoal"'),
    chart.indexOf("/>", chart.indexOf('dataKey="salesGoal"')),
  );
  const implGoalLine = chart.slice(
    chart.indexOf('dataKey="implantationGoal"'),
    chart.indexOf("/>", chart.indexOf('dataKey="implantationGoal"')),
  );

  const salesStroke = salesGoalLine.match(/stroke="(#[0-9A-Fa-f]{6})"/)?.[1];
  const implStroke = implGoalLine.match(/stroke="(#[0-9A-Fa-f]{6})"/)?.[1];

  assert.ok(salesStroke);
  assert.ok(implStroke);
  assert.notEqual(salesStroke, implStroke);
  // Não é só um tom diferente de âmbar — precisa ser uma cor de outra
  // família (não confundível a olho com a Meta de Vendas).
  assert.equal(implStroke, "#8E44AD");
});

// Cada aba com meta (Vendas, Implantação, Termos) ganhou um badge de meta
// no cantinho do próprio cabeçalho, além do gráfico e cards no Resumo
// Executivo.
test("shows a goal badge in the corner of the Vendas, Implantação and Termos tabs", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.match(
    dashboard,
    /model\.goalReferenceTotals\.venda !== null[\s\S]{0,200}Meta de Venda \(\{monthLabel\(model\.goalReferenceMonth\)\}\):/,
  );
  assert.match(
    dashboard,
    /model\.goalReferenceTotals\.implantacao !== null[\s\S]{0,200}Meta de Implantação \(\{monthLabel\(model\.goalReferenceMonth\)\}\):/,
  );
  assert.match(
    dashboard,
    /model\.goalReferenceTotals\.termos !== null[\s\S]{0,200}Meta de Termos \(\{monthLabel\(model\.goalReferenceMonth\)\}\):/,
  );

  // O modelo calcula essas metas totais a partir do Metas.xlsx (via
  // goalTotalValue), nunca um valor fixo.
  const totalsStart = dashboard.indexOf("const goalReferenceTotals = {");
  const totalsBlock = dashboard.slice(
    totalsStart,
    dashboard.indexOf("};", totalsStart),
  );
  assert.match(totalsBlock, /goalTotalValue\(goalEntries, goalReferenceMonth, "venda"\)/);
  assert.match(
    totalsBlock,
    /goalTotalValue\(goalEntries, goalReferenceMonth, "implantacao"\)/,
  );
  assert.match(totalsBlock, /goalTotalValue\(goalEntries, goalReferenceMonth, "termos"\)/);
  assert.match(dashboard, /\n\s*goalReferenceTotals,\n/);
});
