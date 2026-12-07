import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (07/12/2026), com a tabela de cores de cada superintendência: "preciso que padronize as cores deste
// dashboard para que fique igual aos de outros setores da empresa… utilize somente as cores principais sem perder o
// estilo que já existe em nosso painel. Antes de implementar, coloque prévias das abas aqui para validação." e, ao ver as
// prévias: "Aprovado, pode publicar e aplicar nos PDFs também". A Lagos é o Interior (padrão): #102840 e #176B9C, faixa
// #0B2447 → #14375E → #1B4A76; a Leste é ciano: #0E7482, #16A5B8 e #118A9B, faixa #0E7482 → #16A5B8.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, css, regionsSource, sw, claude, page] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/globals.css"),
  read("lib/regions.ts"),
  read("public/sw.js"),
  read("CLAUDE.md"),
  read("app/page.tsx"),
]);
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(regionsSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const regions = context.exports;
const SCREEN_FILES = [
  "app/dashboard-client.tsx",
  "components/billing-tree.tsx",
  "components/goal-split-badge.tsx",
  "components/implantation-tree.tsx",
  "components/provisional-matricula-editor.tsx",
  "components/sales-tree.tsx",
  "components/term-billed-total-card.tsx",
];

test("the top band, tabs, switch and page background follow the company colors of each region", () => {
  const { lagos, leste } = regions.REGION_THEMES;
  assert.equal(lagos.header, "bg-[linear-gradient(135deg,#0B2447_0%,#14375E_50%,#1B4A76_100%)]");
  assert.equal(leste.header, "bg-[linear-gradient(135deg,#0E7482_0%,#16A5B8_100%)]");
  assert.match(lagos.tabActive, /from-\[#102840\] data-\[state=active\]:to-\[#176B9C\]/);
  assert.match(leste.tabActive, /from-\[#0E7482\] data-\[state=active\]:to-\[#16A5B8\]/);
  assert.equal(lagos.page, "bg-[#F3F6F9]");
  assert.equal(leste.page, "bg-[#F3F6F9]");
  // O texto principal é o #1F2D3D das duas.
  assert.match(dashboard, /\$\{theme\.page\} text-\[#1F2D3D\]/);
  // O botão das duas regiões vai do azul do Interior ao ciano da Leste.
  assert.match(dashboard, /from-\[#176B9C\] to-\[#16A5B8\] font-bold text-white/);
});

test("the old brand colors are gone from the screen (navy #0B3B66 family, teal, lilac and plum)", async () => {
  for (const file of SCREEN_FILES) {
    const source = await read(file);
    for (const old of ["#0B3B66", "#072F55", "#071F38", "#123F69", "#EAF2F8", "#F4F7FA", "#52E0D1", "#F0B8F5", "#4A1D6B"])
      assert.equal(source.toUpperCase().includes(old), false, `${file} ainda tem ${old}`);
  }
  assert.doesNotMatch(css, /#4a1d6b|#f3ecf8|#0B3B66/i);
});

test("tables get the brand header and total row, and KPIs the brand top border, per region", () => {
  assert.match(css, /\[data-region-theme\] \{\s*--marca: #102840;\s*--cabecalho-tabela: #102840;\s*--cabecalho-tabela-2: #176b9c;\s*--linha-total: #102840;\s*--topo-kpi: #102840;/);
  assert.match(css, /\[data-region-theme="leste"\] \{\s*--marca: #0e7482;\s*--cabecalho-tabela: #16a5b8;\s*--cabecalho-tabela-2: #118a9b;\s*--linha-total: #0e7482;\s*--topo-kpi: #16a5b8;/);
  assert.match(css, /table:not\(\[data-heat-matrix\]\) > thead > tr:first-child > th \{\s*background-color: var\(--cabecalho-tabela\);\s*color: #ffffff;/);
  assert.match(css, /table:not\(\[data-heat-matrix\]\) > thead > tr:nth-child\(2\) > th \{\s*background-color: var\(--cabecalho-tabela-2\);/);
  assert.match(css, /\[data-total-row\]:hover \{\s*background-color: var\(--linha-total\);/);
  assert.match(css, /\.dashboard-kpi-card \{\s*border-top: 3px solid var\(--topo-kpi\);/);
  // A matriz "por dia" tem o desenho dela e fica de fora; as linhas de Total estão marcadas.
  assert.match(dashboard, /border-spacing-0\.5" data-heat-matrix>/);
  assert.ok((dashboard.match(/data-total-row/g) ?? []).length >= 6);
  // Na Leste o azul-marinho da tela vira o ciano escuro.
  assert.match(css, /\[data-region-theme="leste"\] \.text-\\\[\\#102840\\\] \{\s*color: #0e7482;/);
  assert.match(css, /\[data-region-theme="leste"\] \.hover\\:bg-\\\[\\#0B1E30\\\]:hover \{\s*background-color: #0b5f6b;/);
});

test("the browser tab icon follows the region: PI on the blue drop (Interior), white L on #16A5B8 (Leste)", async () => {
  const lagos = await read("public/favicon.svg");
  const leste = await read("public/favicon-leste.svg");
  assert.match(lagos, /fill="#102840"/);
  assert.match(lagos, />PI<\/text>/);
  assert.match(leste, /fill="#16A5B8"/);
  assert.match(leste, /fill="#FFFFFF">L<\/text>/);
  assert.equal(regions.regionFaviconHref("https://x/app/favicon.svg", "leste"), "https://x/app/favicon-leste.svg");
  assert.equal(regions.regionFaviconHref("https://x/app/favicon-leste.svg", "lagos"), "https://x/app/favicon.svg");
  assert.equal(regions.regionFaviconHref("https://x/app/favicon.svg", "lagos"), "https://x/app/favicon.svg");
  assert.match(dashboard, /link\.href = regionFaviconHref\(link\.href, region\);/);
  // O ícone da Leste também fica na cópia para usar sem internet.
  assert.match(sw, /"favicon-leste\.svg",/);
  assert.equal(existsSync(new URL("../public/favicon-leste.svg", import.meta.url)), true);
});

// Nos PDFs a cor nova fica só no topo (pedido do usuário, 07/12/2026, ao ver as tabelas pintadas: "Volte as cores que eram
// antes nos quadros e deixe essa cor nova somente nos topos"): a barra do alto e o cabeçalho da folha.
test("the PDFs use the company colors only on top: the boxes keep their old colors in both regions", () => {
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml, buildSummaryReportSwitchHtml } = loadSummaryReport();
  for (const build of [buildSummaryReportHtml, buildSummaryReportTreesHtml]) {
    const lagos = build(reportData({ region: "lagos" }), "t");
    const leste = build(reportData({ region: "leste", regionLabel: "Interior Leste" }), "t");
    assert.match(lagos, /main \{ --marca: #102840; --topo: linear-gradient\(135deg, #0b2447 0%, #14375e 50%, #1b4a76 100%\); \}/);
    assert.match(lagos, /main\.leste \{ --marca: #0e7482; --topo: linear-gradient\(135deg, #0e7482 0%, #16a5b8 100%\); \}/);
    assert.match(lagos, /header \{[^}]*background: var\(--topo\); color: #fff; \}/);
    // Os quadros: as cores de antes (cabeçalho claro, Total em negrito com uma linha em cima).
    assert.match(lagos, /th \{ font-size: 9\.5px; text-transform: uppercase; letter-spacing: \.03em; color: #64748b; background: #f8fafc; \}/);
    assert.match(lagos, /tr\.total td \{ font-weight: 700; border-top: 1px solid #94a3b8; \}/);
    assert.match(lagos, /section\.s-sales \{ --accent: #0b3b66; --band: #eef4f9; \}/);
    assert.match(lagos, /td\.v \{ font-weight: 700; color: #0b3b66; \}/);
    assert.doesNotMatch(lagos, /--cabecalho-tabela|--linha-total/);
    assert.match(lagos, /<main><header>/);
    assert.match(leste, /<body class="leste">/);
    assert.match(leste, /<main class="leste"><header class="region-leste">/);
    // Do </header> em diante, as duas regiões são iguais.
    const blocks = (html) => html.slice(html.indexOf("</header>"));
    assert.equal(blocks(leste), blocks(lagos));
    for (const html of [lagos, leste]) assert.doesNotMatch(html, /#4a1d6b|#f3ecf8|#17c7b5/i);
  }
  const both = buildSummaryReportSwitchHtml(reportData(), reportData({ region: "leste" }), "t");
  assert.match(both, /body:has\(#regiao-leste:target\) \.toolbar \{ background: #0e7482; \}/);
  assert.match(both, /<main id="regiao-leste" class="region-page leste">/);
});

test("the build went up and the docs record the company colors", () => {
  assert.match(page, /const APP_BUILD = "2026-12-07-[a-z0-9-]+";/);
  assert.match(claude, /Cores no padrão da empresa \(07\/12\/2026\)/);
  assert.match(claude, /Aprovado, pode publicar e aplicar nos PDFs também/);
});
