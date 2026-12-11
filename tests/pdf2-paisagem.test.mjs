import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026), ao ver a prévia do PDF deitado: "Faça no lugar do pdf de árvore". O "Baixar PDF 2" passa a
// gerar o PDF das duas regiões em A4 paisagem, com os quadros em duas colunas.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, claude] = await Promise.all([read("app/dashboard-client.tsx"), read("app/page.tsx"), read("CLAUDE.md")]);
const { buildSummaryReportLandscapeHtml, buildSummaryReportBothHtml } = loadSummaryReport();
const interior = reportData({ region: "lagos" });
const leste = reportData({ region: "leste", regionLabel: "Interior Leste" });
const mainsOf = (html) => html.slice(html.indexOf("<main"));

test("the landscape PDF is the two-region PDF on a landscape A4, in two columns, without the one-sheet zoom", () => {
  const html = buildSummaryReportLandscapeHtml(interior, leste, "t");
  assert.match(html, /@page \{ size: A4 landscape; margin: 10mm; \}/);
  assert.match(html, /grid-template-columns: 1fr 1fr;/);
  assert.match(html, /main > section\.s-terms \{ grid-column: 2; grid-row: 2 \/ span 2; \}/);
  assert.match(html, /main > section\.s-sales, main > section\.s-impl \{ grid-column: 1; \}/);
  assert.doesNotMatch(html, /zoom: 0\.88/);
  assert.match(html, /Resumo executivo · Interior e Leste · paisagem/);
  // As mesmas folhas, os mesmos números e o mesmo botão de troca do "Baixar PDF".
  assert.equal(mainsOf(html), mainsOf(buildSummaryReportBothHtml(interior, leste, "t")));
  assert.match(html, /<main id="regiao-lagos">/);
  assert.match(html, /<main id="regiao-leste" class="leste">/);
  assert.match(html, /data-region-jump>Ver LESTE ›<\/a>/);
});

test("the Baixar PDF 2 button opens the landscape PDF with both regions in the same month", () => {
  const start = dashboard.indexOf("  async function exportPdfLandscape() {");
  const body = dashboard.slice(start, dashboard.indexOf("  async function exportBothRegions() {"));
  assert.ok(start > 0);
  assert.match(body, /const both = await bothRegionsData\(\);/);
  assert.match(body, /openPrintPreview\(\s*buildSummaryReportLandscapeHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.match(body, /data-pdf-landscape-button|const title = `Resumo_Executivo_Paisagem_Interior_e_Leste_\$\{todayFileStamp\(\)\}`;/);
  assert.match(dashboard, /onClick=\{\(\) => void exportPdfLandscape\(\)\}\s*disabled=\{loading \|\| exportingPdf\}\s*data-no-print\s*data-pdf-landscape-button/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Faça\s+no\s+lugar\s+do\s+pdf\s+de\s+árvore/);
});
