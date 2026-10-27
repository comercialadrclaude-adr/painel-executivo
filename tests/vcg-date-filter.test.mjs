import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("filters VCG results by the Forms completion date", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const filterBlock = dashboard.slice(
    dashboard.indexOf("const activitiesInScope = scopedActivities.filter"),
    dashboard.indexOf("const terms = termsInScope.filter"),
  );

  assert.match(filterBlock, /monthKey\(activityDate\(row\)\) === month/);
  assert.match(filterBlock, /monthKey\(formDate\(row\)\) === month/);
  assert.match(filterBlock, /norm\(resolvedFormCity\(row\)\) === norm\(city\)/);
  assert.match(filterBlock, /generalForms\.map\(\(row\) => dateKey\(formDate\(row\)\)\)/);
  assert.match(filterBlock, /dateKey\(formDate\(row\)\) === vcgDay/);
  // O filtro geral de dia (novo) reduz activities/generalForms além do
  // recorte de mês/cidade/frente, sem afetar as opções do próprio seletor.
  assert.match(filterBlock, /day === "all" \|\| dateKey\(activityDate\(row\)\) === day/);
  assert.match(filterBlock, /day === "all" \|\| dateKey\(formDate\(row\)\) === day/);
  assert.doesNotMatch(filterBlock, /formDate\(row\)\?\.toISOString/);
});

test("shows only the consolidated unique VCG registrations", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.match(dashboard, /const vcgFaturableOsKeys = new Set/);
  assert.match(dashboard, /const vcgFaturableFormKeys = new Set/);
  assert.match(dashboard, /const vcgFaturableOverlap =/);
  // O número grande do card é o apurado, que é o que o Total de vendas soma.
  // O detalhe o abre em Faturadas, Social e Backlog — as três somam o número
  // grande na própria tela.
  assert.match(dashboard, /value=\{brNumber\(model\.vcgFaturable\)\}/);
  assert.match(dashboard, /brNumber\(model\.vcgFaturableBacklog\)/);
  assert.match(dashboard, /apuradas no Forms \+ Field/);
  assert.doesNotMatch(dashboard, /label="Faturáveis do Forms/);
  assert.doesNotMatch(dashboard, /label="Faturáveis base Field"/);
  assert.doesNotMatch(dashboard, /label="Total de faturáveis"/);
});

test("shows Forms improvements as the requested horizontal ranking", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const panelStart = dashboard.indexOf(
    'title="Melhorias e faturáveis consolidados"',
  );
  const panel = dashboard.slice(
    panelStart,
    dashboard.indexOf("</Panel>", panelStart),
  );

  assert.match(dashboard, /const formServices =/);
  // A linha "Faturável" detalha a SITUAÇÃO de cada matrícula, não mais a
  // origem. A origem responde "de onde veio", e quem lê o ranking quer saber
  // "quanto disso vai faturar" — a repartição por fonte continua no Excel.
  assert.match(panel, /faturadas · .*social ·[\s\S]*?backlog/);
  // Na tela, o texto livre raro do Forms se junta em "Outros" (groupFreeTextFormServices); o Excel segue com cada um.
  assert.match(panel, /groupFreeTextFormServices\(model\.formServicesVisible\)\.map/);
  assert.match(
    dashboard,
    /formServicesVisible: formServices[\s\S]*\.filter\(\(item\) => item\.name !== "Ajuste de Endereço"/,
  );
  assert.match(
    dashboard,
    /item\.name === "Faturável" && item\.uniqueMatriculas !== null[\s\S]*value: vcgFaturable/,
  );
  assert.match(
    dashboard,
    /recalculated: formServices\.reduce\([\s\S]*sum \+ item\.value/,
  );
  assert.match(panel, /<Progress/);
  assert.doesNotMatch(panel, /<Badge/);
  assert.doesNotMatch(panel, /<Table/);
});

test("keeps economy, category and ownership services in Forms results", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.match(
    dashboard,
    /if \(value\.includes\("TITULAR"\)\) return "Troca de Titularidade"/,
  );
  assert.match(dashboard, /\? "Ajuste de Categoria"/);
  assert.match(dashboard, /: "Alteração de Categoria"/);
  assert.match(
    dashboard,
    /if \(value\.includes\("ECONOMIA"\)\) return "Alteração de Economia"/,
  );
});

test("offers an unfiltered all-months view and clears every date filter", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  assert.match(dashboard, /<SelectItem value="all">Todos os meses<\/SelectItem>/);
  assert.match(dashboard, /month !== "all"/);
  assert.match(dashboard, /setFilters\(\{ \.\.\.DEFAULT_EXECUTIVE_FILTERS \}\)/);
  assert.match(dashboard, /setFilterResetVersion/);
  assert.match(dashboard, /setVcgDay\("all"\)/);
});

test("prepares source joins only when the loaded files change", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  const preparation = dashboard.slice(
    dashboard.indexOf("const prepared = useMemo"),
    dashboard.indexOf("const model = useMemo"),
  );

  assert.match(
    preparation,
    /buildTermCases\(\s*scopedActivities,\s*store\.termStatus,\s*store\.termBilling,\s*store\.termReference,\s*NON_BILLING_TERM_OS,\s*\)/,
  );
  // O preparo lê as linhas do Forms e do Field já com a matrícula provisória trocada (lib/provisional-matricula.ts),
  // que só mudam quando os arquivos ou as trocas mudam.
  assert.match(preparation, /deduplicateForms\(editedForms\)/);
  assert.match(preparation, /}, \[store, editedActivities, editedForms\]\);/);
});

test("uses the O.S. percorridas terminology throughout the VCG tab", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );
  // Ancora no value da aba, e nao no numero da secao impressa: o numero muda
  // toda vez que uma aba nova entra antes dela, e isso deixaria o slice vazio
  // — o teste passaria sem olhar nada.
  const vcgStart = dashboard.indexOf('value="vcg"\n');
  const vcgTab = dashboard.slice(
    vcgStart,
    dashboard.indexOf('value="auditoria"', vcgStart),
  );

  assert.match(vcgTab, /O\.S\. percorridas/);
  assert.doesNotMatch(vcgTab, /O\.S\. realizadas/);
});

test("deduplicates Forms snapshots by the response ID", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  // A versão do parser nunca volta atrás. O que importa aqui é o PISO — a
  // versão que trouxe esta mudança —, não o número exato: fixar o número faz
  // todo bump futuro quebrar um teste que não tem nada a ver com ele.
  assert.ok(
    Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 17,
    "PARSER_VERSION não pode ficar abaixo de 17",
  );
  assert.match(dashboard, /if \(explicitId\) return `ID\|\$\{explicitId\}`/);
  assert.match(dashboard, /formDate\(row\)\?\.getTime\(\)/);
  assert.match(dashboard, /formMatricula\(row\) \|\| "SEM MATRICULA"/);
  assert.match(dashboard, /formTeam\(row\) \|\| "SEM EQUIPE"/);
  assert.match(dashboard, /formType\(row\) \|\| "SEM RESULTADO"/);
  assert.match(dashboard, /function deduplicateForms\(rows: Row\[\]\)/);
  assert.match(
    dashboard,
    /numeric\(row\.__FILE_MODIFIED\) >= numeric\(current\.__FILE_MODIFIED\)/,
  );
});
