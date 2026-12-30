import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const lib = readFileSync(new URL("../lib/term-commission.ts", import.meta.url), "utf8");

test("Comissão só coloca em caixinha o termo sem status ou aguardando e não faturado", () => {
  assert.match(src, /function applyCommissionPlacement/);
  assert.match(src, /term\.billed \|\|\s*\n?\s*\(term\.status !== "Sem Status" && term\.status !== "Aguardando comparecimento"\)/);
  assert.match(src, /isCommissionCancelled\(entry\)/);
  assert.match(src, /applyCommissionPlacement\(\s*casesFromActivities\.map\(/);
});

test("painel Previsão da Comissão e resumo sem valores", () => {
  assert.match(src, /data-commission-forecast/);
  assert.match(src, /Previsão da Comissão/);
  assert.match(lib, /export function summarizeCommission/);
  assert.doesNotMatch(lib, /VAL TOTAL/);
});

test("Excel para a Comissão traz faturar, aguardando e sem status", () => {
  assert.match(src, /async function exportCommissionRequestExcel/);
  assert.match(src, /Faturar_Comissao/);
  assert.match(src, /Aguardando_Comparecimento/);
  assert.match(src, /"Sem_Status"|Sem_Status/);
  assert.match(src, /data-commission-excel/);
});

test("Excel para a Comissão traz só o aguardando comparecimento vencido (mais de 10 dias)", () => {
  assert.match(src, /t\.range === "Aguardando vencido"/);
  assert.match(src, /Aguardando comparecimento há mais de 10 dias/);
});
