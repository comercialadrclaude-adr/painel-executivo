import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, loadSummaryText, loadSummaryTrees, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (07/12/2026), com o print do quadro Resultado dos Termos no PDF (Serviços 60 · VCG 1 · Total 61):
// "Está faltando o Recuperação de cortados no resumo por frente. Veja onde mais está faltando e insira." A frente, que
// em 04/12/2026 entrou na árvore, na tabela de metas do Resumo e no selo da aba Termos, passa a ter linha própria também
// no quadro Resultado dos dois PDFs (e do arquivo Lagos + Leste), na árvore do PDF 2, no texto do WhatsApp, na matriz
// "por dia" dos Termos e no Excel. Serviços passa a ser SEM ela, e as três somam o Total, que não muda.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const report = loadSummaryReport();
const text = loadSummaryText();
const mappers = loadSummaryTrees();
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const plain = (value) => JSON.parse(JSON.stringify(value));

// Dez/26 da Lagos: 61 termos, 50 de Serviços, 10 da Recuperação de Cortados e 1 da VCG; metas 200 + 90 + 0 = 290.
const withRecovery = (frontGoals = { services: 200, recovery: 90, vcg: 0 }, goal = 290) => {
  const base = reportData();
  return {
    ...base,
    production: {
      ...base.production,
      terms: { services: 50, recovery: 10, vcg: 1, total: 61 },
      goals: { ...base.production.goals, terms: goal },
      frontGoals: {
        sales: { services: 253, vcg: 0 },
        implantation: { services: 300, vcg: 243 },
        terms: frontGoals,
      },
    },
  };
};
const termsBlock = (html) => textOf(html.slice(html.indexOf('class="block s-terms"')));

test("PDF 1: the Termos Resultado table has a Recuperação de Cortados row between Serviços and VCG, and the Total is the same", () => {
  const termos = termsBlock(report.buildSummaryReportHtml(withRecovery(), "t"));
  assert.match(
    termos,
    /Serviços 50 200 150 75,0% Recuperação de Cortados 10 90 80 88,9% VCG 1 0 — — Total 61 290 229 79,0%/,
  );
  // Sem a meta dela no Metas.xlsx, a linha diz "Sem meta" (nunca um valor fixo).
  const semMeta = termsBlock(report.buildSummaryReportHtml(withRecovery({ services: 200, recovery: null, vcg: 0 }, 200), "t"));
  assert.match(semMeta, /Recuperação de Cortados 10 Sem meta — —/);
});

test("PDF 2: the same row in the goals table and a Recuperação de Cortados branch in the term tree", () => {
  const leaf = (label, value, tone) => ({ label, value, tone });
  const leaves = (v) => [leaf("Faturado", v, "green")];
  const data = {
    ...withRecovery(),
    trees: {
      sales: reportData().trees?.sales ?? mappers.salesTreeForReport({
        label: "TOTAL DE VENDAS",
        total: 1,
        commercial: { label: "Venda comercial", value: 1 },
        faturable: { label: "Base Faturável", value: 0, leaves: [] },
        otherChannels: { label: "Venda Outros Canais", value: 0 },
      }),
      implantation: mappers.treeForReport({ label: "IMPLANTAÇÕES TOTAL", total: 0, branches: [] }),
      terms: mappers.treeForReport(
        {
          label: "TERMOS",
          total: 61,
          branches: [
            { key: "services", label: "Serviços", value: 50, leaves: leaves(50) },
            { key: "recovery", label: "Recuperação de Cortados", value: 10, leaves: leaves(10) },
            { key: "vcg", label: "VCG", value: 1, leaves: leaves(1) },
          ],
        },
        "TERMOS APLICADOS",
      ),
    },
  };
  // O ramo leva a cor dele (âmbar claro), não a de Serviços.
  assert.deepEqual(plain(data.trees.terms.branches.map((branch) => branch.front)), ["services", "recovery", "vcg"]);
  const html = report.buildSummaryReportTreesHtml(data, "t");
  assert.match(html, /\.t-node\.recovery \{/);
  assert.match(html, /<div class="t-node recovery"><span>Recuperação de Cortados<\/span><b>10<\/b>/);
  assert.match(termsBlock(html), /Recuperação de Cortados 10 90 80 88,9% VCG 1 0 — — Total 61 290 229 79,0%/);
});

test("without the recovery split (Vendas, Implantações, old data) the table is the one from before", () => {
  // (A tabela "Termos aplicados por frente de serviço" já tinha a frente; o que não muda é o quadro Resultado.)
  const resultado = (html) => {
    const termos = termsBlock(html);
    return termos.slice(0, termos.indexOf("Termos aplicados por frente de serviço"));
  };
  const base = reportData();
  assert.match(resultado(report.buildSummaryReportHtml(base, "t")), /Serviços 334 Sem meta — — VCG 50 Sem meta — — Total 384 354/);
  assert.doesNotMatch(resultado(report.buildSummaryReportHtml(base, "t")), /Recuperação de Cortados/);
  // E as Vendas e Implantações nunca têm a linha.
  const vendasEImpl = textOf(report.buildSummaryReportHtml(withRecovery(), "t").split('class="block s-terms"')[0]);
  assert.doesNotMatch(vendasEImpl, /Recuperação de Cortados/);
});

test("the WhatsApp text has the Recuperação de Cortados line and its goal", () => {
  const resumo = text.buildSummaryText(withRecovery());
  const termos = resumo.slice(resumo.indexOf("*TERMOS*"));
  assert.match(termos, /\*Serviços:\* 50\n\*Recuperação de Cortados:\* 10\n\*VCG:\* 1\n\*Total:\* 61/);
  assert.match(termos, /\*Meta:\* Serviços 200 · Recuperação de Cortados 90 · VCG 0 · Total 290/);
  // Sem a divisão (dados antigos), o texto é o de antes.
  assert.doesNotMatch(text.buildSummaryText(reportData()), /Recuperação de Cortados/);
});

test("the dashboard sends Serviços without the recovery, the recovery and its own goal to the PDFs and the text", () => {
  const corpo = dashboard.slice(dashboard.indexOf("function summaryReportData()"));
  assert.match(
    corpo,
    /terms: \{\s*services: model\.termServices - model\.termRecovery,\s*recovery: model\.termRecovery,\s*vcg: model\.termVcg,\s*total: model\.termsProduced,/,
  );
  assert.match(
    corpo,
    /terms: \{\s*services: model\.goalReferenceFronts\.termos\.services,\s*recovery: model\.goalReferenceFronts\.termos\.recovery,\s*vcg: model\.goalReferenceFronts\.termos\.vcg,/,
  );
  // O número é o do ramo dela na árvore da aba Termos.
  assert.match(dashboard, /termRecovery: termTreeFront\("Recuperação de Cortados"\)\.total,/);
  // A soma da meta de Serviços com a dela (a versão de 04/12/2026) não existe mais.
  assert.doesNotMatch(dashboard, /termGoalsWithRecovery/);
  // O Excel também separa: Serviços (Comercial) sem ela, e a linha dela.
  assert.match(dashboard, /\{ Indicador: "Termos aplicados — Recuperação de Cortados", Valor: model\.termRecovery \}/);
  assert.match(dashboard, /\{ Indicador: "Recuperação de Cortados", Valor: model\.termRecovery \}/);
  assert.match(dashboard, /Indicador: "Comercial", Valor: model\.termServices - model\.termRecovery \}/);
});

test("the Termos daily matrix gets a Recuperação de Cortados row, with its own daily goal; the other matrices don't", async () => {
  const run = (source) => {
    const context = vm.createContext({ exports: {} });
    vm.runInContext(
      ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
        .outputText,
      context,
    );
    return context.exports;
  };
  const { buildDailyMatrix, goalPerBusinessDay, heatColor, MATRIX_PALETTE } = run(await read("lib/daily-matrix.ts"));
  const input = {
    servicesLabel: "Serviços",
    vcgLabel: "VCG",
    recoveryLabel: "Recuperação de Cortados",
    days: [
      { day: "2026-12-01", services: 3, recovery: 2, vcg: 1, total: 6 },
      { day: "2026-12-02", services: 0, recovery: 4, vcg: 0, total: 4 },
    ],
    goals: { services: 200 / 22, vcg: null, total: null, recovery: 90 / 22 },
    goalMonth: "2026-12",
    goalMonthLabel: "dez/26",
    businessDays: 22,
    monthGoal: 290,
  };
  const [band] = buildDailyMatrix(input);
  // O dia só com termos da Recuperação também aparece, e o total do dia soma as três linhas.
  assert.deepEqual(plain(band.columns.map((column) => [column.dd, column.recovery, column.total])), [
    ["01", 2, 6],
    ["02", 4, 4],
  ]);
  assert.deepEqual(plain(band.totals), { services: 3, vcg: 1, recovery: 6, total: 10 });
  assert.equal(goalPerBusinessDay(input).recovery, 90 / 22);
  // A linha dela é âmbar claro, com a tinta escura da mesma cor.
  assert.equal(heatColor("recovery", 4, 4).background, MATRIX_PALETTE.recovery.ramp[6]);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(MATRIX_PALETTE.recovery.ramp[6].slice(i, i + 2), 16));
  assert.ok(r > g && g > b, "âmbar");
  // O painel: só os Termos passam o nome da linha; Serviços conta sem ela.
  assert.match(dashboard, /goalReferenceFronts\.termos,\n        "Recuperação de Cortados",\n      \),/);
  assert.match(dashboard, /else if \(isRecoveryTeam\(row\.team\)\) current\.recovery \+= 1;/);
  assert.match(dashboard, /termos: frontDailyGoals\(goalReferenceFronts\.termos, goalReferenceMonth\)/);
  const matriz = dashboard.slice(dashboard.indexOf("function DailyGoalMatrix("), dashboard.indexOf("function Panel("));
  assert.match(matriz, /\["recovery", chart\.recoveryLabel, MATRIX_PALETTE\.recovery\.accent\]/);
  assert.match(matriz, /color: MATRIX_PALETTE\.recovery\.ink/);
});

test("the visible change raised the APP_BUILD and the docs record it", async () => {
  assert.match(await read("app/page.tsx"), /const APP_BUILD = "2026-12-07-recuperacao-de-cortados-pdf";/);
  const claude = await read("CLAUDE.md");
  assert.match(claude, /Está faltando o Recuperação de cortados no resumo por frente/);
});
