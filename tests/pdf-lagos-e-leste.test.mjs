import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers, appRow } from "./support/dashboard-helpers.mjs";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (04/12/2026): "Preciso compartilhar um só PDF das duas superintendencias… Primeiro o da Lagos como está
// e nele terá um botão para mudar para o da Leste… É possivel fazer isso mesmo após baixar os pdfs?" e, à proposta: "Quando
// carregar, poderia carregar os dois juntos. Pode fazer um novo botão para baixar os dois pdfs e por enquanto, não remova o
// existente até validarmos tudo."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const regionsModule = await (async () => {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(await read("lib/regions.ts"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
})();

const leste = (extra = {}) => reportData({ region: "leste", regionLabel: "Interior Leste", ...extra });

test("one PDF with the Lagos on the first sheet and the Leste on the second, each with a button to the other", () => {
  const { buildSummaryReportBothHtml, buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportBothHtml(reportData(), leste(), "Resumo_Executivo_Lagos_e_Leste_2026-09");
  const mains = [...html.matchAll(/<main id="([^"]+)">/g)].map((m) => m[1]);
  // A Lagos primeiro, a Leste depois; a Leste começa numa folha nova.
  assert.deepEqual(mains, ["regiao-lagos", "regiao-leste"]);
  assert.match(html, /main \+ main \{ break-before: page; page-break-before: always; \}/);
  // O botão de cada uma leva à outra (link interno: continua funcionando no PDF baixado).
  assert.match(
    html,
    /<main id="regiao-lagos"><header><div class="head-text">[\s\S]*?<div class="region-box"><p class="region-tag" data-region-tag>LAGOS<\/p><a class="region-jump" href="#regiao-leste" data-region-jump>Ver LESTE ›<\/a><\/div><\/header>/,
  );
  assert.match(
    html,
    /<main id="regiao-leste"><header class="region-leste"><div class="head-text">[\s\S]*?<div class="region-box"><p class="region-tag" data-region-tag>LESTE<\/p><a class="region-jump" href="#regiao-lagos" data-region-jump>‹ Ver LAGOS<\/a><\/div><\/header>/,
  );
  // O PDF 1 de cada região, com o mesmo zoom de uma folha só e o cabeçalho lilás na Leste.
  assert.match(html, /@media print \{ main \{ zoom: 0\.88; \} \}/);
  assert.match(html, /header\.region-leste \{[^}]*#f3ecf8/);
  assert.match(html, /<title>Resumo_Executivo_Lagos_e_Leste_2026-09<\/title>/);
  assert.match(html, /<strong>Resumo executivo · Lagos e Leste<\/strong>/);
  // Os blocos de cada região são os do PDF 1 dela.
  const blocks = (page) => page.slice(page.indexOf("</header>"), page.indexOf("</main>"));
  const lagosPage = html.slice(html.indexOf('<main id="regiao-lagos">'), html.indexOf('<main id="regiao-leste">'));
  const lestePage = html.slice(html.indexOf('<main id="regiao-leste">'));
  assert.equal(blocks(lagosPage), blocks(buildSummaryReportHtml(reportData(), "t")));
  assert.equal(blocks(lestePage), blocks(buildSummaryReportHtml(leste(), "t")));
});

test("the region of each page comes from its place in the PDF, whatever the data says", () => {
  const { buildSummaryReportBothHtml } = loadSummaryReport();
  // Mesmo com os dados sem a região, a primeira é LAGOS e a segunda é LESTE.
  const html = buildSummaryReportBothHtml(reportData(), reportData(), "t");
  assert.deepEqual(
    [...html.matchAll(/data-region-tag>([A-Z]+)</g)].map((m) => m[1]),
    ["LAGOS", "LESTE"],
  );
});

test("the single-region PDFs did not change: no ids, no jump button", () => {
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml } = loadSummaryReport();
  for (const build of [buildSummaryReportHtml, buildSummaryReportTreesHtml]) {
    for (const data of [reportData(), leste()]) {
      const html = build(data, "t");
      assert.match(html, /<main><header/);
      assert.doesNotMatch(html, /region-jump|region-box|regiao-l/);
      assert.match(html, /<p class="region-tag" data-region-tag>(LAGOS|LESTE)<\/p><\/header>/);
    }
  }
});

test("the panel has a new button for the PDF of both regions, and keeps the ones it had", () => {
  assert.match(dashboard, /onClick=\{\(\) => void exportPdfBoth\(\)\}[\s\S]{0,120}data-pdf-both-button/);
  assert.match(dashboard, /"Baixar PDF Lagos \+ Leste"/);
  // Os botões de antes continuam ("não remova o existente até validarmos tudo").
  assert.match(dashboard, /\{exportingPdf \? "Preparando PDF\.\.\." : "Baixar PDF"\}/);
  assert.match(dashboard, /\{exportingPdf \? "Preparando PDF\.\.\." : "Baixar PDF 2"\}/);
  const start = dashboard.indexOf("async function exportPdfBoth() {");
  const body = dashboard.slice(start, dashboard.indexOf("\n  async function exportExcel()", start));
  // As duas no mesmo mês: a outra região passa para o mês desta e o PDF espera as contas dela.
  assert.match(body, /source\.setMonth\(targetMonth\)/);
  assert.match(body, /source\?\.ready && source\.month === targetMonth/);
  assert.match(body, /buildSummaryReportBothHtml\(lagosData, lesteData, title\)/);
  assert.match(body, /const title = `Resumo_Executivo_Lagos_e_Leste_\$\{period\}`;/);
  // Cada painel oferece os dados do PDF dele, com as contas em dia.
  assert.match(dashboard, /regionReportSources\.set\(region, \{\s*ready: hasData && !loading && !recalculating,/);
});

test("both regions load together: the one on screen first, then the other, without a click", () => {
  // A região abriu (finally da abertura): a outra é montada.
  assert.match(
    dashboard,
    /if \(active && generation === syncGenerationRef\.current\) setLoading\(false\);\s*\/\/[^\n]*\n\s*markRegionReady\(region\);/,
  );
  const ready = dashboard.slice(dashboard.indexOf("function markRegionReady("));
  assert.match(ready.slice(0, 400), /for \(const item of REGION_IDS\)/);
  // Cada render de um painel usa as cidades da região dele, e depois a da tela volta a valer.
  assert.match(dashboard, /function RegionDashboard\([\s\S]{0,200}\) \{\s*\/\/[^\n]*\n\s*activateRegion\(region\);/);
  assert.match(dashboard, /useLayoutEffect\(\(\) => \{\s*activateRegion\(readRegion\(\)\);\s*\}\);/);
  // O que roda depois de uma leitura (fora do render) também fixa a região do painel.
  assert.match(dashboard, /function applyDataStore\(next: DataStore\) \{\s*\/\/[^\n]*\n\s*activateRegion\(region\);/);
  assert.match(dashboard, /function summaryReportData\(\): SummaryReportData \{\s*activateRegion\(region\);/);
});

test("the read keeps the Atendimento rows of any region; the count keeps only those of the region", () => {
  const h = loadDashboardHelpers(
    ["activateRegion", "isOtherChannelAttendanceRow", "isOtherChannelAttendanceRowAtRead", "norm"],
    { LESTE_CITY_ZONES: regionsModule.LESTE_CITY_ZONES },
  );
  const linha = (cidade) =>
    appRow(h, {
      OCORRENCIA_ENCERRAMENTO: "0-Executado",
      "Nº LIGAÇÃO": "103000001",
      "DESCRIÇÃO DO SERVIÇO": '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
      LOCALIDADE: cidade,
      "USUÁRIO EMITIU O.S.": "BALCONISTA",
    });
  // A leitura não depende da região na tela.
  for (const cidade of ["RIO BONITO", "SAO GONCALO", "RIO DE JANEIRO - A"])
    assert.equal(h.isOtherChannelAttendanceRowAtRead(linha(cidade)), true, cidade);
  assert.equal(h.isOtherChannelAttendanceRowAtRead(linha("NITEROI")), false);
  // A conta é por região.
  h.activateRegion("lagos");
  assert.equal(h.isOtherChannelAttendanceRow(linha("RIO BONITO")), true);
  assert.equal(h.isOtherChannelAttendanceRow(linha("SAO GONCALO")), false);
  h.activateRegion("leste");
  assert.equal(h.isOtherChannelAttendanceRow(linha("SAO GONCALO")), true);
  assert.equal(h.isOtherChannelAttendanceRow(linha("RIO BONITO")), false);
  h.activateRegion("lagos");
  // Na leitura entra a versão de qualquer região; na conta, a da região.
  assert.match(dashboard, /selectedKind === "Atendimento"\s*\?\s*isOtherChannelAttendanceRowAtRead/);
  assert.match(dashboard, /store\.attendance\.filter\(isOtherChannelAttendanceRow\)/);
});

test("the new button raised the APP_BUILD", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "2026-12-04-pdf-lagos-e-leste";/);
});
