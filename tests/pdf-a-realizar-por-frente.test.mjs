import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, loadSummaryText, loadSummaryTrees, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (15/10/2026), com o print do quadro Resultado de Vendas do PDF (Comercial 93,
// Faturável (VCG) 21, Total 114, metas 295 / 80 / 375, A Realizar 261, 69,6%): "Me mostre um modelo que
// separa o que falta para atingir a meta de cada um. Aqui está tudo junto." Ele escolheu o Modelo A
// ("Esse! Pode implementar nos dois PDF"): uma linha por frente e uma para o Total, com Realizado,
// Meta, A Realizar e A Realizar (%) de cada uma. O "Outros canais" fica numa linha embaixo.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [reportSource, claude, readme] = await Promise.all([
  read("../lib/summary-report.ts"),
  read("../CLAUDE.md"),
  read("../README.md"),
]);
const report = loadSummaryReport();
const text = loadSummaryText();
const trees = loadSummaryTrees();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// Os números do print: Vendas 93 + 21 = 114 de 295 + 80 = 375 (faltam 261 = 202 + 59).
const base = reportData();
const doPrint = (extra = {}) =>
  reportData({
    production: {
      ...base.production,
      sales: { services: 93, vcg: 21, total: 114 },
      otherChannelSales: 2,
      goals: { ...base.production.goals, sales: 375 },
      frontGoals: { ...base.production.frontGoals, sales: { services: 295, vcg: 80 } },
      ...extra,
    },
  });
// O quadro Resultado de um serviço (a primeira tabela depois do título), em texto.
const quadro = (html, nome) => {
  const inicio = html.indexOf(`<h2>${nome}</h2>`);
  const abre = html.indexOf("<table", inicio);
  return textOf(html.slice(abre, html.indexOf("</table>", abre)));
};

test("separates what is missing to the goal of each front, as in the model the user chose", () => {
  const html = report.buildSummaryReportHtml(doPrint(), "t");
  assert.equal(
    quadro(html, "Vendas"),
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Total 114 375 261 69,6%",
  );
  // As frentes somam o Total: 93 + 21 = 114, 295 + 80 = 375 e 202 + 59 = 261.
  assert.equal(93 + 21, 114);
  assert.equal(295 + 80, 375);
  assert.equal(375 - 114, 202 + 59);
  // A linha Total é a última e vem marcada (negrito e traço em cima).
  assert.match(html, /<tr class="total"><td>Total<\/td><td class="n">114<\/td><td class="n goal">375<\/td><td class="n v">261<\/td><td class="n">69,6%<\/td><\/tr>/);
  // O "Outros canais" não é de nenhuma frente nem do total: fica numa linha embaixo do quadro.
  assert.match(html, /<\/table><p class="outros">Outros canais: <b>2<\/b> · fora do total<\/p>/);
  // O quadro de antes (uma linha, "A Realizar" único e as metas em colunas) não volta.
  assert.doesNotMatch(html, /goals-split|<th class="n sep">|Meta<small>/);
});

test("the three blocks have the same table, and only Vendas has the Outros canais line", () => {
  const html = report.buildSummaryReportHtml(doPrint(), "t");
  assert.equal((html.match(/<h3>Resultado<\/h3><table>/g) ?? []).length, 3);
  for (const nome of ["Vendas", "Implantações", "Termos"])
    assert.match(quadro(html, nome), /^Frente Realizado Meta A Realizar A Realizar \(%\) .* Total \d+ /, nome);
  assert.equal((html.match(/Outros canais/g) ?? []).length, 1);
  // A primeira coluna diz as frentes certas de cada serviço.
  assert.match(quadro(html, "Implantações"), /^Frente Realizado Meta A Realizar A Realizar \(%\) Serviços 214 .* VCG 141 /);
  assert.match(quadro(html, "Termos"), /^Frente Realizado Meta A Realizar A Realizar \(%\) Serviços 334 .* VCG 50 /);
});

test("a front without goal says Sem meta, a zero goal shows 0, and neither has anything to realize", () => {
  const semVcg = report.buildSummaryReportHtml(
    doPrint({ frontGoals: { ...base.production.frontGoals, sales: { services: 295, vcg: null } } }),
    "t",
  );
  assert.match(quadro(semVcg, "Vendas"), /Comercial 93 295 202 68,5% Faturável \(VCG\) 21 Sem meta — — Total 114 375 261 69,6%$/);
  const zero = report.buildSummaryReportHtml(
    doPrint({ frontGoals: { ...base.production.frontGoals, sales: { services: 295, vcg: 0 } } }),
    "t",
  );
  assert.match(quadro(zero, "Vendas"), /Faturável \(VCG\) 21 0 — — Total/);
  // Sem nenhuma meta por frente (a planilha só com o total do indicador), as duas dizem Sem meta e o Total
  // segue completo.
  const soTotal = report.buildSummaryReportHtml(
    doPrint({ frontGoals: { ...base.production.frontGoals, sales: { services: null, vcg: null } } }),
    "t",
  );
  assert.match(quadro(soTotal, "Vendas"), /Comercial 93 Sem meta — — Faturável \(VCG\) 21 Sem meta — — Total 114 375 261 69,6%$/);
  // Sem meta total, o Total diz Sem meta.
  const semTotal = report.buildSummaryReportHtml(doPrint({ goals: { ...base.production.goals, sales: null } }), "t");
  assert.match(quadro(semTotal, "Vendas"), /Total 114 Sem meta — —$/);
});

test("a front above its goal says Meta atingida, and the Total stays the total goal minus the total realized", () => {
  // Comercial 300 de 295 (atingida) e Faturável 21 de 80 (faltam 59); Total 321 de 375 (faltam 54).
  const html = report.buildSummaryReportHtml(
    doPrint({ sales: { services: 300, vcg: 21, total: 321 } }),
    "t",
  );
  assert.match(
    quadro(html, "Vendas"),
    /Comercial 300 295 0 Meta atingida Faturável \(VCG\) 21 80 59 73,8% Total 321 375 54 14,4%$/,
  );
  // O que passou numa frente abate no Total (como o painel conta): as linhas (0 + 59) somam mais que o Total (54).
  assert.equal(375 - 321, 54);
  assert.notEqual(0 + 59, 54);
});

test("PDF 2 draws the same table under the tree, without the Outros canais line (the tree already has it)", () => {
  const dados = {
    ...doPrint(),
    trees: {
      sales: trees.salesTreeForReport({
        label: "TOTAL DE VENDAS",
        total: 114,
        commercial: { label: "Venda comercial", value: 93 },
        faturable: { label: "Base Faturável", value: 21, leaves: [{ label: "Faturadas", value: 21, tone: "green", stages: [] }] },
        otherChannels: { label: "Venda Outros Canais", value: 2 },
      }),
      implantation: trees.treeForReport({ label: "IMPLANTAÇÕES TOTAL", total: 355, branches: [] }),
      terms: trees.treeForReport({ label: "TERMOS", total: 384, branches: [] }, "TERMOS APLICADOS"),
    },
  };
  const html = report.buildSummaryReportTreesHtml(dados, "t");
  const quadros = [...html.matchAll(/<table class="goals-only">.*?<\/table>/gs)].map((m) => textOf(m[0]));
  assert.equal(quadros.length, 3);
  assert.equal(
    quadros[0],
    "Frente Realizado Meta A Realizar A Realizar (%) Comercial 93 295 202 68,5% Faturável (VCG) 21 80 59 73,8% Total 114 375 261 69,6%",
  );
  // As mesmas linhas do PDF 1 (só o número fora do total fica de fora: ele já está na árvore).
  assert.equal(quadros[0], quadro(report.buildSummaryReportHtml(dados, "t"), "Vendas"));
  assert.doesNotMatch(html, /<p class="outros">/);
  assert.match(textOf(html), /Venda Outros Canais 2 fora do total/);
  // O quadro do PDF 2 é mais baixo (letra e espaços menores) para a folha seguir em 2 páginas A4.
  assert.match(reportSource, /table\.goals-only th, table\.goals-only td \{ padding: 1px 6px; line-height: 1\.25; \}/);
  assert.match(reportSource, /table\.goals-only td \{ font-size: 10px; \}/);
});

test("PDF 2: the Outros canais card and the goals table go all the way to the end of the block border", () => {
  // Pedido do usuário (15/10/2026), com o print do rodapé da árvore de Vendas no PDF 2: "Ajuste essas partes
  // até o final da borda". O quadro parava em 480 px e deixava um vazio à direita; agora ele ocupa o resto
  // da largura do bloco e o cartão do número fora do total tem a mesma altura do quadro.
  assert.doesNotMatch(reportSource, /max-width: 480px/);
  assert.match(reportSource, /table\.goals-only \{ width: auto; flex: 1; margin: 0; \}/);
  assert.match(reportSource, /\.t-foot \{ display: flex; align-items: stretch; gap: 14px; margin-top: 4px; \}/);
  assert.match(reportSource, /\.t-apart \{ flex: 0 0 auto; display: flex; flex-direction: column; justify-content: center;/);
});

test("the WhatsApp text stays short and does not take the per-front A Realizar", () => {
  const texto = text.buildSummaryText(doPrint());
  assert.doesNotMatch(texto, /Frente Realizado|A Realizar \(%\)/);
  // A linha "A Realizar" do texto continua sendo a do total, como era.
  assert.match(texto, /\*A Realizar:\* 261 \(69,6%\)/);
});

test("the docs record the model", () => {
  assert.match(claude, /Modelo A/);
  assert.match(claude, /uma linha por frente/);
  assert.match(readme, /uma linha por frente/);
});
