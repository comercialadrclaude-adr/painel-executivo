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

test("never lets an empty frozen cohort hide a closed month", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // A coorte de um mês encerrado substitui inteiramente o dado ao vivo, e o
  // merge só percorre os registros já gravados — nunca acrescenta os que
  // aparecerem depois. Um snapshot gravado vazio (captura que rodou antes
  // da base do mês estar carregada) zeraria aquele mês para sempre.
  assert.match(
    dashboard,
    /const closedImplantationSnapshot =\s*storedClosedImplantationSnapshot\?\.records\.length\s*\?\s*storedClosedImplantationSnapshot\s*:\s*undefined/,
  );
  assert.match(dashboard, /existing = stored\?\.records\.length \? stored : undefined/);
  assert.match(dashboard, /if \(!currentRecords\.length\) return;/);
});

test("shows term billing split by the month the term was applied", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // O faturamento de um termo costuma cair depois do mês da aplicação, então
  // o total faturado no mês e o "aplicado e faturado no mesmo mês" nunca
  // batem por natureza — a tela precisa mostrar essa divisão.
  assert.match(dashboard, /const termApplicationMonthByOs = new Map<string, string>\(\)/);
  assert.match(dashboard, /applicationMonth < billingMonth/);
  assert.match(dashboard, /termBilledAppliedEarlierMonths \+= 1/);
  assert.match(dashboard, /Aplicados no próprio mês/);
  assert.match(dashboard, /Aplicados em meses anteriores/);
  assert.match(dashboard, /value=\{brNumber\(model\.termBilledAppliedSameMonth\)\}|brNumber\(model\.termBilledAppliedSameMonth\)/);
});

test("explains the gap between the two applied-and-billed counters", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // "Aplicados neste mês e já faturados" conta faturamento em qualquer mês;
  // "aplicados e faturados neste mês" exige o mesmo mês. Sem decompor a
  // diferença os dois parecem o mesmo indicador dando números diferentes.
  assert.match(dashboard, /const termAppliedBilledLaterMonth = termCases\.filter/);
  assert.match(dashboard, /const termAppliedBilledWithoutDate = termCases\.filter/);
  assert.match(dashboard, /Faturados em qualquer mês, inclusive depois/);
  assert.match(dashboard, /Diferença para o número acima/);
  assert.match(dashboard, /sem data de negociação registrada/);
});

test("leads the executive summary with term billing instead of the alert count", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const summaryStart = dashboard.indexOf('data-print-title="1. Resumo Executivo"');
  const summary = dashboard.slice(
    summaryStart,
    dashboard.indexOf('data-print-title="2. Insights e oportunidades"', summaryStart),
  );

  assert.match(summary, /"Total faturado de termos"/);
  assert.match(summary, /value=\{brCurrency\(model\.termDashboardNegotiatedValue\)\}/);
  assert.doesNotMatch(summary, /label="Alertas críticos"/);
});
