import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (07/12/2026), com os prints dos PDFs do Interior e da Leste e o do PDF de antes: "Volte as cores que
// eram antes nos quadros e deixe essa cor nova somente nos topos. E, Mude de Lagos para Interior. E, comercial não precisa
// aparecer pois não tem nenhum dado."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, regionsSource, layout, manifest, claude, page] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("lib/regions.ts"),
  read("app/layout.tsx"),
  read("public/manifest.webmanifest"),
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
const { buildSummaryReportHtml, buildSummaryReportTreesHtml, buildSummaryReportSwitchHtml } = loadSummaryReport();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// A Leste do print: Comercial 0 · meta 0, Faturável (VCG) 22, Outros canais 0 sem meta.
const lesteSemComercial = (extra = {}) => {
  const base = reportData({ region: "leste", regionLabel: "Interior Leste", ...extra });
  return {
    ...base,
    hideEmptySalesFronts: true,
    production: {
      ...base.production,
      sales: { services: 0, vcg: 22, total: 22 },
      otherChannelSales: 0,
      otherChannelGoal: null,
      goals: { ...base.production.goals, sales: null },
      frontGoals: { ...(base.production.frontGoals ?? {}), sales: { services: 0, vcg: 0 } },
    },
  };
};
const salesBlock = (html) => html.slice(html.indexOf('<section class="block s-sales">'), html.indexOf("</section>"));

test("Leste: the Comercial row and the Outros canais line without data are not in the Vendas box of the PDFs", () => {
  const data = lesteSemComercial();
  const vendas = textOf(salesBlock(buildSummaryReportHtml(data, "t")));
  assert.doesNotMatch(vendas, /Comercial/);
  assert.doesNotMatch(vendas, /Outros canais/);
  assert.match(vendas, /Faturável \(VCG\) 22 0/);
  assert.match(vendas, /Total 22 Sem meta/);
  // PDF 2: sem o nó Comercial na árvore e sem o cartão de Outros canais.
  const salesTree = {
      label: "TOTAL DE VENDAS",
      total: 22,
      branches: [
        { label: "Venda comercial", value: 0, front: "services", leaves: [] },
        { label: "Venda VCG", value: 22, front: "vcg", leaves: [] },
      ],
      apart: { label: "Venda Outros Canais", value: 0, note: "fora do total" },
  };
  const trees = { sales: salesTree, implantation: salesTree, terms: salesTree };
  const pdf2 = salesBlock(buildSummaryReportTreesHtml({ ...data, trees }, "t"));
  assert.doesNotMatch(pdf2, /Venda comercial|Comercial<|Venda Outros Canais/);
  assert.match(pdf2, /<div class="t-node vcg"><span>Venda VCG<\/span><b>22<\/b>/);
});

test("with data (or without the flag) the Comercial and Outros canais lines stay as before", () => {
  const data = lesteSemComercial();
  // Com venda comercial, a linha volta.
  const comVenda = {
    ...data,
    production: { ...data.production, sales: { services: 3, vcg: 22, total: 25 } },
  };
  assert.match(textOf(salesBlock(buildSummaryReportHtml(comVenda, "t"))), /Comercial 3/);
  // Com meta comercial, também.
  const comMeta = {
    ...data,
    production: { ...data.production, frontGoals: { ...data.production.frontGoals, sales: { services: 10, vcg: 0 } } },
  };
  assert.match(textOf(salesBlock(buildSummaryReportHtml(comMeta, "t"))), /Comercial 0 10/);
  // Sem a marca (o Interior), o quadro é o de sempre, mesmo com zero.
  const { hideEmptySalesFronts, ...semMarca } = data;
  assert.equal(hideEmptySalesFronts, true);
  const sempre = textOf(salesBlock(buildSummaryReportHtml(semMarca, "t")));
  assert.match(sempre, /Comercial 0 0/);
  assert.match(sempre, /Outros canais: 0 · fora do total/);
  // O painel só manda a marca na Leste, e a árvore do PDF 2 da Leste diz "Venda VCG", como a tela.
  assert.match(dashboard, /\.\.\.\(region === "leste" \? \{ hideEmptySalesFronts: true(, zeroMissingSalesGoals: true)? \} : \{\}\),/);
  assert.match(dashboard, /salesTreeForReport\(\{\s*\.\.\.\(region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\),/);
});

test("Lagos is now called Interior: buttons, PDFs, the two-region file, file names and the tab title", () => {
  assert.equal(regions.REGION_BUTTON_LABELS.lagos, "INTERIOR");
  assert.equal(regions.REGION_LABELS.lagos, "Interior");
  const interior = buildSummaryReportHtml(reportData(), "t");
  assert.match(interior, /<p class="region-tag" data-region-tag>INTERIOR<\/p>/);
  assert.doesNotMatch(interior, />LAGOS</);
  const both = buildSummaryReportSwitchHtml(reportData(), reportData({ region: "leste" }), "t");
  assert.match(both, /data-region-tag>INTERIOR<\/a>/);
  assert.match(both, /<span class="tb-lagos">RESUMO INTERIOR<\/span>/);
  assert.doesNotMatch(both.slice(both.indexOf("<body")), /LAGOS/);
  assert.match(dashboard, /"Baixar Interior \+ Leste"/);
  assert.match(dashboard, /`Resumo_Executivo_Interior_e_Leste_\$\{todayFileStamp\(\)\}`/);
  assert.match(dashboard, /`Resumo_Executivo_Paisagem_Interior_e_Leste_\$\{todayFileStamp\(\)\}`/);
  assert.doesNotMatch(dashboard, /"Baixar Lagos \+ Leste"|Resumo_Executivo_Lagos/);
  assert.match(layout, /title: "Painel Executivo Interior",/);
  assert.match(manifest, /"name": "Painel Executivo Interior",/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Volte\s+as\s+cores\s+que\s+eram\s+antes\s+nos\s+quadros\s+e\s+deixe\s+essa\s+cor\s+nova\s+somente\s+nos\s+topos/);
  assert.match(claude, /Mude\s+de\s+Lagos\s+para\s+Interior/);
});
