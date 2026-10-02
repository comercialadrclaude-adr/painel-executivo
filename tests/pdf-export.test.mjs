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
    // Os 384 termos do card, abertos pela frente de serviço da equipe.
    termsByFront: [
      { name: "Fiscalização", count: 196 },
      { name: "Corte - Religa", count: 57 },
      { name: "Pós Corte", count: 47 },
      { name: "VCG Rio Bonito", count: 46 },
      { name: "Recuperação de Cortados", count: 25 },
      { name: "Serviços - Comerciais", count: 7 },
      { name: "Cobrança", count: 2 },
      { name: "Não mapeada", count: 4 },
    ],
    termsUnmappedTeams: ["RIOVCGVENIN-001"],
    vcg: {
      visited: 1069, results: 171, effectiveness: 0.16, faturable: 62,
      billed: 14, social: 32, backlog: 16,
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

test("builds the PDF as a numbers summary, one block per service", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // Nada de gráfico: a produção por dia é tabela. Sem imagem, canvas, SVG ou
  // script.
  assert.doesNotMatch(html, /<(img|canvas|svg|script)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings, [
    "Vendas",
    "Implantações",
    "Termos",
    "Cadastro e Venda VCG",
    "Oportunidades e plano de ação",
  ]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("puts the result, the daily table and what is specific to each service in one block", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const block = (name) =>
    html.slice(html.indexOf(`<h2>${name}</h2>`), html.indexOf("</section>", html.indexOf(`<h2>${name}</h2>`)));
  const parts = (name) => [...block(name).matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]);
  // A ordem de leitura de cada serviço: o resultado contra a meta, o dia a dia
  // e, por fim, o que é próprio dele.
  assert.deepEqual(parts("Vendas"), ["Resultado", "Vendas por dia"]);
  assert.deepEqual(parts("Implantações"), [
    "Resultado",
    "Implantações por dia",
    "Faturamento",
    "Situação das implantações finalizadas",
  ]);
  assert.deepEqual(parts("Termos"), [
    "Resultado",
    "Termos aplicados por dia",
    "Termos aplicados por frente de serviço",
    "Faturamento",
  ]);
  // O valor faturado de cada serviço fica no bloco dele, não num quadro à parte.
  assert.match(textOf(block("Implantações")), /valor total faturado R\$\s204\.061,90/);
  assert.doesNotMatch(textOf(block("Implantações")), /Termos · valor total faturado/);
  assert.match(textOf(block("Termos")), /valor total faturado R\$\s533\.997,84/);
  assert.doesNotMatch(html, /<h2>(Resultado|Evolução diária e meta|Faturamento)<\/h2>/);
});

test("frames each subject in its own bordered block, with a colored title band", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const blocks = [...html.matchAll(/<section class="block (s-[a-z]+)[^"]*"><h2>([^<]+)<\/h2>/g)].map(
    (match) => [match[1], match[2]],
  );
  assert.deepEqual(blocks, [
    ["s-sales", "Vendas"],
    ["s-impl", "Implantações"],
    ["s-terms", "Termos"],
    ["s-vcg", "Cadastro e Venda VCG"],
    ["s-insights", "Oportunidades e plano de ação"],
  ]);
  assert.match(html, /section\.block \{[^}]*border: 1px solid[^}]*border-left: 5px solid var\(--accent\)/);
  assert.match(html, /section\.block > h2 \{[^}]*background: var\(--band\)/);
  // A borda se repete se o quadro quebrar, mas um quadro não é cortado entre
  // duas páginas: cabe todo no que sobrou ou vai inteiro para a seguinte.
  assert.match(html, /box-decoration-break: clone/);
  assert.match(html, /section\.block \{ break-inside: avoid/);
});

test("lists the daily production in tables, with each front's daily goal", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  // Uma parte do bloco vai do seu título até o próximo título ou o fim do quadro.
  const part = (title) => {
    const from = html.indexOf(`<h3>${title}</h3>`);
    const ends = [html.indexOf("<h3>", from + 4), html.indexOf("</section>", from)].filter(
      (index) => index > 0,
    );
    return html.slice(from, Math.min(...ends));
  };
  const vendas = part("Vendas por dia");
  const implantacoes = part("Implantações por dia");
  const termos = part("Termos aplicados por dia");
  // Uma linha por dia com produção, na ordem, com uma coluna por frente e o
  // total do dia.
  assert.match(textOf(vendas), /Data Comercial Faturável Total 01\/09 12 3 15 02\/09 9 0 9/);
  assert.match(textOf(implantacoes), /Data Serviços VCG Total 01\/09 10 7 17/);
  // Vendas: meta VCG zero no Metas.xlsx, então só a meta do Comercial
  // (253 ÷ 22 = 11,5).
  assert.match(textOf(vendas), /Meta diária \(meta do mês ÷ dias úteis\): Comercial 11,5\/dia · Faturável sem meta/);
  // Implantações: uma meta para Serviços (300 ÷ 22) e outra para VCG (243 ÷ 22).
  assert.match(textOf(implantacoes), /Serviços 13,6\/dia · VCG 11,0\/dia/);
  // O dia que atinge a meta da frente fica marcado: 12 >= 11,5 (Comercial) e
  // 10 < 11,5 não; o 0 do VCG fica esmaecido e nunca conta como meta batida.
  assert.match(vendas, /<td class="n hit">12<\/td><td class="n">3<\/td>/);
  assert.match(vendas, /<td class="n">9<\/td><td class="n zero">0<\/td>/);
  assert.doesNotMatch(vendas, /class="n hit">3</);
  // Sem produção no período: diz isso, e a legenda traz a meta total.
  assert.doesNotMatch(termos, /<table/);
  assert.match(textOf(termos), /Total 16,1\/dia Sem produção no período/);
});

test("splits a long month into up to three side-by-side tables", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const days = (count) =>
    Array.from({ length: count }, (_, index) => ({
      day: `2026-09-${String(index + 1).padStart(2, "0")}`,
      services: index + 1,
      vcg: 0,
      total: index + 1,
    }));
  const tables = (count) => {
    const data = reportData();
    data.daily.sales = { ...data.daily.sales, days: days(count) };
    const html = buildSummaryReportHtml(data, "t");
    const from = html.indexOf("<h3>Vendas por dia</h3>");
    const section = html.slice(from, html.indexOf("</section>", from));
    return {
      count: (section.match(/<table class="daily-table">/g) ?? []).length,
      rows: (section.match(/<tr><td>\d\d\/\d\d<\/td>/g) ?? []).length,
    };
  };
  assert.deepEqual(tables(8), { count: 1, rows: 8 });
  assert.deepEqual(tables(10), { count: 1, rows: 10 });
  assert.deepEqual(tables(11), { count: 2, rows: 11 });
  assert.deepEqual(tables(22), { count: 3, rows: 22 });
  // Nenhum dia some na divisão, mesmo num mês de 31 dias.
  assert.deepEqual(tables(31), { count: 3, rows: 31 });
});

test("opens the terms by service front, and they add up to the Termos card", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  assert.match(
    text,
    /Frente Termos % do total Fiscalização 196 51,0% Corte - Religa 57 14,8% Pós Corte 47 12,2% VCG Rio Bonito 46 12,0% Recuperação de Cortados 25 6,5% Serviços - Comerciais 7 1,8% Cobrança 2 0,5% Não mapeada 4 1,0% Total 384 100,0%/,
  );
  // As linhas somam os 384 termos aplicados do card.
  assert.equal(reportData().termsByFront.reduce((sum, item) => sum + item.count, 0), reportData().production.terms.total);
  // Cada linha traz uma barra proporcional à sua fatia.
  assert.match(html, /<td class="bar"><i style="width:51\.0%"><\/i><\/td>/);
  // As equipes sem frente ficam listadas, para quem for cadastrar o prefixo.
  assert.match(text, /Equipes sem frente cadastrada \(ficam em “Não mapeada”\): RIOVCGVENIN-001\./);
  const semPendencia = textOf(
    buildSummaryReportHtml(reportData({ termsUnmappedTeams: [] }), "t"),
  );
  assert.doesNotMatch(semPendencia, /Equipes sem frente cadastrada/);
  // Sem termos no período, a tabela dá lugar ao aviso.
  const vazio = textOf(buildSummaryReportHtml(reportData({ termsByFront: [] }), "t"));
  assert.match(vazio, /Sem termos aplicados no período\./);
});

test("shows the result, the goal and how much is missing, in numbers and in %", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  // O quadro Resultado de cada serviço, com as colunas da frente certa.
  assert.match(
    text,
    /Comercial Faturável \(VCG\) Total Meta A Realizar A Realizar \(%\) 215 62 277 253 0 Meta atingida/,
  );
  assert.match(text, /Serviços VCG Total Meta A Realizar A Realizar \(%\) 214 141 355 543 188 34,6%/);
  assert.match(text, /Serviços VCG Total Meta A Realizar A Realizar \(%\) 334 50 384 354 0 Meta atingida/);
  // "Falta" virou "A Realizar" em todo o PDF.
  assert.doesNotMatch(text, /\bFalta\b/);
  // Vendas 277 de 253: meta atingida, a realizar 0. Implantações 355 de 543:
  // a realizar 188, 34,6% da meta. Termos 384 de 354: meta atingida.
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
  assert.match(semMeta, /215 62 277 Sem meta — —/);
  assert.match(semMeta, /214 141 355 Sem meta — —/);
  assert.match(semMeta, /334 50 384 400 16 4,0%/);
});

test("explains the VCG conversion card", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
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
  // No painel, o card cita a equipe que serve de régua.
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
  // A tabela de equipes saiu do PDF (continua no painel).
  assert.doesNotMatch(html, /<h3>Equipes<\/h3>/);
  assert.doesNotMatch(text, /O\.S\. percorridas Resultado Efetividade/);
  assert.doesNotMatch(dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()")), /model\.teams/);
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
    ["termsByFront", "model.termsByServiceFront"],
    ["termsUnmappedTeams", "model.termsUnmappedTeams"],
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
