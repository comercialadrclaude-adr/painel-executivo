import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

// Dois pedidos do usuário (07/12/2026):
// 1. "Preciso que o painel da leste puxe o faturamento termos e o status termos do mesmo lugar que o interior. Mas,
//    puxando cada um de suas zonas e veja o que sobra para ver se se encaixa em Paquetá."
// 2. "E, na leste, preciso que o campo de Vendas só apareça quando houver algum dado para exibir. Fora isso, não
//    apareça no painel."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const run = (source) => {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
      .outputText,
    context,
  );
  return context.exports;
};
const regions = run(await read("lib/regions.ts"));
const dashboard = await read("app/dashboard-client.tsx");
const claude = await read("CLAUDE.md");
const plain = (value) => JSON.parse(JSON.stringify(value));
const raiz = "Dashboard Executivo Interior";

test("the Leste reads Status Termos and Faturamento Termos from the Lagos folders, and its own copies only for Paquetá", () => {
  const arquivos = [
    { path: "Status Termos/Status 11-2026.xlsx" },
    { path: "Faturamento Termos/Faturamento 11-2026.xlsx" },
    { path: "Interior/Status Termos/Status 12-2026.xlsx" },
    { path: "Interior/Leste/Status Termos/Status_Termos_Leste_2026.xlsx" },
    { path: "Interior/Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx" },
    { path: "Interior/Leste/Atividades-INT-LESTE_2026-11_novembro.xlsx" },
    { path: "Interior/Atividades-INTERIOR_01_12_26.xlsx" },
    { path: "Metas/Metas.xlsx" },
  ];
  assert.deepEqual(plain(regions.filesForRegion(arquivos, "leste", raiz).map((item) => item.path)), [
    "Status Termos/Status 11-2026.xlsx",
    "Faturamento Termos/Faturamento 11-2026.xlsx",
    "Interior/Status Termos/Status 12-2026.xlsx",
    "Interior/Leste/Status Termos/Status_Termos_Leste_2026.xlsx",
    "Interior/Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx",
    "Interior/Leste/Atividades-INT-LESTE_2026-11_novembro.xlsx",
  ]);
  // A Lagos segue lendo o que sempre leu (as pastas dela), e nada da Leste.
  assert.deepEqual(plain(regions.filesForRegion(arquivos, "lagos", raiz).map((item) => item.path)), [
    "Status Termos/Status 11-2026.xlsx",
    "Faturamento Termos/Faturamento 11-2026.xlsx",
    "Interior/Status Termos/Status 12-2026.xlsx",
    "Interior/Atividades-INTERIOR_01_12_26.xlsx",
    "Metas/Metas.xlsx",
  ]);
  // Desde 08/12/2026 as pastas de termos da Leste são lidas sempre; é nas linhas que se escolhe (lesteTermRows): com a
  // pasta compartilhada do mesmo tipo, só os termos de Paquetá da Leste entram; sem ela, a cópia da Leste vale inteira.
  const linha = (path, paqueta = false) => ({ __PATH: path, ...(paqueta ? { __PAQUETA_TERMO: true } : {}) });
  const status = [
    linha("Status Termos/Status 11-2026.xlsx"),
    linha("Interior/Leste/Termos da Leste/Status Termos - Leste/Paqueta.xlsx", true),
    linha("Interior/Leste/Termos da Leste/Status Termos - Leste/Paqueta.xlsx"),
  ];
  assert.deepEqual(
    plain(regions.lesteTermRows(status, "__PAQUETA_TERMO").map((row) => [row.__PATH, Boolean(row.__PAQUETA_TERMO)])),
    [
      ["Status Termos/Status 11-2026.xlsx", false],
      ["Interior/Leste/Termos da Leste/Status Termos - Leste/Paqueta.xlsx", true],
    ],
  );
  const soLeste = [linha("Interior/Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx")];
  assert.equal(regions.lesteTermRows(soLeste, "__PAQUETA_TERMO").length, 1);
});

test("the term folders are found by name: Termo(s) with Status or Faturamento", () => {
  assert.equal(regions.termFolderKind("Status Termos/x.xlsx"), "status");
  assert.equal(regions.termFolderKind("STATUS TERMO/x.xlsx"), "status");
  assert.equal(regions.termFolderKind("Interior/Faturamento Termos/x.xlsx"), "billing");
  assert.equal(regions.termFolderKind("Faturamento/x.xlsx"), null);
  assert.equal(regions.termFolderKind("Termos de Janeiro a Agosto.xlsx"), null);
  assert.equal(regions.termFolderKind("Status Termos.xlsx"), null);
  assert.equal(regions.isSharedTermPath("Status Termos/x.xlsx", raiz), true);
  assert.equal(regions.isSharedTermPath("Interior/Leste/Status Termos/x.xlsx", raiz), false);
  // O faturamento das implantações segue compartilhado como antes, e a pasta dos termos não é a dele.
  assert.equal(regions.isSharedBillingPath("Faturamento Termos/x.xlsx", raiz), false);
});

test("each panel counts only its zones; zone 1 (Rio, Zona Sul) and 11 (Magé) are no one's, and Paquetá has no zone", () => {
  // O Status Termos traz as zonas de todo o estado (coluna LOCALIDADE). Lagos: 2 a 8, 10, 13, 14, 15, 17. Leste: 9, 12,
  // 16, 18, 19. O que sobrou no relatório anual (13.594 linhas) foram a zona 1 (1.817 linhas, Botafogo, Copacabana,
  // Ipanema… — CEP 22xxx, nenhuma de Paquetá, CEP 2039x) e a zona 11 (194 linhas, Magé/Piabetá, CEP 259xx).
  const lagos = dashboard.match(/const INTERIOR_CITY_ZONES = \[([\s\S]*?)\];/)[1];
  const lagosZones = [...lagos.matchAll(/zone: "(\d+)"/g)].map((match) => match[1]);
  const lesteZones = regions.LESTE_CITY_ZONES.map((item) => item.zone).filter(Boolean);
  assert.deepEqual(lagosZones, ["2", "3", "4", "5", "6", "7", "8", "10", "13", "14", "15", "17"]);
  assert.deepEqual(plain(lesteZones), ["9", "12", "1", "16", "18", "19"]);
  for (const zone of ["11"]) {
    assert.ok(!lagosZones.includes(zone) && !lesteZones.includes(zone), zone);
  }
  const paqueta = regions.LESTE_CITY_ZONES.find((item) => item.city === "Paquetá");
  assert.equal(paqueta.zone, "");
  // O filtro por zona já existia nas contas: o faturamento pela cidade/zona da linha, o status também.
  assert.match(dashboard, /termBillingRowsRead\.filter\(\s*\(row\) => termBillingDate\(row\) && isInteriorCity\(termBillingCity\(row\)\),/);
  assert.match(dashboard, /\.filter\(\(row\) => !row\.city \|\| isInteriorCity\(row\.city\)\);/);
});

test("in the Leste, Vendas only shows up when the period has a sale or a sales goal", () => {
  assert.match(
    dashboard,
    // Desde 10/12/2026 o pendente de Outros canais da Leste também é dado de Vendas.
    /hasSalesData:\s*commercial \+ vcgSales \+ otherSales \+ otherChannelPending\.total > 0 \|\|\s*\(goalReferenceTotals\.venda \?\? 0\) > 0,/,
  );
  assert.match(dashboard, /const showSales = region !== "leste" \|\| model\.hasSalesData;/);
  // O card Total de vendas, o bloco Vendas da tabela de metas, os gráficos de evolução de Vendas e a seção de Vendas.
  assert.match(dashboard, /\{showSales \? \(\s*<KpiCard\s+label="Total de vendas"/);
  assert.match(dashboard, /data-cards=\{showSales \? "3" : "2"\}/);
  assert.match(dashboard, /showSales \? model\.goalCards : model\.goalCards\.filter\(\(card\) => card\.indicator !== "venda"\)/);
  assert.match(dashboard, /goalTableRows\(\s*shownGoalCards,/);
  assert.match(dashboard, /\{shownGoalCards\.map\(/);
  assert.doesNotMatch(dashboard, /model\.goalCards\.(map|length)/);
  assert.match(dashboard, /\{showSales \? \(\s*<section[^>]*?aria-labelledby="sales-section-title"\s+data-sales-section/);
  assert.match(dashboard, /\{showSales \? "Vendas e Implantação" : "Implantação"\}/);
});

test("the Leste PDFs follow the same rule: without sales or a sales goal there is no Vendas block", () => {
  // Pedido do usuário (07/12/2026): "Aplica a mesma regra de Vendas nos PDFs da Leste".
  const report = loadSummaryReport();
  const leste = reportData({ regionLabel: "Interior Leste", region: "leste" });
  for (const build of [report.buildSummaryReportHtml, report.buildSummaryReportTreesHtml]) {
    const com = build(leste, "t");
    const sem = build({ ...leste, hideSales: true }, "t");
    assert.match(com, /class="block s-sales"/);
    assert.doesNotMatch(sem, /class="block s-sales"|<h2>Vendas<\/h2>/);
    // Implantações e Termos seguem iguais.
    assert.equal(sem.slice(sem.indexOf('class="block s-impl"')), com.slice(com.indexOf('class="block s-impl"')));
  }
  // O arquivo Lagos + Leste: a folha da Leste sem Vendas, a da Lagos com.
  const lagos = reportData({ regionLabel: "Interior Lagos", region: "lagos" });
  const both = report.buildSummaryReportSwitchHtml(lagos, { ...leste, hideSales: true }, "t");
  const sheet = (id) => both.slice(both.indexOf(`<main id="${id}"`), both.indexOf("</main>", both.indexOf(`<main id="${id}"`)));
  assert.match(sheet("regiao-lagos"), /class="block s-sales"/);
  assert.doesNotMatch(sheet("regiao-leste"), /class="block s-sales"/);
  // O painel manda o sinal só quando esconde Vendas na tela (na Lagos, nunca).
  assert.match(dashboard, /\.\.\.\(showSales \? \{\} : \{ hideSales: true \}\),/);
  assert.match(claude, /Aplica a mesma regra de Vendas nos PDFs da Leste/);
});

test("the Leste Copiar Resumo follows the same rule: without sales or a sales goal there is no Vendas block", () => {
  // Pedido do usuário (07/12/2026): "Aplica a mesma regra no Copiar Resumo da Leste".
  const text = loadSummaryText();
  const leste = reportData({ regionLabel: "Interior Leste", region: "leste" });
  const com = text.buildSummaryText(leste);
  const sem = text.buildSummaryText({ ...leste, hideSales: true });
  assert.match(com, /\*VENDAS\*/);
  assert.doesNotMatch(sem, /\*VENDAS\*/);
  // O resto é o mesmo: Implantações, Termos e o bloco do VCG, na mesma ordem.
  assert.equal(sem.slice(sem.indexOf("*IMPLANTAÇÕES*")), com.slice(com.indexOf("*IMPLANTAÇÕES*")));
  assert.equal(sem.split("\n\n")[0], com.split("\n\n")[0]);
  // Sem o sinal (a Lagos), o texto é o de antes.
  assert.equal(text.buildSummaryText({ ...leste, hideSales: false }), com);
  assert.match(claude, /Aplica a mesma regra no Copiar Resumo da Leste/);
});

test("the visible change raised the APP_BUILD and the docs record both requests", async () => {
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  const claude = await read("CLAUDE.md");
  assert.match(claude, /puxe o faturamento termos e o status termos do mesmo lugar que o interior/);
  assert.match(claude, /o campo de Vendas só apareça\s+quando houver algum dado para exibir/);
});
