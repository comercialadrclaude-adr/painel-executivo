import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/12/2026): "Pode corrigir a regra pelo bairro". Paquetá vem nas planilhas com a localidade "RIO DE
// JANEIRO - A" (um pedaço grande do Rio: 88 bairros no Serviço Avulso de dez/26) e o bairro "PAQUETA". O painel tratava a
// localidade inteira como Paquetá; agora é o bairro que diz.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const regionsContext = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(await read("lib/regions.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  regionsContext,
);
const { LESTE_CITY_ZONES } = regionsContext.exports;
const h = loadDashboardHelpers(["norm", "normalizedRow", "activateRegion", "isInteriorCity", "interiorCityLabel"], {
  LESTE_CITY_ZONES,
});
const [dashboard, page, claude] = await Promise.all([read("app/dashboard-client.tsx"), read("app/page.tsx"), read("CLAUDE.md")]);
const lida = (row) => h.normalizedRow(row, "a.xlsx", "Sheet1", "Interior/Leste/a.xlsx", 1);

test("the row of the PAQUETA bairro gets the city PAQUETA when read; the rest of Rio-A stays Rio", () => {
  // Atividade (Cidade + Bairro), como no "Atividades-ÁGUAS_DO_RIO_07_12_26.xlsx" (RIOSTDLT-002, corte por débito).
  const atividade = lida({ Recurso: "RIOSTDLT-002", Cidade: "RIO DE JANEIRO - A", Bairro: "PAQUETA", Matrícula: 400201778 });
  assert.equal(atividade.CIDADE, "PAQUETA");
  const penha = lida({ Recurso: "RIOMNTLT-001", Cidade: "RIO DE JANEIRO - A", Bairro: "PENHA" });
  assert.equal(penha.CIDADE, "RIO DE JANEIRO - A");
  // Serviço Avulso (Nome da Localidade + Nome do Bairro).
  const avulso = lida({ "N. da Ligacao": "400201778", "Nome da Localidade": "RIO DE JANEIRO - A", "Nome do Bairro": "PAQUETA" });
  assert.equal(avulso["NOME DA LOCALIDADE"], "PAQUETA");
  // Outras cidades não mudam, mesmo com um bairro chamado Paquetá em outro lugar que não o Rio.
  assert.equal(lida({ Cidade: "SAO GONCALO", Bairro: "PAQUETA" }).CIDADE, "SAO GONCALO");
  assert.equal(lida({ Cidade: "SAO GONCALO", Bairro: "CENTRO" }).CIDADE, "SAO GONCALO");
});

test("on the Leste, Paquetá is the PAQUETA city and the Rio-A locality no longer counts", () => {
  h.activateRegion("leste");
  assert.equal(h.isInteriorCity("PAQUETA"), true);
  assert.equal(h.interiorCityLabel("PAQUETA"), "Paquetá");
  // Desde 11/12/2026 a zona 1 - RIO DE JANEIRO é da Leste (pedido do usuário): o Rio-A conta como "Rio de Janeiro".
  assert.equal(h.isInteriorCity("RIO DE JANEIRO - A"), true);
  assert.equal(h.interiorCityLabel("RIO DE JANEIRO - A"), "Rio de Janeiro");
  h.activateRegion("lagos");
  assert.equal(h.isInteriorCity("PAQUETA"), false);
  // A leitura mudou: a pasta tem de ser relida.
  assert.match(dashboard, /const PARSER_VERSION = (29|[3-9]\d);/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Pode\s+corrigir\s+a\s+regra\s+pelo\s+bairro/);
});
