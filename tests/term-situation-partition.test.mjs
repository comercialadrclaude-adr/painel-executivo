import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// As cinco situações da aba de termos têm de particionar a base: cada termo
// numa única, nenhuma sobreposição, nada invisível.
//
// Antes da ordem de precedência explícita, "Aguardando" não descontava os
// isentos e "Isentos" só contava os que estavam em Sem Status. O mesmo termo
// inflava Aguardando vencidos e não aparecia em Isentos — 315 na tela contra
// 95 na fila faturável, que sempre descontou, com 220 isentos invisíveis.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("      // As cinco situações abaixo obedecem a UMA ordem de precedência"),
  source.indexOf("      termDashboardNegotiatedOnTime ="),
);
assert.ok(bloco.includes("termDashboardNonBillable"), "trecho não encontrado");

function situacoes(casos) {
  const context = vm.createContext({ termCases: casos });
  vm.runInContext(
    ts.transpileModule("const " + bloco.replace(/,\s*$/, ";"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { termDashboardCancelled, termDashboardWaitingOnTime," +
      " termDashboardWaitingExpired, termDashboardNoStatus," +
      " termDashboardNonBillable, termDashboardNegotiatedNotBilled };",
    context,
  );
  return context.__out;
}

function caso(os, status, extra = {}) {
  return {
    os,
    status,
    range: status === "Aguardando comparecimento" ? "Aguardando vencido" : status,
    billed: false,
    nonBillable: false,
    ...extra,
  };
}

const BASE = [
  caso("1", "Aguardando comparecimento", { range: "Aguardando no prazo" }),
  caso("2", "Aguardando comparecimento"),
  caso("3", "Sem Status"),
  caso("4", "Cancelado"),
  // Um isento AGUARDANDO: é ele que antes inflava "vencidos" e sumia de
  // "Isentos". A isenção não expira por vencer o prazo.
  caso("5", "Aguardando comparecimento", { nonBillable: true }),
  caso("6", "Aguardando comparecimento", { nonBillable: true, range: "Aguardando no prazo" }),
  // Um isento em Sem Status, que já era contado antes.
  caso("7", "Sem Status", { nonBillable: true }),
  // Negociado sem cobrança tem a situação dele; o negociado isento conta como isento.
  caso("10", "Negociado"),
  // Faturado não entra em nenhuma das outras.
  caso("8", "Aguardando comparecimento", { billed: true }),
];

test("puts every term in exactly one situation", () => {
  const r = situacoes(BASE);
  const grupos = [
    r.termDashboardCancelled,
    r.termDashboardWaitingOnTime,
    r.termDashboardWaitingExpired,
    r.termDashboardNoStatus,
    r.termDashboardNonBillable,
    r.termDashboardNegotiatedNotBilled,
  ];
  const vistos = grupos.flatMap((g) => Array.from(g, (row) => row.os));

  // Nenhum termo em dois grupos.
  assert.equal(new Set(vistos).size, vistos.length, "termo em mais de uma situação");
  // Todo termo não faturado aparece em algum grupo.
  assert.deepEqual(
    vistos.slice().sort(),
    BASE.filter((row) => !row.billed).map((row) => row.os).sort(),
  );
});

test("counts an exempt term as exempt, whatever its deadline says", () => {
  const r = situacoes(BASE);
  // Os três isentos: dois aguardando e um sem status.
  assert.deepEqual(
    Array.from(r.termDashboardNonBillable, (row) => row.os).sort(),
    ["5", "6", "7"],
  );
  // E nenhum deles infla os cards de prazo.
  assert.deepEqual(Array.from(r.termDashboardWaitingExpired, (row) => row.os), ["2"]);
  assert.deepEqual(Array.from(r.termDashboardWaitingOnTime, (row) => row.os), ["1"]);
  assert.deepEqual(Array.from(r.termDashboardNoStatus, (row) => row.os), ["3"]);
});

test("keeps cancelled ahead of exempt, so neither double-counts", () => {
  const r = situacoes([caso("9", "Cancelado", { nonBillable: true })]);
  assert.deepEqual(Array.from(r.termDashboardCancelled, (row) => row.os), ["9"]);
  assert.equal(r.termDashboardNonBillable.length, 0);
});

test("matches the billable queue, which always discounted the exempt", () => {
  const r = situacoes(BASE);
  // A fila faturável é Aguardando + Sem Status, sem isento e sem faturado.
  const fila = BASE.filter(
    (row) =>
      !row.billed &&
      !row.nonBillable &&
      (row.status === "Aguardando comparecimento" || row.status === "Sem Status"),
  ).length;
  assert.equal(
    r.termDashboardWaitingOnTime.length +
      r.termDashboardWaitingExpired.length +
      r.termDashboardNoStatus.length,
    fila,
  );
});

test("says the precedence on screen, where the numbers are read", () => {
  assert.match(
    source,
    /Cada termo aparece em uma única situação · Faturado, depois Cancelado, depois Isento, depois o prazo/,
  );
  assert.match(source, /não voltam a ser cobráveis por vencer o prazo/);
});
