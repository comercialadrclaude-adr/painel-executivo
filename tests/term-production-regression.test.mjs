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
  for (const name of ["appliedTermFront", "isTermService", "isTermVcg", "referenceTermFront"]) {
    const source = functionSource(name);
    assert.match(source, /termServiceResponse\(row\)/);
    assert.doesNotMatch(source, /activityCode\(row\)/);
  }
  assert.match(functionSource("isTermService"), /!extra\.includes\("310013"\)/);
  assert.doesNotMatch(functionSource("isInteriorTermReferenceRow"), /termServiceResponse\(row\)/);
  assert.match(functionSource("isInteriorTermReferenceRow"), /return isInteriorCity\(activityCity\(row\)\);/);
  assert.doesNotMatch(functionSource("buildTermCases"), /2026-09-07|07\/09\/2026/);
});

test("produção diária usa os mesmos casos dos cartões e gráfico de altura limitada", () => {
  const start = dashboard.indexOf("const termDailyProductionMap = new Map<");
  const daily = dashboard.slice(start, dashboard.indexOf("const termCasesFromReference", start));
  assert.match(daily, /termCases\.forEach/);
  assert.match(daily, /row\.application \?\? row\.notification/);
  assert.match(daily, /total: row\.services \+ row\.vcg/);
  const panelStart = dashboard.indexOf('title="Produção diária por frente"');
  const panel = dashboard.slice(panelStart, dashboard.indexOf("</Panel>", panelStart));
  assert.match(panel, /h-\[280px\].*sm:h-\[320px\]/);
  assert.match(panel, /data=\{model\.termDailyProduction\}/);
  // O gráfico mostra Serviços e VCG como barras separadas; o total soma os
  // dois num card de estatística abaixo, não numa terceira barra.
  assert.match(panel, /dataKey="services"/);
  assert.match(panel, /dataKey="vcg"/);
  assert.match(panel, /\{brNumber\(model\.termsProduced\)\}/);
  assert.doesNotMatch(panel, /formatter=\{\(value: number\)/);
  assert.doesNotMatch(panel, /<table/);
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
