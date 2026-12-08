import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026), com o print da Leste e o fim da folha do Interior aparecendo em cima: "Ficou aparecendo uma
// parte do outro em cima". No PDF em paisagem, a tela mostra uma folha de cada vez e o botão troca de uma para a outra.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [page, claude] = await Promise.all([read("app/page.tsx"), read("CLAUDE.md")]);
const { buildSummaryReportLandscapeHtml, buildSummaryReportBothHtml } = loadSummaryReport();
const interior = reportData({ region: "lagos" });
const leste = reportData({ region: "leste" });

test("on screen the landscape PDF shows one sheet at a time; the saved PDF keeps both", () => {
  const html = buildSummaryReportLandscapeHtml(interior, leste, "t");
  assert.match(
    html,
    /@media screen \{\s*#regiao-leste:not\(:target\) \{ display: none; \}\s*body:has\(#regiao-leste:target\) #regiao-lagos \{ display: none; \}\s*\}/,
  );
  // Fora da tela não há regra que esconda: as duas folhas seguem no PDF, com os links internos.
  assert.match(html, /<main id="regiao-lagos">[\s\S]*<main id="regiao-leste" class="leste">/);
  assert.match(html, /href="#regiao-leste" data-region-jump>Ver LESTE ›/);
  assert.match(html, /href="#regiao-lagos" data-region-jump>‹ Ver INTERIOR/);
  // O "Baixar PDF" (retrato) não muda.
  assert.doesNotMatch(buildSummaryReportBothHtml(interior, leste, "t"), /#regiao-leste:not\(:target\)/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Ficou\s+aparecendo\s+uma\s+parte\s+do\s+outro\s+em\s+cima/);
});
