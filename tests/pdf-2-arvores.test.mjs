import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadSummaryReport, loadSummaryTrees, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (14/10/2026): "crie um novo botão "Baixar PDF 2" e nesse pdf os números totais
// de Vendas, Implantações e termos devem vim no formato das árvores que estão nas abas. Vou validar
// com meu gestor, qual pdf fica melhor para compartilhar."
//
// O PDF 1 (o botão "Baixar PDF") NÃO muda: ele voltou à versão anterior ao PR #121 a pedido do
// usuário, que não deu aval para mexer nele. O PDF 2 é uma segunda versão, ao lado: os mesmos
// blocos (Vendas, Implantações, Termos), os mesmos números, com o quadro
// "Resultado" de cada serviço trocado pela árvore do total e uma faixa com as metas separadas.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [dashboard, reportSource, textSource, claude] = await Promise.all([
  read("../app/dashboard-client.tsx"),
  read("../lib/summary-report.ts"),
  read("../lib/summary-text.ts"),
  read("../CLAUDE.md"),
]);
const report = loadSummaryReport();
const mappers = loadSummaryTrees();
const plain = (value) => JSON.parse(JSON.stringify(value));
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const leaf = (label, value, tone) => ({ label, value, tone });
const termLeaves = (v) => [
  leaf("Faturado", v[0], "green"),
  leaf("Aguardando no prazo", v[1], "amber"),
  leaf("Aguardando vencido", v[2], "rose"),
  leaf("Sem Status", v[3], "amber"),
  leaf("Cancelado", v[4], "rose"),
  leaf("Isento", v[5], "slate"),
];
// Árvores no formato do modelo do painel (as mesmas formas de lib/sales-tree.ts,
// lib/implantation-tree.ts e lib/term-tree.ts).
const VENDAS = {
  label: "TOTAL DE VENDAS",
  total: 101,
  commercial: { label: "Venda comercial", value: 85 },
  faturable: {
    label: "Base Faturável",
    value: 16,
    leaves: [
      { label: "Faturadas", value: 2, tone: "green", stages: [] },
      { label: "Social", value: 8, tone: "amber", stages: [] },
      {
        label: "Backlog",
        value: 6,
        tone: "blue",
        stages: [
          { label: "Pendente de Implantação", value: 3 },
          { label: "Pendente de Tratativa", value: 3 },
          { label: "Aguardando faturamento", value: 0 },
        ],
      },
    ],
  },
  otherChannels: { label: "Venda Outros Canais", value: 2 },
};
const IMPLANTACOES = {
  label: "IMPLANTAÇÕES TOTAL",
  total: 160,
  branches: [
    {
      key: "services",
      label: "Serviços",
      value: 54,
      leaves: [
        leaf("Faturadas", 30, "green"),
        leaf("Social", 10, "amber"),
        leaf("Backlog de faturamento", 14, "blue"),
        leaf("Sem cadastro", 0, "rose"),
      ],
    },
    {
      key: "vcg",
      label: "VCG",
      value: 106,
      leaves: [
        leaf("Faturadas", 13, "green"),
        leaf("Social", 21, "amber"),
        leaf("Backlog de faturamento", 0, "blue"),
        leaf("Sem cadastro", 72, "rose"),
      ],
    },
  ],
};
const TERMOS = {
  label: "TERMOS",
  total: 114,
  branches: [
    { key: "services", label: "Serviços", value: 98, leaves: termLeaves([60, 10, 12, 4, 5, 7]) },
    { key: "vcg", label: "VCG", value: 16, leaves: termLeaves([9, 2, 2, 1, 1, 1]) },
  ],
};
const trees = () => ({
  sales: mappers.salesTreeForReport(VENDAS),
  implantation: mappers.treeForReport(IMPLANTACOES),
  terms: mappers.treeForReport(TERMOS, "TERMOS APLICADOS"),
});
const withTrees = (extra = {}) => ({
  ...reportData(extra),
  trees: trees(),
  production: {
    ...reportData().production,
    frontGoals: {
      sales: { services: 253, vcg: 0 },
      implantation: { services: 300, vcg: 243 },
      terms: { services: 200, vcg: 154 },
    },
  },
});

test("the mappers carry the nodes and numbers of the tabs' trees, without the cities", () => {
  const vendas = plain(mappers.salesTreeForReport(VENDAS));
  assert.equal(vendas.label, "TOTAL DE VENDAS");
  assert.equal(vendas.total, 101);
  assert.deepEqual(vendas.branches.map((b) => [b.label, b.value]), [["Venda comercial", 85], ["Base Faturável", 16]]);
  assert.deepEqual(vendas.branches[1].leaves.map((l) => [l.label, l.value]), [["Faturadas", 2], ["Social", 8], ["Backlog", 6]]);
  // As etapas do Backlog ficam embaixo dele; as outras folhas não têm etapas.
  assert.deepEqual(vendas.branches[1].leaves[2].children.map((c) => [c.label, c.value]), [
    ["Pendente de Implantação", 3],
    ["Pendente de Tratativa", 3],
    ["Aguardando faturamento", 0],
  ]);
  assert.equal(vendas.branches[1].leaves[0].children, undefined);
  // A Venda Outros Canais fica à parte, fora do total.
  assert.deepEqual(vendas.apart, { label: "Venda Outros Canais", value: 2, note: "fora do total" });
  // O total é a soma dos ramos (os mesmos números dos cards).
  assert.equal(vendas.branches.reduce((soma, b) => soma + b.value, 0), vendas.total);

  const impl = plain(mappers.treeForReport(IMPLANTACOES));
  assert.equal(impl.label, "IMPLANTAÇÕES TOTAL");
  assert.deepEqual(impl.branches.map((b) => [b.label, b.value]), [["Serviços", 54], ["VCG", 106]]);
  for (const ramo of impl.branches)
    assert.equal(ramo.leaves.reduce((soma, l) => soma + l.value, 0), ramo.value, ramo.label);
  // Os termos usam o nome do card da aba.
  assert.equal(plain(mappers.treeForReport(TERMOS, "TERMOS APLICADOS")).label, "TERMOS APLICADOS");
  assert.equal(plain(mappers.treeForReport(TERMOS)).label, "TERMOS");
});

test("PDF 2 shows the totals of Vendas, Implantações and Termos as trees, with the numbers of the tabs", () => {
  const html = report.buildSummaryReportTreesHtml(withTrees(), "Resumo_Executivo_Arvores");
  const texto = textOf(html);
  // As três raízes com os totais e os ramos que a aba mostra.
  assert.equal((html.match(/class="tree"/g) ?? []).length, 3, "uma árvore por serviço");
  for (const raiz of ["TOTAL DE VENDAS 101", "IMPLANTAÇÕES TOTAL 160", "TERMOS APLICADOS 114"])
    assert.ok(texto.includes(raiz), raiz);
  assert.match(texto, /Venda comercial 85/);
  assert.match(texto, /Base Faturável 16/);
  assert.match(texto, /Faturadas 2 .*Social 8 .*Backlog 6/);
  assert.match(texto, /Pendente de Implantação 3 Pendente de Tratativa 3 Aguardando faturamento 0/);
  assert.match(texto, /Venda Outros Canais 2 fora do total/);
  assert.match(texto, /Serviços 54 .*Faturadas 30 .*Social 10 .*Backlog de faturamento 14 .*Sem cadastro 0/);
  assert.match(texto, /VCG 106 .*Faturadas 13 .*Social 21 .*Backlog de faturamento 0 .*Sem cadastro 72/);
  assert.match(texto, /Serviços 98 .*Faturado 60 .*Aguardando no prazo 10 .*Aguardando vencido 12/);
  assert.match(texto, /VCG 16 .*Faturado 9/);
  // A barra de ações (que não vai para o papel) diz qual versão é; o título impresso é o mesmo do PDF 1.
  assert.match(html, /<strong>Resumo executivo · versão em árvores<\/strong>/);
  assert.match(html, /<h1>Painel Executivo<\/h1>/);
  assert.match(html, /<title>Resumo_Executivo_Arvores<\/title>/);
});

test("PDF 2 keeps the same blocks as PDF 1: no daily matrices and no VCG block (taken out of both on 15/10/2026)", () => {
  const html = report.buildSummaryReportTreesHtml(withTrees(), "t");
  assert.deepEqual([...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Vendas", "Implantações", "Termos"]);
  assert.ok(html.includes("<h3>Termos aplicados por frente de serviço</h3>"));
  // Sem o acompanhamento por dia nem o Cadastro e Venda VCG (pedido do usuário, 15/10/2026).
  assert.doesNotMatch(html, /por dia|Cadastro e Venda VCG|class="mx"/);
  // O faturamento de Implantações e Termos segue em destaque, com o valor TOTAL faturado.
  assert.match(html, /R\$\s204\.061,90/);
  assert.match(html, /R\$\s533\.997,84/);
  // Os mesmos blocos do PDF 1.
  const pdf1 = report.buildSummaryReportHtml(withTrees(), "t");
  assert.deepEqual(
    [...pdf1.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]),
    [...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]),
  );
});

test("PDF 2 swaps the Resultado table for the tree plus the same per-front goals table as PDF 1", () => {
  const html = report.buildSummaryReportTreesHtml(withTrees(), "t");
  // O quadro "Resultado" e a tabela "Situação das implantações finalizadas" têm os mesmos números da
  // árvore; no PDF 2 saem, para a folha ficar em 2 páginas A4.
  assert.doesNotMatch(html, /<h3>Resultado<\/h3>/);
  assert.doesNotMatch(html, /Situação das implantações finalizadas/);
  // O quadro de metas é o Modelo A do PDF 1 (15/10/2026): uma linha por frente e o Total, com
  // Realizado, Meta, A Realizar e A Realizar (%) de cada uma, do Metas.xlsx.
  const quadros = [...html.matchAll(/<table class="goals-only">.*?<\/table>/gs)].map((m) => textOf(m[0]));
  assert.equal(quadros.length, 3, "um quadro por serviço");
  for (const quadro of quadros) assert.match(quadro, /^Frente Realizado Meta A Realizar A Realizar \(%\) /);
  assert.match(quadros[0], /Comercial 215 253 38 15,0% Faturável \(VCG\) 62 0 — — Total 277 253 0 Meta atingida$/);
  assert.match(quadros[1], /Serviços 214 300 86 28,7% VCG 141 243 102 42,0% Total 355 543 188 34,6%$/);
  // Serviços passou da meta (Meta atingida) e a VCG ainda falta 104: o Total é a meta total menos o total
  // realizado, então diz 0 e as linhas não somam o Total (o que passou numa frente abate no Total).
  assert.match(quadros[2], /Serviços 334 200 0 Meta atingida VCG 50 154 104 67,5% Total 384 354 0 Meta atingida$/);
  // O banner das matrizes (meta do mês ÷ dias úteis) saiu junto com as matrizes.
  assert.doesNotMatch(html, /÷ 22 dias úteis/);
});

test("PDF 2 falls back to the Resultado table of PDF 1 when the trees are not given", () => {
  const sem = report.buildSummaryReportTreesHtml(reportData(), "t");
  assert.doesNotMatch(sem, /class="tree"/);
  assert.match(sem, /<h3>Resultado<\/h3>/);
});

test("the trees of PDF 2 do not change PDF 1: it ignores them", () => {
  const sem = report.buildSummaryReportHtml(reportData(), "t");
  const com = report.buildSummaryReportHtml(withTrees(), "t");
  // Mesmos blocos e números; só as metas por frente (já existentes) podem diferir, e aqui as
  // duas entradas têm as mesmas. O que importa: nenhuma árvore entra no PDF 1.
  assert.doesNotMatch(com, /class="tree"/);
  assert.doesNotMatch(com, /versão em árvores/);
  assert.doesNotMatch(com, /goals-only/);
  assert.match(com, /<h3>Resultado<\/h3>/);
  assert.match(com, /Situação das implantações finalizadas/);
  const semFrentes = report.buildSummaryReportHtml({ ...reportData(), trees: trees() }, "t");
  assert.equal(semFrentes, sem, "o PDF 1 é idêntico com ou sem as árvores");
});

test("PDF 2 escapes the labels it receives", () => {
  const html = report.buildSummaryReportTreesHtml(
    {
      ...withTrees(),
      trees: {
        ...trees(),
        sales: mappers.salesTreeForReport({
          ...VENDAS,
          commercial: { label: "<img src=x onerror=alert(1)>", value: 85 },
        }),
      },
    },
    "t",
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("the dashboard has the Baixar PDF 2 button, next to Baixar PDF, reading the same model", () => {
  assert.match(dashboard, /async function exportPdfTrees\(\)/);
  assert.match(dashboard, /buildSummaryReportTreesHtml\(summaryReportData\(\), title\)/);
  assert.match(dashboard, /onClick=\{\(\) => void exportPdfTrees\(\)\}/);
  assert.match(dashboard, /data-pdf-trees-button/);
  assert.match(dashboard, /exportingPdf \? "Preparando PDF\.\.\." : "Baixar PDF 2"/);
  // O botão "Baixar PDF" segue como era, e o PDF 2 vem logo depois dele.
  const um = dashboard.indexOf('"Baixar PDF"}');
  const dois = dashboard.indexOf('"Baixar PDF 2"}');
  assert.ok(um > 0 && dois > um, "PDF 2 depois do PDF");
  // Desde 08/12/2026 o "Baixar PDF" junta o Interior e a Leste (buildSummaryReportBothHtml); o PDF 2 segue de uma região.
  assert.match(dashboard, /buildSummaryReportBothHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.match(dashboard, /buildSummaryReportTreesHtml\(summaryReportData\(\), title\)/);
  // As árvores vêm do modelo do painel (os mesmos números das abas), sem fonte própria.
  // A raiz da árvore de vendas do PDF 2 segue sem a Venda Outros Canais (que soma no total do painel desde 21/10/2026):
  // o quadro de metas embaixo dela é que a soma.
  assert.match(
    dashboard,
    /sales: salesTreeForReport\(\{\s*\.\.\.\(region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\),\s*total: model\.salesTree\.total - model\.salesTree\.otherChannels\.value,\s*otherChannels: \{ \.\.\.model\.salesTree\.otherChannels, value: model\.otherSales \},\s*\}\),/,
  );
  assert.match(dashboard, /implantation: treeForReport\(model\.implantationSummaryTree\),/);
  // A árvore do PDF 2 é a da aba Termos, com o ramo da Recuperação de Cortados (07/12/2026).
  assert.match(dashboard, /terms: treeForReport\(visibleTermTree\(model\.termTree\), "TERMOS APLICADOS"\),/);
  // O texto do WhatsApp não lê as árvores: continua curto.
  assert.doesNotMatch(textSource, /trees|salesTreeForReport|treeForReport/);
  assert.match(reportSource, /export function buildSummaryReportTreesHtml\(/);
});

test("the docs record PDF 2", () => {
  assert.match(claude, /Baixar PDF 2/);
  assert.match(claude, /PDF 1/);
});
