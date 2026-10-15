import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadSummaryReport, loadSummaryText, reportData } from "./support/summary-report-fixture.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
const textModule = await readFile(`${root}/lib/summary-text.ts`, "utf8");
const reportModule = await readFile(`${root}/lib/summary-report.ts`, "utf8");

// "Copiar/Baixar Resumo": o texto que a equipe cola no grupo (WhatsApp) junto
// com o PDF. É a versão em texto do PDF: sai dos MESMOS dados dele
// (summaryReportData), com os mesmos blocos na mesma ordem e os mesmos formatos
// de número — então texto, PDF e cards da tela sempre batem.

const { buildSummaryText: build } = loadSummaryText();
// O formatador de moeda do pt-BR separa "R$" do valor com um espaço que não
// quebra linha; nos testes ele é lido como um espaço comum.
const buildSummaryText = (data) => build(data).replace(/\u00a0/g, " ");
const { buildSummaryReportHtml } = loadSummaryReport();
const lines = (text) => text.split("\n");
// O bloco de um serviço: das linhas do título até o próximo bloco.
const block = (text, title) => {
  const start = text.indexOf(`*${title}*`);
  assert.ok(start >= 0, `bloco ${title} não encontrado`);
  const end = text.indexOf("\n\n", start);
  return text.slice(start, end < 0 ? undefined : end);
};

test("follows the PDF: the same blocks, plus the VCG block that only the text keeps", () => {
  const text = buildSummaryText(reportData());
  const html = buildSummaryReportHtml(reportData(), "t");
  const pdfBlocks = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1].toUpperCase());
  // Desde 15/10/2026 os PDFs não trazem o "Cadastro e Venda VCG" ("Nos pdf, tire o acompanhamento por dia e o
  // Cadastro e Venda VCG"); o texto do WhatsApp não foi pedido e segue com o bloco, na ordem de antes.
  assert.deepEqual(pdfBlocks, ["VENDAS", "IMPLANTAÇÕES", "TERMOS"]);
  // Os títulos do texto são as linhas só em negrito, sem ":".
  const titles = lines(text)
    .filter((item) => /^\*[^*:]+\*$/.test(item))
    .map((item) => item.slice(1, -1));
  assert.deepEqual(titles, ["ACOMPANHAMENTO EXECUTIVO", "VENDAS", "IMPLANTAÇÕES", "TERMOS", "CADASTRO E VENDA VCG"]);
  // Os blocos do PDF são os do texto, na mesma ordem; o texto só tem o do VCG a mais, no fim.
  assert.deepEqual(titles.slice(1, 4), pdfBlocks);
  assert.equal(titles[4], "CADASTRO E VENDA VCG");
  // Os filtros ativos e a data aparecem no topo, como no cabeçalho do PDF.
  const [header, filters, generated] = lines(text);
  assert.equal(header, "*ACOMPANHAMENTO EXECUTIVO*");
  assert.equal(filters, "_Período: set/26 · Cidade: Todas as 12 cidades · Frente: Todas as frentes_");
  assert.match(generated, /^_Gerado em 01\/10\/2026.* · 22 dias úteis restantes no mês_$/);
});

test("Vendas: result against the goal, and the other channels apart from the total only when there are any", () => {
  const sales = lines(block(buildSummaryText(reportData()), "VENDAS"));
  assert.deepEqual(sales, [
    "*VENDAS*",
    "*Comercial:* 215",
    "*Faturável (VCG):* 62",
    "*Total:* 277",
    "*Meta:* 253",
    "*A Realizar:* 0 (Meta atingida)",
    // Outros canais não somam: o total continua 215 + 62.
    "*Outros canais (fora do total):* 17",
  ]);
  // Sem vendas de outros canais, a linha não aparece (zero é só ruído para a diretoria).
  const zero = reportData();
  zero.production.otherChannelSales = 0;
  assert.doesNotMatch(buildSummaryText(zero), /Outros canais/);
});

test("Implantações: result, total billed value and the situation of the total", () => {
  const impl = lines(block(buildSummaryText(reportData()), "IMPLANTAÇÕES"));
  assert.deepEqual(impl, [
    "*IMPLANTAÇÕES*",
    "*Serviços:* 214",
    "*VCG:* 141",
    "*Total:* 355",
    "*Meta:* 543",
    "*A Realizar:* 188 (34,6%)",
    // O faturamento é o valor TOTAL faturado, o mesmo cartão do PDF, sem a quantidade de lançamentos.
    "*Valor total faturado:* R$ 204.061,90",
    // Só o total das frentes: 135 de 327 faturadas, 93 de 327 Social.
    "*Situação das implantações:* 135 faturadas (41,3%) · 93 Social (28,4%) · 82 sem cadastro",
  ]);
});

test("Termos: result and total billed value", () => {
  const terms = lines(block(buildSummaryText(reportData()), "TERMOS"));
  assert.deepEqual(terms, [
    "*TERMOS*",
    "*Serviços:* 334",
    "*VCG:* 50",
    "*Total:* 384",
    "*Meta:* 354",
    "*A Realizar:* 0 (Meta atingida)",
    "*Valor total faturado:* R$ 533.997,84",
  ]);
});

test("the VCG block of the text, and the money values that carry the same numbers as the PDF", () => {
  const text = buildSummaryText(reportData());
  assert.deepEqual(lines(block(text, "CADASTRO E VENDA VCG")), [
    "*CADASTRO E VENDA VCG*",
    "*O.S. percorridas:* 1.069",
    "*Resultado:* 171",
    "*Efetividade:* 16,0%",
  ]);
  // O PDF diz o mesmo nos valores e nas quantidades que ele traz; o bloco do VCG (1.069, 188...) saiu dos PDFs.
  const html = buildSummaryReportHtml(reportData(), "t").replace(/<[^>]+>/g, " ");
  for (const value of ["R$ 204.061,90", "R$ 533.997,84", "34,6%", "41,3%", "28,4%"])
    assert.ok(html.replace(/\u00a0/g, " ").includes(value), `${value} deveria estar no PDF`);
  assert.doesNotMatch(html, /Cadastro e Venda VCG|O\.S\. percorridas/);
});

test("is short: only the main, with none of the analyst's detail", () => {
  // Pedido do usuário (09/10/2026): "Coloque no resumo e no pdf somente o principal de forma que meu
  // Diretor entenda e não perca tempo com informações sem serventia para ele."
  const text = buildSummaryText(reportData());
  // Antes eram cerca de 50 linhas com os mesmos dados; agora são 29 (3 do cabeçalho e 26 dos blocos).
  assert.ok(lines(text).filter(Boolean).length <= 30, "o resumo deveria ser curto");
  // A meta por dia útil, os termos por frente de serviço, a situação de cada frente, a quantidade de
  // lançamentos e de termos faturados, e a venda faturável aberta em caixinhas ficam no painel.
  assert.doesNotMatch(text, /Meta por dia útil|Por frente|dias úteis\)/);
  assert.doesNotMatch(text, /Termos aplicados por frente|Fiscalização|Sem frente cadastrada/);
  assert.doesNotMatch(text, /^(Serviços|VCG): \d+ implantadas/m);
  assert.doesNotMatch(text, /lançamentos?|termos? faturados?/);
  assert.doesNotMatch(text, /Venda faturável VCG|backlog/i);
});

test("uses 'A Realizar', has no Equipes and none of the old lines the PDF dropped", () => {
  const text = buildSummaryText(reportData());
  assert.doesNotMatch(text, /Falta/);
  assert.doesNotMatch(text, /Equipes/);
  // O PDF só traz o faturamento TOTAL; o do mês e o "Total Social" soltos ficaram de fora.
  assert.doesNotMatch(text, /Neste Mês|Deste Mês|Total Social|Total Termos/);
  // Oportunidades e plano de ação saiu do PDF, então também não está no texto.
  assert.doesNotMatch(text, /OPORTUNIDADES|Receita destravável|Resultados VCG a mais/);
});

test("handles no goal, a reached goal and a single front without breaking", () => {
  const sem = reportData();
  sem.production.goals.implantation = null;
  sem.implantationFronts = [sem.implantationFronts[0]];
  const text = buildSummaryText(sem);
  const impl = block(text, "IMPLANTAÇÕES");
  // Sem meta no Metas.xlsx não há "A Realizar".
  assert.match(impl, /\*Meta:\* Sem meta/);
  assert.doesNotMatch(impl, /A Realizar/);
  // Uma frente só: a situação é a dela (115 de 204 = 56,4%; 78 de 204 = 38,2%).
  assert.match(impl, /\*Situação das implantações:\* 115 faturadas \(56,4%\) · 78 Social \(38,2%\) · 0 sem cadastro/);
  // Sem nenhuma frente (nada implantado), a linha de situação some.
  const nenhuma = reportData();
  nenhuma.implantationFronts = [];
  assert.doesNotMatch(buildSummaryText(nenhuma), /Situação das implantações/);
  // Sem implantação, a porcentagem não vira divisão por zero.
  const zero = reportData();
  zero.implantationFronts = [{ name: "Serviços", implanted: 0, billed: 0, social: 0, withoutRegistration: 0 }];
  assert.match(buildSummaryText(zero), /\*Situação das implantações:\* 0 faturadas · 0 Social · 0 sem cadastro/);
});

test("spreadsheet names never break the text into extra lines", () => {
  const data = reportData();
  data.filters = ["Período: set/26", "Cidade: Rio\nBonito  e   Região"];
  const text = buildSummaryText(data);
  assert.match(text, /^_Período: set\/26 · Cidade: Rio Bonito e Região_$/m);
});

test("shares the PDF's number formats and goal rule instead of its own copy", () => {
  // O texto e o PDF importam os mesmos formatadores e a mesma conta de meta.
  assert.match(textModule, /from "\.\/summary-format"/);
  assert.match(reportModule, /from "\.\/summary-format"/);
  assert.match(textModule, /missingToGoal/);
  assert.doesNotMatch(textModule, /toLocaleString\("pt-BR", \{/);
  // O texto é o resumo curto (pedido do usuário, 09/10/2026): não leva a meta por dia útil nem
  // a matriz por dia. O PDF voltou à versão anterior (pedido do usuário, 14/10/2026) e as leva.
  assert.doesNotMatch(textModule, /goalPerBusinessDay|daily-matrix/);
});

test("feeds the summary from the same data as the PDF", () => {
  const start = dashboard.indexOf("function executiveSummaryText() {");
  assert.ok(start > 0, "executiveSummaryText() not found");
  const end = dashboard.indexOf("\n  }\n", start) + 5;
  const body = dashboard.slice(start, end);
  assert.match(body, /buildSummaryText\(summaryReportData\(\)\)/);
  // Nenhum campo do modelo copiado à mão: a fonte do texto é a do PDF.
  assert.doesNotMatch(body, /model\./);
  assert.doesNotMatch(dashboard, /function buildExecutiveSummaryText/);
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
