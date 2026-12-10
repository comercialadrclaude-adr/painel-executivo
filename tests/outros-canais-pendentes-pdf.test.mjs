import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (10/12/2026), com o print do quadro Resultado de Vendas do PDF (Comercial 77 · Faturável (VCG) 20 ·
// Outros canais 0 · Total 97): "Coloque os pendentes no pdf de uma forma limpa" e "Eles não entram na conta". Os pendentes
// da Venda Outros Canais (não programadas, programadas e Exoc, a mesma conta do cartão do painel) aparecem numa linha
// discreta na altura do título "Resultado" do quadro de Vendas, à direita, com o aviso "não entram na conta". O quadro, o
// Total e o A Realizar não mudam; sem pendente, o PDF é o de antes, byte a byte. A linha fica no título para não aumentar
// a altura do bloco: embaixo do quadro ela passava a folha do PDF 1 no caso mais pesado (13 frentes de termos).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const report = loadSummaryReport();
const text = loadSummaryText();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const salesBlock = (html) => {
  const start = html.indexOf('class="block s-sales"');
  return html.slice(start, html.indexOf("</section>", start));
};

// Dez/26 do Interior, como no print do usuário: 77 + 20 + 0 contra 196 + 70 + 8 = 274.
const december = (pending) => {
  const base = reportData();
  return {
    ...base,
    production: {
      ...base.production,
      sales: { services: 77, vcg: 20, total: 97 },
      otherChannelSales: 0,
      otherChannelGoal: 8,
      goals: { ...base.production.goals, sales: 266 },
      frontGoals: {
        sales: { services: 196, vcg: 70 },
        implantation: { services: 300, vcg: 243 },
        terms: { services: 354, vcg: null },
      },
      ...(pending === undefined ? {} : { otherChannelPending: pending }),
    },
  };
};
const interiorPending = { total: 3, notScheduled: 2, scheduled: 0, exoc: 1 };
const lestePending = { total: 87, notScheduled: 77, scheduled: 5, exoc: 5 };

test("PDF: the Outros canais pending line sits beside the Resultado title, and the Vendas table is the same", () => {
  const without = report.buildSummaryReportHtml(december(), "t");
  const withPending = report.buildSummaryReportHtml(december(interiorPending), "t");
  const vendas = textOf(salesBlock(withPending));
  assert.match(vendas, /Resultado Pendentes de Outros canais 3 · 2 não programadas · 1 Exoc não entram na conta Frente/);
  // O quadro e o Total são os mesmos: os pendentes não entram na conta.
  assert.match(vendas, /Outros canais 0 8 8 100,0% Total 97 274 177 64,6%/);
  assert.equal(
    salesBlock(withPending).replace(/<div class="part-head"><h3>Resultado<\/h3><p class="pendentes"[\s\S]*?<\/p><\/div>/, "<h3>Resultado</h3>"),
    salesBlock(without),
  );
  // Fora do bloco de Vendas, nada muda.
  assert.equal(withPending.slice(withPending.indexOf('class="block s-impl"')), without.slice(without.indexOf('class="block s-impl"')));
  // A linha só leva as contagens: nada de matrícula, pedido ou motivo da Exoc (que trazem dados pessoais).
  assert.doesNotMatch(salesBlock(withPending), /Matrícula|motivo|pedido/i);
});

test("PDF: without pending (missing field or zero) the PDF is byte for byte the one before", () => {
  const before = report.buildSummaryReportHtml(december(), "t");
  assert.equal(report.buildSummaryReportHtml(december({ total: 0, notScheduled: 0, scheduled: 0, exoc: 0 }), "t"), before);
  assert.doesNotMatch(before, /data-other-pending-pdf|<div class="part-head">/);
});

test("PDF: only the kinds that exist are shown, in singular or plural", () => {
  const one = textOf(salesBlock(report.buildSummaryReportHtml(december({ total: 1, notScheduled: 0, scheduled: 1, exoc: 0 }), "t")));
  assert.match(one, /Pendentes de Outros canais 1 · 1 programada não entram na conta/);
  assert.doesNotMatch(one, /não programada|Exoc/);
  const many = textOf(salesBlock(report.buildSummaryReportHtml(december(lestePending), "t")));
  assert.match(many, /Pendentes de Outros canais 87 · 77 não programadas · 5 programadas · 5 Exoc não entram na conta/);
});

test("PDF: both-regions portrait, landscape and the switch page carry each region's pending; without Vendas there is no line", () => {
  const interior = december(interiorPending);
  const leste = { ...december(lestePending), hideEmptySalesFronts: true };
  for (const html of [
    report.buildSummaryReportBothHtml(interior, leste, "t"),
    report.buildSummaryReportLandscapeHtml(interior, leste, "t"),
    report.buildSummaryReportSwitchHtml(interior, leste, "t"),
  ]) {
    const all = textOf(html);
    assert.match(all, /Pendentes de Outros canais 3 · 2 não programadas · 1 Exoc/);
    assert.match(all, /Pendentes de Outros canais 87 · 77 não programadas · 5 programadas · 5 Exoc/);
  }
  const withoutSales = report.buildSummaryReportHtml({ ...december(lestePending), hideSales: true }, "t");
  assert.doesNotMatch(withoutSales, /data-other-pending-pdf/);
  // Cada parte fica inteira numa linha: a quebra, na coluna estreita do PDF em paisagem, é entre as partes.
  assert.match(report.buildSummaryReportHtml(december(interiorPending), "t"), /\.pendentes span, \.pendentes i \{ white-space: nowrap; \}/);
});

test("PDF: the WhatsApp text does not change with the pending", () => {
  assert.equal(text.buildSummaryText(december(lestePending)), text.buildSummaryText(december()));
});

test("dashboard: the PDF data carries only the four pending counts of the Outros canais card", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  const start = dashboard.indexOf("function summaryReportData(): SummaryReportData {");
  const body = dashboard.slice(start, dashboard.indexOf("\n  }\n", start));
  assert.match(
    body,
    /otherChannelPending: \{\s*total: model\.otherChannelPending\.total,\s*notScheduled: model\.otherChannelPending\.notScheduled,\s*scheduled: model\.otherChannelPending\.scheduled,\s*exoc: model\.otherChannelPending\.exoc,\s*\}/,
  );
  assert.doesNotMatch(body, /exocItems|exocStatuses/);
});

test("pending in the PDF: CLAUDE.md records it and APP_BUILD was bumped", async () => {
  const claude = await read("CLAUDE.md");
  assert.match(claude, /Pendentes da Venda Outros Canais no PDF \(10\/12\/2026\)/);
  assert.match(claude, /Coloque os pendentes no pdf de uma forma limpa/);
  assert.match(claude, /Eles não entram na conta/);
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "2026-12-10-outros-canais-pendentes-pdf";/);
});
