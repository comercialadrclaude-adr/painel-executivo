import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026): "Preciso que pegue o faturamento e o status de termos de Paquetá destas pastas", as pastas
// Leste/Termos da Leste/Status Termos - Leste e Leste/Termos da Leste/Faturamento Termos - Leste. Antes: "Paquetá não tem zona
// ele é o distrito 7". Os relatórios de termos dizem a zona (LOCALIDADE); Paquetá é um distrito da zona 1 (Rio).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const regionsContext = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(await read("lib/regions.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  regionsContext,
);
const regions = regionsContext.exports;
const h = loadDashboardHelpers(
  ["norm", "normalizedRow", "resolveTermSourceKind", "activateRegion", "termBillingCity", "interiorCityLabel"],
  { LESTE_CITY_ZONES: regions.LESTE_CITY_ZONES },
);
const [dashboard, page, claude] = await Promise.all([read("app/dashboard-client.tsx"), read("app/page.tsx"), read("CLAUDE.md")]);

const STATUS_LESTE = "Interior/Leste/Termos da Leste/Status Termos - Leste/Status Paqueta.xlsx";
const FATURAMENTO_LESTE = "Interior/Leste/Termos da Leste/Faturamento Termos - Leste/Faturamento Paqueta.xlsx";
const STATUS_COMPARTILHADO = "Status Termos/Status 12-2026.xlsx";
const lida = (row, path) => h.normalizedRow(row, "a.xlsx", "Sheet1", path, 1);
const paqueta = (row) => row.__PAQUETA_TERMO === true;

test("the two Leste folders are recognized by name as Status Termos and Faturamento Termos", () => {
  // Uma linha qualquer: a pasta decide, não as colunas (o Status traz Data Negociação até na Cancelada).
  const linhas = [lida({ "Nº O.S": "123", "Data Negociação": "2026-12-01", Total: 10 }, STATUS_LESTE)];
  assert.equal(h.resolveTermSourceKind(linhas, STATUS_LESTE), "Status Termos");
  assert.equal(h.resolveTermSourceKind(linhas, FATURAMENTO_LESTE), "Faturamento Termos");
  assert.equal(h.resolveTermSourceKind(linhas, "Faturamento Termos/x.xlsx"), "Faturamento Termos");
  assert.equal(h.resolveTermSourceKind(linhas, "Status Termos/x.xlsx"), "Status Termos");
});

test("a zone 1 term in the Leste folders is Paquetá and counts on the Leste", () => {
  const status = lida({ "Nº O.S": "2984222", LOCALIDADE: 1, Situação: "NEGOCIAÇÃO" }, STATUS_LESTE);
  assert.equal(paqueta(status), true);
  assert.equal(status.CIDADE, "PAQUETA");
  assert.equal(status.LOCALIDADE, "PAQUETA");
  const faturamento = lida({ "Nº O.S": "2984222", LOCALIDADE: "001", Total: 250 }, FATURAMENTO_LESTE);
  assert.equal(paqueta(faturamento), true);
  h.activateRegion("leste");
  assert.equal(h.interiorCityLabel(h.termBillingCity(faturamento)), "Paquetá");
  h.activateRegion("lagos");
  // Na pasta da Leste, outra zona segue a dela (São Gonçalo, 16) e não vira Paquetá.
  assert.equal(paqueta(lida({ "Nº O.S": "1", LOCALIDADE: 16 }, STATUS_LESTE)), false);
});

test("bairro and district decide when the file brings them; the rest of zone 1 stays out", () => {
  assert.equal(paqueta(lida({ LOCALIDADE: 1, BAIRRO: "COPACABANA" }, STATUS_LESTE)), false);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, BAIRRO: "Paquetá" }, STATUS_LESTE)), true);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, DISTRITO: 7 }, STATUS_LESTE)), true);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, "Cód. Distrito": "07" }, STATUS_LESTE)), true);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, DISTRITO: 3 }, STATUS_LESTE)), false);
  // Na pasta compartilhada (todo o estado), a zona 1 sozinha não basta: só o bairro PAQUETA ou o distrito 7.
  assert.equal(paqueta(lida({ LOCALIDADE: 1 }, STATUS_COMPARTILHADO)), false);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, BAIRRO: "PAQUETA" }, STATUS_COMPARTILHADO)), true);
  assert.equal(paqueta(lida({ LOCALIDADE: 1, DISTRITO: 7 }, STATUS_COMPARTILHADO)), true);
  // Fora das pastas de termos nada muda (as atividades seguem a regra do bairro de antes).
  assert.equal(paqueta(lida({ LOCALIDADE: 1 }, "Interior/Leste/Atividades.xlsx")), false);
});

test("with the shared folder, only Paquetá comes from the Leste folders; billing picks the newest file per month for Paquetá apart", () => {
  const linha = (path, flag = false) => ({ __PATH: path, ...(flag ? { __PAQUETA_TERMO: true } : {}) });
  const rows = [
    linha(STATUS_COMPARTILHADO),
    linha(STATUS_LESTE, true),
    linha(STATUS_LESTE),
  ];
  assert.equal(regions.lesteTermRows(rows, "__PAQUETA_TERMO").length, 2);
  assert.match(dashboard, /const termStatusRows = lesteTermRows\(store\.termStatus, PAQUETA_TERM_FLAG\);/);
  assert.match(dashboard, /const termBillingRowsRead = lesteTermRows\(store\.termBilling, PAQUETA_TERM_FLAG\)\.filter\(/);
  assert.match(dashboard, /\(row\[PAQUETA_TERM_FLAG\] === true \? "\|PAQUETA" : ""\)/);
  assert.match(dashboard, /const PARSER_VERSION = (30|3[1-9]|[4-9]\d);/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /pegue o faturamento e o status de termos de Paquetá destas\s+pastas/);
});
