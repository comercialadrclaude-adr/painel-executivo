import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
function functionSource(name) {
  const start = dashboard.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} precisa existir`);
  return dashboard.slice(start, dashboard.indexOf("\n}\n", start));
}

test("a resposta atual sem termo não cai no histórico de JSON/Body", () => {
  const response = functionSource("termServiceResponse");
  const authoritative = response.indexOf('if (response) return preservedServiceMarkers(response) ?? "";');
  const fallback = response.indexOf('"Resposta Adicional Posterior JSON"');
  assert.ok(authoritative >= 0 && authoritative < fallback);
  assert.match(functionSource("preservedServiceMarkers"), /response \? "SEM CODIGO DE TERMO" : null/);
  // A versão do parser nunca volta atrás. O que importa aqui é o PISO — a
  // versão que trouxe esta mudança —, não o número exato: fixar o número faz
  // todo bump futuro quebrar um teste que não tem nada a ver com ele.
  assert.ok(
    Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 17,
    "PARSER_VERSION não pode ficar abaixo de 17",
  );
});

test("código do termo é um serviço adicional completo, nunca a atividade principal ou parte de um ID", () => {
  // 218003 entrou na lista pela aba de esgoto; os três códigos de termo
  // seguem preservados, que é o que este teste protege.
  assert.ok(dashboard.includes(String.raw`/\b(?:110013|210013|310013|218003|RIOVCGEXTIN)\b/g`));
  for (const name of ["appliedTermFront", "isTermService", "isTermVcg"]) {
    const source = functionSource(name);
    assert.match(source, /termServiceResponse\(row\)/);
    assert.doesNotMatch(source, /activityCode\(row\)/);
  }
  assert.match(functionSource("isTermService"), /!extra\.includes\("310013"\)/);
  assert.doesNotMatch(functionSource("isInteriorTermReferenceRow"), /termServiceResponse\(row\)/);
  assert.match(functionSource("isInteriorTermReferenceRow"), /return isInteriorCity\(activityCity\(row\)\);/);
  assert.doesNotMatch(functionSource("buildTermCases"), /2026-09-07|07\/09\/2026/);
});

test("produção diária usa os mesmos casos dos cartões, em matriz", () => {
  const start = dashboard.indexOf("const termDailyProductionMap = new Map<");
  const daily = dashboard.slice(start, dashboard.indexOf("const termCasesFromReference", start));
  assert.match(daily, /termCases\.forEach/);
  assert.match(daily, /row\.application \?\? row\.notification/);
  assert.match(daily, /total: row\.services \+ row\.recovery \+ row\.vcg/);
  const panelStart = dashboard.indexOf('title="Produção diária por frente"');
  const panel = dashboard.slice(panelStart, dashboard.indexOf("</Panel>", panelStart));
  // A matriz mostra Serviços e VCG em linhas separadas, no mesmo quadro.
  assert.match(panel, /<DailyGoalMatrix chart=\{model\.dailyCharts\.terms\} \/>/);
  assert.doesNotMatch(panel, /<BarChart|ResponsiveContainer/);
  // E a série dela é a mesma que o modelo calcula dos termCases do card.
  assert.match(dashboard, /termDailyProduction,\s+dailyGoals\.termos,\s+goalReferenceTotals\.termos,/);
});

test("termos por frente de serviço somam os mesmos casos do card Termos aplicados", () => {
  // A tabela da aba e a do PDF saem do mesmo campo do modelo, calculado sobre
  // os mesmos termCases do card.
  const start = dashboard.indexOf("const termDailyProductionMap = new Map<");
  const bloco = dashboard.slice(start, dashboard.indexOf("const termCasesFromReference", start));
  assert.match(bloco, /groupTermsByServiceFront\(termCases\.map\(\(row\) => row\.team\)\)/);
  assert.match(dashboard, /const appliedTotal = termCases\.length;/);
  assert.match(dashboard, /termsByServiceFront,\n\s+termsUnmappedTeams,/);
  const panelStart = dashboard.indexOf('title="Termos aplicados por frente de serviço"');
  const panel = dashboard.slice(panelStart, dashboard.indexOf("</Panel>", panelStart));
  assert.match(panel, /model\.termsByServiceFront\.map/);
  assert.match(panel, /brNumber\(model\.termsProduced\)/);
  assert.match(panel, /model\.termsUnmappedTeams/);
});

test("frente do termo (Serviços/VCG) vem da equipe, igual à tabela por frente de serviço", () => {
  const source = functionSource("buildTermCases");
  // A equipe é calculada uma vez e dela saem a frente do card e a linha da tabela.
  assert.match(source, /const front = termFrontForTeam\(team\);/);
  assert.match(source, /^\s+team,$/m);
  assert.doesNotMatch(source, /appliedTermFront\(row\) ===/);
  assert.doesNotMatch(dashboard, /function referenceTermFront/);
  // O código do serviço só decide se a linha é um termo.
  assert.match(functionSource("appliedTermFront"), /310013/);
  // O card VCG conta os casos da frente VCG (a mesma da tabela), e Serviços é o resto.
  assert.match(dashboard, /const appliedVcg = termCases\.filter\(\s*\(row\) => row\.front === "VCG",\s*\)\.length;/);
  assert.match(dashboard, /termServices: appliedTotal - appliedVcg,/);
  // Nenhuma nota de card diz que a frente vem do código.
  assert.doesNotMatch(dashboard, /note="Código 310013"/);
  assert.doesNotMatch(dashboard, /Serviços 110013\/210013 · VCG 310013/);
  // E os três cards (Termos aplicados, Serviços, VCG) ficam sem legenda: o
  // usuário pediu para tirá-las (07/10/2026).
  assert.doesNotMatch(dashboard, /Equipes VCG \(RIOVCGEXTIN, RIOVCGVARTIN\)/);
});

test("resposta vazia em coluna ativa não libera fallback, preservando arquivos antigos", () => {
  const source = functionSource("preserveCurrentTermResponses");
  assert.match(source, /rows\.some/);
  assert.match(source, /if \(!hasCurrentResponses\) return;/);
  assert.match(source, /rows\.forEach/);
  assert.match(source, /"SERVICO ADICIONAIS RESPOSTA"\] = "SEM CODIGO DE TERMO"/);
  const start = dashboard.indexOf("selectedRows = read.rows;");
  const block = dashboard.slice(start, dashboard.indexOf("selectedRowsRead = read.total;", start));
  assert.match(block, /selectedKind === "Atividades"/);
  assert.match(block, /preserveCurrentTermResponses\(selectedRows\)/);
});

test("divide as fontes de termos no corte entre agosto e setembro de 2026", () => {
  const source = functionSource("buildTermCases");
  assert.match(dashboard, /const OFFICIAL_TERM_HISTORY_END = "2026-08";/);
  assert.match(dashboard, /const LIVE_TERM_HISTORY_START = "2026-09";/);
  assert.match(source, /\.filter\(isOfficialTermHistoryRow\)/);
  assert.match(source, /\.filter\(isOfficialTermHistoryPeriod\)/);
  assert.match(source, /activities\.filter\(isLiveTermPeriod\)\.forEach/);
});
