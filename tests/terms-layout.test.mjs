import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("styles the term month matrix like the reference report", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf(
    'title="Mês de aplicação × mês de faturamento"',
  );
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(panel, /Mês de aplicação \/ mês de faturamento/);
  assert.match(panel, /bg-\[#123F69\] text-white/);
  assert.match(panel, /monthStartLabel\(row\.applicationMonth\)/);
  assert.match(panel, /even:bg-slate-50\/70/);
  assert.match(panel, /Total/);
});

test("keeps the term action queue compact without horizontal scrolling", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf('title="Fila de ação dos termos"');
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(panel, /overflow-x-hidden/);
  assert.match(panel, /table-fixed/);
  assert.match(panel, /O\.S\. \/ matrícula/);
  assert.match(panel, /Datas do processo/);
  assert.match(panel, /Situação e cobrança/);
  assert.doesNotMatch(panel, /<TableHead>Aplicação<\/TableHead>/);
  assert.doesNotMatch(panel, /<TableHead>Classificação<\/TableHead>/);
  assert.match(panel, /interiorCityLabel\(row\.city\)/);
});

test("counts the full billable queue and estimates its forecast", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const queueStart = dashboard.indexOf(
    "const termDashboardBillableQueue = termCases.filter",
  );
  const queueBlock = dashboard.slice(
    queueStart,
    dashboard.indexOf("const termDashboardBillableQueueForecast", queueStart),
  );
  assert.match(queueBlock, /!row\.billed/);
  assert.match(queueBlock, /!row\.nonBillable/);
  assert.match(queueBlock, /row\.status === "Aguardando comparecimento"/);
  assert.match(queueBlock, /row\.status === "Sem Status"/);

  assert.match(
    dashboard,
    /termDashboardBillableQueueForecast =\s*termDashboardBillableQueue\.length \* termAverageBilledValue/,
  );
  assert.match(
    dashboard,
    /termAverageBilledValue = termDashboardNegotiated\.length\s*\? termDashboardAppliedBilledValue \/ termDashboardNegotiated\.length/,
  );

  const panelStart = dashboard.indexOf('title="Fila de ação dos termos"');
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );
  assert.match(panel, /mostra até 15 O\.S\./);

  const situationStart = dashboard.indexOf("Situação e prazos");
  const situationPanel = dashboard.slice(
    situationStart,
    dashboard.indexOf("</section>", situationStart),
  );
  assert.match(situationPanel, /label="Faturáveis"/);
  assert.match(
    situationPanel,
    /value=\{brNumber\(model\.termDashboardBillableQueue\)\}/,
  );
  assert.match(situationPanel, /label="Previsão de faturamento"/);
  assert.match(
    situationPanel,
    /value=\{brCurrency\(model\.termDashboardBillableQueueForecast\)\}/,
  );
});

test("clears all executive filters atomically and remounts the controls", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const clearStart = dashboard.indexOf("const clearFilters =");
  const clearBlock = dashboard.slice(
    clearStart,
    dashboard.indexOf("async function exportPdf", clearStart),
  );

  assert.match(clearBlock, /filtersTouchedRef\.current = true/);
  assert.match(
    clearBlock,
    /setFilters\(\{ \.\.\.DEFAULT_EXECUTIVE_FILTERS \}\)/,
  );
  assert.match(clearBlock, /setFilterResetVersion/);
  assert.match(dashboard, /key=\{`executive-filters-\$\{filterResetVersion\}`\}/);
});
