import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const printing = await readFile(new URL("../lib/print-dashboard.ts", import.meta.url), "utf8");
const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

const textOf = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("builds the PDF as a numbers summary, one block per service", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "Resumo_Executivo_2026-09");
  // Nada de gráfico: sem imagem, canvas, SVG ou script.
  assert.doesNotMatch(html, /<(img|canvas|svg|script)\b/i);
  const headings = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1]);
  // Desde 15/10/2026 o PDF não traz o bloco Cadastro e Venda VCG.
  assert.deepEqual(headings, ["Vendas", "Implantações", "Termos"]);
  assert.match(html, /<title>Resumo_Executivo_2026-09<\/title>/);
  assert.match(html, /@page \{ size: A4 portrait/);
});

test("puts the result and what is specific to each service in one block", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const block = (name) =>
    html.slice(html.indexOf(`<h2>${name}</h2>`), html.indexOf("</section>", html.indexOf(`<h2>${name}</h2>`)));
  const parts = (name) => [...block(name).matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]);
  // A ordem de leitura de cada serviço: o resultado contra a meta e, depois, o que é próprio dele
  // (sem a produção dia a dia, que saiu dos PDFs em 15/10/2026).
  assert.deepEqual(parts("Vendas"), ["Resultado"]);
  // O faturamento é um cartão em destaque, sem título próprio: o rótulo dele já
  // diz o que é (em Implantações, antes da situação das implantações; em Termos,
  // depois dos termos por frente).
  assert.deepEqual(parts("Implantações"), ["Resultado", "Situação das implantações finalizadas"]);
  assert.deepEqual(parts("Termos"), ["Resultado", "Termos aplicados por frente de serviço"]);
  const impl = block("Implantações");
  assert.ok(
    impl.indexOf("Resultado") < impl.indexOf('class="bill"') &&
      impl.indexOf('class="bill"') < impl.indexOf("Situação das implantações finalizadas"),
  );
  const termos = block("Termos");
  assert.ok(termos.indexOf("Termos aplicados por frente de serviço") < termos.indexOf('class="bill"'));
  assert.equal((impl.match(/class="bill"/g) ?? []).length, 1);
  assert.equal((termos.match(/class="bill"/g) ?? []).length, 1);
  // O valor faturado de cada serviço fica no bloco dele, não num quadro à parte.
  assert.match(textOf(block("Implantações")), /valor total faturado R\$\s612\.185,70/);
  assert.doesNotMatch(textOf(block("Implantações")), /Termos · valor total faturado/);
  assert.match(textOf(block("Termos")), /valor total faturado R\$\s1\.601\.993,52/);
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
  ]);
  assert.match(html, /section\.block \{[^}]*border: 1px solid[^}]*border-left: 5px solid var\(--accent\)/);
  assert.match(html, /section\.block > h2 \{[^}]*background: var\(--band\)/);
  // A borda se repete se o quadro quebrar, mas um quadro não é cortado entre
  // duas páginas: cabe todo no que sobrou ou vai inteiro para a seguinte.
  assert.match(html, /box-decoration-break: clone/);
  assert.match(html, /section\.block \{ break-inside: avoid/);
});

test("both PDFs have no daily matrices and no Cadastro e Venda VCG block, and the text keeps the VCG block", () => {
  // Pedido do usuário (15/10/2026), com os prints das três matrizes "por dia" e do bloco "Cadastro e Venda
  // VCG": "Nos pdf, tire o acompanhamento por dia e o Cadastro e Venda VCG." Só os PDFs mudam: o painel segue
  // com as matrizes e com o bloco, e o texto do WhatsApp segue com o bloco do VCG.
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml } = loadSummaryReport();
  const { buildSummaryText } = loadSummaryText();
  for (const build of [buildSummaryReportHtml, buildSummaryReportTreesHtml]) {
    const html = build(reportData(), "t");
    assert.deepEqual([...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Vendas", "Implantações", "Termos"]);
    // Nada das matrizes por dia (nem os títulos, nem a tabela, nem a faixa da meta por dia útil)...
    assert.doesNotMatch(html, /Vendas por dia|Implantações por dia|Termos aplicados por dia|por dia útil|Total do dia/);
    assert.doesNotMatch(html, /class="mx"|class="goal-banner"|class="part-head"/);
    // ...e nada do bloco do VCG.
    assert.doesNotMatch(html, /Cadastro e Venda VCG|Venda faturável VCG|O\.S\. percorridas|class="kpis?"|s-vcg/);
    // O que fica de cada serviço segue: o Resultado, o faturamento, a situação das implantações e os termos por frente.
    assert.match(textOf(html), /Situação das implantações finalizadas/);
    assert.match(textOf(html), /Termos aplicados por frente de serviço/);
    assert.match(textOf(html), /Implantações · valor total faturado R\$\s612\.185,70/);
    assert.match(textOf(html), /Termos · valor total faturado R\$\s1\.601\.993,52/);
  }
  // Os dados das matrizes e do VCG continuam em summaryReportData (o texto e o painel os usam), só não são desenhados.
  const texto = buildSummaryText(reportData()).toUpperCase();
  const posicao = (titulo) => texto.indexOf(`*${titulo}*`);
  assert.ok(posicao("VENDAS") >= 0);
  assert.ok(posicao("VENDAS") < posicao("IMPLANTAÇÕES"));
  assert.ok(posicao("IMPLANTAÇÕES") < posicao("TERMOS"));
  assert.ok(posicao("TERMOS") < posicao("CADASTRO E VENDA VCG"));
});

// Uma parte do bloco vai do seu título até o próximo título ou o fim do quadro.
function partOf(html, title) {
  const from = html.indexOf(`<h3>${title}</h3>`);
  const ends = [html.indexOf("<h3>", from + 4), html.indexOf("</section>", from)].filter((index) => index > 0);
  return html.slice(from, Math.min(...ends));
}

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
  // O quadro Resultado de cada serviço (Modelo A, 15/10/2026): uma linha por frente e o Total, com
  // Realizado, Meta, A Realizar e A Realizar (%). Sem meta por frente (a planilha só traz o total), as
  // frentes dizem "Sem meta" e o Total traz a meta e o que falta.
  assert.match(
    text,
    /Frente Realizado Meta A Realizar A Realizar \(%\) Comercial 215 Sem meta — — Faturável \(VCG\) 62 Sem meta — — Total 277 253 0 Meta atingida Outros canais: 17 · fora do total/,
  );
  assert.match(text, /Serviços 214 Sem meta — — VCG 141 Sem meta — — Total 355 543 188 34,6%/);
  assert.match(text, /Serviços 334 Sem meta — — VCG 50 Sem meta — — Total 384 354 0 Meta atingida/);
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
  assert.match(semMeta, /Total 277 Sem meta — —/);
  assert.match(semMeta, /Total 355 Sem meta — —/);
  assert.match(semMeta, /Total 384 400 16 4,0%/);
});

test("brings the other channels' sales into the sales result, apart from the total", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const resultado = partOf(html, "Resultado");
  // Fora do quadro, numa linha embaixo dele: o número de outros canais não é de nenhuma frente nem do total.
  assert.match(
    resultado,
    /<\/table><p class="outros">Outros canais: <b>17<\/b> · fora do total<\/p><\/div>/,
  );
  assert.match(html, /\.outros \{ margin: 3px 0 0; font-size: 9px; color: #64748b; \}/);
  // Não soma com as demais: o Total continua 215 + 62 = 277 (e não 294), e a
  // meta é comparada com esse total.
  assert.match(textOf(resultado), /Total 277 253 0 Meta atingida Outros canais: 17/);
  assert.doesNotMatch(textOf(html), /294/);
  // O quadro não repete mais a frase solta embaixo.
  assert.doesNotMatch(textOf(html), /Vendas de outros canais/);
  // Só Vendas tem outros canais: Implantações e Termos não ganham a linha.
  assert.equal((html.match(/Outros canais/g) ?? []).length, 1);
  // Sem vendas de outros canais, a linha mostra 0.
  const zero = buildSummaryReportHtml(
    reportData({ production: { ...reportData().production, otherChannelSales: 0 } }),
    "t",
  );
  assert.match(partOf(zero, "Resultado"), /<p class="outros">Outros canais: <b>0<\/b> · fora do total<\/p>/);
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
  assert.match(text, /Implantações · valor total faturado R\$\s612\.185,70 147 lançamentos/);
  assert.match(text, /Termos · valor total faturado R\$\s1\.601\.993,52 180 termos faturados/);
  // Os termos trazem só o total: nada de "aplicados e já faturados", nem a
  // situação dos termos, nem previsão.
  assert.doesNotMatch(text, /já faturados|Situação dos termos|Aguardando|Previsão/);
  // O detalhe de outros meses saiu: o total já os inclui.
  assert.doesNotMatch(text, /outros meses|Já incluído/i);
});

test("highlights the billed value of each service in a card of the block's color", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  // O valor grande, na cor do bloco (verde em Implantações, roxo em Termos), com
  // a quantidade de lançamentos / termos faturados à direita.
  assert.match(
    html,
    /<div class="bill"><div class="bill-main"><span>Implantações · valor total faturado<\/span><strong>R\$\s612\.185,70<\/strong><\/div><div class="bill-count"><b>147<\/b><small>lançamentos<\/small><\/div><\/div>/,
  );
  assert.match(
    html,
    /<div class="bill"><div class="bill-main"><span>Termos · valor total faturado<\/span><strong>R\$\s1\.601\.993,52<\/strong><\/div><div class="bill-count"><b>180<\/b><small>termos faturados<\/small><\/div><\/div>/,
  );
  assert.match(html, /\.bill \{[^}]*border: 1px solid var\(--accent\)[^}]*border-left-width: 5px[^}]*background: var\(--band\)/);
  assert.match(html, /\.bill-main strong \{[^}]*font-size: 25px[^}]*color: var\(--accent\)/);
  assert.match(html, /section\.s-impl \{ --accent: #047857;/);
  assert.match(html, /section\.s-terms \{ --accent: #5b21b6;/);
  // No singular: "1 lançamento" e "1 termo faturado".
  const um = buildSummaryReportHtml(
    reportData({ billing: { implantationValue: 10, implantationLaunches: 1, termsValue: 20, termsCount: 1 } }),
    "t",
  );
  assert.match(textOf(um), /valor total faturado R\$\s10,00 1 lançamento /);
  assert.match(textOf(um), /valor total faturado R\$\s20,00 1 termo faturado /);
});

test("keeps the implantation situation per front, with Social as a share of what was implanted", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const text = textOf(html);
  // A matrícula Social conta só como Social: não há coluna de Social faturado.
  // Faturadas e Social em % do que foi implantado na frente:
  // 115 de 204 = 56,4% e 78 de 204 = 38,2%; 20 de 123 = 16,3% e 15 de 123 = 12,2%;
  // 135 de 327 = 41,3% e 93 de 327 = 28,4%.
  assert.match(
    text,
    /Implantadas Faturadas % Faturadas Social % Social Sem cadastro Serviços 204 115 56,4% 78 38,2% 0 VCG 123 20 16,3% 15 12,2% 82 Total 327 135 41,3% 93 28,4% 82/,
  );
  assert.doesNotMatch(text, /Social faturado/);
  // Sem implantação na frente, a porcentagem não vira divisão por zero.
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
  assert.match(vazio, /Serviços 0 0 — 0 — 0/);
  // A coluna Backlog saiu da tabela de implantações (ela existia só na venda faturável VCG, que também
  // saiu do PDF em 15/10/2026).
  const implantacoes = html.slice(
    html.indexOf("Situação das implantações finalizadas"),
    html.indexOf("</section>", html.indexOf("Situação das implantações finalizadas")),
  );
  assert.ok(implantacoes.length > 0);
  assert.doesNotMatch(implantacoes, /<th[^>]*>Backlog<\/th>/);
  assert.doesNotMatch(text, /dos quais Social|Resultados do Forms/);
  // A tabela de equipes saiu do PDF (continua no painel).
  assert.doesNotMatch(html, /<h3>Equipes<\/h3>/);
  assert.doesNotMatch(text, /O\.S\. percorridas Resultado Efetividade/);
  assert.doesNotMatch(dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()")), /model\.teams/);
});

test("PDF 1 is printed on a single A4 sheet: the content shrinks 12% in print, and PDF 2 is not touched", () => {
  // Pedido do usuário (15/10/2026): "Coloque tudo em uma folha só". Sem as matrizes por dia, o PDF 1 passava de
  // uma folha por 8 px (1040 contra 1032) e o bloco Termos ia sozinho para a página 2. O zoom de impressão
  // (0,88, o que o pior caso medido exigiu: 13 frentes de termos e 5 equipes sem frente) refaz o layout e
  // cabe tudo; a prévia na tela não muda (só a regra de impressão).
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml } = loadSummaryReport();
  const um = buildSummaryReportHtml(reportData(), "t");
  const dois = buildSummaryReportTreesHtml(reportData(), "t");
  assert.match(um, /@media print \{ main \{ zoom: 0\.88; \} \}/);
  assert.doesNotMatch(dois, /zoom:/);
  // O zoom só vale na impressão: a regra está dentro de @media print, e a folha é A4 retrato com 12 mm de margem.
  assert.equal((um.match(/zoom:/g) ?? []).length, 1);
  assert.match(um, /@page \{ size: A4 portrait; margin: 12mm; \}/);
  // Os três blocos seguem inteiros (nada foi tirado para caber).
  assert.deepEqual([...um.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Vendas", "Implantações", "Termos"]);
  assert.match(textOf(um), /Situação das implantações finalizadas/);
  assert.match(textOf(um), /Termos aplicados por frente de serviço/);
});

test("escapes everything that comes from the spreadsheets", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(
    reportData({
      termsByFront: [{ name: '<img src=x onerror="alert(1)">', count: 1 }],
    }),
    "t",
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
});

test("keeps the PDF at the version from before the short summary, minus what the user later asked to take out", async () => {
  // Pedido do usuário, 14/10/2026: "Eu não dei o aval para modificar o PDF. Volte para a versão
  // anterior". O PDF é o do #120: com os termos por frente de serviço e a situação de cada frente. Só o texto do
  // WhatsApp ficou curto. Em 15/10/2026 o usuário pediu para tirar dos PDFs o acompanhamento por dia e o Cadastro
  // e Venda VCG ("Nos pdf, tire o acompanhamento por dia e o Cadastro e Venda VCG").
  const { buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportHtml(reportData(), "t");
  const parts = (name) => {
    const start = html.indexOf(`<h2>${name}</h2>`);
    return [...html.slice(start, html.indexOf("</section>", start)).matchAll(/<h3>([^<]+)<\/h3>/g)].map((match) => match[1]);
  };
  assert.ok(!parts("Vendas").some((name) => /por dia/.test(name)));
  assert.ok(!parts("Implantações").some((name) => /por dia/.test(name)));
  assert.ok(!parts("Termos").some((name) => /por dia/.test(name)));
  assert.ok(parts("Implantações").some((name) => /Situação das implantações/.test(name)));
  assert.ok(parts("Termos").some((name) => /frente de serviço/.test(name)));
  // A folha não é esticada até o rodapé: os blocos seguem um embaixo do outro, com a altura do conteúdo.
  assert.doesNotMatch(html, /min-height: 297mm|height: 270mm/);
  // Os dados do PDF seguem com os campos que ele lê (o `daily` e o `vcg` continuam nos dados, mas o PDF não os desenha).
  const body = dashboard.slice(dashboard.indexOf("function summaryReportData()"));
  assert.match(body, /daily:\s*\{/);
  assert.match(body, /termsByFront: model\.termsByServiceFront/);
  assert.match(body, /termsUnmappedTeams: model\.termsUnmappedTeams/);
  assert.match(body, /implantationLaunches: model\.billed/);
  assert.match(body, /faturable: model\.vcgFaturable/);
});

test("feeds the PDF from the same fields as the dashboard cards", () => {
  // Painel e PDF não batiam porque a tabela de metas lia o realizado da série
  // de evolução, e não dos cards. Agora cada número do PDF aponta para o
  // campo do card correspondente.
  const start = dashboard.indexOf("  function summaryReportData(): SummaryReportData {");
  const body = dashboard.slice(start, dashboard.indexOf("  async function exportPdf() {", start));
  assert.doesNotMatch(body, /goalCards/);
  for (const [field, source] of [
    ["services", "model.commercial"], ["vcg", "model.vcgSales"], ["total", "model.commercial \\+ model.vcgSales"],
    ["services", "model.implServices"], ["vcg", "model.implVcg"], ["total", "model.implantationTotal"],
    ["services", "model.termServices - model.termRecovery"], ["recovery", "model.termRecovery"], ["vcg", "model.termVcg"], ["total", "model.termsProduced"],
    ["implantationValue", "model.billedValue"],
    ["termsValue", "model.termDashboardNegotiatedValue"],
    ["sales", "model.salesFieldGoal"],
    ["implantation", "model.goalReferenceTotals.implantacao"],
    ["terms", "model.goalReferenceTotals.termos"],
    ["implanted", "model.implServices"],
    ["implanted", "model.implVcg"],
    ["social", "model.vcgFaturableSocial"],
    ["backlog", "model.vcgFaturableBacklog"],
    ["sales", "model.dailyCharts.sales"],
    ["implantation", "model.dailyCharts.implantation"],
    ["terms", "model.dailyCharts.terms"],
    ["termsByFront", "model.termsByServiceFront"],
    ["termsUnmappedTeams", "model.termsUnmappedTeams"],
  ])
    assert.match(body, new RegExp(`${field}: ${source.replace(/\./g, "\\.")},`));
  // O Social do PDF é o mesmo do card: só o que o Serviço Avulso já constatou.
  assert.doesNotMatch(body, /SocialInBacklog|SocialPending/);
});

test("opens the summary from the dashboard numbers, without mounting the tabs", () => {
  assert.doesNotMatch(dashboard, /forceMount=\{exportingPdf/);
  assert.doesNotMatch(dashboard, /pdf-export-preparing|print-report-heading|createPrintReport/);
  // O "Baixar PDF" junta as duas regiões (08/12/2026), cada uma com os números do painel dela (summaryReportData).
  assert.match(dashboard, /openPrintPreview\(\s*buildSummaryReportBothHtml\(both\.lagosData, both\.lesteData, title\)/);
  // A prévia abre por blob: (08/12/2026), para o botão que troca de folha no PDF das duas regiões funcionar.
  assert.match(printing, /URL\.createObjectURL\(new Blob\(\[html\]/);
  assert.match(printing, /frame\.src = url;/);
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

async function exportWorkbook(extra = {}) {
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
    INTERIOR_CITY_LABELS: Array(12).fill(""),
    // As funções do painel fixam as cidades da região delas antes de contar (as duas regiões ficam abertas).
    activateRegion: () => {},
    region: "lagos",
    showSales: true,
    ...extra,
    model, month: "all", city: "all", front: "all", day: "all", vcgDay: "all", activeTabLabel: "Resumo executivo",
    revenueInsights: { recoverableCases: 2, recoverableRevenue: 250, conversionOpportunity: 1, actions: [], citiesBelowAverage: [] },
    store: { files: [{ name: "Teste.csv", kind: "Atividades", rows: 8, status: "ok", note: "Teste" }] },
    exportableRow: (row) => row,
    // exportExcel() também mapeia model.exportData.termCases com esta
    // função, definida fora do trecho extraído — como exportableRow acima,
    // o vm sandbox precisa do stub porque não inclui o resto do módulo.
    exportableTermCase: (record) => record,
    // A aba grande vira várias (08/12/2026); aqui as abas são pequenas e ficam inteiras.
    excelSheetParts: (name, rows) => [{ name, rows, header: undefined }],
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
  return { book: context.XLSX.read(bytes, { type: "array" }), XLSX: context.XLSX };
}

test("round-trips the Excel export with every tab and numeric matrix totals", async () => {
  const { book, XLSX } = await exportWorkbook();
  const context = { XLSX };
  const expected = ["Resumo", "Insights", "Vendas_Implantacao", "Termos_Resumo", "Cadastro_VCG", "Atividades", "Forms_VCG", "Faturamento_Mes", "Faturamento_Por_Mes_Implantacao", "Faturamento_Consolidado", "Situacao_Implantacoes", "Termos", "Matriz_Termos", "Matriz_Termos_21a20", "Faturamento_Termos", "Outros_Canais", "VCG_Atividades", "VCG_Equipes", "Conciliacao_Faturamento", "Conferencias", "Auditoria"];
  assert.deepEqual(Array.from(book.SheetNames), expected);
  const rows = (sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]);
  assert.equal(rows("Resumo").find((row) => row.Indicador === "Total de vendas").Valor, 37);
  assert.equal(rows("Matriz_Termos").at(-1).Total, 8);
  assert.equal(rows("Matriz_Termos_21a20").at(-1)["Total faturado"], 3);
  assert.equal(rows("Matriz_Termos_21a20").at(-1).Total, 8);
  assert.equal(book.Sheets.Matriz_Termos_21a20.C2.t, "n");
  // A aba do mês inteiro saiu do Excel (14/10/2026, "Pode tirar"): só a do ciclo 21 a 20 fica.
  assert.ok(!book.SheetNames.includes("Matriz_Termos_MesInteiro"));
});

// Pedido do usuário (07/12/2026): "Aplica a mesma regra no Excel da Leste". Na Leste sem venda nem meta de venda no
// período (a tela esconde Vendas), o Excel sai sem as linhas de Vendas do Resumo, sem a parte de Vendas da aba de vendas
// e implantação (que se chama "Implantacao", como a aba do painel) e sem a aba Outros_Canais.
test("the Leste Excel without sales has no Vendas rows, an 'Implantacao' tab and no Outros_Canais tab", async () => {
  const { book, XLSX } = await exportWorkbook({ showSales: false, region: "leste" });
  const names = Array.from(book.SheetNames);
  assert.ok(names.includes("Implantacao"));
  assert.ok(!names.includes("Vendas_Implantacao"));
  assert.ok(!names.includes("Outros_Canais"));
  const rows = (sheet) => XLSX.utils.sheet_to_json(book.Sheets[sheet]);
  const indicadores = rows("Resumo").map((row) => row.Indicador);
  for (const venda of ["Total de vendas", "Venda comercial", "Faturável VCG", "Venda Outros Canais"])
    assert.ok(!indicadores.includes(venda), venda);
  assert.ok(indicadores.includes("Implantação Serviços"));
  assert.ok(indicadores.includes("Termos aplicados"));
  const implantacao = rows("Implantacao");
  assert.ok(implantacao.length > 0);
  assert.ok(implantacao.every((row) => !/Vendas/.test(String(row.Seção))));
  assert.ok(implantacao.some((row) => row.Seção === "Implantação"));
  // As outras abas são as mesmas, na mesma ordem.
  const { book: lagos } = await exportWorkbook();
  assert.deepEqual(
    names,
    Array.from(lagos.SheetNames)
      .filter((name) => name !== "Outros_Canais")
      .map((name) => (name === "Vendas_Implantacao" ? "Implantacao" : name)),
  );
  assert.match(await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8"), /Aplica a mesma regra no\s+Excel da Leste/);
});
