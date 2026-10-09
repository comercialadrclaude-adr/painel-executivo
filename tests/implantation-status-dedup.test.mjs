import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// "Situação das implantações finalizadas" repetia Faturadas, Não faturadas
// — Social, Backlog e Clientes sem cadastro, que já aparecem no
// dashboard-kpi-grid-quad logo acima na mesma aba. Os quatro cards foram
// removidos dali; o card de Faturamento (não duplicado) e o detalhamento
// por Serviços/VCG continuam.
test("stops repeating the implantation status totals already shown in the KPI grid", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const kpiGridStart = dashboard.lastIndexOf("dashboard-kpi-grid-quad grid gap-3");
  const panelStart = dashboard.indexOf(
    'title="Situação das implantações finalizadas"',
  );
  const panelEnd = dashboard.indexOf("</Panel>", panelStart);
  const kpiGrid = dashboard.slice(kpiGridStart, panelStart);
  const panel = dashboard.slice(panelStart, panelEnd);

  assert.ok(kpiGridStart > 0);
  assert.ok(panelStart > kpiGridStart);

  // A fonte única desses quatro totais agora é o KPI grid no topo da aba.
  assert.match(kpiGrid, /label="Faturadas"/);
  assert.match(kpiGrid, /label="Social"/);
  // "Backlog" sozinho não diz backlog de quê, e o painel de cobertura já
  // chamava de "Backlog de faturamento": o mesmo número tinha dois nomes em
  // telas diferentes. O rótulo é um só agora; o VALOR do status continua
  // "Backlog", porque ele é gravado nas fotografias dos meses fechados.
  assert.match(kpiGrid, /label="Backlog de faturamento"/);
  assert.match(kpiGrid, /label="Clientes sem cadastro"/);

  // O painel de detalhamento não repete mais esses quatro números.
  assert.doesNotMatch(panel, /brNumber\(model\.realizedBilled\)/);
  assert.doesNotMatch(panel, /brNumber\(model\.realizedSocial\)/);
  assert.doesNotMatch(panel, /brNumber\(model\.realizedBacklog\)/);
  assert.doesNotMatch(panel, /brNumber\(model\.realizedWithoutRegistration\)/);

  // O card de faturamento (valor, não contagem — não duplicado no KPI grid) e a árvore do
  // faturamento por Serviços/VCG (neste mês e meses anteriores, com o valor) continuam.
  assert.match(panel, /brCurrency\(model\.realizedBilledValue\)/);
  assert.match(panel, /<BillingTreeView tree=\{model\.billingTree\} \/>/);
  // As situações de cada frente ficam na mini árvore das implantações, no topo da aba.
  assert.match(kpiGrid, /tree=\{model\.implantationSummaryTree\}/);
});

test("keeps exporting the implantation status totals to Excel", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const exportStart = dashboard.indexOf(
    "  async function exportExcel() {",
  );
  const exportEnd = dashboard.indexOf(
    "  function exportAudit() {",
  );
  const exportBody = dashboard.slice(exportStart, exportEnd);

  assert.match(exportBody, /Indicador: "Faturadas", Valor: model\.realizedBilled/);
  assert.match(
    exportBody,
    /Indicador: "Social", Valor: model\.realizedSocial/,
  );
  assert.match(
    exportBody,
    /Indicador: "Backlog de faturamento",\s*Valor: model\.realizedBacklog/,
  );
  assert.match(
    exportBody,
    /Indicador: "Clientes sem cadastro", Valor: model\.realizedWithoutRegistration/,
  );
});

test("keeps the implantation status panel inside the printed Vendas e Implantação section", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const sectionStart = dashboard.indexOf(
    'data-print-title="3. Vendas e Implantação"',
  );
  const sectionEnd = dashboard.indexOf(
    "</TabsContent>",
    sectionStart,
  );
  const panelStart = dashboard.indexOf(
    'title="Situação das implantações finalizadas"',
  );

  assert.ok(sectionStart > 0);
  assert.ok(panelStart > sectionStart && panelStart < sectionEnd);
});

test("gives the status one label everywhere, without renaming the stored value", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // Um rótulo só, numa função só. Espalhar a string pela tela é como o mesmo
  // número acabou com dois nomes em telas diferentes.
  assert.match(
    dashboard,
    /function implantationStatusLabel\(status: ImplantationBillingStatus\) \{\s*return status === "Backlog" \? "Backlog de faturamento" : status;/,
  );

  // O VALOR não pode ser renomeado: ele é gravado nas fotografias dos meses
  // fechados, e o painel compara contra o que está salvo em disco. Trocar a
  // string faria cada mês já encerrado deixar de ser reconhecido.
  assert.match(dashboard, /if \(saved === "Backlog" && current && current !== "Backlog"\)/);
  assert.match(dashboard, /: "Backlog"\s*: "Clientes sem cadastro";/);

  // E nenhuma tela imprime mais o rótulo antigo sozinho.
  assert.doesNotMatch(dashboard, /<span>Backlog<\/span>/);
  assert.doesNotMatch(dashboard, /label="Backlog"/);
});

test("the audit adds up the four implantation situations, with the additional service already inside them", async () => {
  const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
  // O serviço adicional (2 em Serviços e 6 na VCG em set/26) já está no Backlog
  // de Serviços e nos sem cadastro da VCG: somá-lo de novo passaria do total.
  assert.match(
    dashboard,
    /indicator: "Situação das implantações",\s*displayed: implantationTotal,\s*recalculated:\s*realizedBilled \+\s*realizedSocial \+\s*realizedBacklog \+\s*realizedWithoutRegistration,/,
  );
  assert.doesNotMatch(dashboard, /recalculated:\s*realizedBilled \+\s*realizedSocial \+\s*realizedBacklog \+\s*realizedAdditionalService/);
});
