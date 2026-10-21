import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (21/10/2026), depois de uma varredura de todas as abas com prévia antes × depois: "Pode fazer
// os seguros. Não mexa no pdf."
//
// Os itens seguros: (1) o plural "implantações"; (2) a tabela compacta de metas na Resumo, com os gráficos por
// frente recolhidos; (3) as linhas dos gráficos mensais retas e o mês em andamento marcado como parcial; (4) "A
// realizar" no lugar de "Faltam"; (5) o layout dos cards da aba Cadastro - VCG; (6) o texto livre raro do Forms
// agrupado em "Outros" na tela. As remoções (Percentual por frente, rankings por cidade, tabela duplicada de
// equipes) NÃO foram feitas: dependem de decisão do usuário.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, claude, readme, arquitetura] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("CLAUDE.md"),
  read("README.md"),
  read("ARQUITETURA.md"),
]);

const h = loadDashboardHelpers([
  "goalTableRows",
  "groupFreeTextFormServices",
  "trendMonthLabel",
  "currentMonthKey",
  "monthKey",
  "monthLabel",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------------------------------------------------
// A tabela de metas
// ---------------------------------------------------------------------------------------------------------

const card = (indicator, front, label, actual, goal) => ({
  label, indicator, front, actual, goal, percentage: goal ? actual / goal : null,
});
const CARDS = [
  card("venda", "Comercial", "Vendas · Comercial", 93, 200),
  card("venda", "VCG", "Vendas · VCG", 21, 80),
  card("implantacao", "Serviços", "Implantações · Serviços", 0, 253),
  card("implantacao", "VCG", "Implantações · VCG", 134, 290),
  card("termos", "Serviços", "Termos · Serviços", 5, null),
  card("termos", "VCG", "Termos · VCG", 8, 56),
];
const TOTALS = { venda: 280, implantacao: 543, termos: 56 };

test("a tabela de metas traz cada frente e, ao fim de cada indicador, o Total (meta total × soma do realizado)", () => {
  const rows = plain(h.goalTableRows(CARDS, TOTALS, true));
  assert.deepEqual(
    rows.map((row) => [row.label, row.actual, row.goal, row.isTotal]),
    [
      ["Vendas · Comercial", 93, 200, false],
      ["Vendas · VCG", 21, 80, false],
      ["Vendas · Total", 114, 280, true],
      ["Implantações · Serviços", 0, 253, false],
      ["Implantações · VCG", 134, 290, false],
      ["Implantações · Total", 134, 543, true],
      ["Termos · Serviços", 5, null, false],
      ["Termos · VCG", 8, 56, false],
      ["Termos · Total", 13, 56, true],
    ],
  );
  const total = rows.find((row) => row.label === "Vendas · Total");
  assert.equal(total.percentage, 114 / 280);
  assert.equal(rows.find((row) => row.label === "Termos · Serviços").percentage, null, "sem meta fica sem %");
});

test("com uma frente filtrada não há linha de Total, e um Total que já vem pronto é mantido", () => {
  const semTotal = plain(h.goalTableRows(CARDS.slice(0, 1), TOTALS, false));
  assert.deepEqual(semTotal.map((row) => row.isTotal), [false]);
  const comTotalDoModelo = [...CARDS.slice(0, 2), card("venda", "Total", "Vendas · Total", 114, 280)];
  const rows = plain(h.goalTableRows(comTotalDoModelo, TOTALS, true));
  assert.deepEqual(rows.map((row) => row.label), ["Vendas · Comercial", "Vendas · VCG", "Vendas · Total"]);
  assert.equal(rows.filter((row) => row.isTotal).length, 1, "o Total do modelo não é somado de novo");
  // Uma frente só no indicador (por exemplo, com filtro) não ganha Total sintético.
  assert.equal(plain(h.goalTableRows(CARDS.slice(0, 1), TOTALS, true)).some((row) => row.isTotal), false);
});

// ---------------------------------------------------------------------------------------------------------
// "Outros" do Forms
// ---------------------------------------------------------------------------------------------------------

const item = (name, value, uniqueMatriculas = null) => ({ name, value, uniqueMatriculas });

test("o texto livre raro do Forms vira 'Outros'; o conhecido e o texto livre frequente ficam como estão", () => {
  const itens = [
    item("Faturável", 56, 56),
    item("Alteração de Economia", 38),
    item("Ajuste de Contato", 23),
    item("Categoria Nova Que Se Repete", 9), // texto livre frequente: pode ser uma categoria nova, segue visível
    item("Hd Implantado Não Seria O Que Está Na Os", 1),
    item("Outro Texto Digitado", 2),
  ];
  const copia = plain(itens);
  const agrupado = plain(h.groupFreeTextFormServices(itens));
  assert.deepEqual(plain(itens), copia, "não altera a lista de entrada");
  assert.deepEqual(
    agrupado.map((x) => [x.name, x.value]),
    [
      ["Faturável", 56],
      ["Alteração de Economia", 38],
      ["Ajuste de Contato", 23],
      ["Categoria Nova Que Se Repete", 9],
      ["Outros (2 respostas diferentes)", 3],
    ],
  );
  assert.equal(agrupado.find((x) => x.name === "Faturável").uniqueMatriculas, 56, "o Faturável não perde as matrículas únicas");
  assert.equal(agrupado.at(-1).uniqueMatriculas, null);
});

test("uma única resposta rara fica no singular e, sem nenhuma rara, a lista volta como veio", () => {
  const um = plain(h.groupFreeTextFormServices([item("Negociação", 7), item("Texto Solto", 1)]));
  assert.equal(um.at(-1).name, "Outros (1 resposta diferente)");
  const lista = [item("Negociação", 7), item("Troca de Titularidade", 7)];
  assert.equal(h.groupFreeTextFormServices(lista), lista, "mesma lista, sem cópia");
});

// ---------------------------------------------------------------------------------------------------------
// Mês em andamento
// ---------------------------------------------------------------------------------------------------------

test("o mês corrente aparece como parcial nos gráficos mensais e os meses fechados não", () => {
  const agora = h.monthKey(new Date());
  assert.equal(h.currentMonthKey(), agora);
  assert.equal(h.trendMonthLabel(agora), `${h.monthLabel(agora)} (parcial)`);
  assert.equal(h.trendMonthLabel("2025-01"), "jan/25");
});

// ---------------------------------------------------------------------------------------------------------
// A tela
// ---------------------------------------------------------------------------------------------------------

test("o plural de 'implantação' é 'implantações' (não 'implantaçãoões')", () => {
  assert.doesNotMatch(dashboard, /implantação\$\{[^}]*"ões"\}/);
  const plurais = dashboard.match(/implantaç\$\{[^}]*\? "ão" : "ões"\}/g) ?? [];
  assert.equal(plurais.length, 2, "os dois lugares (Insights e nota da VCG)");
});

test("a Resumo traz a tabela de metas, depois o gráfico único e os gráficos por frente recolhidos", () => {
  const painel = dashboard.slice(
    dashboard.indexOf("Metas e realizado por frente"),
    dashboard.indexOf('title="Situação de faturamento das implantações"'),
  );
  const tabela = painel.indexOf("data-goal-table");
  const grafico = painel.indexOf("data={model.salesImplantationTrend}");
  const recolhido = painel.indexOf("data-goal-evolution");
  assert.ok(tabela > 0 && tabela < grafico && grafico < recolhido, "tabela → gráfico → evolução recolhida");
  assert.match(painel, /<details className="[^"]*" data-goal-evolution>/, "recolhido por padrão (sem 'open')");
  assert.doesNotMatch(painel, /<details[^>]*\bopen\b/);
  assert.match(painel, /Evolução mês a mês por frente/);
  for (const coluna of ["Frente", "Realizado", "Meta", "A realizar", "% da meta"]) {
    assert.match(painel, new RegExp(`>${coluna.replace("%", "%")}</th>`), coluna);
  }
  // Os gráficos por frente continuam existindo, dentro do recolhido.
  assert.match(painel.slice(recolhido), /goalGrad-\$\{indicator\}-\$\{goalFrontName\}/);
});

test("o painel diz 'A realizar' (como o PDF) e não 'Faltam'", () => {
  assert.match(dashboard, /`A realizar: \$\{brNumber\(goal - actual\)\} para atingir a meta\.`/);
  assert.doesNotMatch(dashboard, /Faltam \$\{brNumber/);
});

test("os gráficos mensais usam linhas retas e marcam o mês em andamento", () => {
  assert.doesNotMatch(dashboard, /type="monotone"/, "nenhuma curva suavizada");
  assert.equal((dashboard.match(/tickFormatter=\{trendMonthLabel\}/g) ?? []).length, 2, "os dois gráficos mensais da Resumo");
  assert.equal((dashboard.match(/<ReferenceLine/g) ?? []).length, 2);
  assert.match(dashboard, /ReferenceLine,\n  ResponsiveContainer,/, "importado do recharts");
});

test("na aba Cadastro - VCG os cards pequenos ficam empilhados à esquerda e a Base Faturável larga à direita", () => {
  const aba = dashboard.slice(
    dashboard.lastIndexOf('value="vcg"\n'),
    dashboard.indexOf('title="Produtividade e efetividade por equipe"'),
  );
  assert.ok(aba.length > 1000, "achei a aba");
  assert.match(aba, /<div className="grid gap-3 lg:grid-cols-\[minmax\(0,1fr\)_minmax\(0,1\.8fr\)\]" data-vcg-top>/);
  assert.doesNotMatch(aba, /dashboard-kpi-grid/, "a grade de 4 colunas iguais saiu");
  const ordem = ["O.S. percorridas", "Resultados do Forms", "Efetividade", "Base Faturável"].map((nome) =>
    aba.search(new RegExp(`label="${nome.replace(".", "\\.")}"`)),
  );
  assert.ok(ordem.every((i) => i > 0), "os quatro cards continuam");
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "as três métricas antes da Base Faturável");
  assert.match(aba, /grid content-start gap-3/);
});

test("o Excel segue com todas as respostas do Forms; só a tela agrupa o texto livre", () => {
  assert.match(dashboard, /function groupFreeTextFormServices</, "a função existe");
  assert.equal((dashboard.match(/groupFreeTextFormServices\(/g) ?? []).length, 1, "uma única chamada, na tela");
  assert.match(dashboard, /\.\.\.model\.formServicesVisible\.map\(\(item\) => \(\{/, "o Excel lê a lista inteira");
});

// ---------------------------------------------------------------------------------------------------------
// O PDF não mudou
// ---------------------------------------------------------------------------------------------------------

test("o PDF, o texto do resumo e o que os alimenta não dependem de nada desta mudança", async () => {
  const novos = /groupFreeTextFormServices|goalTableRows|trendMonthLabel|currentMonthKey|KNOWN_FORM_TYPES|data-goal-table|data-vcg-top/;
  for (const arquivo of [
    "lib/summary-report.ts",
    "lib/summary-text.ts",
    "lib/summary-format.ts",
    "lib/summary-trees.ts",
    "lib/print-dashboard.ts",
  ]) {
    assert.doesNotMatch(await read(arquivo), novos, arquivo);
  }
  const inicio = dashboard.indexOf("function summaryReportData");
  const dados = dashboard.slice(inicio, inicio + 20000);
  assert.ok(inicio > 0 && dados.length > 1000, "achei summaryReportData");
  assert.doesNotMatch(dados, novos, "summaryReportData");
  // O PDF segue com a palavra "A Realizar" (e nunca "Falta").
  assert.match(await read("lib/summary-report.ts"), /A Realizar/);
});

test("a mudança visível sobe o APP_BUILD e está explicada nos documentos", () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Melhorias de leitura \(21\/10\/2026\)/);
  assert.match(claude, /Não mexa no pdf/);
  assert.match(readme, /Melhorias de leitura/);
  assert.match(arquitetura, /tabela de metas/i);
});
