import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";
import { appRow, codedKey, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (21/10/2026), depois de mudanças feitas por outra conta no painel:
//
// 1) "Faltou vendas de outros canais" na tabela "Metas e realizado por frente" da Resumo: a linha entra
//    (meta de Outros canais do Metas.xlsx × O.S. do Atendimento). Primeiro ela ficava FORA do Total de vendas;
//    no mesmo dia o usuário pediu "Pode juntar vendas de outros canais nos totais igual ao pdf" e ela passou a
//    ser uma linha comum que soma no Total (Comercial + Faturável (VCG) + Outros canais).
// 2) "Pode tirar essas legendas": os três cards de produção da Resumo (Total de vendas, Implantações e
//    Termos aplicados) ficam sem a legenda abaixo do número.
// 3) "Termos que nunca vão faturar": as 8 O.S. do Excel "Termos que não faturam" saem da fila faturável
//    (entram como termo isento, com motivo próprio) para não irem mais à comissão.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, nonBilling, serviceFrontsSource, claude, readme] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("lib/non-billing-terms.ts"),
  read("lib/service-fronts.ts"),
  read("CLAUDE.md"),
  read("README.md"),
]);
// buildTermCases usa termFrontForTeam, que o painel importa de lib/service-fronts.ts.
const serviceFronts = (() => {
  const contexto = vm.createContext({ exports: {}, require: () => ({ codedKey }) });
  vm.runInContext(
    ts.transpileModule(serviceFrontsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    contexto,
  );
  return contexto.exports;
})();
const h = loadDashboardHelpers(
  ["norm", "goalTableRows", "attendanceClosingMonth", "buildTermCases", "COMMISSION_NON_BILLING_REASON"],
  { termFrontForTeam: serviceFronts.termFrontForTeam },
);
const plain = (value) => JSON.parse(JSON.stringify(value));

// ---------------------------------------------------------------------------------------------------------
// 1) Venda Outros Canais na tabela de metas
// ---------------------------------------------------------------------------------------------------------

const card = (indicator, front, label, actual, goal, extra = {}) => ({
  label, indicator, front, actual, goal, percentage: goal ? actual / goal : null, ...extra,
});
const VENDAS = [
  card("venda", "Comercial", "Vendas · Comercial", 142, 200),
  card("venda", "VCG", "Vendas · VCG", 55, 80),
  card("venda", "Outros canais", "Vendas · Outros canais", 5, 15),
  card("implantacao", "Serviços", "Implantações · Serviços", 107, 215),
  card("implantacao", "VCG", "Implantações · VCG", 155, 270),
];
const TOTALS = { venda: 295, implantacao: 485 };

test("the goals table lists Venda Outros Canais as a front like the others, and the Vendas total sums it", () => {
  const rows = plain(h.goalTableRows(VENDAS, TOTALS, true));
  assert.deepEqual(
    rows.map((row) => [row.label, row.actual, row.goal, row.isTotal]),
    [
      ["Vendas · Comercial", 142, 200, false],
      ["Vendas · VCG", 55, 80, false],
      ["Vendas · Outros canais", 5, 15, false],
      // O Total de vendas soma as três frentes: 142 + 55 + 5 = 202 contra a meta total de 295 (200 + 80 + 15).
      ["Vendas · Total", 202, 295, true],
      ["Implantações · Serviços", 107, 215, false],
      ["Implantações · VCG", 155, 270, false],
      ["Implantações · Total", 262, 485, true],
    ],
  );
  assert.equal(rows.find((row) => row.front === "Outros canais").percentage, 5 / 15);
});

test("a Total that already comes from the model is kept, after the fronts", () => {
  const comTotal = [
    VENDAS[0],
    VENDAS[1],
    VENDAS[2],
    card("venda", "Total", "Vendas · Total", 202, 295),
  ];
  const rows = plain(h.goalTableRows(comTotal, TOTALS, true));
  assert.deepEqual(rows.map((row) => row.label), [
    "Vendas · Comercial",
    "Vendas · VCG",
    "Vendas · Outros canais",
    "Vendas · Total",
  ]);
  assert.equal(rows.filter((row) => row.isTotal).length, 1);
});

test("without a goal for Outros canais the row still shows, with no meta", () => {
  const semMeta = [VENDAS[0], VENDAS[1], card("venda", "Outros canais", "Vendas · Outros canais", 5, null)];
  const outros = plain(h.goalTableRows(semMeta, TOTALS, true)).find((row) => row.front === "Outros canais");
  assert.equal(outros.goal, null);
  assert.equal(outros.percentage, null);
  assert.equal(outros.actual, 5);
});

test("Outros canais alone in a group does not create a Total, and the tables of the other indicators are unchanged", () => {
  const sozinha = plain(h.goalTableRows([VENDAS[2]], TOTALS, true));
  assert.deepEqual(sozinha.map((row) => row.isTotal), [false]);
  // Sem Outros canais, as tabelas de antes (testes de melhorias-de-leitura) seguem iguais.
  const antes = plain(h.goalTableRows(VENDAS.slice(0, 2), TOTALS, true));
  assert.deepEqual(antes.map((row) => row.label), ["Vendas · Comercial", "Vendas · VCG", "Vendas · Total"]);
});

test("the monthly model counts the Atendimento by the closing month and adds Outros canais to salesTotal", () => {
  // O mês é o de encerramento da O.S.: o mesmo da Venda Outros Canais do card.
  const linha = (data) => appRow(h, { "DATA DE ENCERRAMENTO": data });
  assert.equal(h.attendanceClosingMonth(linha("16/10/2026")), "2026-10");
  assert.equal(h.attendanceClosingMonth(linha("30/09/2026")), "2026-09");
  assert.equal(h.attendanceClosingMonth(appRow(h, {})), "");
  // O card (otherRows) e a evolução mensal (salesOther) usam a mesma função.
  assert.match(dashboard, /const key = attendanceClosingMonth\(row\);/);
  assert.match(dashboard, /\(row\) => attendanceClosingMonth\(row\) === key,/);
  assert.match(dashboard, /salesTotal: salesCommercial \+ salesVcg \+ salesOther,/);
  // A definição entra depois da VCG, como uma frente comum (já não há frente "fora do total"), e lê a meta
  // "Outros canais" do Metas.xlsx.
  assert.match(
    dashboard,
    /label: "Vendas · Outros canais",\s*indicator: "venda",\s*front: "Outros canais",\s*actual: "salesOther",\s*\},/,
  );
  assert.doesNotMatch(dashboard, /outsideTotal/);
});

// ---------------------------------------------------------------------------------------------------------
// 2) Sem legendas nos três cards da Resumo
// ---------------------------------------------------------------------------------------------------------

test("the three production cards of the Resumo have no legend", () => {
  const inicio = dashboard.indexOf('data-print-title="1. Resumo Executivo"');
  const resumo = dashboard.slice(inicio, dashboard.indexOf('data-print-title="2. Insights e oportunidades"', inicio));
  // Três cards (dois na Leste sem venda no período, 07/12/2026).
  const cartoes = resumo.slice(resumo.indexOf('data-cards={showSales ? "3" : "2"}'), resumo.indexOf('data-cards="2"'));
  assert.ok(cartoes.length > 0);
  for (const rotulo of ["Total de vendas", "Implantações", "Termos aplicados"])
    assert.ok(cartoes.includes(`label="${rotulo}"`), rotulo);
  assert.doesNotMatch(cartoes, /note=/);
  assert.doesNotMatch(cartoes, /Outros \$\{|fora do total|histórico ajustado/);
});

// ---------------------------------------------------------------------------------------------------------
// 3) Termos que não faturam
// ---------------------------------------------------------------------------------------------------------

// As 8 O.S. do Excel que o usuário mandou ("Nº O.S." e "Matrícula", na ordem da planilha).
const DO_EXCEL = [
  ["9000001", "109000052"],
  ["9000002", "109000006"],
  ["9000003", "109000008"],
  ["9000004", "109000009"],
  ["9000005", "109000002"],
  ["9000006", "109000001"],
  ["9000007", "109000004"],
  ["9000008", "109000018"],
];

const lib = (() => {
  const contexto = vm.createContext({ exports: {}, require: () => ({ codedKey }) });
  vm.runInContext(
    ts.transpileModule(nonBilling, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    contexto,
  );
  return contexto.exports;
})();

test("the list has exactly the 8 O.S. of the user's Excel, each once, with its matrícula", () => {
  assert.deepEqual(
    plain(lib.NON_BILLING_TERMS).map((termo) => [termo.os, termo.matricula]),
    DO_EXCEL,
  );
  assert.equal(lib.NON_BILLING_TERM_OS.size, 8);
  for (const [os] of DO_EXCEL) assert.ok(lib.NON_BILLING_TERM_OS.has(os), os);
  // A chave é a mesma de termOsKey: só dígitos, sem zeros à esquerda.
  for (const os of lib.NON_BILLING_TERM_OS) assert.match(os, /^[1-9]\d*$/);
});

const termo = (os, extra = {}) =>
  appRow(h, {
    "Cód. Protocolo Origem": `${os}/2026-1`,
    MATRICULA: "109000004",
    RECURSO: "RIOFSCIN-013",
    "TIPO DE ATIVIDADE": "Fiscalização",
    "STATUS DA ATIVIDADE": "Finalizada",
    CIDADE: "Cordeiro",
    DATA: new Date(2026, 8, 16),
    "SERVICO ADICIONAIS RESPOSTA": "110013",
    "NOME DO SOLICITANTE": "MARIA APARECIDA DA SILVA",
    CATEGORIA: "R-RESIDENCIAL",
    "ID DA ATIVIDADE": `id-${os}`,
    ...extra,
  });
const casos = (linhas, naoFaturam = lib.NON_BILLING_TERM_OS) => plain(h.buildTermCases(linhas, [], [], [], naoFaturam));
const doOs = (lista, os) => lista.find((caso) => caso.os === os);

test("a listed O.S. becomes an exempt term with its own reason; the same term not listed stays billable", () => {
  const lista = casos([termo("9000007"), termo("2999999")]);
  const naoFatura = doOs(lista, "9000007");
  assert.equal(naoFatura.nonBillable, true);
  assert.equal(naoFatura.nonBillableReason, h.COMMISSION_NON_BILLING_REASON);
  assert.equal(h.COMMISSION_NON_BILLING_REASON, "Não fatura (análise da comissão)");
  // O mesmo termo, fora da lista, fica faturável como sempre foi (Sem Status, não isento).
  const normal = doOs(lista, "2999999");
  assert.equal(normal.nonBillable, false);
  assert.equal(normal.nonBillableReason, "");
  assert.equal(normal.status, "Sem Status");
  // Os dois seguem sendo termos aplicados (a lista só tira da fila faturável).
  assert.equal(lista.length, 2);
});

test("without the list the term is the same as before (the parameter is optional)", () => {
  const sem = plain(h.buildTermCases([termo("9000007")], [], [], []));
  assert.equal(sem[0].nonBillable, false);
  assert.equal(casos([termo("9000007")], new Set())[0].nonBillable, false);
});

test("the three old exemption reasons keep their precedence over the new one", () => {
  const generico = doOs(casos([termo("9000007", { "NOME DO SOLICITANTE": "LOTE NAO CADASTRADO" })]), "9000007");
  assert.equal(generico.nonBillableReason, "Nome Genérico");
  const social = doOs(casos([termo("9000007", { CATEGORIA: "RS-SOCIAL ESPECIAL" })]), "9000007");
  assert.equal(social.nonBillableReason, "Categoria Social");
});

test("a billed term stays billed even if it is on the list (Faturado comes first)", () => {
  const faturado = plain(
    h.buildTermCases(
      [termo("9000007")],
      [],
      [appRow(h, { "Nº O.S": "9000007", "Data Negociação": new Date(2026, 8, 25), Total: 1500 })],
      [],
      lib.NON_BILLING_TERM_OS,
    ),
  );
  assert.equal(faturado[0].billed, true);
});

test("the dashboard passes the list to buildTermCases and lists the reason in Motivos de Isenção", () => {
  assert.match(dashboard, /import \{ NON_BILLING_TERM_OS \} from "@\/lib\/non-billing-terms";/);
  assert.match(
    dashboard,
    /buildTermCases\(\s*scopedActivities,\s*termStatusRows,\s*termBillingRowsRead,\s*store\.termReference,\s*NON_BILLING_TERM_OS,\s*\)/,
  );
  // O gráfico Motivos de Isenção soma o total de isentos: o motivo novo tem de estar nele.
  const motivos = dashboard.slice(
    dashboard.indexOf("const termNonBillableReasons = ["),
    dashboard.indexOf("// Matriz inteiramente dinâmica"),
  );
  assert.ok(motivos.includes("COMMISSION_NON_BILLING_REASON"));
  // A fila faturável continua descontando os isentos: é por isso que a lista tira o termo dela.
  const fila = dashboard.slice(
    dashboard.indexOf("const termDashboardBillableQueue = termCases.filter("),
    dashboard.indexOf("// Reincidentes faturáveis (pedido do usuário, 19/10/2026"),
  );
  assert.match(fila, /!row\.nonBillable/);
});

test("the visible change raised the APP_BUILD and the docs record the three adjustments", () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Termos que não faturam/);
  assert.match(claude, /lib\/non-billing-terms\.ts/);
  assert.match(claude, /Pode tirar essas legendas/);
  assert.match(claude, /Faltou vendas de outros canais/);
  assert.match(readme, /Termos que não faturam/);
});
