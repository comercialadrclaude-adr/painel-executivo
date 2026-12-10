import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (10/12/2026), com os prints do quadro de Vendas do PDF da Leste (Faturável (VCG) 42 · 0 · — · —,
// Total 42 · Sem meta e "Outros canais: 29 · fora do total" embaixo do quadro) e da tabela de metas da página inicial
// (VCG 42 · 0 · Meta atingida, Outros canais 29 · Sem meta, Total 71 · 0): "Coloque outros canais em baixo de Faturável e
// traga as metas todas zeradas no pdf e na página inicial também." Na Leste, no quadro de Vendas dos PDFs, a meta que falta
// vale 0 e Outros canais é uma linha comum logo abaixo do Faturável (VCG), somando no Total (71, o Total da página inicial);
// na tabela de metas da página inicial, a meta de Vendas que falta aparece como 0. A Lagos e o texto do WhatsApp não mudam.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, claude] = await Promise.all([read("app/dashboard-client.tsx"), read("CLAUDE.md")]);
const report = loadSummaryReport();
const text = loadSummaryText();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const salesBlock = (html) => {
  const start = html.indexOf('class="block s-sales"');
  return html.slice(start, html.indexOf("</section>", start));
};

// A Leste do print: 42 vendas VCG (meta 0 no Metas_Leste.xlsx), 29 de Outros canais (sem linha de meta) e nada de Comercial.
const leste = ({ zero = true, vcgGoal = 0, otherGoal = null, otherSales = 29, fieldGoal = 0 } = {}) => {
  const base = reportData();
  return {
    ...base,
    region: "leste",
    hideEmptySalesFronts: true,
    ...(zero ? { zeroMissingSalesGoals: true } : {}),
    production: {
      ...base.production,
      sales: { services: 0, vcg: 42, total: 42 },
      otherChannelSales: otherSales,
      otherChannelGoal: otherGoal,
      goals: { ...base.production.goals, sales: fieldGoal },
      frontGoals: {
        sales: { services: null, vcg: vcgGoal },
        implantation: { services: 300, vcg: 243 },
        terms: { services: 354, vcg: null },
      },
    },
  };
};

test("Leste PDF: Outros canais is a row right below Faturável (VCG), sums in the Total, and every missing goal is 0", () => {
  const vendas = textOf(salesBlock(report.buildSummaryReportHtml(leste(), "t")));
  assert.match(
    vendas,
    /Frente Realizado Meta A Realizar A Realizar \(%\) Faturável \(VCG\) 42 0 — — Outros canais 29 0 — — Total 71 0 — —/,
  );
  assert.doesNotMatch(vendas, /fora do total|Sem meta|Comercial/);
  // Sem nenhuma linha de Vendas no Metas_Leste.xlsx (VCG e Total também sem meta), o quadro é o mesmo.
  assert.equal(
    salesBlock(report.buildSummaryReportHtml(leste({ vcgGoal: null, fieldGoal: null }), "t")),
    salesBlock(report.buildSummaryReportHtml(leste(), "t")),
  );
});

test("Leste PDF: a real goal still counts; Outros canais with no sale and no goal stays out", () => {
  // Com a meta de Outros canais na planilha, ela entra na linha e no Total, como sempre.
  assert.match(
    textOf(salesBlock(report.buildSummaryReportHtml(leste({ otherGoal: 10 }), "t"))),
    /Faturável \(VCG\) 42 0 — — Outros canais 29 10 0 Meta atingida Total 71 10 0 Meta atingida/,
  );
  // Sem venda e sem meta de Outros canais, a linha não aparece (a regra de 07/12/2026) e o Total é só o VCG.
  const vendas = textOf(salesBlock(report.buildSummaryReportHtml(leste({ otherSales: 0 }), "t")));
  assert.match(vendas, /Faturável \(VCG\) 42 0 — — Total 42 0 — —/);
  assert.doesNotMatch(vendas, /Outros canais|fora do total/);
});

test("PDF without the flag: the quadro is the one before (Outros canais out of it, a Total goal of zero says Sem meta)", () => {
  const before = textOf(salesBlock(report.buildSummaryReportHtml(leste({ zero: false }), "t")));
  assert.match(before, /Faturável \(VCG\) 42 0 — — Total 42 Sem meta — — Outros canais: 29 · fora do total/);
  // A meta total que não existe continua "Sem meta".
  assert.match(
    textOf(salesBlock(report.buildSummaryReportHtml(leste({ zero: false, vcgGoal: null, fieldGoal: null }), "t"))),
    /Faturável \(VCG\) 42 Sem meta — — Total 42 Sem meta — — Outros canais: 29 · fora do total/,
  );
  // Fora de Vendas, nada muda com a regra da Leste.
  const withFlag = report.buildSummaryReportHtml(leste(), "t");
  const withoutFlag = report.buildSummaryReportHtml(leste({ zero: false }), "t");
  assert.equal(withFlag.slice(withFlag.indexOf('class="block s-impl"')), withoutFlag.slice(withoutFlag.indexOf('class="block s-impl"')));
});

test("Leste PDF: the same quadro in the two-regions PDF, the landscape one and the switch file; the WhatsApp text does not change", () => {
  const interior = reportData();
  for (const html of [
    report.buildSummaryReportBothHtml(interior, leste(), "t"),
    report.buildSummaryReportLandscapeHtml(interior, leste(), "t"),
    report.buildSummaryReportSwitchHtml(interior, leste(), "t"),
  ])
    assert.match(textOf(html), /Faturável \(VCG\) 42 0 — — Outros canais 29 0 — — Total 71 0 — —/);
  // O Interior (sem a marca) segue como antes nas mesmas folhas.
  assert.equal(
    salesBlock(report.buildSummaryReportBothHtml(interior, leste(), "t")),
    salesBlock(report.buildSummaryReportHtml(interior, "t")),
  );
  assert.equal(text.buildSummaryText(leste()), text.buildSummaryText(leste({ zero: false })));
});

test("Leste home page: the missing Vendas goal shows as 0 in the goal table; the Lagos keeps 'Sem meta'", () => {
  const source = dashboard.match(/function zeroMissingLesteSalesGoal<[\s\S]*?\n\}\n/)?.[0];
  assert.ok(source, "zeroMissingLesteSalesGoal tem de existir");
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    `${ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\nexports.zero = zeroMissingLesteSalesGoal;`,
    context,
  );
  const zero = context.exports.zero;
  assert.equal(zero({ indicator: "venda", front: "Outros canais", goal: null }).goal, 0);
  assert.equal(zero({ indicator: "venda", front: "VCG", goal: 80 }).goal, 80);
  assert.equal(zero({ indicator: "implantacao", front: "VCG", goal: null }).goal, null, "só Vendas");
  // Só na Leste: os cards da tabela e a meta total de Vendas.
  assert.match(dashboard, /\.map\(\(card\) => \(region === "leste" \? zeroMissingLesteSalesGoal\(card\) : card\)\)/);
  assert.match(
    dashboard,
    /region === "leste"\s*\? \{ \.\.\.model\.goalReferenceTotals, venda: model\.goalReferenceTotals\.venda \?\? 0 \}\s*: model\.goalReferenceTotals/,
  );
  assert.match(dashboard, /goalTableRows\(\s*shownGoalCards,\s*shownGoalTotals,/);
  // Os PDFs da Leste recebem a marca; a Lagos não.
  assert.match(dashboard, /\.\.\.\(region === "leste" \? \{ hideEmptySalesFronts: true, zeroMissingSalesGoals: true \} : \{\}\)/);
});

test("the docs record the request and the visible change raised the APP_BUILD", async () => {
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "2026-12-10-leste-metas-zeradas";/);
  assert.match(claude, /Metas de Vendas zeradas e Outros canais abaixo do Faturável na Leste \(10\/12\/2026\)/);
  assert.match(claude, /Coloque outros canais em baixo de Faturável e traga as metas todas zeradas no pdf e na página inicial também/);
});
