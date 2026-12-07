import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário (07/12/2026): "RIOCOBB1-040, RIOCOBB1-057, RIOGCLNT-005, RIOGCLNT-006, RIOGCLNT-008. Vamos mapear essas
// equipes no painel da lagos também. Não são daqui mas vieram fazer serviços aqui. Pode atrelar a suas frentes". Elas estavam
// em "Não mapeada" na tabela "Termos aplicados por frente de serviço".

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(await read("lib/service-fronts.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const fronts = context.exports;

test("the teams from outside the Interior get the front of their name, and their terms stay in Serviços", () => {
  for (const team of ["RIOCOBB1-040", "RIOCOBB1-057"]) assert.equal(fronts.serviceFrontForTeam(team), "Cobrança", team);
  for (const team of ["RIOGCLNT-005", "RIOGCLNT-006", "RIOGCLNT-008"])
    assert.equal(fronts.serviceFrontForTeam(team), "Grandes Clientes", team);
  for (const team of ["RIOCOBB1-040", "RIOGCLNT-008"]) assert.equal(fronts.termFrontForTeam(team), "Serviços", team);
  // Saem de "Não mapeada" na tabela por frente.
  const { fronts: porFrente, unmappedTeams } = fronts.groupTermsByServiceFront([
    "RIOCOBB1-040",
    "RIOCOBB1-057",
    "RIOGCLNT-005",
    "RIOGCLNT-006",
    "RIOGCLNT-008",
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(unmappedTeams)), []);
  assert.deepEqual(
    JSON.parse(JSON.stringify(porFrente.map((item) => [item.name, item.count]))),
    [["Grandes Clientes", 3], ["Cobrança", 2]],
  );
  // As equipes parecidas que já estavam na tabela não mudaram.
  assert.equal(fronts.serviceFrontForTeam("RIOCOBIN-001"), "Cobrança");
  assert.equal(fronts.serviceFrontForTeam("RIOGCLLNT-001"), "Grandes Clientes");
});

test("the docs record the teams", async () => {
  assert.match(await read("CLAUDE.md"), /RIOCOBB1-040, RIOCOBB1-057, RIOGCLNT-005/);
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "2026-12-07-equipes-de-fora-na-lagos";/);
});
