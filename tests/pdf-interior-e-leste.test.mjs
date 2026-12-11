import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026), apontando o botão "Baixar PDF": "Faça aqui, aquele pdf com botão para mudar de interior
// para leste que você havia feito antes mas, preserve o Baixar Interior + Leste." O "Baixar PDF" passa a ser o PDF de duas
// folhas de 04/12/2026 (#182): o Interior na primeira, a Leste na segunda, e um botão em cada uma que pula para a outra.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, claude, page] = await Promise.all([read("app/dashboard-client.tsx"), read("CLAUDE.md"), read("app/page.tsx")]);
const { buildSummaryReportBothHtml, buildSummaryReportHtml, buildSummaryReportSwitchHtml } = loadSummaryReport();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("one PDF with the Interior on sheet 1 and the Leste on sheet 2, each with a button to the other", () => {
  const interior = reportData({ region: "lagos" });
  const leste = reportData({ region: "leste", regionLabel: "Interior Leste" });
  const html = buildSummaryReportBothHtml(interior, leste, "Resumo_Executivo_Interior_e_Leste_2026-12");
  // O Interior vem primeiro; cada folha tem o id que o botão da outra aponta.
  const mains = [...html.matchAll(/<main id="([^"]+)"(?: class="([^"]*)")?>/g)].map((m) => [m[1], m[2] ?? ""]);
  assert.deepEqual(mains, [["regiao-lagos", ""], ["regiao-leste", "leste"]]);
  assert.match(html, /<p class="region-tag" data-region-tag>INTERIOR<\/p><a class="region-jump" href="#regiao-leste" data-region-jump>Ver LESTE ›<\/a>/);
  assert.match(html, /<p class="region-tag" data-region-tag>LESTE<\/p><a class="region-jump" href="#regiao-lagos" data-region-jump>‹ Ver INTERIOR<\/a>/);
  // A Leste começa numa folha nova; cada folha cabe numa A4 (o zoom do PDF 1).
  assert.match(html, /main \+ main \{ break-before: page; page-break-before: always; \}/);
  assert.match(html, /@media print \{ main \{ zoom: 0\.88; \} \}/);
  // Os blocos de cada folha são os do PDF 1 da região (o mesmo quadro de sempre).
  const blocks = (part) => part.slice(part.indexOf("</header>"), part.indexOf("</main>"));
  const first = html.slice(html.indexOf('<main id="regiao-lagos"'), html.indexOf('<main id="regiao-leste"'));
  const second = html.slice(html.indexOf('<main id="regiao-leste"'));
  assert.equal(blocks(first), blocks(buildSummaryReportHtml(interior, "t")));
  assert.equal(blocks(second), blocks(buildSummaryReportHtml(leste, "t")));
  // A Leste sem Vendas (regra da Leste) também vale aqui.
  const semVendas = buildSummaryReportBothHtml(interior, { ...leste, hideSales: true }, "t");
  assert.match(textOf(semVendas.slice(0, semVendas.indexOf('<main id="regiao-leste"'))), /Vendas/);
  assert.doesNotMatch(semVendas.slice(semVendas.indexOf('<main id="regiao-leste"')), /class="block s-sales"/);
});

test("the Baixar PDF button opens the two-region PDF; Baixar Interior + Leste and Baixar PDF 2 stay", () => {
  const exportPdf = dashboard.slice(dashboard.indexOf("  async function exportPdf() {"), dashboard.indexOf("  async function exportPdfLandscape() {"));
  assert.match(exportPdf, /const both = await bothRegionsData\(\);/);
  assert.match(exportPdf, /openPrintPreview\(\s*buildSummaryReportBothHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.match(exportPdf, /const title = `Resumo_Executivo_Interior_e_Leste_\$\{todayFileStamp\(\)\}`;/);
  // Os outros dois seguem.
  assert.match(dashboard, /exportingPdf \? "Preparando arquivo\.\.\." : "Baixar Interior \+ Leste"/);
  assert.match(dashboard, /buildSummaryReportSwitchHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.match(dashboard, /buildSummaryReportLandscapeHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.equal(typeof buildSummaryReportSwitchHtml, "function");
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Faça\s+aqui,\s+aquele\s+pdf\s+com\s+botão\s+para\s+mudar\s+de\s+interior\s+para\s+leste/);
});
