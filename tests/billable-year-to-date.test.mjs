import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Os cards de fila faturável contam só o mês filtrado, porque termCases
// recorta pela data de APLICAÇÃO. Um termo aplicado em março e ainda
// aguardando comparecimento continua faturável hoje — e sumia da tela com o
// filtro em setembro, fazendo o total parado parecer bem menor do que é.
//
// O prazo de 10 dias NÃO tira ninguém da fila: vencido segue faturável, só
// fica mais urgente. Quem sai é o faturado e o isento.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

// A âncora é o critério da fila, não a função de métricas: o critério foi
// extraído para ser usado também no agrupamento por mês, e precisa entrar no
// trecho avaliado.
const bloco = source.slice(
  source.indexOf("const isBillableQueueRow = ("),
  source.indexOf("const termBillingOsForSelectedFront"),
);
assert.ok(bloco.includes("termBillableByMonth"), "trecho não encontrado");

function caso(os, applicationMonth, status, extra = {}) {
  return {
    os,
    application: new Date(
      Number(applicationMonth.slice(0, 4)),
      Number(applicationMonth.slice(5, 7)) - 1,
      10,
    ),
    status,
    range: status === "Aguardando comparecimento" ? "Aguardando vencido" : status,
    billed: false,
    nonBillable: false,
    irregularity: "HID",
    ...extra,
  };
}

function calcular(month, casos, reincidentes = new Set()) {
  const context = vm.createContext({
    Date,
    Number,
    String,
    month,
    termCasesAllPeriods: casos,
    // Os reincidentes (pelo nº da O.S.) saem das três situações e ganham coluna própria.
    termRecurrenceIndex: "indice",
    isRecurrentTerm: (row) => reincidentes.has(row.os),
    isHeldRecurrent: (row) => reincidentes.has(row.os),
    termForecastAverageByIrregularity: { HID: 100, OUTRA: 40 },
    termIrregularityCode: (row) => row.irregularity,
    monthKey: (date) =>
      date
        ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
        : "",
    monthLabel: (key) => `L(${key})`,
  });
  vm.runInContext(
    ts.transpileModule(bloco, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { termBillableEarlierMonths, termBillableCurrentMonth," +
      " termBillableYearTotal, termBillableEarlierMonthsLabel," +
      " termBillableByMonth };",
    context,
  );
  return context.__out;
}

test("keeps an expired term in the queue — the 10 days only add urgency", () => {
  const resultado = calcular("2026-09", [
    caso("1", "2026-09", "Aguardando comparecimento"),
    caso("2", "2026-09", "Sem Status"),
    // Vencido é o mesmo status; o prazo não muda a elegibilidade.
    caso("3", "2026-03", "Aguardando comparecimento"),
  ]);

  assert.equal(resultado.termBillableCurrentMonth.count, 2);
  assert.equal(resultado.termBillableEarlierMonths.count, 1);
  assert.equal(resultado.termBillableYearTotal.count, 3);
});

test("drops only what was billed or exempted", () => {
  const resultado = calcular("2026-09", [
    caso("1", "2026-04", "Aguardando comparecimento"),
    caso("2", "2026-04", "Aguardando comparecimento", { billed: true }),
    caso("3", "2026-04", "Sem Status", { nonBillable: true }),
    caso("4", "2026-04", "Cancelado"),
  ]);

  assert.equal(resultado.termBillableEarlierMonths.count, 1);
  assert.equal(resultado.termBillableEarlierMonths.value, 100);
});

test("projects each term by the average of its own irregularity", () => {
  const resultado = calcular("2026-09", [
    caso("1", "2026-02", "Sem Status"),
    caso("2", "2026-02", "Sem Status", { irregularity: "OUTRA" }),
    // Sem histórico comparável o termo entra na contagem valendo zero, e não
    // some: ele continua sendo trabalho parado.
    caso("3", "2026-02", "Sem Status", { irregularity: "SEM_HISTORICO" }),
    caso("4", "2026-09", "Sem Status"),
  ]);

  assert.equal(resultado.termBillableEarlierMonths.count, 3);
  assert.equal(resultado.termBillableEarlierMonths.value, 140);
  assert.equal(resultado.termBillableCurrentMonth.value, 100);
  assert.equal(resultado.termBillableYearTotal.value, 240);
});

test("counts from January of the selected month's year, not from the start of the data", () => {
  const resultado = calcular("2026-09", [
    // Ano anterior não entra: o card diz "acumulados no ano".
    caso("1", "2025-11", "Sem Status"),
    caso("2", "2026-01", "Sem Status"),
    caso("3", "2026-08", "Sem Status"),
    // Mês posterior ao filtro também não entra no acumulado.
    caso("4", "2026-10", "Sem Status"),
  ]);

  assert.equal(resultado.termBillableEarlierMonths.count, 2);
  assert.equal(resultado.termBillableEarlierMonthsLabel, "L(2026-01) a L(2026-08)");
});

test("says there is no earlier month when January is selected", () => {
  const resultado = calcular("2026-01", [
    caso("1", "2025-12", "Sem Status"),
    caso("2", "2026-01", "Sem Status"),
  ]);

  assert.equal(resultado.termBillableEarlierMonths.count, 0);
  assert.equal(resultado.termBillableEarlierMonthsLabel, "");
  assert.equal(resultado.termBillableCurrentMonth.count, 1);
});

test("names a single earlier month without a range", () => {
  const resultado = calcular("2026-02", [caso("1", "2026-01", "Sem Status")]);

  assert.equal(resultado.termBillableEarlierMonthsLabel, "L(2026-01)");
  assert.equal(resultado.termBillableEarlierMonths.count, 1);
});

test("stands down in todos os meses, where a year-to-date has no anchor", () => {
  const resultado = calcular("all", [caso("1", "2026-03", "Sem Status")]);

  assert.equal(resultado.termBillableYearTotal.count, 0);
  assert.equal(resultado.termBillableEarlierMonthsLabel, "");
});

test("gives the billable queue its own section, hidden when there is no month", () => {
  assert.match(source, /aria-labelledby="terms-billable-title"/);
  assert.match(source, /Fila faturável e previsão/);
  assert.match(source, /label="Faturáveis acumulados no ano"/);
  assert.match(source, /model\.termBillableYearTotal\.value/);
  assert.match(source, /model\.termBillableEarlierMonthsLabel \|\|/);
  // O card do acumulado não existe em "todos os meses".
  assert.match(source, /\{month === "all" \? null : \(\s*<KpiCard\s+label="Faturáveis acumulados no ano"/);
  // E a grade acompanha a contagem de cards da seção, que ganhou o card de
  // liberados para faturar e o de faturáveis futuros.
  assert.match(source, /data-cards=\{month === "all" \? "5" : "6"\}/);
});

test("breaks the queue down by month and by the situation each one is in today", () => {
  const resultado = calcular("2026-09", [
    caso("1", "2026-03", "Aguardando comparecimento"),
    caso("2", "2026-03", "Aguardando comparecimento"),
    caso("3", "2026-03", "Sem Status"),
    caso("4", "2026-09", "Aguardando comparecimento", {
      range: "Aguardando no prazo",
    }),
    caso("5", "2026-09", "Sem Status"),
  ]);

  const meses = Array.from(resultado.termBillableByMonth, (item) => [
    item.month,
    item.onTime,
    item.expired,
    item.noStatus,
    item.count,
  ]);
  assert.deepEqual(meses, [
    ["2026-03", 0, 2, 1, 3],
    ["2026-09", 1, 0, 1, 2],
  ]);

  // As tres colunas somam o total da linha e nao se sobrepoem: "no prazo" e
  // "vencido" so existem para Aguardando comparecimento, e Sem Status nao tem
  // prazo nenhum a vencer.
  for (const item of resultado.termBillableByMonth)
    assert.equal(item.onTime + item.expired + item.noStatus, item.count);

  // E o total da tabela fecha com o card de acumulado logo acima.
  assert.equal(
    resultado.termBillableByMonth.reduce((sum, item) => sum + item.count, 0),
    resultado.termBillableYearTotal.count,
  );
  assert.equal(
    resultado.termBillableByMonth.reduce((sum, item) => sum + item.value, 0),
    resultado.termBillableYearTotal.value,
  );
});

test("leaves a month out of the table when it has nothing billable", () => {
  const resultado = calcular("2026-09", [
    caso("1", "2026-02", "Sem Status"),
    caso("2", "2026-05", "Sem Status", { billed: true }),
    caso("3", "2026-09", "Sem Status"),
  ]);

  assert.deepEqual(
    Array.from(resultado.termBillableByMonth, (item) => item.month),
    ["2026-02", "2026-09"],
  );
});

test("shows the month table only when there is a year to break down", () => {
  assert.deepEqual(calcular("all", [caso("1", "2026-03", "Sem Status")])
    .termBillableByMonth.length, 0);
  assert.match(source, /title="Faturáveis por mês de aplicação"/);
  assert.match(source, /model\.termBillableByMonth\.length \? \(/);
  // A tabela larga rola no seu proprio container, nunca o corpo da pagina.
  assert.match(source, /<div className="overflow-x-auto">\s*<table/);
});

test("takes the reincident terms out of the three situations and gives them a column of their own", () => {
  const resultado = calcular(
    "2026-09",
    [
      caso("1", "2026-09", "Aguardando comparecimento"),
      caso("2", "2026-09", "Aguardando comparecimento", { range: "Aguardando no prazo" }),
      caso("3", "2026-09", "Sem Status"),
      // Os três reincidentes: um vencido, um no prazo e um sem status.
      caso("4", "2026-09", "Aguardando comparecimento"),
      caso("5", "2026-09", "Aguardando comparecimento", { range: "Aguardando no prazo" }),
      caso("6", "2026-09", "Sem Status"),
    ],
    new Set(["4", "5", "6"]),
  );
  const [setembro] = Array.from(resultado.termBillableByMonth);
  assert.deepEqual(
    { onTime: setembro.onTime, expired: setembro.expired, noStatus: setembro.noStatus, recurrent: setembro.recurrent, count: setembro.count },
    { onTime: 1, expired: 1, noStatus: 1, recurrent: 3, count: 6 },
  );
  // As quatro colunas somam o total, como as três somavam antes.
  assert.equal(setembro.onTime + setembro.expired + setembro.noStatus + setembro.recurrent, setembro.count);
  // O total do ano e o valor projetado não mudam: o reincidente continua faturável.
  assert.equal(resultado.termBillableYearTotal.count, 6);
  assert.equal(resultado.termBillableYearTotal.value, 600);
});
