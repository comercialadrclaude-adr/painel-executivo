import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

async function dashboardSource() {
  return readFile(`${root}/app/dashboard-client.tsx`, "utf8");
}

// Uma planilha "Total de Termos" que o usuário carrega manualmente: cobre um
// ano inteiro de termos de uma vez, usada só para completar as O.S. que os
// exports diários de Atividades (em formatos antigos) nunca capturaram —
// sem inflar Venda/Implantação/SLA com essas mesmas linhas.

test("recognizes a Total de Termos file by name, kept apart from Atividades", async () => {
  const dashboard = await dashboardSource();

  assert.match(dashboard, /"Termos Referência"/);
  assert.match(
    dashboard,
    /const isTermReferenceFile = normalizedFileName\.startsWith\("TOTAL DE TERMOS"\)/,
  );

  // A checagem por nome tem que decidir o kind ANTES de classifyRows, ou a
  // planilha (que tem as mesmas colunas de um export de Atividades) seria
  // classificada como "Atividades" e poluiria as outras abas.
  const detectStart = dashboard.indexOf("const detectedKind = classifyRows(sample);");
  const detectBlock = dashboard.slice(detectStart, detectStart + 220);
  assert.match(
    detectBlock,
    /const kind = isTermReferenceFile\s*\n\s*\? "Termos Referência"/,
  );

  // As linhas só entram em parsed.termReference — nunca em parsed.activities.
  assert.match(
    dashboard,
    /if \(kind === "Termos Referência"\)\s*\n\s*appendRows\(parsed\.termReference, rows\);/,
  );
});

test("carries termReference through the cache and the combined store", async () => {
  const dashboard = await dashboardSource();

  const cachedFileStart = dashboard.indexOf("type CachedFileData = {");
  const cachedFileBlock = dashboard.slice(
    cachedFileStart,
    dashboard.indexOf("};", cachedFileStart),
  );
  assert.match(cachedFileBlock, /termReference: Row\[\];/);

  const dataStoreStart = dashboard.indexOf("type DataStore = {");
  const dataStoreBlock = dashboard.slice(
    dataStoreStart,
    dashboard.indexOf("};", dataStoreStart),
  );
  assert.match(dataStoreBlock, /termReference: Row\[\];/);

  assert.match(
    dashboard,
    /appendRows\(next\.termReference, cached\.termReference \?\? \[\]\);/,
  );

  // EMPTY (the initial store before anything loads) and emptyCachedFile must
  // both carry the field too, or a fresh session throws on store.termReference.
  const emptyStart = dashboard.indexOf("const EMPTY: DataStore = {");
  assert.match(
    dashboard.slice(emptyStart, dashboard.indexOf("};", emptyStart)),
    /termReference: \[\],/,
  );
  const emptyCachedStart = dashboard.indexOf(
    "function emptyCachedFile(input: SelectedFile): CachedFileData {",
  );
  assert.match(
    dashboard.slice(emptyCachedStart, dashboard.indexOf("\n}\n", emptyCachedStart)),
    /termReference: \[\],/,
  );
});

test("fills only the O.S. that live Atividades never captured, never overriding one that did", async () => {
  const dashboard = await dashboardSource();
  const start = dashboard.indexOf("function buildTermCases(");
  const block = dashboard.slice(start, dashboard.indexOf("\n  return appliedCases.map", start));

  assert.match(block, /referenceRows: Row\[\] = \[\],/);

  // O.S. ("Cód. Protocolo Origem") — não "ID da Atividade" — tem que ser o
  // critério de "esta O.S. já existe": um ID numerado diferente entre a
  // planilha de referência e os exports diários faria a mesma O.S. contar
  // duas vezes se o critério fosse a chave composta.
  assert.match(block, /const liveOs = new Set<string>\(\);/);
  assert.match(
    block,
    /activities\.forEach\(\(row, index\) => \{\s*\n\s*const item = toAppliedCase\(row, index, false\);\s*\n\s*if \(!item\) return;\s*\n\s*liveOs\.add\(item\.os\);/,
  );
  assert.match(
    block,
    /referenceRows\.forEach\(\(row, index\) => \{\s*\n\s*const item = toAppliedCase\(row, index, true\);\s*\n\s*if \(!item \|\| liveOs\.has\(item\.os\)\) return;/,
  );

  // fromReference tem que sobreviver até o TermCase final, para a Auditoria
  // e a aba Termos poderem mostrar quantos casos vieram da referência.
  const typeStart = dashboard.indexOf("type TermCase = {");
  assert.match(
    dashboard.slice(typeStart, dashboard.indexOf("};", typeStart)),
    /fromReference: boolean;/,
  );
  assert.match(
    dashboard,
    /return appliedCases\.map\(\(\{ key, os, appliedRows, fromReference \}\) => \{/,
  );
  const returnObjStart = dashboard.indexOf(
    "nonBillable: Boolean(nonBillableReason),",
    start,
  );
  assert.match(
    dashboard.slice(returnObjStart, returnObjStart + 120),
    /fromReference,/,
  );
});

test("passes store.termReference into buildTermCases and counts the gap it fills", async () => {
  const dashboard = await dashboardSource();

  assert.match(
    dashboard,
    /buildTermCases\(\s*scopedActivities,\s*store\.termStatus,\s*store\.termBilling,\s*store\.termReference,\s*\)/,
  );

  assert.match(
    dashboard,
    /const termCasesFromReference = termCasesAllPeriods\.filter\(\s*\(row\) => row\.fromReference,\s*\)\.length;/,
  );
  // Exposed on `model` so both the Auditoria KPI and the Termos panel note
  // below can read it.
  assert.match(dashboard, /\n {6}termCasesFromReference,\n/);
});

test("shows the reference-file gap-fill in the Auditoria tab and the term matrix", async () => {
  const dashboard = await dashboardSource();

  const auditStart = dashboard.indexOf('value="auditoria"');
  const auditBlock = dashboard.slice(auditStart, dashboard.indexOf("</div>\n              <Panel", auditStart));
  assert.match(auditBlock, /label="Termos de referência"/);
  assert.match(auditBlock, /value=\{brNumber\(store\.termReference\.length\)\}/);

  const matrixStart = dashboard.indexOf(
    'title="Mês de aplicação × mês de faturamento"',
  );
  const matrixBlock = dashboard.slice(
    matrixStart,
    dashboard.indexOf("</Panel>", matrixStart),
  );
  assert.match(matrixBlock, /model\.termCasesFromReference \?/);
  assert.match(matrixBlock, /completadas/);
});

test("bumps PARSER_VERSION so a file already cached as Atividades gets reclassified", async () => {
  const dashboard = await dashboardSource();
  assert.match(dashboard, /const PARSER_VERSION = 12;/);
  assert.match(
    dashboard,
    /A versão 12 refaz o cache para reconhecer um arquivo "Total de Termos"/,
  );
});
