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
    filters: ["Período: set/26", "Cidade: Todas as 12 cidades", "Frente: Todas as frentes"],
    businessDaysRemaining: 22,
    production: {
      sales: { services: 215, vcg: 62, total: 277 },
      implantation: { services: 214, vcg: 141, total: 355 },
      terms: { services: 334, vcg: 50, total: 384 },
      otherChannelSales: 17,
      goals: { sales: 253, implantation: 543, terms: 354 },
    },
    daily: {
      sales: {
        servicesLabel: "Comercial",
        vcgLabel: "Faturável",
        days: [
          { day: "2026-09-01", services: 12, vcg: 3, total: 15 },
          { day: "2026-09-02", services: 9, vcg: 0, total: 9 },
        ],
        // Meta de venda VCG zero no Metas.xlsx: só a linha do Comercial.
        goals: { services: 253 / 22, vcg: null, total: null },
      },
      implantation: {
        servicesLabel: "Serviços",
        vcgLabel: "VCG",
        days: [{ day: "2026-09-01", services: 10, vcg: 7, total: 17 }],
        goals: { services: 300 / 22, vcg: 243 / 22, total: null },
      },
      terms: {
        servicesLabel: "Serviços",
        vcgLabel: "VCG",
        days: [],
        // Planilha só com a meta total do indicador: uma linha só.
        goals: { services: null, vcg: null, total: 354 / 22 },
      },
    },
    billing: {
      implantationValue: 204061.9,
      implantationLaunches: 147,
      termsValue: 533997.84,
      termsCount: 180,
    },
    implantationFronts: [
      { name: "Serviços", implanted: 204, billed: 115, social: 78, withoutRegistration: 0 },
      { name: "VCG", implanted: 123, billed: 20, social: 15, withoutRegistration: 82 },
    ],
    vcg: {
      visited: 1069, results: 171, effectiveness: 0.16, faturable: 62,
      billed: 14, social: 32, backlog: 16,
      teams: [{ name: "RIOVCGVENIN 001", visited: 226, results: 44, effectiveness: 0.195 }],
    },
    insights: {
      recoverableCases: 99,
      recoverableRevenue: 141033.02,
      conversionOpportunity: 85,
      conversionBestTeam: { name: "RIOVCGVENIN 002", effectiveness: 0.24 },
      actions: [{ priority: "Alta", title: "Converter backlog em faturamento", impact: "R$ 24.217,79 estimados." }],
      citiesBelowAverage: [{ name: "Cordeiro", value: 24 }],
    },
    ...overrides,
  };
}

const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("builds the PDF as a numbers summary, one section per subject", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // O único gráfico é a evolução diária, em SVG desenhado no próprio HTML:
  // nada de imagem, canvas ou script.
  assert.doesNotMatch(html, /<(img|canvas|script)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings, [
    "Resultado",
    "Evolução diária e meta",
    "Faturamento",
    "Cadastro e Venda VCG",
    "Oportunidades e plano de ação",
  ]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("frames each subject in its own bordered block, with a colored title band", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const blocks = [...html.matchAll(/<section class="block (s-[a-z]+)[^"]*"><h2>([^<]+)<\/h2>/g)].map(
    (match) => [match[1], match[2]],
  );
  assert.deepEqual(blocks, [
    ["s-result", "Resultado"],
    ["s-daily", "Evolução diária e meta"],
    ["s-billing", "Faturamento"],
    ["s-vcg", "Cadastro e Venda VCG"],
    ["s-insights", "Oportunidades e plano de ação"],
  ]);
  assert.match(html, /section\.block \{[^}]*border: 1px solid[^}]*border-left: 5px solid var\(--accent\)/);
  assert.match(html, /section\.block > h2 \{[^}]*background: var\(--band\)/);
  // A borda se repete quando a seção quebra de página.
  assert.match(html, /box-decoration-break: clone/);
});

test("draws the daily evolution with one daily goal line per front", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const section = html.slice(
    html.indexOf("Evolução diária e meta"),
    html.indexOf("<h2>Faturamento</h2>"),
  );
  const figures = section.split('<figure class="daily">').slice(1);
  assert.equal(figures.length, 3);
  const [vendas, implantacoes, termos] = figures;
  assert.match(vendas, /<h3>Vendas por dia<\/h3>/);
  assert.match(implantacoes, /<h3>Implantações por dia<\/h3>/);
  assert.match(termos, /<h3>Termos aplicados por dia<\/h3>/);

  // Uma coluna por frente e por dia com produção (o 0 do VCG não desenha).
  assert.equal((vendas.match(/<rect /g) ?? []).length, 3);
  assert.match(textOf(vendas), /01\/09 .*02\/09/);
  // Vendas: meta VCG zero, então só a linha do Comercial (253 ÷ 22 = 11,5).
  const goalLines = (figure) => figure.match(/stroke-dasharray="6 4"/g) ?? [];
  assert.equal(goalLines(vendas).length, 1);
  assert.match(textOf(vendas), /Meta diária Comercial: 11,5/);
  assert.match(textOf(vendas), /Comercial · meta 11,5\/dia Faturável · sem meta/);
  assert.doesNotMatch(textOf(vendas), /Meta diária Faturável/);
  // Implantações: uma linha para Serviços (300 ÷ 22) e outra para VCG (243 ÷ 22).
  assert.equal(goalLines(implantacoes).length, 2);
  assert.match(textOf(implantacoes), /Meta diária Serviços: 13,6/);
  assert.match(textOf(implantacoes), /Meta diária VCG: 11,0/);
  // Termos sem produção no período: diz isso, e a legenda traz a meta total.
  assert.doesNotMatch(termos, /<svg/);
  assert.match(textOf(termos), /Total · meta 16,1\/dia Sem produção no período/);
});

test("shows the result, the goal and how much is missing, in numbers and in %", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Indicador Comercial \/ Serviços VCG Total Meta Falta Falta \(%\)/);
  // Vendas 277 de 253: meta atingida, falta 0.
  assert.match(text, /Vendas 215 62 277 253 0 Meta atingida/);
  // Implantações 355 de 543: faltam 188, 34,6% da meta.
  assert.match(text, /Implantações 214 141 355 543 188 34,6%/);
  // Termos 384 de 354: meta atingida.
  assert.match(text, /Termos aplicados 334 50 384 354 0 Meta atingida/);
  assert.match(text, /Vendas de outros canais: 17/);
  // Sem meta no Metas.xlsx, o PDF diz isso em vez de inventar um número.
  const semMeta = textOf(
    buildSummaryReportHtml(
      reportData({
        production: { ...reportData().production, goals: { sales: null, implantation: 0, terms: 400 } },
      }),
      "t",
    ),
  );
  assert.match(semMeta, /Vendas 215 62 277 Sem meta — —/);
  assert.match(semMeta, /Implantações 214 141 355 Sem meta — —/);
  assert.match(semMeta, /Termos aplicados 334 50 384 400 16 4,0%/);
});

test("draws the daily goal labels without bold, and explains the VCG conversion card", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  assert.match(html, /svg \.goal \{[^}]*font-weight: 400/);
  const text = textOf(html);
  assert.match(
    text,
    /Resultados VCG a mais possíveis \+85 Resultados a mais que o VCG teria, com as mesmas O\.S\. percorridas, se todas as equipes chegassem à efetividade da melhor \(RIOVCGVENIN 002 · 24,0%\)/,
  );
  assert.doesNotMatch(text, /Ganho possível na conversão VCG/);
  const semEquipe = textOf(
    buildSummaryReportHtml(
      reportData({ insights: { ...reportData().insights, conversionBestTeam: null } }),
      "t",
    ),
  );
  assert.match(semEquipe, /Sem equipes com O\.S\. percorridas no período/);
  // No painel, a linha de meta também perdeu o negrito e o card cita a
  // equipe que serve de régua.
  const linhas = dashboard.slice(
    dashboard.indexOf("function dailyGoalLines"),
    dashboard.indexOf("function DailyGoalFooter"),
  );
  assert.match(linhas, /fontWeight: 400/);
  assert.match(dashboard, /conversionBestTeam: revenueInsights\.conversionBestTeam,/);
});

test("brings the total billed value, never the this-month slice", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Implantações · valor total faturado R\$\s204\.061,90 147 lançamentos/);
  assert.match(text, /Termos · valor total faturado R\$\s533\.997,84 180 termos faturados/);
  // Os termos trazem só o total: nada de "aplicados e já faturados", nem a
  // situação dos termos, nem previsão.
  assert.doesNotMatch(text, /já faturados|Situação dos termos|Aguardando|Previsão/);
  // O detalhe de outros meses saiu: o total já os inclui.
  assert.doesNotMatch(text, /outros meses|Já incluído/i);
});

test("keeps the implantation situation per front, with Social as a share of what was implanted", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // 78 de 204 = 38,2%; 15 de 123 = 12,2%; 93 de 327 = 28,4%.
  assert.match(
    text,
    /Implantadas Faturadas Social % Social Sem cadastro Serviços 204 115 78 38,2% 0 VCG 123 20 15 12,2% 82 Total 327 135 93 28,4% 82/,
  );
  // A coluna Backlog saiu da tabela de implantações (ela existe só na venda
  // faturável VCG, a pedido).
  const implantacoes = html.slice(
    html.indexOf("Situação das implantações finalizadas"),
    html.indexOf("Cadastro e Venda VCG"),
  );
  assert.ok(implantacoes.length > 0);
  assert.doesNotMatch(implantacoes, /<th[^>]*>Backlog<\/th>/);
  // Venda faturável VCG: quantidade, faturadas, Social e o backlog
  // (faturável + provisória + sem base de consulta) — as três somam 62.
  assert.match(text, /Venda faturável VCG Quantidade de venda Faturadas Social Backlog 62 14 32 16/);
  assert.match(text, /Resultado 171/);
  assert.doesNotMatch(text, /Resultados do Forms/);
  assert.match(text, /RIOVCGVENIN 001 226 44 19,5%/);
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
    ["sales", "model.goalReferenceTotals.venda"],
    ["implantation", "model.goalReferenceTotals.implantacao"],
    ["terms", "model.goalReferenceTotals.termos"],
    ["implanted", "model.implServices"],
    ["implanted", "model.implVcg"],
    ["backlog", "model.vcgFaturableBacklog"],
    ["days", "model.salesDailyProduction"],
    ["goals", "model.dailyGoals.venda"],
    ["days", "model.implantationDailyProduction"],
    ["goals", "model.dailyGoals.implantacao"],
    ["days", "model.termDailyProduction"],
    ["goals", "model.dailyGoals.termos"],
  ])
    assert.match(body, new RegExp(`${field}: ${source.replace(".", "\\.")},`));
});

test("opens the summary from the dashboard numbers, without mounting the tabs", () => {
  assert.doesNotMatch(dashboard, /forceMount=\{exportingPdf/);
  assert.doesNotMatch(dashboard, /pdf-export-preparing|print-report-heading|createPrintReport/);
  assert.match(dashboard, /openPrintPreview\(\s*buildSummaryReportHtml\(summaryReportData\(\), title\)/);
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
