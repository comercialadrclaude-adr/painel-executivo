import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (10/12/2026), com o print do quadro Resultado de Vendas do PDF (Comercial 77 · Faturável (VCG) 20 ·
// Outros canais 0 · Total 97): "Coloque os pendentes no pdf de uma forma limpa" e "Eles não entram na conta". Os pendentes
// da Venda Outros Canais (não programadas e programadas, a mesma conta do cartão do painel) aparecem numa linha
// discreta na altura do título "Resultado" do quadro de Vendas, à direita, com o aviso "não entram na conta". O quadro, o
// Total e o A Realizar não mudam; sem pendente, o PDF é o de antes, byte a byte. A linha fica no título para não aumentar
// a altura do bloco: embaixo do quadro ela passava a folha do PDF 1 no caso mais pesado (13 frentes de termos).
// No mesmo dia o usuário tirou os pendentes do Interior ("Retire essa atualização de vendas de outros canais da árvore e do
// pdf") e os deixou só na Leste, sem as Exoc ("não precisa trazer as exoc´s"): o painel manda zero na Lagos.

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
// Dez/26 da Leste (o arquivo do Atendimento de 01 a 10/12/2026): 26 vendas de Outros canais e 83 pendentes (78 não
// programadas e 5 programadas; as 5 Exoc não entram).
const leste = (pending) => ({
  ...december(pending),
  region: "leste",
  hideEmptySalesFronts: true,
  production: {
    ...december(pending).production,
    sales: { services: 0, vcg: 22, total: 22 },
    otherChannelSales: 26,
    otherChannelGoal: null,
    goals: { ...december().production.goals, sales: null },
    frontGoals: { ...december().production.frontGoals, sales: { services: null, vcg: null } },
  },
});
const lestePending = { total: 83, notScheduled: 78, scheduled: 5 };

test("PDF: the Outros canais pending line (Leste, no Exoc) sits beside the Resultado title, and the Vendas table is the same", () => {
  const without = report.buildSummaryReportHtml(leste(), "t");
  const withPending = report.buildSummaryReportHtml(leste(lestePending), "t");
  const vendas = textOf(salesBlock(withPending));
  assert.match(vendas, /Resultado Pendentes de Outros canais 83 · 78 não programadas · 5 programadas não entram na conta Frente/);
  assert.doesNotMatch(vendas, /Exoc/);
  assert.equal(
    salesBlock(withPending).replace(/<div class="part-head"><h3>Resultado<\/h3><p class="pendentes"[\s\S]*?<\/p><\/div>/, "<h3>Resultado</h3>"),
    salesBlock(without),
  );
  // Fora do bloco de Vendas, nada muda.
  assert.equal(withPending.slice(withPending.indexOf('class="block s-impl"')), without.slice(without.indexOf('class="block s-impl"')));
  // A linha só leva as contagens: nada de matrícula, pedido ou motivo.
  assert.doesNotMatch(salesBlock(withPending), /Matrícula|motivo|pedido/i);
});

test("PDF: without pending (missing field or zero, as in the Interior) the PDF is byte for byte the one before", () => {
  const before = report.buildSummaryReportHtml(december(), "t");
  assert.equal(report.buildSummaryReportHtml(december({ total: 0, notScheduled: 0, scheduled: 0 }), "t"), before);
  assert.doesNotMatch(before, /data-other-pending-pdf|<div class="part-head">/);
  // O quadro de Vendas do Interior é o do print do usuário, sem a linha.
  assert.match(textOf(salesBlock(before)), /Resultado Frente[\s\S]*Outros canais 0 8 8 100,0% Total 97 274 177 64,6%/);
});

test("PDF: only the kinds that exist are shown, in singular or plural", () => {
  const one = textOf(salesBlock(report.buildSummaryReportHtml(leste({ total: 1, notScheduled: 0, scheduled: 1 }), "t")));
  assert.match(one, /Pendentes de Outros canais 1 · 1 programada não entram na conta/);
  assert.doesNotMatch(one, /não programada/);
  const notScheduled = textOf(salesBlock(report.buildSummaryReportHtml(leste({ total: 1, notScheduled: 1, scheduled: 0 }), "t")));
  assert.match(notScheduled, /Pendentes de Outros canais 1 · 1 não programada não entram na conta/);
});

test("PDF: both-regions portrait, landscape and the switch page carry the pending only in the Leste sheet", () => {
  const interior = december({ total: 0, notScheduled: 0, scheduled: 0 });
  for (const html of [
    report.buildSummaryReportBothHtml(interior, leste(lestePending), "t"),
    report.buildSummaryReportLandscapeHtml(interior, leste(lestePending), "t"),
    report.buildSummaryReportSwitchHtml(interior, leste(lestePending), "t"),
  ]) {
    assert.equal(html.match(/data-other-pending-pdf/g)?.length, 1, "uma linha só, a da Leste");
    assert.match(textOf(html), /Pendentes de Outros canais 83 · 78 não programadas · 5 programadas/);
  }
  const withoutSales = report.buildSummaryReportHtml({ ...leste(lestePending), hideSales: true }, "t");
  assert.doesNotMatch(withoutSales, /data-other-pending-pdf/);
  // Cada parte fica inteira numa linha: a quebra, na coluna estreita do PDF em paisagem, é entre as partes.
  assert.match(report.buildSummaryReportHtml(leste(lestePending), "t"), /\.pendentes span, \.pendentes i \{ white-space: nowrap; \}/);
});

test("PDF: the WhatsApp text does not change with the pending", () => {
  assert.equal(text.buildSummaryText(leste(lestePending)), text.buildSummaryText(leste()));
});

test("dashboard: the PDF data carries only the three pending counts of the Outros canais card", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  const start = dashboard.indexOf("function summaryReportData(): SummaryReportData {");
  const body = dashboard.slice(start, dashboard.indexOf("\n  }\n", start));
  assert.match(
    body,
    /otherChannelPending: \{\s*total: model\.otherChannelPending\.total,\s*notScheduled: model\.otherChannelPending\.notScheduled,\s*scheduled: model\.otherChannelPending\.scheduled,\s*\}/,
  );
  assert.doesNotMatch(body, /exoc:|exocItems|exocStatuses|otherChannelPending\.exoc/);
  const summary = await read("lib/summary-report.ts");
  assert.doesNotMatch(summary, /pending\.exoc/);
});

test("pending in the PDF: CLAUDE.md records it and APP_BUILD was bumped", async () => {
  const claude = await read("CLAUDE.md");
  assert.match(claude, /Pendentes da Venda Outros Canais no PDF \(10\/12\/2026\)/);
  assert.match(claude, /Coloque os pendentes no pdf de uma forma limpa/);
  assert.match(claude, /Eles não entram na conta/);
  const page = await read("app/page.tsx");
  const build = page.match(/const APP_BUILD = "(\d{4}-\d{2}-\d{2})-[a-z0-9-]+";/);
  assert.ok(build && build[1] >= "2026-12-10", "APP_BUILD tem de ser de 10/12/2026 ou depois");
});
