import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const printing = await readFile(new URL("../lib/print-dashboard.ts", import.meta.url), "utf8");
const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

const summaryModule = await readFile(new URL("../lib/summary-report.ts", import.meta.url), "utf8");

function loadSummaryReport() {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(summaryModule, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
}

function reportData(overrides = {}) {
  return {
    generatedAt: new Date(2026, 8, 9, 17, 46),
    periodNoun: "mês",
    filters: ["Período: set/26", "Cidade: Todas as 12 cidades", "Frente: Todas as frentes"],
    businessDaysRemaining: 15,
    goals: [
      { label: "Vendas · Comercial", goal: 253, actual: 61 },
      { label: "Vendas · VCG", goal: 0, actual: 12 },
      { label: "Termos · VCG", goal: null, actual: 7 },
    ],
    otherChannelSales: 3,
    implantation: {
      fronts: [
        { name: "Serviços", billed: 15, social: 15, backlog: 3, withoutRegistration: 0, value: 21876.48 },
        { name: "VCG", billed: 2, social: 1, backlog: 1, withoutRegistration: 33, value: 2545.92 },
      ],
      billedLaunches: 147,
      billedValue: 204061.9,
      otherMonths: [
        { name: "Serviços", connections: 4, installments: 0, value: 6400.5 },
        { name: "VCG", connections: 6, installments: 3, value: 4238.74 },
      ],
    },
    terms: {
      appliedBilled: 0, appliedBilledValue: 0, billedInPeriod: 4, billedInPeriodValue: 18494.34,
      waitingOnTime: 1, waitingExpired: 0, noStatus: 48, cancelled: 0, exempt: 25, billable: 48,
    },
    vcg: {
      visited: 319, results: 36, effectiveness: 0.113, faturable: 51,
      billed: 8, confirmed: 10, social: 12, provisional: 21, noLookup: 0,
      teams: [{ name: "RIOVCGVENIN 001", visited: 65, results: 12, effectiveness: 0.185 }],
    },
    insights: {
      recoverableCases: 37,
      recoverableRevenue: 53961.98,
      conversionOpportunity: 22,
      actions: [{ priority: "Alta", title: "Converter backlog em faturamento", impact: "R$ 5.833,73 estimados." }],
      citiesBelowAverage: [{ name: "Aperibé", value: 5 }],
    },
    ...overrides,
  };
}

const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("builds the PDF as a numbers-only summary, one section per tab", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // Sem gráficos: nada de imagem, SVG ou canvas no relatório.
  assert.doesNotMatch(html, /<(svg|img|canvas)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings, [
    "Metas e realizado",
    "Implantação e faturamento",
    "Termos",
    "Cadastro e Venda VCG",
    "Oportunidades e plano de ação",
  ]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("says how far each front is from its goal", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Vendas · Comercial 253 61 24,11% Faltam 192/);
  // Meta zero não vira divisão por zero; meta ausente é dita como ausente.
  assert.match(text, /Vendas · VCG 0 12 — Superou em 12/);
  assert.match(text, /Termos · VCG — 7 — Sem meta no Metas\.xlsx/);
  assert.match(text, /Vendas de outros canais: 3/);
});

test("does not repeat what the goals table already shows", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // O realizado de vendas, implantações e termos já está na tabela de metas:
  // nenhum card repete esses totais.
  const cards = [...html.matchAll(/<div class="kpi"><span>([^<]+)<\/span>/g)].map((match) => match[1]);
  assert.ok(cards.length > 0);
  assert.ok(!cards.some((card) => /Total de vendas|Implantações|Termos aplicados/.test(card)), cards.join(" | "));
  // E o número de casos destraváveis aparece uma vez, junto do potencial.
  assert.equal(text.match(/37 casos/g)?.length, 1);
});

test("adds the implantation fronts up and keeps the VCG faturável split", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Total R\$\s24\.422,40 17 16 4 33/);
  assert.match(text, /51 matrículas únicas/);
  assert.match(text, /8 10 12 21 0/);
  assert.match(text, /RIOVCGVENIN 001 65 12 18,5%/);
});

test("puts the money first: values highlighted, counts underneath", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // O total faturado no mês aparece nas duas seções que faturam.
  assert.match(text, /Implantação e faturamento Total faturado no mês R\$\s204\.061,90 147 lançamentos/);
  assert.match(text, /Termos Total faturado no mês R\$\s18\.494,34 4 termos faturados/);
  assert.match(text, /Aplicados no mês e já faturados R\$\s0,00 0 termos/);
  // O faturado de outros meses vem separado por frente, com o valor no topo.
  assert.match(text, /Faturado de outros meses · Serviços R\$\s6\.400,50 4 matrículas/);
  assert.match(text, /Faturado de outros meses · VCG R\$\s4\.238,74 6 matrículas · 3 parcelas/);
  // Na tabela de implantações, o valor é a primeira coluna depois da frente.
  assert.match(html, /<td class="n v">R\$\s21\.876,48<\/td>/);
  // A previsão de faturamento saiu.
  assert.doesNotMatch(text, /Previsão/);
});

test("says período instead of mês when all months are selected", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData({ periodNoun: "período" }), "t"));
  assert.match(text, /Total faturado no período/);
  assert.doesNotMatch(text, /faturado no mês|finalizadas no mês|Aplicados no mês/);
});

test("escapes everything that comes from the spreadsheets", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(
    reportData({
      insights: {
        ...reportData().insights,
        citiesBelowAverage: [{ name: '<img src=x onerror="alert(1)">', value: 1 }],
      },
    }),
    "t",
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
});

test("opens the summary from the dashboard numbers, without mounting the tabs", () => {
  assert.doesNotMatch(dashboard, /forceMount=\{exportingPdf/);
  assert.doesNotMatch(dashboard, /pdf-export-preparing|print-report-heading|createPrintReport/);
  assert.match(dashboard, /openPrintPreview\(\s*buildSummaryReportHtml\(summaryReportData\(\), title\)/);
  // O faturado de outros meses vem dos mesmos campos que a aba de Implantação mostra.
  assert.match(dashboard, /\.\.\.model\.billingFromOtherMonthsServices \}/);
  assert.match(dashboard, /\.\.\.model\.billingFromOtherMonthsVcg \}/);
  assert.match(printing, /frame\.srcdoc = html/);
  assert.match(printing, /\[data-action="print"\]/);
  assert.match(printing, /\[data-action="close"\]/);
  assert.doesNotMatch(css, /dashboard-print-report|pdf-export-preparing/);
});

test("keeps audit outside the main navigation", () => {
  const start = dashboard.indexOf('aria-label="Seções do dashboard"');
  const navigation = dashboard.slice(start, dashboard.indexOf("</TabsList>", start));
  assert.match(navigation, /value="insights"/);
  assert.doesNotMatch(navigation, /value="auditoria"/);
});

test("round-trips the Excel export with every tab and numeric matrix totals", async () => {
  const source = dashboard.slice(dashboard.indexOf("  async function exportExcel() {"), dashboard.indexOf("  function exportAudit() {"));
  const arrays = Object.fromEntries([...source.matchAll(/model\.(\w+)\.(?:map|join)\(/g)].map((match) => [match[1], []]));
  const dataArrays = Object.fromEntries([...source.matchAll(/model\.exportData\.(\w+)\.map\(/g)].map((match) => [match[1], []]));
  const model = new Proxy({ ...arrays, exportData: dataArrays, salesTotal: 37, termsProduced: 8,
    termMatrixRows: [{ applicationMonth: "2026-01", values: { "2026-01": 3, "Sem faturamento": 5 }, total: 8 }],
    termMatrixColumns: ["2026-01", "Sem faturamento"], termMatrixColumnTotals: { "2026-01": 3, "Sem faturamento": 5 }, termMatrixTotal: 8,
    termCycleColumns: ["2026-01"], termCycleRows: [{ applicationMonth: "2026-01", values: { "2026-01": 3 }, billed: 3, cancelled: 1, exempt: 0, noStatus: 2, waiting: 2, total: 8 }],
    termCycleColumnTotals: { "2026-01": 3 }, termCycleTotals: { billed: 3, cancelled: 1, exempt: 0, noStatus: 2, waiting: 2, total: 8 },
  }, { get: (target, key) => target[key] ?? 0 });
  const messages = [];
  const context = vm.createContext({ console, setTimeout, Uint8Array, ArrayBuffer, Date,
    model, month: "all", city: "all", front: "all", day: "all", vcgDay: "all", activeTabLabel: "Resumo executivo",
    revenueInsights: { recoverableCases: 2, recoverableRevenue: 250, conversionOpportunity: 1, actions: [], citiesBelowAverage: [] },
    store: { files: [{ name: "Teste.csv", kind: "Atividades", rows: 8, status: "ok", note: "Teste" }] },
    exportableRow: (row) => row,
    // exportExcel() também mapeia model.exportData.termCases com esta
    // função, definida fora do trecho extraído — como exportableRow acima,
    // o vm sandbox precisa do stub porque não inclui o resto do módulo.
    exportableTermCase: (record) => record,
    setExportingExcel: () => {}, setMessage: (message) => { if (message) messages.push(message); },
  });
  vm.runInContext(await readFile(new URL("../public/vendor/xlsx.full.min.js", import.meta.url), "utf8"), context);
  let bytes;
  context.XLSX.writeFile = (book) => { bytes = context.XLSX.write(book, { type: "array", bookType: "xlsx" }); };
  context.window = { XLSX: context.XLSX, setTimeout };
  vm.runInContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  await context.exportExcel();
  assert.deepEqual(messages, []);
  assert.ok(bytes, "export did not write an Excel workbook");
  const book = context.XLSX.read(bytes, { type: "array" });
  const expected = ["Resumo", "Insights", "Vendas_Implantacao", "Termos_Resumo", "Cadastro_VCG", "Atividades", "Forms_VCG", "Faturamento_Mes", "Faturamento_Por_Mes_Implantacao", "Faturamento_Consolidado", "Situacao_Implantacoes", "Termos", "Matriz_Termos", "Matriz_Termos_21a20", "Faturamento_Termos", "Outros_Canais", "VCG_Atividades", "VCG_Equipes", "Conciliacao_Faturamento", "Conferencias", "Auditoria"];
  assert.deepEqual(Array.from(book.SheetNames), expected);
  const rows = (sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]);
  assert.equal(rows("Resumo").find((row) => row.Indicador === "Total de vendas").Valor, 37);
  assert.equal(rows("Matriz_Termos").at(-1).Total, 8);
  assert.equal(rows("Matriz_Termos_21a20").at(-1)["Total faturado"], 3);
  assert.equal(rows("Matriz_Termos_21a20").at(-1).Total, 8);
  assert.equal(book.Sheets.Matriz_Termos_21a20.C2.t, "n");
});
