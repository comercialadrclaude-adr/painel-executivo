import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026), com o print da folha da Leste cortada em cima depois do clique em "Ver LESTE ›": "Faça o
// alinhamento após apertar o botão pois está ficando desalinhado". A barra fixa do alto cobria o cabeçalho da folha.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [page, claude] = await Promise.all([read("app/page.tsx"), read("CLAUDE.md")]);

test("after the jump button, each sheet stops below the fixed top bar (bigger margin on touch screens)", () => {
  const { buildSummaryReportBothHtml, buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportBothHtml(reportData({ region: "lagos" }), reportData({ region: "leste" }), "t");
  assert.match(html, /main \{ scroll-margin-top: 74px; \}/);
  assert.match(html, /@media \(pointer: coarse\) \{ main \{ scroll-margin-top: 110px; \} \}/);
  assert.match(html, /<main id="regiao-lagos"/);
  assert.match(html, /<main id="regiao-leste" class="leste"/);
  // O PDF de uma região só não muda.
  assert.doesNotMatch(buildSummaryReportHtml(reportData(), "t"), /scroll-margin-top/);
});

test("the build went up and the docs record the alignment request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Faça\s+o\s+alinhamento\s+após\s+apertar\s+o\s+botão\s+pois\s+está\s+ficando\s+desalinhado/);
});
