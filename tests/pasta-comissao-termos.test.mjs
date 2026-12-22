import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";

// Pedido do usuário (16/12/2026): a Comissão manda toda quinta o arquivo "DIM PREVISTO" (aba COBRAR) com a decisão
// de cada termo. "Deve aparecer Faturar mas, com observação Reincidente. E, deve vir com o valor faturado pois o da
// comissão pode mudar. O deles é tipo uma previsão."
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, source, claude] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("lib/term-commission.ts"),
  read("CLAUDE.md"),
]);
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText,
  context,
);
const lib = context.exports;

const row = (os, over = {}) => ({
  "NUMERO OS": os,
  "FAT N FAT": "FATURAR",
  "RECALIB STATUS": "PROCEDENTE",
  "RECALIB MOTIVO": "NOTIFICAÇÃO PROCEDENTE",
  "VALID PREVISTO": "NOTIFICAÇÕES EM USUARIOS",
  "STTS MAJ": "-",
  __FILE_MODIFIED: 1,
  ...over,
});

test("the commission index reads the decision, reincidence and keeps the newest file", () => {
  const index = lib.buildCommissionIndex([
    row("3144695", { "VALID PREVISTO": "REINCIDENTE - CORTADA - SEM DÉBITO", "STTS MAJ": "REINCIDENTE - CORTADA - SEM DÉBITO" }),
    row("776573", { "FAT N FAT": "NÃO FATURAR", "VALID PREVISTO": "LOTE - ATIVA" }),
    row("100", { "FAT N FAT": "NÃO FATURAR", __FILE_MODIFIED: 1 }),
    row("100", { "FAT N FAT": "FATURAR", __FILE_MODIFIED: 2 }),
    row("100", { "FAT N FAT": "NÃO FATURAR", __FILE_MODIFIED: 1 }),
    row("", {}),
  ]);
  assert.equal(index.size, 3);
  assert.equal(index.get("3144695").decision, "FATURAR");
  assert.equal(index.get("3144695").reincident, true);
  assert.equal(index.get("776573").decision, "NAO_FATURAR");
  assert.equal(index.get("100").decision, "FATURAR");
  assert.equal(lib.isCommissionReleased("3144695", index), true);
  assert.equal(lib.isCommissionReleased("776573", index), false);
});

test("a released term shows the observation Reincidente and the not-faturar decision is only informed", () => {
  const index = lib.buildCommissionIndex([
    row("1", { "VALID PREVISTO": "REINCIDENTE - ATIVA - COM DÉBITO" }),
    row("2"),
    row("3", { "FAT N FAT": "NÃO FATURAR" }),
  ]);
  assert.equal(lib.commissionObservation("1", index, false), "Reincidente");
  assert.equal(lib.commissionObservation("2", index, false), "");
  assert.equal(lib.commissionObservation("2", index, true), "Reincidente");
  assert.equal(lib.commissionDecisionLabel(index.get("3")), "Não faturar");
  assert.equal(lib.commissionDecisionLabel(undefined), "Sem decisão da Comissão");
  assert.equal(lib.commissionOsKey("0003144695/2026-1"), "3144695");
});

test("the panel reads the Commission file before the Status Termos rule and never uses its value", () => {
  const classify = dashboard.slice(dashboard.indexOf("function classifyRows"), dashboard.indexOf("function resolveTermSourceKind"));
  assert.ok(classify.indexOf('"Comissão Termos"') > -1);
  assert.ok(classify.indexOf('"Comissão Termos"') < classify.indexOf('"Acompanhamento Termos"'));
  assert.match(dashboard, /termCommission: Row\[\]/);
  assert.match(dashboard, /const PARSER_VERSION = 33;/);
  assert.match(dashboard, /"FAT N FAT", "RECALIB STATUS", "RECALIB MOTIVO", "VALID PREVISTO", "STTS MAJ"/);
  // O valor da Comissão (VAL_TOTAL) nunca é lido: o valor do painel é o do faturamento.
  assert.doesNotMatch(source, /VAL TOTAL|VAL_TOTAL/);
});

test("released terms leave the reincident bucket and the Excel files carry the new columns", () => {
  assert.match(dashboard, /termDashboardBillableQueue\.filter\(\(term\) => !isCommissionReleased\(term\.os, termCommissionIndex\)\)/);
  assert.equal((dashboard.match(/"Decisão da Comissão": commissionDecisionLabel\(/g) ?? []).length, 4);
  assert.equal((dashboard.match(/Observação: commissionObservation\(/g) ?? []).length, 4);
  assert.match(page, /const APP_BUILD = "2026-12-22-cadastro-comercial-vcg-leste"/);
});

test("the Commission folder is documented", () => {
  assert.match(claude, /Pasta da Comissão \(16\/12\/2026\)/);
});
