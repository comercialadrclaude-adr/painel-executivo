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
  const block = dashboard.slice(start, dashboard.indexOf("\n  const appliedCasesByOsAndDate", start));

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
    /const appliedCasesByOsAndDate = new Map/,
  );
  assert.match(
    dashboard,
    /return \[\.\.\.appliedCasesByOsAndDate\.values\(\)\]\.map\(/,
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

// Conferido diretamente contra Total_de_Termos__2026.xlsx (2.459 linhas): a
// regra normal (appliedTermFront) só reconhecia 2.455 — 2 linhas com status
// "Paralisada" e 2 com o código 110013 aplicado por uma equipe cujo nome
// contém "VCG" (RIOVCGEXTIN) ficavam de fora. O usuário já validou que as
// 2.459 são termos de verdade; só falta decidir a frente de cada uma.
test("accepts every reference row as a term, deciding only the front", async () => {
  const dashboard = await dashboardSource();

  const referenceFrontStart = dashboard.indexOf(
    "function referenceTermFront(row: Row): \"Serviços\" | \"VCG\" {",
  );
  assert.ok(referenceFrontStart > 0, "referenceTermFront not found");
  const referenceFrontBlock = dashboard.slice(
    referenceFrontStart,
    dashboard.indexOf("\n}\n", referenceFrontStart),
  );
  // Ao contrário de appliedTermFront, 110013/210013 valem mesmo quando a
  // equipe tem "VCG" no nome — é exatamente o caso que appliedTermFront
  // descartava.
  assert.doesNotMatch(referenceFrontBlock, /!activityTeam\(row\)\.includes\("VCG"\)/);
  assert.match(referenceFrontBlock, /extra\.includes\("310013"\)/);
  assert.match(
    referenceFrontBlock,
    /extra\.includes\("110013"\) \|\| extra\.includes\("210013"\)/,
  );
  // Sem nenhum código reconhecido (as duas linhas "Paralisada", cujo JSON de
  // resposta não chegou a ser preenchido), cai para a equipe.
  assert.match(
    referenceFrontBlock,
    /return activityTeam\(row\)\.includes\("VCG"\) \? "VCG" : "Serviços";/,
  );

  const gateStart = dashboard.indexOf("function isInteriorTermReferenceRow(row: Row) {");
  assert.ok(gateStart > 0, "isInteriorTermReferenceRow not found");
  assert.match(
    dashboard.slice(gateStart, dashboard.indexOf("\n}\n", gateStart)),
    /return isInteriorCity\(activityCity\(row\)\);/,
  );

  // toAppliedCase: linhas ao vivo continuam exigindo appliedTermFront
  // (status executado + código) exatamente como antes — essa regra já foi
  // validada mês a mês contra dados reais e não deve mudar. Linhas de
  // referência só exigem a cidade.
  const toAppliedStart = dashboard.indexOf(
    "const toAppliedCase = (row: Row, index: number, fromReference: boolean) => {",
  );
  const toAppliedBlock = dashboard.slice(toAppliedStart, toAppliedStart + 900);
  assert.match(
    toAppliedBlock,
    /if \(fromReference\) \{\s*\n\s*if \(!isInteriorTermReferenceRow\(row\)\) return null;\s*\n\s*\} else if \(!appliedTermFront\(row\)\) return null;/,
  );

  // A frente final também tem que consultar o resolvedor certo por origem —
  // senão toda O.S. só-referência cairia em "Serviços" por padrão, porque
  // appliedTermFront sempre devolve null para essas linhas.
  assert.match(
    dashboard,
    /\(fromReference \? referenceTermFront\(row\) : appliedTermFront\(row\)\) ===\s*\n\s*"VCG"/,
  );
});

test("flags each Termos export row with where it came from", async () => {
  const dashboard = await dashboardSource();
  const sheetStart = dashboard.indexOf('appendSheet(\n        "Termos",');
  assert.ok(sheetStart > 0, "Termos export sheet not found");
  const sheetBlock = dashboard.slice(sheetStart, dashboard.indexOf(");", sheetStart));

  assert.match(
    sheetBlock,
    /Origem: record\.fromReference \? "Referência" : "Ao vivo",/,
  );
});

// Conferido contra o Excel exportado pelo próprio painel (2.472 casos,
// jan-set/2026): agrupar a matriz por Data Notificação (quando existe) em
// vez da Data de aplicação fazia maio fechar em 243 contra os 246 que uma
// tabela dinâmica pela data de aplicação bruta mostra — e o usuário monta
// essa mesma tabela dinâmica na planilha dele para conferir o painel.
// Invertendo a prioridade, maio (e fevereiro, março e setembro) fecham
// exatamente; o que sobra depois disso é O.S. que os arquivos ao vivo
// encontram e a planilha de referência do usuário não lista — dado
// novo, não erro de eixo.
test("groups the term matrix by application date first, notification only as fallback", async () => {
  const dashboard = await dashboardSource();
  const matrixStart = dashboard.indexOf(
    "const termMatrixApplicationMonths = [",
  );
  assert.ok(matrixStart > 0, "termMatrixApplicationMonths not found");
  const matrixBlock = dashboard.slice(
    matrixStart,
    dashboard.indexOf("const termMatrixRows = termMatrixApplicationMonths.map(", matrixStart) + 400,
  );

  assert.match(
    matrixBlock,
    /monthKey\(row\.application \?\? row\.notification\)/,
  );
  assert.doesNotMatch(
    matrixBlock,
    /monthKey\(row\.notification \?\? row\.application\)/,
  );

  assert.match(
    dashboard,
    /subtitle="Aplicação pela Data do Interior \(ou Data Notificação do Status Termos, quando a primeira faltar\)/,
  );
});
