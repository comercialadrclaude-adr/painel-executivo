import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (04/12/2026): "No painel da lagos, Separe do time de serviços o que for de Recuperação de cortados e
// abra essa nova frente na árvore e no resumo da tela inicial." Respostas dele: "Só nos Termos" e "A meta do recuperação de
// cortados é 90 para este mês de dezembro". No mesmo dia ele mandou o Metas_Leste.xlsx, que já traz "Termos | Recuperação de
// Cortados | 30" (a frente vale nas duas regiões).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const run = (source, require = () => ({})) => {
  const context = vm.createContext({ exports: {}, require });
  vm.runInContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
};
const fronts = run(await read("lib/service-fronts.ts"));
const { buildTermTree } = run(await read("lib/term-tree.ts"));
const plain = (value) => JSON.parse(JSON.stringify(value));

const helpers = loadDashboardHelpers(["goalEntriesFromRows", "goalValue", "goalTotalValue", "norm"]);
const row = (record) => {
  const linha = { __FILE: "Metas_Leste.xlsx", __SHEET: "Metas Leste" };
  for (const [key, value] of Object.entries(record)) linha[helpers.norm(key)] = value;
  return linha;
};
// O Metas_Leste.xlsx que o usuário mandou (a última linha tem o mês como data, as outras como "dez/26").
const METAS_LESTE = [
  row({ "Mês": "dez/26", Indicador: "Venda", Frente: "Comercial", Meta: 0 }),
  row({ "Mês": "dez/26", Indicador: "Venda", Frente: "VCG", Meta: 0 }),
  row({ "Mês": "dez/26", Indicador: "Implantação", Frente: "Serviços", Meta: 370 }),
  row({ "Mês": "dez/26", Indicador: "Implantação", Frente: "VCG", Meta: 3260 }),
  row({ "Mês": "dez/26", Indicador: "Termos", Frente: "Serviços", Meta: 584 }),
  row({ "Mês": "dez/26", Indicador: "Termos", Frente: "VCG", Meta: 0 }),
  row({ "Mês": new Date(Date.UTC(2026, 11, 1)), Indicador: "Termos", Frente: "Recuperação de Cortados", Meta: 30 }),
];

test("the Recuperação de Cortados goal is its own front, not the Termos total, and counts in the total", () => {
  const entries = helpers.goalEntriesFromRows(METAS_LESTE);
  assert.equal(helpers.goalValue(entries, "2026-12", "termos", "Recuperação de Cortados"), 30);
  // O erro de antes: sem conhecer a frente, a linha caía no "Total" e a meta total de Termos virava 30.
  assert.equal(helpers.goalValue(entries, "2026-12", "termos", "Total"), null);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "termos"), 584 + 0 + 30);
  assert.equal(helpers.goalValue(entries, "2026-12", "termos", "Serviços"), 584);
  // As outras metas do arquivo seguem como vieram.
  assert.equal(helpers.goalValue(entries, "2026-12", "implantacao", "Serviços"), 370);
  assert.equal(helpers.goalValue(entries, "2026-12", "implantacao", "VCG"), 3260);
  assert.equal(helpers.goalTotalValue(entries, "2026-12", "venda"), 0);
  // O nome em qualquer escrita.
  for (const frente of ["RECUPERAÇÃO DE CORTADOS", "Recuperacao de cortados", "Recuperação"])
    assert.equal(
      helpers.goalValue(
        helpers.goalEntriesFromRows([row({ "Mês": "dez/26", Indicador: "Termos", Frente: frente, Meta: 90 })]),
        "2026-12",
        "termos",
        "Recuperação de Cortados",
      ),
      90,
      frente,
    );
});

test("the goals file is also read with the region in its name (Metas_Leste.xlsx)", () => {
  const regra = dashboard.match(/const isGoalsFile = (\/[^\n]+\/)\.test\(normalizedFileName\);/);
  assert.ok(regra, "a regra do nome do arquivo de metas");
  const isGoalsFile = (name) => new RegExp(regra[1].slice(1, -1)).test(helpers.norm(name));
  for (const name of ["Metas.xlsx", "metas.csv", "Metas_Leste.xlsx", "Metas Leste.xlsx", "METAS-LAGOS.xlsm"])
    assert.ok(isGoalsFile(name), name);
  for (const name of ["Metas antigas.xlsx", "Metas_Leste (1).xlsx copia", "Planilha de metas.xlsx"])
    assert.ok(!isGoalsFile(name), name);
  // A leitura mudou: a pasta é relida uma vez.
  assert.match(dashboard, /const PARSER_VERSION = 27;/);
});

test("the Recuperação de Cortados teams are found by the team front, in the Lagos and in the Leste", () => {
  for (const team of ["RIORCDIN-001", "RIORCSIN-017", "RIOPCRNT-231", "RIORCDLT-002", "RIORCSLT-001", "RIORCDNT-001"])
    assert.equal(fronts.isRecoveryTeam(team), true, team);
  for (const team of ["RIOFSCIN-001", "RIOPCDIN-004", "RIOVCGEXTIN-001", "RIOCERLT-010", ""])
    assert.equal(fronts.isRecoveryTeam(team), false, team);
  // O termo dela continua sendo de Serviços no Serviços × VCG (os PDFs e o texto seguem assim).
  assert.equal(fronts.termFrontForTeam("RIORCDIN-001"), "Serviços");
});

test("the term tree opens a Recuperação de Cortados branch between Serviços and VCG, and still adds up", () => {
  const front = (total, billed = 0) => ({
    total,
    billed,
    waitingOnTime: total - billed,
    waitingExpired: 0,
    noStatus: 0,
    cancelled: 0,
    nonBillable: 0,
  });
  const tree = buildTermTree({ services: front(10, 4), recovery: front(5, 1), vcg: front(3, 3) });
  assert.deepEqual(
    plain(tree.branches.map((branch) => [branch.key, branch.label, branch.value])),
    [
      ["services", "Serviços", 10],
      ["recovery", "Recuperação de Cortados", 5],
      ["vcg", "VCG", 3],
    ],
  );
  assert.equal(tree.total, 18);
  assert.equal(tree.consistent, true);
  // Sem a Recuperação (a árvore do PDF 2), só Serviços e VCG, como era.
  const report = buildTermTree({ services: front(15, 5), vcg: front(3, 3) });
  assert.deepEqual(plain(report.branches.map((branch) => branch.key)), ["services", "vcg"]);
  assert.equal(report.total, 18);
});

test("the dashboard: tree, goal table and Termos badge with the new front; PDFs and the matrix keep Serviços x VCG", async () => {
  // A árvore da aba Termos tem os três ramos; a do PDF 2, os dois de antes.
  assert.match(dashboard, /services: termTreeFront\("Serviços sem a Recuperação"\),\s*recovery: termTreeFront\("Recuperação de Cortados"\),\s*vcg: termTreeFront\("VCG"\),/);
  assert.match(dashboard, /const termTreeReport = buildTermTree\(\{\s*services: termTreeFront\("Serviços"\),\s*vcg: termTreeFront\("VCG"\),\s*\}\);/);
  assert.match(dashboard, /terms: treeForReport\(model\.termTreeReport, "TERMOS APLICADOS"\),/);
  // A tabela de metas do Resumo: a linha da Recuperação de Cortados, e Serviços sem ela.
  assert.match(dashboard, /label: "Termos · Recuperação de Cortados",\s*indicator: "termos",\s*front: "Recuperação de Cortados",\s*actual: "termsRecovery",/);
  assert.match(dashboard, /termsTotal: termsServices \+ termsRecovery \+ termsVcg,/);
  assert.match(dashboard, /periodTerms\.filter\(\(row\) => row\.front === "Serviços"\)\.length - termsRecovery;/);
  // O selo de meta da aba Termos mostra a meta dela.
  assert.match(dashboard, /recovery=\{model\.goalReferenceFronts\.termos\.recovery\}/);
  const badge = await read("components/goal-split-badge.tsx");
  assert.match(badge, /label="Recuperação de Cortados"/);
  // A matriz "por dia", os PDFs e o texto do WhatsApp seguem com Serviços × VCG: lá Serviços leva a meta da Recuperação.
  assert.match(dashboard, /termos: frontDailyGoals\(termGoalsWithRecovery, goalReferenceMonth\)/);
  assert.match(dashboard, /services: model\.termGoalsWithRecovery\.services,\s*vcg: model\.termGoalsWithRecovery\.vcg,/);
  assert.match(dashboard, /terms: \{\s*services: model\.termServices,\s*vcg: model\.termVcg,/);
  // Nenhuma meta escrita no código: a de 90 vem do Metas.xlsx.
  assert.doesNotMatch(dashboard, /Recuperação de Cortados"[^\n]*\b90\b/);
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "2026-12-04-recuperacao-de-cortados-termos";/);
});
