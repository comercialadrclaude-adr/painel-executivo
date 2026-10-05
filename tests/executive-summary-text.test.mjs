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

test("follows the PDF: the same blocks, in the same order", () => {
  const text = buildSummaryText(reportData());
  const html = buildSummaryReportHtml(reportData(), "t");
  const pdfBlocks = [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((match) => match[1].toUpperCase());
  assert.deepEqual(pdfBlocks, [
    "VENDAS",
    "IMPLANTAÇÕES",
    "TERMOS",
    "CADASTRO E VENDA VCG",
  ]);
  // Os títulos do texto são as linhas só em negrito, sem ":".
  const titles = lines(text)
    .filter((item) => /^\*[^*:]+\*$/.test(item))
    .map((item) => item.slice(1, -1));
  assert.deepEqual(titles, ["ACOMPANHAMENTO EXECUTIVO", ...pdfBlocks]);
  // Os filtros ativos e a data aparecem no topo, como no cabeçalho do PDF.
  const [header, filters, generated] = lines(text);
  assert.equal(header, "*ACOMPANHAMENTO EXECUTIVO*");
  assert.equal(filters, "_Período: set/26 · Cidade: Todas as 12 cidades · Frente: Todas as frentes_");
  assert.match(generated, /^_Gerado em 01\/10\/2026.* · 22 dias úteis restantes no mês_$/);
});

test("Vendas: result against the goal, other channels apart from the total, and the goal per business day", () => {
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
    "*Meta por dia útil:* 11,5 (set/26: 253 ÷ 22 dias úteis)",
    // Só a frente com meta ganha linha (a de venda VCG está zerada no Metas.xlsx).
    "_Por frente: Comercial 11,5_",
  ]);
});

test("Implantações: result, total billed value and the situation of each front", () => {
  const impl = lines(block(buildSummaryText(reportData()), "IMPLANTAÇÕES"));
  assert.deepEqual(impl, [
    "*IMPLANTAÇÕES*",
    "*Serviços:* 214",
    "*VCG:* 141",
    "*Total:* 355",
    "*Meta:* 543",
    "*A Realizar:* 188 (34,6%)",
    "*Meta por dia útil:* 24,7 (set/26: 543 ÷ 22 dias úteis)",
    "_Por frente: Serviços 13,6 · VCG 11,0_",
    // O faturamento é o valor TOTAL faturado, o mesmo cartão do PDF.
    "*Valor total faturado:* R$ 204.061,90 (147 lançamentos)",
    "_Situação das implantações finalizadas_",
    "Serviços: 204 implantadas · 115 faturadas (56,4%) · 78 Social (38,2%) · 0 sem cadastro",
    "VCG: 123 implantadas · 20 faturadas (16,3%) · 15 Social (12,2%) · 82 sem cadastro",
    "Total: 327 implantadas · 135 faturadas (41,3%) · 93 Social (28,4%) · 82 sem cadastro",
  ]);
});

test("Termos: result, terms by service front (adding up to the total) and total billed value", () => {
  const terms = lines(block(buildSummaryText(reportData()), "TERMOS"));
  assert.deepEqual(terms, [
    "*TERMOS*",
    "*Serviços:* 334",
    "*VCG:* 50",
    "*Total:* 384",
    "*Meta:* 354",
    "*A Realizar:* 0 (Meta atingida)",
    // A planilha só tem a meta total: nenhuma frente ganha linha.
    "*Meta por dia útil:* 16,1 (set/26: 354 ÷ 22 dias úteis)",
    "_Termos aplicados por frente de serviço_",
    "Fiscalização: 196 (51,0%)",
    "Corte - Religa: 57 (14,8%)",
    "Pós Corte: 47 (12,2%)",
    "VCG Rio Bonito: 46 (12,0%)",
    "Recuperação de Cortados: 25 (6,5%)",
    "Serviços - Comerciais: 7 (1,8%)",
    "Cobrança: 2 (0,5%)",
    "Não mapeada: 4 (1,0%)",
    "Total: 384",
    "_Sem frente cadastrada: RIOVCGVENIN-001_",
    "*Valor total faturado:* R$ 533.997,84 (180 termos faturados)",
  ]);
});

test("the VCG block and the money values carry the same numbers as the PDF", () => {
  const text = buildSummaryText(reportData());
  assert.deepEqual(lines(block(text, "CADASTRO E VENDA VCG")), [
    "*CADASTRO E VENDA VCG*",
    "*O.S. percorridas:* 1.069",
    "*Resultado:* 171",
    "*Efetividade:* 16,0%",
    // O texto segue o PDF: Faturadas e Backlog, sem o "dos quais Social".
    "*Venda faturável VCG:* 62 · 14 faturadas · 1 social · 47 backlog",
  ]);
  // O PDF diz exatamente o mesmo (valores e quantidades).
  const html = buildSummaryReportHtml(reportData(), "t").replace(/<[^>]+>/g, " ");
  for (const value of ["R$ 204.061,90", "R$ 533.997,84", "1.069", "188", "34,6%", "51,0%"])
    assert.ok(html.replace(/ /g, " ").includes(value.replace(/ /g, " ")), `${value} deveria estar no PDF`);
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

test("handles no goal, a reached goal, no terms and a single front without breaking", () => {
  const sem = reportData();
  sem.production.goals.implantation = null;
  sem.daily.implantation.monthGoal = null;
  sem.termsByFront = [];
  sem.termsUnmappedTeams = [];
  sem.implantationFronts = [sem.implantationFronts[0]];
  const text = buildSummaryText(sem);
  const impl = block(text, "IMPLANTAÇÕES");
  // Sem meta no Metas.xlsx não há "A Realizar" nem meta por dia útil.
  assert.match(impl, /\*Meta:\* Sem meta/);
  assert.doesNotMatch(impl, /A Realizar|Meta por dia útil/);
  // Uma frente só: sem linha de Total na situação.
  assert.doesNotMatch(impl, /^Total:/m);
  const terms = block(text, "TERMOS");
  assert.match(terms, /Sem termos aplicados no período\./);
  assert.doesNotMatch(terms, /Sem frente cadastrada/);
  // Singular do faturamento.
  const um = reportData();
  um.billing.implantationLaunches = 1;
  um.billing.termsCount = 1;
  assert.match(buildSummaryText(um), /\(1 lançamento\)/);
  assert.match(buildSummaryText(um), /\(1 termo faturado\)/);
});

test("spreadsheet names never break the text into extra lines", () => {
  const data = reportData();
  data.termsByFront = [{ name: "Fiscalização\nNoturna", count: 5 }];
  data.termsUnmappedTeams = ["RIO  X\n01"];
  const text = buildSummaryText(data);
  assert.match(text, /^Fiscalização Noturna: 5 \(100,0%\)$/m);
  assert.match(text, /_Sem frente cadastrada: RIO X 01_/);
});

test("shares the PDF's number formats and goal rule instead of its own copy", () => {
  // O texto e o PDF importam os mesmos formatadores e a mesma conta de meta.
  assert.match(textModule, /from "\.\/summary-format"/);
  assert.match(reportModule, /from "\.\/summary-format"/);
  assert.match(textModule, /missingToGoal/);
  assert.match(textModule, /goalPerBusinessDay/);
  assert.doesNotMatch(textModule, /toLocaleString\("pt-BR", \{/);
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
