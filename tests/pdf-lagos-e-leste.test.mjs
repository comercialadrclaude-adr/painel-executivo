import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers, appRow } from "./support/dashboard-helpers.mjs";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (04/12/2026): "Preciso compartilhar um só PDF das duas superintendencias… Primeiro o da Lagos como está
// e nele terá um botão para mudar para o da Leste… É possivel fazer isso mesmo após baixar os pdfs?" e, à proposta: "Quando
// carregar, poderia carregar os dois juntos. Pode fazer um novo botão para baixar os dois pdfs e por enquanto, não remova o
// existente até validarmos tudo."

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const dashboard = await read("app/dashboard-client.tsx");
const regionsModule = await (async () => {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(await read("lib/regions.ts"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
})();

const leste = (extra = {}) => reportData({ region: "leste", regionLabel: "Interior Leste", ...extra });

// Depois de ver as duas folhas uma embaixo da outra (04/12/2026): "Ficou um embaixo do outro e eu não quero assim! Quero uma
// só folha e ao clicar no botão, aparece uma folha da outra superintendência. Como se fosse um interruptor." e, à proposta
// do arquivo de página: "Pode fazer assim, me mostra a prévia".
test("one sheet with the LAGOS | LESTE switch: the Lagos shows first and the switch swaps it for the Leste", () => {
  const { buildSummaryReportSwitchHtml, buildSummaryReportHtml } = loadSummaryReport();
  const html = buildSummaryReportSwitchHtml(reportData(), leste(), "Resumo_Executivo_Lagos_e_Leste_2026-09");
  // A Leste vem antes no HTML, para a regra "Leste escolhida esconde a Lagos" (~) funcionar sem :has().
  assert.deepEqual(
    [...html.matchAll(/<main id="([^"]+)" class="region-page(?: leste)?">/g)].map((m) => m[1]),
    ["regiao-leste", "regiao-lagos"],
  );
  // Só CSS (:target), sem JavaScript: a Lagos aparece ao abrir; LESTE mostra a Leste e esconde a Lagos.
  assert.match(html, /\.region-page \{ display: none; scroll-margin-top: 80px; \}\s*#regiao-lagos \{ display: block; \}\s*#regiao-leste:target \{ display: block; \}\s*#regiao-leste:target ~ #regiao-lagos \{ display: none; \}/);
  assert.doesNotMatch(html, /<script/);
  // O interruptor fica no cabeçalho de cada folha, com a região dela acesa.
  assert.match(
    html,
    /<main id="regiao-lagos" class="region-page"><header><div class="head-text">[\s\S]*?<nav class="region-switch" aria-label="Trocar de região"><a class="sw-lagos on" href="#regiao-lagos" aria-current="page" data-region-tag>INTERIOR<\/a><a class="sw-leste" href="#regiao-leste">LESTE<\/a><\/nav><\/header>/,
  );
  assert.match(
    html,
    /<main id="regiao-leste" class="region-page leste"><header class="region-leste"><div class="head-text">[\s\S]*?<nav class="region-switch" aria-label="Trocar de região"><a class="sw-lagos" href="#regiao-lagos">INTERIOR<\/a><a class="sw-leste on" href="#regiao-leste" aria-current="page" data-region-tag>LESTE<\/a><\/nav><\/header>/,
  );
  // Imprime só a região na tela, numa folha (o zoom do PDF 1), com a etiqueta dela no lugar do interruptor.
  assert.match(html, /@media print \{ main \{ zoom: 0\.88; \} \}/);
  assert.match(html, /@media print \{\s*\.region-switch \{ border: 0; \}\s*\.region-switch a:not\(\.on\) \{ display: none; \}/);
  assert.match(html, /<button type="button" onclick="window\.print\(\)">Imprimir \/ Salvar PDF<\/button>/);
  assert.doesNotMatch(html, /Voltar ao painel/);
  // No celular (04/12/2026, "No celular fica horrível!"): a folha aparece inteira na largura da tela, como um PDF
  // (viewport fixo de 860 px), e a barra do alto tem o interruptor, fixo e maior em tela de toque.
  assert.match(html, /<meta name="viewport" content="width=860">/);
  assert.doesNotMatch(html, /width=device-width/);
  // A barra do alto diz, no meio, de qual região é a folha na tela; o interruptor fica só no cabeçalho da folha (pedido do
  // usuário, 04/12/2026: "O botão ficou duplicado! Coloque no meio dessa barra superior 'RESUMO LAGOS'… e 'RESUMO LESTE'…").
  assert.match(
    html,
    /<nav class="toolbar switch-bar" aria-label="Ações do relatório"><p class="tb-title"><span class="tb-lagos">RESUMO INTERIOR<\/span><span class="tb-leste">RESUMO LESTE<\/span><\/p><button type="button" onclick="window\.print\(\)">/,
  );
  assert.doesNotMatch(html, /tb-switch/);
  assert.equal((html.match(/class="region-switch"/g) ?? []).length, 2);
  assert.match(html, /\.toolbar\.switch-bar \.tb-title \{ position: absolute; left: 50%; top: 50%; transform: translate\(-50%, -50%\);/);
  assert.match(html, /\.toolbar \.tb-leste \{ display: none; \}\s*body:has\(#regiao-leste:target\) \.toolbar \.tb-lagos \{ display: none; \}\s*body:has\(#regiao-leste:target\) \.toolbar \.tb-leste \{ display: inline; \}/);
  assert.match(html, /body:has\(#regiao-leste:target\) \.toolbar \{ background: #0e7482; \}/);
  assert.match(html, /\.region-page \{ display: none; scroll-margin-top: 80px; \}/);
  // Cores do padrão da empresa (07/12/2026): a folha da Leste é ciano (main.leste), a da Lagos é o Interior.
  assert.match(html, /main\.leste \{ --marca: #0e7482;/);
  assert.match(html, /\.region-switch a\.sw-lagos\.on \{ background: #102840; color: #fff; \}\s*\.region-switch a\.sw-leste\.on \{ background: #0e7482; color: #fff; \}/);
  assert.doesNotMatch(html, /#4a1d6b|#f3ecf8/);
  // Os blocos de cada folha são os do PDF 1 da região.
  const blocks = (page) => page.slice(page.indexOf("</header>"), page.indexOf("</main>"));
  const lestePage = html.slice(html.indexOf('<main id="regiao-leste"'), html.indexOf('<main id="regiao-lagos"'));
  const lagosPage = html.slice(html.indexOf('<main id="regiao-lagos"'));
  assert.equal(blocks(lagosPage), blocks(buildSummaryReportHtml(reportData(), "t")));
  assert.equal(blocks(lestePage), blocks(buildSummaryReportHtml(leste(), "t")));
});

test("the region of each sheet comes from its place in the file, whatever the data says", () => {
  const { buildSummaryReportSwitchHtml } = loadSummaryReport();
  const html = buildSummaryReportSwitchHtml(reportData(), reportData(), "t");
  assert.deepEqual(
    [...html.matchAll(/data-region-tag>([A-Z]+)</g)].map((m) => m[1]),
    ["LESTE", "INTERIOR"],
  );
});

test("the single-region PDFs did not change: no switch, no ids", () => {
  const { buildSummaryReportHtml, buildSummaryReportTreesHtml } = loadSummaryReport();
  for (const build of [buildSummaryReportHtml, buildSummaryReportTreesHtml]) {
    for (const data of [reportData(), leste()]) {
      const html = build(data, "t");
      assert.match(html, /<main(?: class="leste")?><header/);
      assert.doesNotMatch(html, /region-switch|region-page|regiao-l/);
      assert.match(html, /<p class="region-tag" data-region-tag>(INTERIOR|LESTE)<\/p><\/header>/);
    }
  }
});

test("the panel button downloads the file of both regions, and keeps the PDF buttons it had", () => {
  assert.match(dashboard, /onClick=\{\(\) => void exportBothRegions\(\)\}[\s\S]{0,120}data-both-regions-button/);
  assert.match(dashboard, /"Baixar Interior \+ Leste"/);
  // Em destaque nas duas regiões, nas cores delas (pedido do usuário, 04/12/2026: "não tem uma cor que combine com as
  // cores dos paineis não?"): o verde-água da Lagos e o lilás da Leste, as cores do LAGOS | LESTE aceso.
  assert.match(
    dashboard,
    /className="w-full whitespace-nowrap border-white\/40 bg-gradient-to-r from-\[#176B9C\] to-\[#16A5B8\] font-bold text-white shadow-md hover:brightness-110 hover:text-white xl:w-auto"\s*onClick=\{\(\) => void exportBothRegions\(\)\}/,
  );
  // Sem aviso depois de baixar ("Isso não precisa!").
  assert.doesNotMatch(dashboard, /Arquivo baixado: abra no navegador/);

  // Os botões de antes continuam ("não remova o existente até validarmos tudo").
  assert.match(dashboard, /\{exportingPdf \? "Preparando PDF\.\.\." : "Baixar PDF"\}/);
  assert.match(dashboard, /\{exportingPdf \? "Preparando PDF\.\.\." : "Baixar PDF 2"\}/);
  const start = dashboard.indexOf("async function exportBothRegions() {");
  const body = dashboard.slice(start, dashboard.indexOf("\n  async function exportExcel()", start));
  // As duas no mesmo mês: a outra região passa para o mês desta e o arquivo espera as contas dela (bothRegionsData, que o
  // "Baixar PDF" também usa desde 08/12/2026).
  const both = dashboard.slice(dashboard.indexOf("async function bothRegionsData() {"), dashboard.indexOf("async function exportPdf() {"));
  assert.match(both, /source\.setMonth\(targetMonth\)/);
  assert.match(both, /source\?\.ready && source\.month === targetMonth/);
  assert.match(body, /const both = await bothRegionsData\(\);/);
  // Baixa o arquivo de página (não abre a prévia de PDF).
  assert.match(body, /buildSummaryReportSwitchHtml\(both\.lagosData, both\.lesteData, title\)/);
  assert.match(body, /link\.download = `\$\{title\}\.html`;/);
  assert.doesNotMatch(body, /openPrintPreview/);
  assert.match(body, /const title = `Resumo_Executivo_Interior_e_Leste_\$\{both\.period\}`;/);
  // O PDF de duas folhas voltou, no próprio "Baixar PDF" (pedido do usuário, 08/12/2026: "Faça aqui, aquele pdf com botão
  // para mudar de interior para leste que você havia feito antes mas, preserve o Baixar Interior + Leste"); não há botão à parte.
  assert.doesNotMatch(dashboard, /exportPdfBoth|data-pdf-both-button|Baixar PDF Lagos \+ Leste/);
  const { buildSummaryReportBothHtml } = loadSummaryReport();
  assert.equal(typeof buildSummaryReportBothHtml, "function");
  assert.match(dashboard, /regionReportSources\.set\(region, \{\s*ready: hasData && !loading && !recalculating,/);
});

test("both regions load together: the one on screen first, then the other, without a click", () => {
  // A região abriu (finally da abertura): a outra é montada.
  assert.match(
    dashboard,
    /if \(active && generation === syncGenerationRef\.current\) setLoading\(false\);\s*\/\/[^\n]*\n\s*markRegionReady\(region\);/,
  );
  const ready = dashboard.slice(dashboard.indexOf("function markRegionReady("));
  assert.match(ready.slice(0, 400), /for \(const item of REGION_IDS\)/);
  // Cada render de um painel usa as cidades da região dele, e depois a da tela volta a valer.
  assert.match(dashboard, /function RegionDashboard\([\s\S]{0,200}\) \{\s*\/\/[^\n]*\n\s*activateRegion\(region\);/);
  assert.match(dashboard, /useLayoutEffect\(\(\) => \{\s*activateRegion\(readRegion\(\)\);\s*\}\);/);
  // O que roda depois de uma leitura (fora do render) também fixa a região do painel.
  assert.match(dashboard, /function applyDataStore\(next: DataStore\) \{\s*\/\/[^\n]*\n\s*activateRegion\(region\);/);
  assert.match(dashboard, /function summaryReportData\(\): SummaryReportData \{\s*activateRegion\(region\);/);
});

test("the read keeps the Atendimento rows of any region; the count keeps only those of the region", () => {
  const h = loadDashboardHelpers(
    ["activateRegion", "isOtherChannelAttendanceRow", "isOtherChannelAttendanceRowAtRead", "norm"],
    { LESTE_CITY_ZONES: regionsModule.LESTE_CITY_ZONES },
  );
  const linha = (cidade) =>
    appRow(h, {
      OCORRENCIA_ENCERRAMENTO: "0-Executado",
      "Nº LIGAÇÃO": "103000001",
      "DESCRIÇÃO DO SERVIÇO": '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO',
      LOCALIDADE: cidade,
      "USUÁRIO EMITIU O.S.": "BALCONISTA",
    });
  // A leitura não depende da região na tela.
  for (const cidade of ["RIO BONITO", "SAO GONCALO", "PAQUETA"])
    assert.equal(h.isOtherChannelAttendanceRowAtRead(linha(cidade)), true, cidade);
  assert.equal(h.isOtherChannelAttendanceRowAtRead(linha("NITEROI")), false);
  // O resto do Rio-A não é Paquetá (Paquetá é pelo bairro desde 08/12/2026).
  // Desde 11/12/2026 o Rio-A é a zona 1 - RIO DE JANEIRO, da Leste, e a leitura o guarda.
  assert.equal(h.isOtherChannelAttendanceRowAtRead(linha("RIO DE JANEIRO - A")), true);
  // A conta é por região.
  h.activateRegion("lagos");
  assert.equal(h.isOtherChannelAttendanceRow(linha("RIO BONITO")), true);
  assert.equal(h.isOtherChannelAttendanceRow(linha("SAO GONCALO")), false);
  h.activateRegion("leste");
  assert.equal(h.isOtherChannelAttendanceRow(linha("SAO GONCALO")), true);
  assert.equal(h.isOtherChannelAttendanceRow(linha("RIO BONITO")), false);
  h.activateRegion("lagos");
  // Na leitura entra a versão de qualquer região; na conta, a da região.
  assert.match(dashboard, /selectedKind === "Atendimento"\s*\?\s*isOtherChannelAttendanceRowAtRead/);
  assert.match(dashboard, /store\.attendance\.filter\(isOtherChannelAttendanceRow\)/);
});

test("the switch file raised the APP_BUILD", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});
