import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");

// "Copiar/Baixar Resumo": the WhatsApp-style text block the team shares every
// day alongside the exported PDF. Built from the exact same `model` fields
// already shown on screen, so it always matches whatever is on the panel
// (respecting the active month/city/front/day filters) instead of being a
// second, independently-computed source of truth.

test("builds the executive summary text with the exact requested template and field order", () => {
  const start = dashboard.indexOf("function buildExecutiveSummaryText(");
  assert.ok(start > 0, "buildExecutiveSummaryText() not found");
  const end = dashboard.indexOf("\n}\n", start) + 3;
  const source = dashboard.slice(start, end);

  const expectedLines = [
    '"*ACOMPANHAMENTO EXECUTIVO*"',
    "*Vendas Comercial:* ${brNumber(data.commercial)}",
    "*Vendas VCG:* ${brNumber(data.vcgSales)}",
    "*Total Vendas:* ${brNumber(data.salesTotal)}",
    "*Vendas Outros Canais:* ${brNumber(data.otherSales)}",
    "*Implantações Serviços:* ${brNumber(data.implServices)}",
    "*Implantações VCG:* ${brNumber(data.implVcg)}",
    "*Total Implantações:* ${brNumber(data.implantationTotal)}",
    "*Implantações Faturadas:* ${brNumber(data.realizedBilled)}",
    "*Valor Faturado Neste Mês:* ${brCurrency(data.realizedBilledValue)}",
    "*Valor Total Faturado:* ${brCurrency(data.billedValue)}",
    "*Social Serviços:* ${brNumber(data.socialServices)}",
    "*Social VCG:* ${brNumber(data.socialVcg)}",
    "*Total Social:* ${brNumber(data.realizedSocial)}",
    "*Termos Serviços:* ${brNumber(data.termServices)}",
    "*Termos VCG:* ${brNumber(data.termVcg)}",
    "*Total Termos:* ${brNumber(data.termsProduced)}",
    "*Termos Faturados Deste Mês:* ${brNumber(data.termDashboardNegotiated)}",
    "*Valor Faturado Deste Mês:* ${brCurrency(data.termDashboardAppliedBilledValue)}",
    "*Total Termos Faturados:* ${brNumber(data.termDashboardBilledInPeriod)}",
    "*Valor Total Faturado:* ${brCurrency(data.termDashboardNegotiatedValue)}",
  ];

  let cursor = -1;
  for (const line of expectedLines) {
    const index = source.indexOf(line);
    assert.ok(index > cursor, `expected "${line}" to appear, in order`);
    cursor = index;
  }
});

test("feeds the summary from the same model fields already shown on the dashboard cards", () => {
  const start = dashboard.indexOf("function executiveSummaryText() {");
  assert.ok(start > 0, "executiveSummaryText() not found");
  const end = dashboard.indexOf("\n  }\n", start) + 5;
  const body = dashboard.slice(start, end);

  const expectedFieldMappings = [
    ["commercial", "model.commercial"],
    ["vcgSales", "model.vcgSales"],
    ["salesTotal", "model.salesTotal"],
    ["otherSales", "model.otherSales"],
    ["implServices", "model.implServices"],
    ["implVcg", "model.implVcg"],
    ["implantationTotal", "model.implantationTotal"],
    ["realizedBilled", "model.realizedBilled"],
    ["realizedBilledValue", "model.realizedBilledValue"],
    ["billedValue", "model.billedValue"],
    ["socialServices", "model.realizedBillingServices.social"],
    ["socialVcg", "model.realizedBillingVcg.social"],
    ["realizedSocial", "model.realizedSocial"],
    ["termServices", "model.termServices"],
    ["termVcg", "model.termVcg"],
    ["termsProduced", "model.termsProduced"],
    ["termDashboardNegotiated", "model.termDashboardNegotiated"],
    ["termDashboardAppliedBilledValue", "model.termDashboardAppliedBilledValue"],
    ["termDashboardBilledInPeriod", "model.termDashboardBilledInPeriod"],
    ["termDashboardNegotiatedValue", "model.termDashboardNegotiatedValue"],
  ];

  for (const [field, value] of expectedFieldMappings) {
    assert.match(
      body,
      new RegExp(`${field}:\\s*${value.replace(/\./g, "\\.")},`),
      `expected ${field} to be sourced from ${value}`,
    );
  }
  assert.match(body, /periodLabel,/);
});

test("adds Copiar Resumo (clipboard) and Baixar Resumo (.txt) buttons next to Exportar Excel", () => {
  const headerStart = dashboard.indexOf('{exportingExcel ? "Gerando Excel..." : "Exportar Excel"}');
  const auditoriaStart = dashboard.indexOf("Auditoria", headerStart);
  const header = dashboard.slice(headerStart, auditoriaStart);

  assert.match(header, /onClick=\{\(\) => void copyExecutiveSummary\(\)\}/);
  assert.match(header, /<Copy \/>/);
  assert.match(header, /Copiar Resumo/);

  assert.match(header, /onClick=\{downloadExecutiveSummary\}/);
  assert.match(header, /Baixar Resumo/);
});

test("copies the summary to the clipboard and falls back to a message on failure", () => {
  const start = dashboard.indexOf("async function copyExecutiveSummary() {");
  assert.ok(start > 0, "copyExecutiveSummary() not found");
  const end = dashboard.indexOf("\n  }\n", start) + 5;
  const body = dashboard.slice(start, end);

  assert.match(body, /navigator\.clipboard\.writeText\(executiveSummaryText\(\)\)/);
  assert.match(body, /catch/);
});

test("downloads the summary as a .txt file named after the selected period", () => {
  const start = dashboard.indexOf("function downloadExecutiveSummary() {");
  assert.ok(start > 0, "downloadExecutiveSummary() not found");
  const end = dashboard.indexOf("\n  }\n", start) + 5;
  const body = dashboard.slice(start, end);

  assert.match(body, /new Blob\(\[executiveSummaryText\(\)\]/);
  assert.match(body, /Resumo_Executivo_\$\{period\}\.txt/);
});
