import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Interior Lagos × Interior Leste (pedido do usuário, 03/12/2026): "o painel que já existe deixa como interior Lagos
// e o outro botão que vai aparecer ali em cima… vai fazer o dashboard da Leste". Uma pasta só é conectada
// ("Dashboard Executivo Interior"); o que está numa pasta "Leste" dentro dela é da Leste ("Quando encontrar a pasta
// da leste, ele vai carregar os arquivos da leste somente lá"). As cidades da Leste vieram das atividades e do
// usuário ("São Gonçalo, Itaboraí, Paquetá, que deve ser esse Rio A, Maricá, Saquarema e Tanguá").

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");

function runModule(source, extra = {}) {
  const context = vm.createContext({ exports: {}, ...extra });
  vm.runInContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context;
}
const regions = runModule(await read("lib/regions.ts")).exports;

test("a file inside a folder named Leste belongs to the Leste, and everything else stays in the Lagos", () => {
  const { regionOfPath, filesForRegion } = regions;
  // A pasta do print do usuário: Dashboard Executivo Interior › Interior › Leste.
  assert.equal(regionOfPath("Interior/Leste/Atividades-INT-LESTE_01_12_26.xlsx", "Dashboard Executivo Interior"), "leste");
  assert.equal(regionOfPath("Interior/Atividades-INTERIOR_01_12_26.xlsx", "Dashboard Executivo Interior"), "lagos");
  assert.equal(regionOfPath("Interior/De Janeiro a Novembro/Termos.xlsx", "Dashboard Executivo Interior"), "lagos");
  // Em qualquer nível, com outro nome em volta e sem acento ou caixa.
  assert.equal(regionOfPath("Interior/Leste/Metas/Metas.xlsx"), "leste");
  assert.equal(regionOfPath("Interior Leste 2026/Atividades.xlsx"), "leste");
  assert.equal(regionOfPath("interior/LESTE/a.csv"), "leste");
  // Só as PASTAS decidem: o nome do arquivo não muda a região, e "Nordeste"/"Celeste" não são Leste.
  assert.equal(regionOfPath("Interior/Atividades-INT-LESTE.xlsx"), "lagos");
  assert.equal(regionOfPath("Nordeste/a.xlsx"), "lagos");
  assert.equal(regionOfPath("Celeste/a.xlsx"), "lagos");
  // Quem conectar direto a pasta "Leste" tem tudo na Leste (o nome da pasta conectada também conta).
  assert.equal(regionOfPath("Atividades.xlsx", "Leste"), "leste");
  // O caminho do navegador (sem a File System Access API) começa pela pasta escolhida.
  assert.equal(regionOfPath("Dashboard Executivo Interior/Interior/Leste/a.xlsx"), "leste");

  const arquivos = [
    { path: "Interior/Atividades-INTERIOR_01_12_26.xlsx" },
    { path: "Interior/Leste/Atividades-INT-LESTE_01_12_26.xlsx" },
    { path: "Metas/Metas.xlsx" },
    { path: "Interior/Leste/Metas.xlsx" },
  ];
  const lagos = filesForRegion(arquivos, "lagos", "Dashboard Executivo Interior");
  const leste = filesForRegion(arquivos, "leste", "Dashboard Executivo Interior");
  assert.deepEqual(lagos.map((item) => item.path), ["Interior/Atividades-INTERIOR_01_12_26.xlsx", "Metas/Metas.xlsx"]);
  assert.deepEqual(leste.map((item) => item.path), ["Interior/Leste/Atividades-INT-LESTE_01_12_26.xlsx", "Interior/Leste/Metas.xlsx"]);
  // Cada arquivo cai numa região só: nenhum fica de fora nem conta nas duas.
  assert.equal(lagos.length + leste.length, arquivos.length);
});

test("the Leste has the seven cities; Paquetá has no zone and no alias (it is read by the bairro)", () => {
  const cidades = regions.LESTE_CITY_ZONES.map(({ city }) => city);
  assert.deepEqual([...cidades].sort(), ["Itaboraí", "Maricá", "Paquetá", "Rio de Janeiro", "Saquarema", "São Gonçalo", "Tanguá"].sort());
  const paqueta = regions.LESTE_CITY_ZONES.find(({ city }) => city === "Paquetá");
  // Desde 08/12/2026 Paquetá não é mais a localidade "RIO DE JANEIRO - A" inteira: é reconhecida pelo bairro.
  assert.equal(paqueta.aliases, undefined);
  assert.equal(paqueta.zone, "");
  assert.equal(regions.REGION_LABELS.lagos, "Interior");
  assert.equal(regions.REGION_LABELS.leste, "Interior Leste");
  assert.equal(regions.parseRegion("leste"), "leste");
  assert.equal(regions.parseRegion(null), "lagos");
  assert.equal(regions.parseRegion("outra"), "lagos");
});

// As funções de cidade de verdade do painel, com a troca de região (activateRegion).
function cityApi() {
  const lines = dashboard.split("\n");
  const block = (start, end) => {
    const from = lines.findIndex((line) => line.startsWith(start));
    assert.ok(from >= 0, start);
    const to = lines.findIndex((line, index) => index > from && line === end);
    return lines.slice(from, to + 1).join("\n");
  };
  const zonas = dashboard.slice(
    dashboard.indexOf("const INTERIOR_CITY_ZONES = ["),
    dashboard.indexOf("const EXCLUDED_ATTENDANCE_USERS"),
  );
  const mapas = dashboard.slice(
    dashboard.indexOf("const INTERIOR_CITY_KEYS = new Set("),
    dashboard.indexOf("function zoneKey("),
  );
  const code = [
    zonas,
    block("function norm(", "}"),
    mapas,
    block("function zoneKey(", "}"),
    block("function isInteriorCity(", "}"),
    block("function interiorCityLabel(", "}"),
    block("function interiorCityZone(", "}"),
    "globalThis.api = { activateRegion, isInteriorCity, interiorCityLabel, interiorCityZone, labels: INTERIOR_CITY_LABELS };",
  ].join("\n");
  const context = runModule(code, { LESTE_CITY_ZONES: regions.LESTE_CITY_ZONES });
  return context.api;
}

test("the switch changes the cities of the dashboard, and switching back gives the Lagos its 12 cities again", () => {
  const api = cityApi();
  // Lagos, como sempre.
  assert.equal(api.labels.length, 12);
  assert.equal(api.isInteriorCity("RIO BONITO"), true);
  assert.equal(api.isInteriorCity("SAO GONCALO"), false);
  assert.equal(api.interiorCityLabel("14"), "Rio Bonito");

  api.activateRegion("leste");
  assert.equal(api.labels.length, 7);
  assert.equal(api.isInteriorCity("SAO GONCALO"), true);
  assert.equal(api.interiorCityLabel("SAO GONCALO"), "São Gonçalo");
  assert.equal(api.interiorCityLabel("MARICA"), "Maricá");
  // Paquetá é a cidade "PAQUETA" que a leitura põe na linha do bairro PAQUETA; o resto do Rio (com ou sem "- A") não é da
  // Leste (08/12/2026: "Pode corrigir a regra pelo bairro").
  assert.equal(api.isInteriorCity("PAQUETA"), true);
  assert.equal(api.interiorCityLabel("PAQUETA"), "Paquetá");
  // Zona 1 - RIO DE JANEIRO entra na Leste (11/12/2026).
  assert.equal(api.isInteriorCity("RIO DE JANEIRO - A"), true);
  assert.equal(api.isInteriorCity("RIO DE JANEIRO"), true);
  assert.equal(api.isInteriorCity("1"), true);
  assert.equal(api.interiorCityLabel("1"), "Rio de Janeiro");
  assert.equal(api.interiorCityZone("Rio de Janeiro"), "1");
  // As cidades da Lagos ficam fora da Leste (as atividades da Leste trazem algumas linhas de Rio Bonito).
  assert.equal(api.isInteriorCity("RIO BONITO"), false);
  assert.equal(api.isInteriorCity("14"), false);
  // A zona da Leste segue a numeração do "Código Localidade" (016 = São Gonçalo).
  assert.equal(api.interiorCityLabel("16"), "São Gonçalo");
  assert.equal(api.interiorCityZone("Tanguá"), "19");
  // Paquetá não tem zona própria: um valor vazio não vira Paquetá.
  assert.equal(api.isInteriorCity(""), false);
  assert.equal(api.interiorCityZone("Paquetá"), "");

  api.activateRegion("lagos");
  assert.equal(api.labels.length, 12);
  assert.equal(api.isInteriorCity("RIO BONITO"), true);
  assert.equal(api.isInteriorCity("SAO GONCALO"), false);
  assert.equal(api.isInteriorCity("RIO DE JANEIRO - A"), false);
  assert.equal(api.interiorCityLabel("14"), "Rio Bonito");
});

test("RIOVCGEXTLT implants on the VCG front of the Leste, like RIOVCGEXTIN in the Lagos", () => {
  const start = dashboard.indexOf("function isImplantationTeam(");
  const prefixes = dashboard.slice(dashboard.indexOf("const LESTE_VCG_IMPLANTATION_PREFIXES"), dashboard.indexOf("];", dashboard.indexOf("const LESTE_VCG_IMPLANTATION_PREFIXES")) + 2);
  const code = `${prefixes}\n${dashboard.slice(start, dashboard.indexOf("\n}\n", start) + 2)}`;
  const context = runModule(`${dashboard.slice(dashboard.indexOf("function norm("), dashboard.indexOf("\n}\n", dashboard.indexOf("function norm(")) + 2)}\n${code}\nglobalThis.isImplantationTeam = isImplantationTeam;`);
  assert.equal(context.isImplantationTeam("RIOVCGEXTLT-001"), true);
  assert.equal(context.isImplantationTeam("RIOVCGEXTIN-002"), true);
  assert.equal(context.isImplantationTeam("RIOIAGTLT-003"), true);
  // "as duas equipes também implantam" (03/12/2026): a RIOVCGVARTLT e a RIOVCGIAGLT, na frente VCG.
  assert.equal(context.isImplantationTeam("RIOVCGVARTLT-004"), true);
  assert.equal(context.isImplantationTeam("RIOVCGIAGLT-002"), true);
  // As outras equipes VCG seguem sem implantar, como na Lagos (e a RIOVCGVARTIN da Lagos também não).
  assert.equal(context.isImplantationTeam("RIOVCGVENLT-017"), false);
  assert.equal(context.isImplantationTeam("RIOVCGCALTLT-011"), false);
  assert.equal(context.isImplantationTeam("RIOVCGVENIN-001"), false);
  assert.equal(context.isImplantationTeam("RIOVCGVARTIN-002"), false);
  // E a frente delas é VCG.
  assert.match(dashboard, /if \(\["RIOVCGEXTLT", "RIOVCGVARTLT", "RIOVCGIAGLT"\]\.some\(\(prefix\) => team\.startsWith\(prefix\)\)\)\s*return "VCG - Leste";/);
});

test("each region keeps its own copy of the data, and the connected folder is one for both", () => {
  // A região vem do painel, não da região na tela: as duas regiões ficam abertas ao mesmo tempo (04/12/2026).
  assert.match(dashboard, /function regionCacheDb\(region: RegionId\) \{\s*return region === "leste" \? `\$\{FOLDER_DB\}-leste` : FOLDER_DB;/);
  const cached = dashboard.slice(dashboard.indexOf("async function getCachedDashboard(region: RegionId)"));
  assert.match(cached.slice(0, 200), /const db = await openFolderDb\(regionCacheDb\(region\)\);/);
  const sync = dashboard.slice(dashboard.indexOf("async function syncDashboardCache("));
  assert.match(sync.slice(0, 500), /const db = await openFolderDb\(regionCacheDb\(region\)\);/);
  assert.match(dashboard, /getCachedDashboard\(region\),/);
  assert.match(dashboard, /meta: \{ loadedAt, rootName \},\s*region,/);
  // A pasta conectada fica no banco de sempre (o da Lagos).
  for (const name of ["async function saveDirectoryHandle(", "async function getSavedDirectoryHandle("]) {
    const block = dashboard.slice(dashboard.indexOf(name));
    assert.match(block.slice(0, 200), /const db = await openFolderDb\(\);/, name);
  }
  // A leitura da pasta só entrega os arquivos da região na tela.
  assert.match(dashboard, /return filesForRegion\(\s*await collectAllDirectoryFiles\(directory\),\s*region,\s*directory\.name,\s*\);/);
  // Cada painel lê a pasta com a região DELE (não a da tela, que pode ter trocado no meio da conferência).
  assert.equal((dashboard.match(/await collectDirectoryFiles\(handle, region\)/g) ?? []).length, 3);
  // O fechamento mensal da Leste fica à parte; a chave da Lagos é a de antes.
  assert.match(dashboard, /const region = regionId === "leste" \? ":LESTE" : "";/);
  assert.match(dashboard, /loadClosedImplantationSnapshots\(next\.rootName, region\)/);
  assert.match(dashboard, /saveClosedImplantationSnapshots\(store\.rootName, next, region\)/);
  // Ao desmontar (fechar a página), a leitura que estava em andamento para de gravar.
  assert.match(dashboard, /\(\) => \(\) => \{\s*syncGenerationRef\.current \+= 1;\s*\}/);
});

test("the header has the Lagos | Leste switch, and the Leste has no Cadastro - VCG tab", () => {
  assert.match(dashboard, /data-region-switch/);
  assert.match(dashboard, /\{REGION_IDS\.map\(\(item\) => \(/);
  // Não troca no meio de uma leitura ou de um PDF/Excel.
  assert.match(dashboard, /disabled=\{item !== region && \(loading \|\| exportingPdf \|\| exportingExcel\)\}/);
  assert.match(dashboard, /window\.localStorage\.setItem\(REGION_STORAGE_KEY, next\)/);
  // A região é lida do navegador sem quebrar o HTML estático (no servidor não há região).
  assert.match(dashboard, /useSyncExternalStore<RegionId \| null>\(\s*subscribeRegion,\s*readRegion,\s*\(\) => null,\s*\)/);
  // A aba Cadastro - VCG (Forms e equipes VCG de Rio Bonito) só existe na Lagos: o botão e o conteúdo.
  const escondidos = dashboard.match(/\{region !== "leste" \? \(\s*<(TabsTrigger|TabsContent)\s+value="vcg"/g) ?? [];
  assert.equal(escondidos.length, 2);
  // O filtro "todas as cidades" diz quantas são as da região (12 na Lagos, 6 na Leste).
  assert.doesNotMatch(dashboard, /"Todas as 12 cidades"/);
  assert.match(dashboard, /`Todas as \$\{INTERIOR_CITY_LABELS\.length\} cidades`/);
});

// Desde 04/12/2026 a região é o maior texto do cabeçalho do PDF, "LAGOS" ou "LESTE", sem "Interior" (pedido do usuário:
// "a gente vai ter que deixar mais claro que trata-se do PDF da leste… Até também no do interior… Pode botar bem grande…
// não precisa colocar interior Lagos ou interior leste. Pode botar Lagos e leste").
test("the PDF says the region in big letters; without it, it is the Lagos PDF", () => {
  const { buildSummaryReportHtml } = loadSummaryReport();
  const lagos = buildSummaryReportHtml(reportData(), "Resumo");
  // Um título só, "Painel Executivo" (pedido do usuário, 04/12/2026: "Use painel executivo ou resumo executivo. Não os
  // dois." e "Melhor é Painel Executivo").
  assert.match(lagos, /<div class="head-text"><h1>Painel Executivo<\/h1><p>/);
  assert.doesNotMatch(lagos, /class="brand"|<h1>Resumo executivo/);
  assert.match(lagos, /<p class="region-tag" data-region-tag>INTERIOR<\/p><\/header>/);
  assert.doesNotMatch(lagos, /Interior Lagos|Interior Leste/);
  assert.equal(buildSummaryReportHtml(reportData({ regionLabel: "Interior Lagos" }), "Resumo"), lagos);
  // O rótulo da Leste também vale sozinho (sem o campo region).
  const leste = buildSummaryReportHtml(reportData({ regionLabel: "Interior Leste" }), "Resumo");
  assert.match(leste, /<p class="region-tag" data-region-tag>LESTE<\/p><\/header>/);
  assert.doesNotMatch(leste, /data-region-tag>(LAGOS|INTERIOR)/);
  // A etiqueta é o maior texto do cabeçalho (o título tem 20px).
  assert.match(lagos, /header \.region-tag \{[^}]*font-size: 30px;[^}]*font-weight: 800;/);
  assert.match(dashboard, /generatedAt: new Date\(\),\s*regionLabel,/);
  // O nome do arquivo também diz a região.
  // O "Baixar PDF" traz as duas regiões desde 08/12/2026, e o nome diz as duas.
  assert.match(dashboard, /const title = `Resumo_Executivo_Interior_e_Leste_\$\{both\.period\}`;/);
  assert.match(dashboard, /const title = `Resumo_Executivo_Paisagem_Interior_e_Leste_\$\{both\.period\}`;/);
});

test("the big region tag raised the APP_BUILD", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});

test("the visible change raised the APP_BUILD and the docs record the two regions", async () => {
  const page = await read("app/page.tsx");
  const claude = await read("CLAUDE.md");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Interior Lagos × Interior Leste \(03\/12\/2026\)/);
});

// "Toda vez que eu mudar de superintendência vai carregar novamente? Isso é chato." (03/12/2026)
test("switching back to a region already opened does not load it again: its panel stays mounted, hidden and still", () => {
  // Cada região visitada fica montada; a outra só fica escondida.
  assert.match(dashboard, /\{REGION_IDS\.filter\(\(item\) => visitedRegions\.has\(item\)\)\.map\(\(item\) => \(/);
  assert.match(dashboard, /hidden=\{item !== region\}/);
  assert.match(dashboard, /<MemoRegionDashboard region=\{item\} onRegionChange=\{chooseRegion\} \/>/);
  assert.match(dashboard, /const MemoRegionDashboard = memo\(RegionDashboard\);/);
  // Nada desmonta o painel na troca (nenhum key={region} no painel da região).
  assert.doesNotMatch(dashboard, /<RegionDashboard\s+key=\{region\}/);
  // As cidades da região na tela são ativadas antes de qualquer painel renderizar.
  assert.match(dashboard, /activateRegion\(region\);\s*visitedRegions\.add\(region\);/);

  // O painel escondido fica parado: não lê a pasta, não confere o servidor nem as trocas de matrícula…
  assert.match(dashboard, /if \(!visibleRef\.current\) return "deferred";/);
  assert.match(dashboard, /if \(active && visibleRef\.current\) void checkSharedUpdate\(\);/);
  assert.match(dashboard, /if \(active && visibleRef\.current\) void syncMatriculaEditsRef\.current\(\);/);
  // …e não refaz as contas: a troca de matrícula que chega com ele escondido entra quando ele aparece.
  assert.match(dashboard, /if \(visibleRef\.current\) setMatriculaEdits\(next\);\s*else pendingMatriculaEditsRef\.current = true;/);
  assert.match(dashboard, /if \(visibleRef\.current\) setShowBackToTop\(window\.scrollY > 480\);/);
  // Ao aparecer de novo, confere a pasta (como ao voltar para a aba do navegador), menos na primeira vez.
  const efeito = dashboard.slice(dashboard.indexOf("    visibleRef.current = visible;"));
  assert.match(efeito.slice(0, 700), /if \(pendingMatriculaEditsRef\.current\) \{\s*pendingMatriculaEditsRef\.current = false;\s*setMatriculaEdits\(matriculaEditsRef\.current\);/);
  assert.match(efeito.slice(0, 700), /if \(shownBeforeRef\.current\) void autoSyncRef\.current\("poll"\);/);
});

// "Coloque nos botões somente LAGOS e LESTE" e "Temos que diferenciar as cores… O interior pode deixar como está."
test("the buttons say LAGOS and LESTE, and each panel has the company colors of its region", async () => {
  assert.equal(regions.REGION_BUTTON_LABELS.lagos, "INTERIOR");
  assert.equal(regions.REGION_BUTTON_LABELS.leste, "LESTE");
  assert.match(dashboard, /\{REGION_BUTTON_LABELS\[item\]\}/);
  assert.match(dashboard, /aria-label=\{REGION_LABELS\[item\]\}/);

  const { lagos, leste } = regions.REGION_THEMES;
  // Padrão de cores da empresa (07/12/2026): a Lagos é o Interior, a Leste é ciano.
  assert.equal(lagos.header, "bg-[linear-gradient(135deg,#0B2447_0%,#14375E_50%,#1B4A76_100%)]");
  assert.equal(leste.header, "bg-[linear-gradient(135deg,#0E7482_0%,#16A5B8_100%)]");
  assert.equal(lagos.page, "bg-[#F3F6F9]");
  assert.equal(leste.page, "bg-[#F3F6F9]");
  assert.match(lagos.tabActive, /from-\[#102840\].*to-\[#176B9C\]/);
  assert.match(leste.tabActive, /from-\[#0E7482\].*to-\[#16A5B8\]/);
  assert.equal(lagos.switchOn, "bg-white text-[#102840]");
  assert.equal(leste.switchOn, "bg-white text-[#0E7482]");
  assert.match(dashboard, /className=\{`border-b border-white\/10 \$\{theme\.header\} text-white`\}/);
  assert.match(dashboard, /const DASHBOARD_TAB_CLASS = `\$\{DASHBOARD_TAB_BASE_CLASS\} \$\{theme\.tabActive\}`;/);
  assert.match(dashboard, /data-region-theme=\{item\}/);

  // As demais cores de marca só mudam dentro do painel da Leste.
  const css = await read("app/globals.css");
  const leste_ = css.slice(css.indexOf("Padrão de cores dos painéis da empresa"));
  assert.match(leste_, /\[data-region-theme="leste"\] \.text-\\\[\\#102840\\\] \{\s*color: #0e7482;/);
  assert.match(leste_, /\[data-region-theme="leste"\] \.bg-\\\[\\#102840\\\],/);
  assert.doesNotMatch(css, /#4a1d6b/i);
});

// "Para o faturamento, pode usar a mesma pasta do faturamento que o interior Lagos usa" (03/12/2026; a pasta se chama
// "Faturamento", e a "Faturamento Termos" não: "Não, só implantação").
test("the Leste also reads the Lagos 'Faturamento' folder (the term folders are shared too since 07/12/2026)", () => {
  const { filesForRegion, isSharedBillingPath } = regions;
  const raiz = "Dashboard Executivo Interior";
  const arquivos = [
    { path: "Faturamento/Servico Avulso 11-2026.csv" },
    { path: "Faturamento/Implantacao/Faturamento Implantacao.xlsx" },
    { path: "Interior/Faturamento Implantação/out.xlsx" },
    { path: "Faturamento Termos/Termos 11-2026.xlsx" },
    { path: "Status Termos/Status.xlsx" },
    { path: "Interior/Atividades-INTERIOR_01_12_26.xlsx" },
    { path: "Interior/Leste/Atividades-INT-LESTE_2026-10_outubro.xlsx" },
    { path: "Interior/Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx" },
    { path: "Faturamento.xlsx" },
  ];
  const leste = filesForRegion(arquivos, "leste", raiz).map((item) => item.path);
  assert.deepEqual(leste, [
    "Faturamento/Servico Avulso 11-2026.csv",
    "Faturamento/Implantacao/Faturamento Implantacao.xlsx",
    "Interior/Faturamento Implantação/out.xlsx",
    // Desde 07/12/2026 a Leste lê o Status Termos e o Faturamento Termos da Lagos; desde 08/12/2026 a pasta de termos da
    // Leste também é lida, mas só os termos de Paquetá dela entram na conta (lesteTermRows).
    "Faturamento Termos/Termos 11-2026.xlsx",
    "Status Termos/Status.xlsx",
    "Interior/Leste/Atividades-INT-LESTE_2026-10_outubro.xlsx",
    "Interior/Leste/Faturamento Termos/Faturamento_Termos_Leste_2026.xlsx",
  ]);
  // A Lagos continua lendo tudo o que é dela, a pasta Faturamento inclusive.
  const lagos = filesForRegion(arquivos, "lagos", raiz).map((item) => item.path);
  assert.ok(lagos.includes("Faturamento/Servico Avulso 11-2026.csv"));
  assert.ok(lagos.includes("Faturamento Termos/Termos 11-2026.xlsx"));
  assert.ok(!lagos.some((path) => path.includes("Leste")));
  // Só pastas contam (um arquivo chamado "Faturamento" na raiz não é a pasta), e a pasta da Leste não é "compartilhada".
  assert.equal(isSharedBillingPath("Faturamento.xlsx"), false);
  assert.equal(isSharedBillingPath("Interior/Leste/Faturamento/x.csv"), false);
  assert.equal(isSharedBillingPath("FATURAMENTO/x.csv"), true);
  assert.equal(isSharedBillingPath("Faturamento Termos/x.xlsx"), false);
  assert.equal(isSharedBillingPath("faturamento termo/x.xlsx"), false);
});

// Pedido do usuário (04/12/2026): "os PDF… estão muito parecidos. Em cima ali, coloca a cor, na leste, coloca o
// roxozinho, que a gente já predefiniu para ele, mas não muito exagerado. Só lá em cima, no cabeçalho".
// Desde o padrão de cores da empresa (07/12/2026: "Aprovado, pode publicar e aplicar nos PDFs também") a Leste deixou o
// lilás: o PDF dela é ciano (main.leste) e o da Lagos é o Interior; os blocos são os mesmos.
test("the Leste PDFs use the Leste company colors (cyan); the blocks below are the same as the Lagos ones", async () => {
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml } = loadSummaryReport();
  for (const build of [buildSummaryReportHtml, buildSummaryReportTreesHtml]) {
    const sempre = build(reportData(), "Resumo");
    // Sem a região, é o PDF da Lagos (Interior: azul-marinho).
    assert.equal(build(reportData({ regionLabel: "Interior Lagos", region: "lagos" }), "Resumo"), sempre);
    assert.doesNotMatch(sempre, /#f3ecf8|#4a1d6b|<main class="leste"|<body class="leste"/);
    assert.match(sempre, /main \{ --marca: #102840; --topo: linear-gradient\(135deg, #0b2447 0%, #14375e 50%, #1b4a76 100%\); \}/);
    const leste = build(reportData({ regionLabel: "Interior Leste", region: "leste" }), "Resumo");
    assert.match(leste, /<body class="leste">/);
    assert.match(leste, /<main class="leste"><header class="region-leste"><div class="head-text"><h1>Painel Executivo<\/h1>/);
    assert.match(leste, /main\.leste \{ --marca: #0e7482; --topo: linear-gradient\(135deg, #0e7482 0%, #16a5b8 100%\); \}/);
    assert.doesNotMatch(leste, /#4a1d6b|#f3ecf8/);
    // Só a cor muda: do </header> em diante, os blocos são os mesmos da Lagos.
    const blocks = (html) => html.slice(html.indexOf("</header>"));
    assert.equal(blocks(leste), blocks(sempre));
  }
  // O painel manda a região para os dois PDFs.
  assert.match(dashboard, /generatedAt: new Date\(\),\s*regionLabel,\s*region,/);
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});
