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

test("conta só os serviços de cada turma e calcula produtividade e efetividade", () => {
  const groups = buildCadastroLeste([
    row("RIORECTLT-001", "202012", "Finalizada", 1, "1"),
    row("RIORECTLT-001", "202012", "Finalizada", 1, "2"),
    row("RIORECTLT-001", "202012", "Paralisada", 2, "3"),
    row("RIORECTLT-001", "202012", "Cancelada", 2, "4"),
    row("RIORECTLT-001", "DDS", "Finalizada", 2, ""),
    row("RIORECTLT-002", "202012", "Encerrada com Ocorrência", 3, "5"),
    row("RIOVCGVENLT-017", "302002", "Finalizada", 1, "6"),
    row("RIOVCGVENLT-017", "313001", "Encerrada com Ocorrência", 2, "7"),
  ]);
  const [comercial, vcg] = groups;
  assert.equal(comercial.id, "comercial");
  assert.equal(vcg.id, "vcg");
  assert.equal(comercial.total.total, 5);
  assert.equal(comercial.total.finalized, 2);
  assert.equal(comercial.total.executed, 3);
  assert.equal(comercial.teams.length, 2);
  const first = comercial.teams[0];
  assert.equal(first.total, 4);
  assert.equal(first.days, 1);
  assert.equal(first.perDay, 2);
  assert.equal(first.effectiveness, 2 / 3);
  assert.equal(vcg.total.total, 2);
  assert.equal(vcg.services.length, 2);
  assert.equal(comercial.daily.length, 2);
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
