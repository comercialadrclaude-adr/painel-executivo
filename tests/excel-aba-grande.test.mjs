import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026): "De uma olhada pois a exportação excel não está funcionando". Com "Todos os meses" a aba
// Atividades da Leste tinha ~550 mil linhas e a biblioteca do Excel quebrava ("Too many properties to enumerate"); o painel
// só dizia "Não foi possível gerar o Excel". Agora a aba grande vira várias partes, com as mesmas linhas na mesma ordem.

const h = loadDashboardHelpers(["excelSheetParts"]);
const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const linhas = (n, colunas = 5) =>
  Array.from({ length: n }, (_, i) => Object.fromEntries(Array.from({ length: colunas }, (_, c) => [`C${c}`, `${i}-${c}`])));

test("a small sheet stays one sheet with its own name", () => {
  const rows = linhas(10);
  const parts = h.excelSheetParts("Atividades", rows, 1000);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].name, "Atividades");
  assert.equal(parts[0].rows.length, 10);
  assert.equal(h.excelSheetParts("Vazia", [], 1000)[0].name, "Vazia");
});

test("a big sheet is split by cells, keeps every row in order and names the parts _2, _3", () => {
  const rows = linhas(1001); // 5 colunas: 200 linhas por parte com 1.000 células
  const parts = h.excelSheetParts("Atividades", rows, 1000);
  assert.deepEqual([...parts.map((part) => part.name)], ["Atividades", "Atividades_2", "Atividades_3", "Atividades_4", "Atividades_5", "Atividades_6"]);
  assert.ok(parts.every((part) => part.rows.length * 5 <= 1000));
  // Todas as partes com as mesmas colunas, na mesma ordem, mesmo quando uma coluna só aparece numa parte.
  const misto = [...linhas(300), { C0: "x", Extra: "y" }];
  const partesMisto = h.excelSheetParts("Atividades", misto, 1000);
  assert.ok(partesMisto.length > 1);
  assert.ok(partesMisto.every((part) => JSON.stringify(part.header) === JSON.stringify(["C0", "C1", "C2", "C3", "C4", "Extra"])));
  assert.equal(h.excelSheetParts("Atividades", linhas(10), 1000)[0].header, undefined);
  assert.equal(JSON.stringify(parts.flatMap((part) => part.rows)), JSON.stringify(rows));
  // O nome da aba no Excel tem no máximo 31 caracteres, com o sufixo.
  const longo = h.excelSheetParts("Faturamento_Por_Mes_Implantacao", rows, 1000);
  assert.ok(longo.every((part) => part.name.length <= 31));
  assert.equal(longo[1].name, "Faturamento_Por_Mes_Implantac_2");
  assert.equal(new Set(longo.map((part) => part.name)).size, longo.length);
});

test("Exportar Excel splits every sheet and logs the real error", () => {
  assert.match(dashboard, /const EXCEL_SHEET_MAX_CELLS = 2_000_000;/);
  const exportExcel = dashboard.slice(dashboard.indexOf("async function exportExcel()"), dashboard.indexOf("async function exportBillableTermsExcel()"));
  assert.match(exportExcel, /for \(const part of excelSheetParts\(name, rows\)\)/);
  assert.match(exportExcel, /\.\.\.\(part\.header \? \{ header: part\.header \} : \{\}\)/);
  assert.match(exportExcel, /console\.error\("Exportar Excel falhou:", error\)/);
});
