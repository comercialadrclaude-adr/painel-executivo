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
    generatedAt: new Date(2026, 9, 1, 9, 38),
    periodNoun: "mês",
    filters: ["Período: set/26", "Cidade: Todas as 12 cidades", "Frente: Todas as frentes"],
    businessDaysRemaining: 22,
    production: {
      sales: { services: 215, vcg: 62, total: 277 },
      implantation: { services: 214, vcg: 141, total: 355 },
      terms: { services: 334, vcg: 50, total: 384 },
      otherChannelSales: 17,
    },
    billing: {
      implantationValue: 204061.9,
      implantationLaunches: 147,
      termsValue: 533997.84,
      termsCount: 180,
      otherMonths: [
        { name: "Serviços", connections: 2, installments: 0, value: 2943.36 },
        { name: "VCG", connections: 9, installments: 1, value: 7726.54 },
      ],
    },
    implantationFronts: [
      { name: "Serviços", billed: 115, social: 78, backlog: 11, withoutRegistration: 0 },
      { name: "VCG", billed: 20, social: 15, backlog: 6, withoutRegistration: 82 },
    ],
    vcg: {
      visited: 1069, results: 171, effectiveness: 0.16, faturable: 62,
      billed: 14, confirmed: 11, social: 32, provisional: 5, noLookup: 0,
      teams: [{ name: "RIOVCGVENIN 001", visited: 226, results: 44, effectiveness: 0.195 }],
    },
    insights: {
      recoverableCases: 99,
      recoverableRevenue: 141033.02,
      conversionOpportunity: 85,
      actions: [{ priority: "Alta", title: "Converter backlog em faturamento", impact: "R$ 24.217,79 estimados." }],
      citiesBelowAverage: [{ name: "Cordeiro", value: 24 }],
    },
    ...overrides,
  };
}

const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("builds the PDF as a numbers-only summary, one section per subject", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // Sem gráficos: nada de imagem, SVG ou canvas no relatório.
  assert.doesNotMatch(html, /<(svg|img|canvas)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings, [
    "Produção do mês",
    "Faturamento",
    "Cadastro e Venda VCG",
    "Oportunidades e plano de ação",
  ]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("shows only what was done, without goals, attainment or status", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Vendas 215 62 277/);
  assert.match(text, /Implantações 214 141 355/);
  assert.match(text, /Termos aplicados 334 50 384/);
  assert.match(text, /Vendas de outros canais: 17/);
  assert.doesNotMatch(text, /Meta|Atingimento|Faltam|Superou/);
});

test("brings the total billed value, never the this-month slice", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Implantações · valor total faturado R\$\s204\.061,90 147 lançamentos/);
  assert.match(text, /Termos · valor total faturado R\$\s533\.997,84 180 termos faturados/);
  // Os termos trazem só o total: nada de "aplicados e já faturados", nem a
  // situação dos termos, nem previsão.
  assert.doesNotMatch(text, /já faturados|Situação dos termos|Aguardando|Previsão/);
  // O faturado de outros meses continua aberto por frente, dentro do total.
  assert.match(text, /Já incluído no total de implantações/);
  assert.match(text, /Implantações de outros meses · Serviços R\$\s2\.943,36 2 matrículas/);
  assert.match(text, /Implantações de outros meses · VCG R\$\s7\.726,54 9 matrículas · 1 parcela/);
});

test("keeps the implantation situation per front, adding up", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Serviços 115 78 11 0 VCG 20 15 6 82 Total 135 93 17 82/);
  assert.match(text, /62 matrículas únicas/);
  assert.match(text, /14 11 32 5 0/);
  assert.match(text, /RIOVCGVENIN 001 226 44 19,5%/);
});

test("says período instead of mês when all months are selected", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData({ periodNoun: "período" }), "t"));
  assert.match(text, /Produção do período/);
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

test("feeds the PDF from the same fields as the dashboard cards", () => {
  // Painel e PDF não batiam porque a tabela de metas lia o realizado da série
  // de evolução, e não dos cards. Agora cada número do PDF aponta para o
  // campo do card correspondente.
  const start = dashboard.indexOf("  function summaryReportData(): SummaryReportData {");
  const body = dashboard.slice(start, dashboard.indexOf("  async function exportPdf() {", start));
  assert.doesNotMatch(body, /goalCards/);
  for (const [field, source] of [
    ["services", "model.commercial"], ["vcg", "model.vcgSales"], ["total", "model.salesTotal"],
    ["services", "model.implServices"], ["vcg", "model.implVcg"], ["total", "model.implantationTotal"],
    ["services", "model.termServices"], ["vcg", "model.termVcg"], ["total", "model.termsProduced"],
    ["implantationValue", "model.billedValue"],
    ["termsValue", "model.termDashboardNegotiatedValue"],
  ])
    assert.match(body, new RegExp(`${field}: ${source.replace(".", "\\.")},`));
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
