import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário (19/10/2026), com o print da seção "Fila faturável e previsão" e o Excel dos liberados:
// "Preciso criar mais uma métrica. Quero que traga a quantidade de termos reincidentes ativos e cortados.
// Quando tem reincidência, o termo só fatura com aval da gerencia. Deixe-os como faturável mas, traga essa
// separação com um botão próprio para baixar em excel. 'Reincidentes Faturáveis'. Tem que ser duas no mesmo
// contrato. E, é possível conferir a reincidência pela matricula."
//
// A reincidência é da MATRÍCULA: duas ou mais O.S. de termo no histórico. O termo da fila faturável que tem outro
// mais antigo na mesma matrícula é um "reincidente faturável": continua dentro do Total faturáveis e aparece
// separado em ativos e cortados, com Excel próprio.
//
// O PR levantou três dúvidas e o usuário respondeu: "1 - Mais novo! 2 - Conta! 3 - Cortados" — só o termo mais
// novo depende do aval, o cancelado conta como ocorrência anterior e "corte pedido" entra em cortados.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [libSource, dashboard, css, claude, arquitetura] = await Promise.all([
  read("lib/term-recurrence.ts"),
  read("app/dashboard-client.tsx"),
  read("app/globals.css"),
  read("CLAUDE.md"),
  read("ARQUITETURA.md"),
]);

const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(libSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const {
  buildRecurrenceIndex,
  isRecurrentTerm,
  recurrentQueueItems,
  recurrenceSituationLabel,
  recurrenceSituationOf,
  summarizeRecurrence,
} = context.exports;

// O módulo roda num contexto do vm: os arrays dele não são "do mesmo mundo" que os do teste.
const plain = (value) => JSON.parse(JSON.stringify(value));

const term = (os, matricula, application, status = "Aguardando comparecimento", connectionStatus = "") => ({
  os,
  matricula,
  application: application ? new Date(`${application}T12:00:00`) : null,
  status,
  connectionStatus,
});

test("two terms on the same matrícula: only the newest one is the reincident, and the order says so", () => {
  const antigo = term("100", "109.000.007", "2026-08-06", "Aguardando comparecimento", "Cortada");
  const novo = term("200", "109000007", "2026-09-04", "Aguardando comparecimento", "Cortada");
  const sozinho = term("300", "999", "2026-09-04");
  const itens = recurrentQueueItems([novo, sozinho, antigo], buildRecurrenceIndex([antigo, novo, sozinho]));
  // Os dois estão na fila, mas o aval é do mais novo: o antigo é a primeira ocorrência, não reincidência.
  assert.deepEqual(
    plain(itens.map((item) => [item.term.os, item.order, item.entry.terms.length])),
    [["200", 2, 2]],
  );
  // A matrícula é comparada só pelos dígitos (com ou sem pontos).
  assert.equal(itens[0].entry.matricula, "109000007");
  // Chegando a ordem trocada (o mais novo primeiro na lista), o resultado é o mesmo.
  assert.deepEqual(
    plain(recurrentQueueItems([antigo, novo], buildRecurrenceIndex([novo, antigo])).map((item) => item.term.os)),
    ["200"],
  );
});

test("with three terms, every one after the first is a reincident (each repeats the previous one)", () => {
  const a = term("1", "10", "2026-06-01");
  const b = term("2", "10", "2026-07-01");
  const c = term("3", "10", "2026-08-01");
  const itens = recurrentQueueItems([a, b, c], buildRecurrenceIndex([a, b, c]));
  assert.deepEqual(plain(itens.map((item) => [item.term.os, item.order, item.entry.terms.length])), [
    ["2", 2, 3],
    ["3", 3, 3],
  ]);
});

test("a matrícula with a single term is not reincident, and the same O.S. on two dates counts once", () => {
  assert.equal(buildRecurrenceIndex([term("1", "10", "2026-09-01")]).size, 0);
  const mesmaOs = [term("1", "10", "2026-09-01"), term("1", "10", "2026-09-20")];
  assert.equal(buildRecurrenceIndex(mesmaOs).size, 0);
  assert.equal(buildRecurrenceIndex([...mesmaOs, term("2", "10", "2026-10-01")]).size, 1);
});

test("a cancelled, billed or exempt term all count as a previous occurrence", () => {
  const fila = term("2", "10", "2026-10-01");
  for (const status of ["Cancelado", "Negociado", "Aguardando comparecimento", "Sem Status"]) {
    const itens = recurrentQueueItems([fila], buildRecurrenceIndex([term("1", "10", "2026-08-01", status), fila]));
    // Só o termo da fila aparece (o outro já saiu da fila ou não é o mais novo), como 2º da matrícula.
    assert.deepEqual(plain(itens.map((item) => [item.term.os, item.order, item.entry.terms.length])), [["2", 2, 2]], status);
  }
  // O termo cancelado MAIS NOVO não vira reincidente (ele nem está na fila); o da fila é o primeiro.
  const antigo = term("1", "10", "2026-08-01");
  const cancelado = term("3", "10", "2026-10-10", "Cancelado");
  assert.equal(recurrentQueueItems([antigo], buildRecurrenceIndex([antigo, cancelado])).length, 0);
});

test("ativo and cortado are the situation of the ligação: the most recent O.S. that informs it wins", () => {
  assert.equal(recurrenceSituationOf("Ativa"), "active");
  assert.equal(recurrenceSituationOf("ATIVA"), "active");
  assert.equal(recurrenceSituationOf("Cortada"), "cut");
  // "Corte pedido" entra em cortados (decisão do usuário, 19/10/2026).
  assert.equal(recurrenceSituationOf("Corte Pedido"), "cut");
  assert.equal(recurrenceSituationOf("CORTE PEDIDO"), "cut");
  assert.equal(recurrenceSituationOf("Inativa"), "other");
  assert.equal(recurrenceSituationOf("Desativada"), "other");
  assert.equal(recurrenceSituationOf(""), "other");
  // Ativa na primeira O.S., cortada depois: vale a mais recente.
  const a = term("1", "10", "2026-07-01", "Aguardando comparecimento", "Ativa");
  const b = term("2", "10", "2026-09-01", "Aguardando comparecimento", "Cortada");
  assert.equal(buildRecurrenceIndex([a, b]).get("10").situation, "cut");
  // O "Sem Status" não traz a situação, mas a O.S. irmã traz: a matrícula é cortada, não "sem situação".
  const semStatus = term("3", "10", "2026-10-15", "Sem Status", "");
  const index = buildRecurrenceIndex([b, semStatus]);
  assert.equal(index.get("10").situation, "cut");
  assert.equal(recurrenceSituationLabel(index.get("10")), "Cortada");
  // Nenhuma O.S. informa: "sem situação" (e a lista não perde ninguém).
  const vazio = buildRecurrenceIndex([term("1", "20", "2026-01-01", "Sem Status"), term("2", "20", "2026-02-01", "Sem Status")]);
  assert.equal(vazio.get("20").situation, "other");
  assert.equal(recurrenceSituationLabel(vazio.get("20")), "Sem situação informada");
});

test("the summary splits the reincident terms in ativos, cortados and others, and the parts add up", () => {
  const todos = [
    term("1", "1", "2026-07-01", "Aguardando comparecimento", "Ativa"),
    term("2", "1", "2026-08-01", "Aguardando comparecimento", "Ativa"),
    term("3", "2", "2026-07-01", "Aguardando comparecimento", "Cortada"),
    term("4", "2", "2026-08-01", "Sem Status", ""),
    term("5", "3", "2026-07-01", "Aguardando comparecimento", "Corte Pedido"),
    term("6", "3", "2026-08-01", "Aguardando comparecimento", "Corte Pedido"),
    term("7", "4", "2026-08-01", "Aguardando comparecimento", "Ativa"),
    term("8", "5", "2026-07-01", "Sem Status", ""),
    term("9", "5", "2026-08-01", "Sem Status", ""),
  ];
  const resumo = summarizeRecurrence(recurrentQueueItems(todos, buildRecurrenceIndex(todos)));
  // Um reincidente (o mais novo) por matrícula de 1 a 3 e 5; a 4 tem um termo só.
  // Matrícula 1: ativa; 2: cortada (o irmão informa); 3: corte pedido = cortada; 5: sem situação em nenhuma O.S.
  assert.deepEqual({ ...resumo }, { terms: 4, matriculas: 4, active: 1, cut: 2, other: 1 });
  assert.equal(resumo.active + resumo.cut + resumo.other, resumo.terms);
});

// O trecho do painel que parte a fila (reincidentes, no prazo, liberados), rodado com termos de mentira.
const trecho = dashboard.slice(
  dashboard.indexOf("    const termRecurrenceIndex ="),
  dashboard.indexOf("    const termAverageBilledValue ="),
);
assert.ok(trecho.includes("termBillableOrdinaryQueue"), "trecho da partição não encontrado");

function particionar(fila, historico = fila) {
  const contexto = vm.createContext({
    allTermCases: historico,
    termDashboardBillableQueue: fila,
    termIrregularityCode: () => "HID",
    buildRecurrenceIndex,
    recurrentQueueItems,
    summarizeRecurrence,
    buildCommissionIndex: () => new Map(),
    isCommissionReleased: () => false,
    isRecurrentTerm,
    store: { termCommission: [] },
    Map,
    Object,
    Set,
  });
  vm.runInContext(
    ts.transpileModule(trecho, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    }).outputText +
      "\nglobalThis.__out = { termRecurrence, termBillableOrdinaryQueue, termBillableWithinDeadline," +
      " termBillableExpired, termBillableNoStatus, termBillableReleased };",
    contexto,
  );
  return contexto.__out;
}
const caso = (os, matricula, application, status, range) => ({
  ...term(os, matricula, application, status),
  key: `${os}|k`,
  range,
  billed: false,
  value: 0,
});

test("the queue splits in three without overlap: reincidentes + no prazo + liberados = total faturáveis", () => {
  const VENCIDO = "Aguardando vencido";
  const PRAZO = "Aguardando no prazo";
  const fila = [
    // Matrícula 1: o termo antigo é comum (vencido) e o novo é reincidente (vencido).
    caso("1", "1", "2026-07-01", "Aguardando comparecimento", VENCIDO),
    caso("2", "1", "2026-08-01", "Aguardando comparecimento", VENCIDO),
    // Matrícula 2: o reincidente ainda está no prazo — não é "futuro", é reincidente.
    caso("3", "2", "2026-07-01", "Aguardando comparecimento", VENCIDO),
    caso("4", "2", "2026-10-15", "Aguardando comparecimento", PRAZO),
    // Matrícula 3: reincidente sem status.
    caso("5", "3", "2026-07-01", "Aguardando comparecimento", VENCIDO),
    caso("6", "3", "2026-10-16", "Sem Status", "Sem Status"),
    // Sem reincidência.
    caso("7", "4", "2026-10-10", "Aguardando comparecimento", PRAZO),
    caso("8", "5", "2026-09-10", "Sem Status", "Sem Status"),
    caso("9", "6", "2026-09-11", "Aguardando comparecimento", VENCIDO),
  ];
  const r = particionar(fila);
  const os = (lista) => Array.from(lista, (linha) => linha.os).sort();
  assert.equal(r.termRecurrence.terms, 3);
  assert.deepEqual(os(r.termBillableWithinDeadline), ["7"]);
  assert.deepEqual(os(r.termBillableExpired), ["1", "3", "5", "9"]);
  assert.deepEqual(os(r.termBillableNoStatus), ["8"]);
  // Os reincidentes (2, 4 e 6) não estão em nenhum dos grupos "liberados" nem em "futuros".
  const reincidentes = ["2", "4", "6"];
  for (const grupo of [r.termBillableWithinDeadline, r.termBillableReleased])
    assert.equal(os(grupo).some((numero) => reincidentes.includes(numero)), false);
  // E a soma fecha com a fila inteira: nada fica de fora nem conta duas vezes.
  assert.equal(
    r.termRecurrence.terms + r.termBillableWithinDeadline.length + r.termBillableReleased.length,
    fila.length,
  );
  assert.equal(r.termBillableOrdinaryQueue.length, fila.length - r.termRecurrence.terms);
});

test("the reincident terms stay in the billable queue: the card is a cut of it, never a removal", () => {
  // A fila (e com ela o Total faturáveis e a previsão) é calculada como sempre.
  assert.match(
    dashboard,
    /const termDashboardBillableQueue = termCases\.filter\(\s*\(row\) =>\s*!row\.billed &&\s*!row\.nonBillable &&\s*\(row\.status === "Aguardando comparecimento" \|\|\s*row\.status === "Sem Status"\),\s*\);/,
  );
  // Os reincidentes saem DELA (recurrentQueueItems só olha) e o histórico é o inteiro.
  assert.match(dashboard, /const termRecurrenceIndex = buildRecurrenceIndex\(allTermCases\);/);
  assert.match(
    dashboard,
    /recurrentQueueItems\(\s*termDashboardBillableQueue\.filter\(\(term\) => !isCommissionReleased\(term\.os, termCommissionIndex\)\),\s*termRecurrenceIndex,?\s*\)/,
  );
  assert.match(dashboard, /value=\{brNumber\(model\.termDashboardBillableQueue\)\}/);
  // Só liberados e no prazo olham a fila SEM os reincidentes; a previsão segue olhando a fila inteira.
  assert.match(dashboard, /const termBillableWithinDeadline = termBillableOrdinaryQueue\.filter\(/);
  assert.match(dashboard, /const termBillableExpired = termBillableOrdinaryQueue\.filter\(/);
  assert.match(dashboard, /const termBillableNoStatus = termBillableOrdinaryQueue\.filter\(/);
  assert.match(dashboard, /termBillableQueueProjections = termDashboardBillableQueue\.map\(/);
});

test("the Fila faturável section has the Reincidentes faturáveis card with ativos, cortados and its own Excel button", () => {
  const secao = dashboard.slice(
    dashboard.indexOf('aria-labelledby="terms-billable-title"'),
    dashboard.indexOf('label="Faturáveis acumulados no ano"'),
  );
  assert.ok(secao.length > 0, "seção encontrada");
  const posicao = (texto) => secao.indexOf(texto);
  // Depois dos três cards que somam (Total, Futuros e Liberados) e antes da previsão.
  assert.ok(posicao('label="Liberados para faturar"') >= 0);
  assert.ok(posicao('label="Liberados para faturar"') < posicao('label="Reincidentes faturáveis"'));
  assert.ok(posicao('label="Reincidentes faturáveis"') < posicao('label="Previsão de faturamento"'));
  assert.match(secao, /value=\{brNumber\(model\.termRecurrence\.terms\)\}/);
  assert.match(secao, /data-recurrence-active[\s\S]*?model\.termRecurrence\.active/);
  assert.match(secao, /data-recurrence-cut[\s\S]*?model\.termRecurrence\.cut/);
  // Sem legenda embaixo do número (pedido do usuário, 19/10/2026: "Tire isso"): o card não tem `note`.
  const card = secao.slice(
    secao.indexOf('label="Reincidentes faturáveis"'),
    secao.indexOf('label="Previsão de faturamento"'),
  );
  assert.doesNotMatch(card, /note=/);
  assert.doesNotMatch(secao, /Termo que repete outro da mesma matrícula/);
  assert.doesNotMatch(secao, /só fatura com aval da gerência/);
  assert.match(secao, /Sem situação informada/);
  assert.doesNotMatch(secao, /Corte pedido ou sem situação/);
  assert.match(secao, /fora dos Liberados e dos Futuros/);
  assert.match(secao, /Reincidentes · só com aval da gerência/);
  assert.match(secao, /Sem os reincidentes, que dependem de aval/);
  assert.match(secao, /void exportRecurrentTermsExcel\(\)/);
  assert.match(secao, /aria-label="Baixar Excel dos reincidentes faturáveis"/);
  assert.match(secao, /disabled=\{exportingExcel \|\| !model\.termRecurrence\.terms\}/);
  // O Total faturáveis diz que os três cards ao lado o somam (futuros, liberados e reincidentes).
  assert.match(secao, /Os três cards ao lado somam este total/);
  assert.doesNotMatch(secao, /Os dois cards ao lado/);
});

test("the grid follows the number of cards: five without a month, six with one (3+3)", () => {
  assert.match(dashboard, /data-cards=\{month === "all" \? "5" : "6"\}/);
  assert.match(
    css,
    /@media \(min-width: 960px\) \{\s*\.dashboard-kpi-grid\[data-cards="6"\] \{\s*grid-template-columns: repeat\(3,/,
  );
});

test("the workbook has the summary, the reincident terms and, to check by matrícula, every term of each one", () => {
  const funcao = dashboard.slice(
    dashboard.indexOf("  async function exportRecurrentTermsExcel() {"),
    dashboard.indexOf("  // O outro lado da separação: quem ainda está dentro dos 10 dias."),
  );
  assert.ok(funcao.length > 0, "função encontrada");
  for (const aba of ['"Resumo"', '"Reincidentes_Faturaveis"', '"Termos_da_Matricula"'])
    assert.ok(funcao.includes(aba), aba);
  for (const coluna of [
    '"Situação da matrícula"',
    '"Termos na matrícula"',
    '"Ordem do termo na matrícula"',
    '"Outros termos da matrícula"',
    '"Aval da gerência"',
    '"Onde está na fila"',
    '"Na fila faturável"',
    '"Exige aval da gerência"',
    '"Ordem na matrícula"',
  ])
    assert.ok(funcao.includes(coluna), coluna);
  for (const indicador of [
    "Ativos (ligação ativa)",
    "Cortados (ligação cortada ou corte pedido)",
    "Sem situação informada",
    "Matrículas reincidentes",
  ])
    assert.ok(funcao.includes(indicador), indicador);
  assert.match(funcao, /termos_reincidentes_faturaveis_/);
  assert.match(funcao, /exportableTermCase\(term\)/);
});

test("documents the rule, so the next session does not change it by accident", () => {
  assert.match(claude, /Reincidentes faturáveis/);
  assert.match(claude, /Mais novo!/);
  assert.match(claude, /lib\/term-recurrence\.ts/);
  assert.match(arquitetura, /\*\*\d+ testes\*\*/);
});
