import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const printing = await readFile(new URL("../lib/print-dashboard.ts", import.meta.url), "utf8");
const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("builds the PDF as a short numbers summary, one block per service", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // Nada de gráfico nem de matriz por dia: sem imagem, canvas, SVG ou script.
  assert.doesNotMatch(html, /<(img|canvas|svg|script)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  assert.deepEqual(headings, [
    "Vendas",
    "Implantações",
    "Termos",
    "Cadastro e Venda VCG",
  ]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("keeps only the main in each block: the result against the goal, the billed value and the situation", () => {
  // Pedido do usuário (09/10/2026): "Coloque no resumo e no pdf somente o principal de forma que meu
  // Diretor entenda e não perca tempo com informações sem serventia para ele. Esse detalhamento eu
  // que tenho que ver no painel para minhas decisões já que sou o analista."
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const block = (name) =>
    html.slice(html.indexOf(`<h2>${name}</h2>`), html.indexOf("</section>", html.indexOf(`<h2>${name}</h2>`)));
  const parts = (name) => [...block(name).matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]);
  assert.deepEqual(parts("Vendas"), ["Resultado"]);
  assert.deepEqual(parts("Implantações"), ["Resultado", "Situação das implantações finalizadas"]);
  assert.deepEqual(parts("Termos"), ["Resultado"]);
  // O faturamento é um cartão em destaque, sem título próprio, no bloco do serviço: em Implantações
  // vem antes da situação.
  const impl = block("Implantações");
  assert.ok(
    impl.indexOf("Resultado") < impl.indexOf('class="bill"') &&
      impl.indexOf('class="bill"') < impl.indexOf("Situação das implantações finalizadas"),
  );
  assert.equal((impl.match(/class="bill"/g) ?? []).length, 1);
  assert.equal((block("Termos").match(/class="bill"/g) ?? []).length, 1);
  assert.equal((block("Vendas").match(/class="bill"/g) ?? []).length, 0);
  // O valor faturado de cada serviço fica no bloco dele, não num quadro à parte.
  assert.match(textOf(block("Implantações")), /valor total faturado R\$\s204\.061,90/);
  assert.doesNotMatch(textOf(block("Implantações")), /Termos · valor total faturado/);
  assert.match(textOf(block("Termos")), /valor total faturado R\$\s533\.997,84/);
  assert.doesNotMatch(html, /<h2>(Resultado|Evolução diária e meta|Faturamento)<\/h2>/);
});

test("leaves the analyst's detail out of the PDF: no daily matrix, no goal per business day, no terms by front", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // As matrizes "por dia" (e a meta por dia útil) ficam no painel.
  assert.doesNotMatch(html, /class="mx"|goal-banner|class="d"|Total do dia|por dia útil|dias úteis\b(?! restantes)/);
  assert.doesNotMatch(text, /Vendas por dia|Implantações por dia|Termos aplicados por dia/);
  assert.doesNotMatch(text, /Meta \d+[,.]\d\/dia|Meta de set\/26/);
  // Os termos por frente de serviço, as equipes sem frente e a barra proporcional.
  assert.doesNotMatch(text, /Termos aplicados por frente de serviço|Fiscalização|Equipes sem frente|% do total/);
  assert.doesNotMatch(html, /by-front|class="bar"/);
  // Quantidade de lançamentos e de termos faturados, e a situação de cada frente.
  assert.doesNotMatch(text, /lançamentos?|termos? faturados?/);
  assert.doesNotMatch(text, /Serviços 204 115|VCG 123 20/);
  // A venda faturável VCG aberta em Faturadas, Social e Backlog fica no painel.
  assert.doesNotMatch(text, /Venda faturável VCG|Quantidade de venda|Backlog/);
  // O PDF não usa mais a matriz nem as cores dela.
  assert.doesNotMatch(html, /\.mx |MATRIX|heat/);
  // A frase da legenda continua fora de todos os visuais.
  assert.doesNotMatch(text, /Cor mais escura|escala de cada linha|dia não útil/);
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
  ]);
  assert.match(html, /section\.block \{[^}]*border: 1px solid[^}]*border-left: 6px solid var\(--accent\)/);
  assert.match(html, /section\.block > h2 \{[^}]*background: var\(--band\)/);
  // A borda se repete se o quadro quebrar, mas um quadro não é cortado entre
  // duas páginas: cabe todo no que sobrou ou vai inteiro para a seguinte.
  assert.match(html, /box-decoration-break: clone/);
  assert.match(html, /section\.block \{ break-inside: avoid/);
});

test("shows the result, the goal and how much is missing, in numbers and in %", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  // O quadro Resultado de cada serviço, com as colunas da frente certa.
  assert.match(
    text,
    /Comercial Faturável \(VCG\) Total Meta A Realizar A Realizar \(%\) Outros canais fora do total 215 62 277 253 0 Meta atingida 17/,
  );
  assert.match(text, /Serviços VCG Total Meta A Realizar A Realizar \(%\) 214 141 355 543 188 34,6%/);
  assert.match(text, /Serviços VCG Total Meta A Realizar A Realizar \(%\) 334 50 384 354 0 Meta atingida/);
  // "Falta" virou "A Realizar" em todo o PDF.
  assert.doesNotMatch(text, /\bFalta\b/);
  // Vendas 277 de 253: meta atingida, a realizar 0. Implantações 355 de 543:
  // a realizar 188, 34,6% da meta. Termos 384 de 354: meta atingida.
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

test("brings the other channels' sales apart from the total, and only when there are any", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const resultado = html.slice(html.indexOf("<h3>Resultado</h3>"), html.indexOf("</table>"));
  // Uma coluna à parte, separada por um traço, depois do que é do total.
  assert.match(
    resultado,
    /<th class="n">A Realizar \(%\)<\/th><th class="n sep">Outros canais<small>fora do total<\/small><\/th><\/tr>/,
  );
  assert.match(resultado, /<td class="n sep">17<\/td><\/tr>/);
  assert.match(html, /th\.sep, td\.sep \{ border-left: 1px dashed #cbd5e1; \}/);
  // Não soma com as demais: o Total continua 215 + 62 = 277 (e não 294), e a
  // meta é comparada com esse total.
  assert.match(textOf(resultado), /215 62 277 253 0 Meta atingida 17/);
  assert.doesNotMatch(textOf(html), /294/);
  // Só Vendas tem outros canais: Implantações e Termos não ganham a coluna.
  assert.equal((html.match(/Outros canais/g) ?? []).length, 1);
  // Sem vendas de outros canais, a coluna não aparece (zero é só ruído para a diretoria).
  const zero = buildSummaryReportHtml(
    reportData({ production: { ...reportData().production, otherChannelSales: 0 } }),
    "t",
  );
  assert.doesNotMatch(zero, /Outros canais/);
  assert.doesNotMatch(zero, /<td class="n sep">/);
});

test("fills the whole A4 sheet in a single column, without leaving the bottom blank and with nothing beside the blocks", () => {
  // Pedido do usuário (09/10/2026): "Faça com que esses dados ocupem a parte que está em branco embaixo
  // para não parecer que está faltando informação", e "Não coloque nada do lado".
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  // A folha tem a altura da página e reparte o espaço que sobra entre o cabeçalho e os quadros, de
  // cima a baixo: nada de rodapé em branco.
  assert.match(css, /main \{[^}]*min-height: 297mm[^}]*display: flex; flex-direction: column; justify-content: space-between/);
  // Na impressão, a altura é a da folha menos as margens de 12 mm (273 mm), com folga: nunca vira uma
  // segunda página em branco. A conta com os números reais foi conferida na prévia (1 página A4).
  const impressao = css.slice(css.indexOf("@media print"));
  const altura = Number(/min-height: (\d+)mm/.exec(impressao)?.[1]);
  assert.ok(altura >= 260 && altura <= 272, `altura de impressão ${altura} mm fora de 260–272`);
  assert.match(css, /@page \{ size: A4 portrait; margin: 12mm; \}/);
  // Uma coluna só: os quadros ficam um embaixo do outro, sem colunas, flutuação nem lado a lado.
  assert.doesNotMatch(css, /flex-direction: row|float:|column-count|(^|[^-\w])columns:|grid-template-areas/m);
  assert.doesNotMatch(css, /section[^{]*\{[^}]*(display: inline|width: ?[1-9]\d?%)/);
  // O único "lado a lado" é dentro do quadro da VCG (os três números), e os quadros são filhos diretos da folha.
  assert.equal((css.match(/grid-template-columns/g) ?? []).length, 1);
  assert.match(html, /<main><header>.*<\/header><section class="block s-sales">.*<\/section><section class="block s-impl">/);
  // As letras são grandes o bastante para a folha cheia (o corpo era 11 px quando o PDF levava as matrizes).
  assert.match(css, /body \{ margin: 0; font: 13px\/1\.4/);
  assert.match(css, /h1 \{[^}]*font-size: 26px/);
});

test("leaves the opportunities block out of the PDF", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  assert.doesNotMatch(textOf(html), /Oportunidades|plano de ação|Receita destravável|Resultados VCG a mais/);
  assert.doesNotMatch(html, /s-insights/);
  // O PDF não lê mais nada de Insights; a aba Insights continua no painel.
  assert.doesNotMatch(
    dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()")),
    /revenueInsights/,
  );
  assert.match(dashboard, /value="insights"/);
});

test("brings the total billed value, never the this-month slice", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const text = textOf(buildSummaryReportHtml(reportData(), "t"));
  assert.match(text, /Implantações · valor total faturado R\$\s204\.061,90/);
  assert.match(text, /Termos · valor total faturado R\$\s533\.997,84/);
  // Os termos trazem só o total: nada de "aplicados e já faturados", nem a
  // situação dos termos, nem previsão.
  assert.doesNotMatch(text, /já faturados|Situação dos termos|Aguardando|Previsão/);
  // O detalhe de outros meses saiu: o total já os inclui.
  assert.doesNotMatch(text, /outros meses|Já incluído/i);
});

test("highlights the billed value of each service in a card of the block's color", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  // O valor grande, na cor do bloco (verde em Implantações, roxo em Termos), sem a quantidade.
  assert.match(
    html,
    /<div class="bill"><div class="bill-main"><span>Implantações · valor total faturado<\/span><strong>R\$\s204\.061,90<\/strong><\/div><\/div>/,
  );
  assert.match(
    html,
    /<div class="bill"><div class="bill-main"><span>Termos · valor total faturado<\/span><strong>R\$\s533\.997,84<\/strong><\/div><\/div>/,
  );
  assert.doesNotMatch(html, /bill-count/);
  assert.match(html, /\.bill \{[^}]*border: 1px solid var\(--accent\)[^}]*border-left-width: 6px[^}]*background: var\(--band\)/);
  assert.match(html, /\.bill-main strong \{[^}]*font-size: 34px[^}]*color: var\(--accent\)/);
  assert.match(html, /section\.s-impl \{ --accent: #047857;/);
  assert.match(html, /section\.s-terms \{ --accent: #5b21b6;/);
});

test("keeps the implantation situation of the total, with Social as a share of what was implanted", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // A matrícula Social conta só como Social: não há coluna de Social faturado. Só o total das frentes:
  // 135 de 327 = 41,3% faturadas e 93 de 327 = 28,4% Social, 82 sem cadastro.
  assert.match(
    text,
    /Implantadas Faturadas % Faturadas Social % Social Sem cadastro 327 135 41,3% 93 28,4% 82/,
  );
  assert.doesNotMatch(text, /Social faturado/);
  // A situação de cada frente (e a coluna Frente) ficam no painel.
  assert.doesNotMatch(text, /Frente Implantadas|Serviços 204|VCG 123/);
  // Sem implantação, a porcentagem não vira divisão por zero.
  const vazio = textOf(
    buildSummaryReportHtml(
      reportData({
        implantationFronts: [
          { name: "Serviços", implanted: 0, billed: 0, social: 0, withoutRegistration: 0 },
        ],
      }),
      "t",
    ),
  );
  assert.match(vazio, /Implantadas Faturadas % Faturadas Social % Social Sem cadastro 0 0 — 0 — 0/);
  // Sem nenhuma frente, a tabela some em vez de aparecer zerada.
  assert.doesNotMatch(
    textOf(buildSummaryReportHtml(reportData({ implantationFronts: [] }), "t")),
    /Situação das implantações finalizadas/,
  );
  // A coluna Backlog não existe na tabela de implantações.
  const implantacoes = html.slice(
    html.indexOf("Situação das implantações finalizadas"),
    html.indexOf("Cadastro e Venda VCG"),
  );
  assert.ok(implantacoes.length > 0);
  assert.doesNotMatch(implantacoes, /<th[^>]*>Backlog<\/th>/);
});

test("the VCG block keeps only how many O.S. were visited, the result and the effectiveness", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  assert.match(text, /Cadastro e Venda VCG O\.S\. percorridas 1\.069 Resultado 171 Efetividade 16,0% Resultado ÷ O\.S\. percorridas/);
  // A venda faturável VCG (Faturadas, Social, Backlog) já está em Vendas e no painel.
  assert.doesNotMatch(html.slice(html.indexOf("Cadastro e Venda VCG")), /<table/);
  assert.doesNotMatch(text, /Resultados do Forms/);
  // A tabela de equipes saiu do PDF (continua no painel).
  assert.doesNotMatch(html, /<h3>Equipes<\/h3>/);
  assert.doesNotMatch(dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()")), /model\.teams/);
});

test("escapes everything that comes from the spreadsheets", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(
    reportData({
      filters: ["Período: set/26", 'Cidade: <img src=x onerror="alert(1)">'],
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
    ["visited", "model.visited"],
    ["results", "model.results"],
    ["effectiveness", "model.effectiveness"],
  ])
    assert.match(body, new RegExp(`${field}: ${source.replace(/\./g, "\\.")},`));
  // O que saiu do PDF (o detalhe do analista) não é mais lido nem calculado para ele.
  assert.doesNotMatch(body, /dailyCharts|termsByServiceFront|termsUnmappedTeams|vcgFaturable|termDashboardBilledInPeriod|implantationLaunches/);
  // O Social do PDF é o mesmo do card: só o que o Serviço Avulso já constatou.
  assert.doesNotMatch(body, /SocialInBacklog|SocialPending/);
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
    termMonthColumns: ["2026-01"], termMonthRows: [{ applicationMonth: "2026-01", values: { "2026-01": 3 }, billed: 3, cancelled: 1, exempt: 0, noStatus: 2, waiting: 2, total: 8 }],
    termMonthColumnTotals: { "2026-01": 3 },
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
  const expected = ["Resumo", "Insights", "Vendas_Implantacao", "Termos_Resumo", "Cadastro_VCG", "Atividades", "Forms_VCG", "Faturamento_Mes", "Faturamento_Por_Mes_Implantacao", "Faturamento_Consolidado", "Situacao_Implantacoes", "Termos", "Matriz_Termos", "Matriz_Termos_21a20", "Matriz_Termos_MesInteiro", "Faturamento_Termos", "Outros_Canais", "VCG_Atividades", "VCG_Equipes", "Conciliacao_Faturamento", "Conferencias", "Auditoria"];
  assert.deepEqual(Array.from(book.SheetNames), expected);
  const rows = (sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]);
  assert.equal(rows("Resumo").find((row) => row.Indicador === "Total de vendas").Valor, 37);
  assert.equal(rows("Matriz_Termos").at(-1).Total, 8);
  assert.equal(rows("Matriz_Termos_21a20").at(-1)["Total faturado"], 3);
  assert.equal(rows("Matriz_Termos_21a20").at(-1).Total, 8);
  assert.equal(book.Sheets.Matriz_Termos_21a20.C2.t, "n");
  // A matriz do mês inteiro fecha nos mesmos totais por situação do ciclo.
  assert.equal(rows("Matriz_Termos_MesInteiro").at(-1)["Total faturado"], 3);
  assert.equal(rows("Matriz_Termos_MesInteiro").at(-1).Total, 8);
  assert.equal(book.Sheets.Matriz_Termos_MesInteiro.C2.t, "n");
});
