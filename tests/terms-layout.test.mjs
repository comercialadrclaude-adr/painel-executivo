import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// As duas tabelas "mês de aplicação × faturamento" (ciclo 21 a 20 e mês
// inteiro) saem do mesmo componente: o desenho é um só, e muda apenas de onde
// vêm as colunas dos meses de faturamento.
function matrixComponent(dashboard) {
  const start = dashboard.indexOf("function TermBillingMatrixPanel(");
  assert.ok(start > 0, "componente TermBillingMatrixPanel não encontrado");
  return dashboard.slice(start, dashboard.indexOf("\nfunction ChartTip(", start));
}
function matrixUsage(dashboard, title) {
  const start = dashboard.indexOf(`title="${title}"`);
  assert.ok(start > 0, `painel "${title}" não encontrado`);
  return dashboard.slice(start, dashboard.indexOf("/>", start));
}

test("renders the term cycle as a scalable table with Excel downloads", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  assert.doesNotMatch(dashboard, /title="Mês de aplicação × mês de faturamento"/);
  // "Destino dos termos por mês de aplicação" (cartões) foi substituído por
  // esta tabela ("de 21 a 20"), única para qualquer tamanho de tela — ver
  // "renders the same term cycle table regardless of viewport width".
  const usage = matrixUsage(
    dashboard,
    "Mês de aplicação × mês de faturamento (21 a 20)",
  );
  assert.match(usage, /respeitando os 10 dias para comparecimento do cliente/);
  assert.match(usage, /columns: model\.termCycleColumns/);
  assert.match(usage, /rows: model\.termCycleRows/);
  assert.match(usage, /onExport=\{\(bucket\) => void exportTermCycleExcel\(bucket\)\}/);

  const panel = matrixComponent(dashboard);
  assert.match(panel, /bg-\[#102840\] text-white/);
  assert.match(panel, /monthStartLabel\(row\.applicationMonth\)/);
  assert.match(panel, /<Table/);
  for (const bucket of [
    "billed",
    "cancelled",
    "exempt",
    "noStatus",
    "waiting",
    "total",
  ]) {
    assert.match(panel, new RegExp(`onExport\\(\\"${bucket}\\"\\)`));
  }
});

test("renders the same term cycle table regardless of viewport width", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panel = matrixComponent(dashboard);

  // Antes a tabela só aparecia em telas largas (xl:table) e virava um
  // layout de cartões diferente (xl:hidden) em telas estreitas — por isso
  // o mesmo link mostrava coisas diferentes para pessoas diferentes. Agora
  // é sempre a mesma tabela, com rolagem horizontal quando necessário.
  assert.doesNotMatch(panel, /\bxl:table\b/);
  assert.doesNotMatch(panel, /\bxl:hidden\b/);
  assert.match(panel, /overflow-x-auto/);
});

test("separates exempt terms from every operational status", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  assert.match(dashboard, /function termCycleBucket/);
  const bucketStart = dashboard.indexOf("function termCycleBucket");
  const bucket = dashboard.slice(
    bucketStart,
    dashboard.indexOf("\n}", bucketStart),
  );
  // A matriz segue a mesma ordem dos cards: o isento é resolvido ANTES do
  // prazo. O contrário fazia as duas telas discordarem sobre os mesmos
  // termos — a matriz os chamava de aguardando, os cards de isentos.
  assert.ok(
    bucket.indexOf("record.nonBillable") <
      bucket.indexOf('record.status === "Aguardando comparecimento"'),
    "exemption must be resolved before the deadline, as in the cards",
  );
  assert.match(bucket, /record\.status === "Cancelado"/);
  assert.match(bucket, /record\.nonBillable/);
  assert.match(dashboard, /!row\.billed && !row\.nonBillable && row\.status === "Sem Status"/);
  // O card de Isentos passou a contar TODO isento não faturado, e não só os
  // que estavam em Sem Status: antes, o isento com status "Aguardando"
  // engordava os cards de prazo e não aparecia em lugar nenhum como isento.
  assert.match(
    dashboard,
    /!row\.billed && row\.nonBillable && row\.status !== "Cancelado"/,
  );
  // E os cards de prazo descontam o isento, como a fila faturável sempre fez.
  assert.match(
    dashboard,
    /!row\.billed &&\s*!row\.nonBillable &&\s*row\.status === "Aguardando comparecimento"/,
  );
  assert.match(dashboard, /termCycleBucket\(row\) === "cancelled"/);
  assert.match(dashboard, /termCycleBucket\(row\) === "exempt"/);
  assert.match(dashboard, /termCycleBucket\(row\) === "noStatus"/);
  assert.match(
    dashboard,
    /Faturado, depois Cancelado, depois Isento, depois o prazo/,
  );
});

test("uses the newest Status Termos snapshot for each O.S.", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const comparatorStart = dashboard.indexOf(
    "function compareTermStatusRecency",
  );
  const comparator = dashboard.slice(
    comparatorStart,
    dashboard.indexOf("\n}", comparatorStart),
  );
  assert.match(
    comparator,
    /numeric\(b\.__FILE_MODIFIED\) - numeric\(a\.__FILE_MODIFIED\)/,
  );
  assert.match(comparator, /termStatusEventTimestamp\(b\)/);
  assert.match(dashboard, /function latestTermStatusRow/);
  assert.match(dashboard, /const selectedStatus = latestTermStatusRow\(statusItems\)/);
  assert.match(dashboard, /const currentStatus = latestTermStatusRow\(items\)/);
  assert.doesNotMatch(
    dashboard,
    /const top = Math\.max\(\.\.\.items\.map\(priority\)\)/,
  );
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
    /termDashboardBillableQueueForecast =\s*termBillableQueueProjections\.reduce/,
  );
  assert.match(
    dashboard,
    /termAverageBilledValue = termForecastCoveredCount\s*\? termDashboardBillableQueueForecast \/ termForecastCoveredCount/,
  );

  const panelStart = dashboard.indexOf('title="Fila de ação dos termos"');
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );
  assert.match(panel, /mostra até 15 O\.S\./);

  // A fila faturável saiu de "Situação e prazos" para a sua própria seção: as
  // duas responder perguntas diferentes — uma é o retrato das situações, a
  // outra é o que ainda dá para faturar e quanto vale.
  const billableStart = dashboard.indexOf(
    'aria-labelledby="terms-billable-title"',
  );
  assert.ok(billableStart > 0, "seção da fila faturável não encontrada");
  const billableSection = dashboard.slice(
    billableStart,
    dashboard.indexOf("</section>", billableStart),
  );
  assert.match(billableSection, /label="Total faturáveis"/);
  // O total abre em dois cards que somam ele: o que já pode faturar e o que
  // ainda vai liberar. Antes o segundo era só uma nota de rodapé.
  assert.match(billableSection, /label="Faturáveis futuros"/);
  assert.match(billableSection, /label="Liberados para faturar"/);
  assert.match(
    billableSection,
    /value=\{brNumber\(model\.termDashboardBillableQueue\)\}/,
  );
  assert.match(billableSection, /label="Previsão de faturamento"/);
  assert.match(
    billableSection,
    /brCurrency\(model\.termDashboardBillableQueueForecast\)/,
  );
  assert.match(billableSection, /Baixar Excel/);
  assert.match(billableSection, /exportBillableTermsExcel/);

  // E a seção de situações ficou só com as situações (a sexta, Negociado sem faturamento, só aparece quando há).
  const situationStart = dashboard.indexOf("Situação e prazos");
  const situationPanel = dashboard.slice(
    situationStart,
    dashboard.indexOf("</section>", situationStart),
  );
  assert.doesNotMatch(situationPanel, /label="Faturáveis"/);
  assert.doesNotMatch(situationPanel, /label="Previsão de faturamento"/);
  assert.equal(situationPanel.match(/<KpiCard/g)?.length, 6);
  assert.match(dashboard, /model\.exportData\.termBillableQueue\.map/);
  assert.match(dashboard, /"Arquivo da aplicação"/);
  assert.match(dashboard, /"Arquivo de status"/);
  assert.match(dashboard, /"Arquivo de faturamento"/);
});

test("projects each billable term from billed cases of the same irregularity", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.match(dashboard, /function termIrregularityCode/);
  assert.match(dashboard, /allTermCases\s*\.filter\(\(row\) => row\.billed && row\.value > 0\)/);
  assert.match(dashboard, /billedTermByIrregularityAndOs/);
  assert.match(dashboard, /termForecastAverageByIrregularity/);
  assert.match(dashboard, /média dos já faturados da mesma irregularidade/);
  assert.match(dashboard, /Termos faturados na base/);
  assert.match(dashboard, /Base disponível/);
  assert.doesNotMatch(dashboard, /Base histórica:/);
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
  // Os dois cards viraram árvores (09/10/2026): os rótulos moram no modelo da árvore.
  const arvore = await readFile(`${root}/lib/term-billing-tree.ts`, "utf8");
  assert.match(arvore, /"Aplicados no próprio mês"/);
  assert.match(arvore, /"Aplicados em meses anteriores"/);
  assert.match(dashboard, /count: termBilledAppliedSameMonth,/);
});

test("explains the gap between the two applied-and-billed counters", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // A coorte aplicada no período e o faturamento ocorrido no período são
  // indicadores diferentes e precisam permanecer claramente separados.
  // O contador é de "outro mês" (desigualdade), não de "mês posterior": um
  // faturamento anterior à aplicação também cai nele, e é um sinal de
  // inconsistência que vale enxergar. O nome acompanha o rótulo da tela.
  assert.match(dashboard, /const termAppliedBilledOtherMonth = termCases\.filter/);
  // O nome antigo só pode sobrar no comentário que explica a troca, nunca
  // como identificador.
  assert.doesNotMatch(dashboard, /model\.termAppliedBilledLaterMonth/);
  assert.doesNotMatch(dashboard, /const termAppliedBilledLaterMonth/);
  assert.match(dashboard, /const termAppliedBilledWithoutDate = termCases\.filter/);
  // A legenda dos dois cards passou a nomear o eixo que cada um fixa — o verde
  // fixa a aplicação, o azul o faturamento. São transpostos da mesma matriz, e
  // era essa direção que faltava dizer para os dois pararem de parecer o mesmo
  // indicador com resultados diferentes.
  // (A árvore da aplicação saiu da tela em 14/10/2026; ficou a do faturamento ocorrido, com a
  // legenda "de que mês veio a aplicação".)
  assert.doesNotMatch(dashboard, /em que mês saiu o faturamento/);
  assert.match(dashboard, /de que mês veio a aplicação/);
  assert.match(dashboard, /Faturamento ocorrido no período/);
  assert.doesNotMatch(dashboard, /Total dos termos faturados/);
  const arvore = await readFile(`${root}/lib/term-billing-tree.ts`, "utf8");
  assert.match(arvore, /"Sem data de negociação registrada"/);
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
