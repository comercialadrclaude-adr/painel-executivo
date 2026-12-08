import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026): "Tem como fazer para computador 'Paisagem' e celular 'Retrato'?" e "Estava me referindo a um
// só que se adeque as telas dos dispositivos". O arquivo das duas regiões fica deitado no computador e em pé no celular.

const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
const { buildSummaryReportSwitchHtml } = loadSummaryReport();
const html = buildSummaryReportSwitchHtml(reportData({ region: "lagos" }), reportData({ region: "leste" }), "t");

test("the two-region file lays the sheet down on wide screens and keeps it standing on phones and in print", () => {
  const wide = html.slice(html.indexOf("@media screen and (min-width: 1100px) {"));
  assert.ok(wide.length > 0);
  assert.match(wide, /main\.region-page \{ max-width: 1123px; grid-template-columns: 1fr 1fr;/);
  assert.match(wide, /main > section\.s-terms \{ grid-column: 2; grid-row: 2 \/ span 2; \}/);
  assert.match(wide, /#regiao-lagos, #regiao-leste:target \{ display: grid; \}\s*#regiao-leste:target ~ #regiao-lagos \{ display: none; \}/);
  // A regra da folha não mostra as duas regiões ao mesmo tempo (sem display na regra de main.region-page).
  assert.doesNotMatch(wide.slice(0, wide.indexOf("}")), /display: grid/);
  // O celular segue a folha de 860 px (em pé) e a impressão segue em pé.
  assert.match(html, /<meta name="viewport" content="width=860">/);
  assert.match(html, /@page \{ size: A4 portrait; margin: 12mm; \}/);
  assert.doesNotMatch(html, /size: A4 landscape/);
});

test("the docs record the request", () => {
  assert.match(claude, /Estava\s+me\s+referindo\s+a\s+um\s+só\s+que\s+se\s+adeque\s+as\s+telas\s+dos\s+dispositivos/);
});
