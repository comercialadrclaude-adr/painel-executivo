import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Aba "Cadastro Comercial e VCG" da Leste (22/12/2026): duas turmas separadas, só na tela.

const source = await readFile(new URL("../lib/cadastro-leste.ts", import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const { buildCadastroLeste, cadastroLesteGroupOf } = context.exports;
const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");

const row = (team, code, status, day, connection) => ({
  team,
  code,
  status,
  date: new Date(2026, 11, day),
  connection,
});

test("separa a turma do Comercial (recadastro) da turma do VCG pelo prefixo da equipe", () => {
  assert.equal(cadastroLesteGroupOf("RIORECTLT-001"), "comercial");
  assert.equal(cadastroLesteGroupOf("RIORECLT-005"), "comercial");
  assert.equal(cadastroLesteGroupOf("RIOVCGVENLT-017"), "vcg");
  assert.equal(cadastroLesteGroupOf("RIOVCGEXTLT-001"), null);
});

test("conta só Exec e Exoc, sem paralisadas nem canceladas, com a Assertividade do Pós-Corte", () => {
  const groups = buildCadastroLeste([
    row("RIORECTLT-001", "202012", "Finalizada", 1, "1"),
    row("RIORECTLT-001", "202012", "Finalizada", 1, "2"),
    row("RIORECTLT-001", "202012", "Encerrada com Ocorrência", 1, "3"),
    row("RIORECTLT-001", "202012", "Paralisada", 2, "4"),
    row("RIORECTLT-001", "202012", "Cancelada", 2, "5"),
    row("RIORECTLT-001", "DDS", "Finalizada", 2, ""),
    row("RIORECTLT-002", "202012", "Encerrada com Ocorrência", 3, "6"),
    row("RIOVCGVENLT-017", "302002", "Finalizada", 1, "7"),
    row("RIOVCGVENLT-017", "313001", "Encerrada com Ocorrência", 2, "8"),
  ]);
  const [comercial, vcg] = groups;
  assert.equal(comercial.id, "comercial");
  assert.equal(vcg.id, "vcg");
  assert.equal(comercial.total.exec, 2);
  assert.equal(comercial.total.exoc, 2);
  assert.equal(comercial.total.total, 4);
  assert.equal(comercial.teams.length, 2);
  const first = comercial.teams[0];
  assert.equal(first.total, 3);
  assert.equal(first.days, 1);
  assert.equal(first.perDay, 3);
  assert.equal(first.assertiveness, 2 / 3);
  assert.equal(vcg.total.total, 2);
  assert.equal(vcg.services.length, 2);
  assert.equal(comercial.daily.length, 2);
  for (const key of ["paused", "cancelled", "finalized", "withOccurrence", "effectiveness"])
    assert.equal(key in first, false);
});

test("a aba existe só na Leste, só na tela, e nenhum PDF, texto ou Excel a lê", async () => {
  assert.match(dashboard, /value="cadastro-leste"/);
  assert.match(dashboard, /region === "leste" \? \(\s*<TabsTrigger\s+value="cadastro-leste"/);
  assert.match(dashboard, /ACTIVE_REGION === "leste"\s*\? buildCadastroLeste/);
  for (const file of ["summary-report.ts", "summary-text.ts", "print-dashboard.ts", "summary-trees.ts"]) {
    const text = await readFile(new URL(`../lib/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /cadastroLeste|cadastro-leste/);
  }
  const reportData = dashboard.slice(dashboard.indexOf("summaryReportData"));
  assert.doesNotMatch(reportData.slice(0, 20000), /model\.cadastroLeste/);
});

test("a tela chama as colunas de Exec e Exoc e não mostra paralisadas nem canceladas", async () => {
  const panel = await readFile(new URL("../components/cadastro-leste-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, />Exec</);
  assert.match(panel, />Exoc</);
  assert.match(panel, /Assertividade/);
  assert.doesNotMatch(panel, /como no Pós-Corte/);
  assert.doesNotMatch(panel, /hint="Exec \+ Exoc"/);
  assert.doesNotMatch(panel, /Paralisadas<|Canceladas<|Finalizadas<|Enc\. c\/ ocorrência/);
});
