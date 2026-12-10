import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (10/12/2026), com o "Analitico - acomp de solicitacao.xls" do Atendimento: "Na aba Venda Outros
// Canais, preciso que traga as vendas que estão pendentes. Para isso, deve usar os mesmos critérios mas na coluna Nº DA
// PROGRAMAÇÃO as pendentes são as que estiverem com a frase "não programada" As que tiverem com uma numeração nesta
// coluna, na coluna OCORRENCIA_ENCERRAMENTO terá o status e na coluna OBSERVAÇÕES TÉCNICAS terá o motivo da não
// execução "Exoc". Se quiser, pode colocar esses dois status no balão desta aba e o motivo da exoc pode colocar dentro
// do + para que possa ser consultado quando necessário."
//
// O arquivo é um .xls que é texto separado por tabulação, sem aspas: o SheetJS lia "04/12/2026" como 12 de abril e
// perdia linhas no campo que começa com aspas. O painel passou a ler esse arquivo com o leitor próprio.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [treeModelSource, treeViewSource, baseViewSource, regionsSource, dashboard, page, claude, xlsxSource] =
  await Promise.all([
    read("lib/sales-tree.ts"),
    read("components/sales-tree.tsx"),
    read("components/implantation-tree.tsx"),
    read("lib/regions.ts"),
    read("app/dashboard-client.tsx"),
    read("app/page.tsx"),
    read("CLAUDE.md"),
    read("public/vendor/xlsx.full.min.js"),
  ]);

function run(code, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.exports;
}
const regions = run(regionsSource);
const treeModel = run(treeModelSource);
const baseView = run(baseViewSource, (name) => (name === "react" ? React : {}));
const { SalesTreeView } = run(treeViewSource, (name) =>
  name === "@/components/implantation-tree"
    ? baseView
    : name === "react"
      ? React
      : name === "@/lib/sales-tree"
        ? treeModel
        : {},
);
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const XLSX = (() => {
  const context = { console, Uint8Array, ArrayBuffer, DataView, Date, Math, String, Number, Array, Object, JSON, RegExp, Error };
  context.self = context;
  vm.createContext(context);
  vm.runInContext(xlsxSource, context);
  return context.XLSX;
})();

const h = loadDashboardHelpers(
  [
    "activateRegion",
    "isTabSeparatedAttendanceText",
    "tabSeparatedTextSheet",
    "normalizedRow",
    "classifyRows",
    "isOtherChannelAttendanceRow",
    "isOtherChannelAttendanceRowAtRead",
    "isOtherChannelRequestRow",
    "otherChannelPendingKind",
    "buildOtherChannelPending",
    "parseDate",
    "monthKey",
    "norm",
  ],
  { TextDecoder, Uint8Array, LESTE_CITY_ZONES: regions.LESTE_CITY_ZONES },
);

const HEADER = [
  "ANO DO PEDIDO", "Nº DO PEDIDO", "Nº DA PROGRAMAÇÃO", "CLIENTE", "COMPLEMENTO", "LOCALIDADE", "Nº LIGAÇÃO",
  "DESCRIÇÃO DO SERVIÇO", "DATA DO PEDIDO", "DATA DE ENCERRAMENTO", "OCORRENCIA_ENCERRAMENTO", "USUÁRIO EMITIU O.S.",
  "OBSERVAÇÕES TÉCNICAS",
];
const ASFALTO = '117002 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - ASFALTO';
const TERRA = '117007 - IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4" - TERRA';
// O arquivo como o sistema escreve: windows-1252, fim de linha CR, um campo que começa com aspas ("SEDE CASA") e um
// COMPLEMENTO com quebra de linha no meio (o registro sai em duas linhas).
function systemFile(lines) {
  const text = [HEADER, ...lines].map((fields) => fields.join("\t")).join("\r") + "\r";
  return Uint8Array.from([...text].map((char) => char.charCodeAt(0) & 0xff));
}
const FILE_LINES = [
  ["2026", "3190269", "188327", "LEDA", "RUA DOLORES", "CACHOEIRAS DE MACACU", "103497366", TERRA, "04/12/2026", "10/12/2026", "Retornar Depois", "CAROLINA", "LOCAL SEM REDE"],
  ["2026", "3209642", "não programada", "JOSE", '"SEDE CASA"', "RIO BONITO", "103000001", ASFALTO, "08/12/2026", "", "", "BALCONISTA", ""],
  ["2026", "3209650", "não programada", "ANA", "LT 187 CASAS 3 E 4"],
  ["LIGA", "CANTAGALO", "103000002", ASFALTO, "09/12/2026", "", "", "BALCONISTA", ""],
  ["2026", "3188783", "188300", "PEDRO", "", "ITAOCARA", "103000003", ASFALTO, "05/12/2026", "07/12/2026", "0-Executado", "BALCONISTA", "OK"],
];

function readSystemFile(lines = FILE_LINES) {
  const sheet = h.tabSeparatedTextSheet(systemFile(lines));
  // O SheetJS roda em outro vm: a cópia traz o array para este, para o deepEqual comparar só os valores.
  return [...XLSX.utils.sheet_to_json(sheet, { defval: null, raw: true })];
}

test("the Atendimento .xls written as text is read line by line, with dd/mm dates and nothing lost", () => {
  const bytes = systemFile(FILE_LINES);
  assert.equal(h.isTabSeparatedAttendanceText("Analitico - acomp de solicitacao.xls", bytes), true);
  // .csv segue pelo caminho de sempre; o .xlsx de verdade (zip), o .xls binário e o HTML também.
  assert.equal(h.isTabSeparatedAttendanceText("acomp.csv", bytes), false);
  assert.equal(h.isTabSeparatedAttendanceText("acomp.xlsx", Uint8Array.from([0x50, 0x4b, 3, 4, 9, 9])), false);
  assert.equal(h.isTabSeparatedAttendanceText("acomp.xls", Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 9, 9])), false);
  assert.equal(h.isTabSeparatedAttendanceText("acomp.xls", Uint8Array.from([..."<table>\t<tr>"].map((c) => c.charCodeAt(0)))), false);
  // Só o arquivo com as colunas do Atendimento: outro relatório em texto segue pelo SheetJS.
  const other = Uint8Array.from([..."Matricula\tValor\r103\t10\r"].map((c) => c.charCodeAt(0)));
  assert.equal(h.isTabSeparatedAttendanceText("outro.xls", other), false);

  const rows = readSystemFile();
  assert.equal(rows.length, 4, "quatro registros, com o de COMPLEMENTO quebrado juntado de novo");
  assert.deepEqual(JSON.parse(JSON.stringify(rows.map((row) => row["Nº DO PEDIDO"]))), ["3190269", "3209642", "3209650", "3188783"]);
  // As aspas são texto, não abrem citação: a linha seguinte não some.
  assert.equal(rows[1].COMPLEMENTO, '"SEDE CASA"');
  assert.equal(rows[1]["DESCRIÇÃO DO SERVIÇO"], ASFALTO);
  // A quebra de linha volta para dentro do campo e as colunas seguintes ficam no lugar.
  assert.equal(rows[2].COMPLEMENTO, "LT 187 CASAS 3 E 4\nLIGA");
  assert.equal(rows[2].LOCALIDADE, "CANTAGALO");
  assert.equal(rows[2]["USUÁRIO EMITIU O.S."], "BALCONISTA");
  // Acentos de windows-1252 e a data dd/mm/aaaa (04/12 é 4 de dezembro, não 12 de abril).
  assert.equal(rows[0]["Nº DA PROGRAMAÇÃO"], "188327");
  assert.equal(rows[1]["Nº DA PROGRAMAÇÃO"], "não programada");
  assert.equal(h.monthKey(h.parseDate(rows[0]["DATA DO PEDIDO"])), "2026-12");
  assert.equal(h.parseDate(rows[0]["DATA DO PEDIDO"]).getDate(), 4);
  // O arquivo é reconhecido como Atendimento, pelas mesmas colunas.
  const normalized = rows.map((row) => h.normalizedRow(row, "acomp.xls", "Sheet1", "Atendimento/acomp.xls", 1));
  assert.equal(h.classifyRows(normalized), "Atendimento");
  // O leitor está ligado na leitura dos arquivos, antes do SheetJS.
  assert.match(
    dashboard,
    /const wb = isTabSeparatedAttendanceText\(file\.name, bytes\)\s*\?\s*\{ SheetNames: \["Sheet1"\], Sheets: \{ Sheet1: tabSeparatedTextSheet\(bytes\) \} \}\s*:\s*XLSX\.read\(buffer,/,
  );
});

test("the read keeps the pending Outros canais requests, with the technical note only where it is the Exoc reason", () => {
  h.activateRegion("lagos");
  const normalized = readSystemFile().map((row) =>
    h.normalizedRow(row, "acomp.xls", "Sheet1", "Atendimento/acomp.xls", 1),
  );
  // Os quatro são pedidos de Outros canais de cidades do Interior: a leitura guarda todos (antes só o executado).
  assert.deepEqual(normalized.map((row) => h.isOtherChannelAttendanceRowAtRead(row)), [true, true, true, true]);
  // A venda continua sendo só o executado: a Venda Outros Canais não muda.
  assert.deepEqual(normalized.map((row) => h.isOtherChannelAttendanceRow(row)), [false, false, false, true]);
  assert.deepEqual(normalized.map((row) => h.isOtherChannelRequestRow(row)), [true, true, true, true]);
  // As colunas novas ficam guardadas.
  assert.equal(normalized[0]["N DO PEDIDO"], "3190269");
  assert.equal(normalized[0]["N DA PROGRAMACAO"], "188327");
  assert.equal(normalized[0]["DATA DO PEDIDO"], "04/12/2026");
  // A observação técnica só fica no pedido de Outros canais não executado: é o motivo da Exoc.
  assert.equal(normalized[0]["OBSERVACOES TECNICAS"], "LOCAL SEM REDE");
  assert.equal("OBSERVACOES TECNICAS" in normalized[3], false, "a O.S. executada não guarda a observação");
  const otherService = h.normalizedRow(
    { "DESCRIÇÃO DO SERVIÇO": "146005 - INFORMAÇÃO DE FALTA DE ÁGUA", OCORRENCIA_ENCERRAMENTO: "Suspenso", "OBSERVAÇÕES TÉCNICAS": "CPF 000" },
    "acomp.xls", "Sheet1", "Atendimento/acomp.xls", 1,
  );
  assert.equal("OBSERVACOES TECNICAS" in otherService, false, "outro serviço não guarda a observação");
  const long = h.normalizedRow(
    { "DESCRIÇÃO DO SERVIÇO": ASFALTO, OCORRENCIA_ENCERRAMENTO: "Suspenso", "OBSERVAÇÕES TÉCNICAS": "x".repeat(1500) },
    "acomp.xls", "Sheet1", "Atendimento/acomp.xls", 1,
  );
  assert.equal(long["OBSERVACOES TECNICAS"].length, 1000);
  // A pasta tem de ser relida: o que era descartado na leitura nunca chegou ao cache.
  assert.ok(Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 31, "PARSER_VERSION tem de ser 31 ou mais");
  assert.match(dashboard, /A versão 31 \(10\/12\/2026, os pendentes da Venda Outros Canais\)/);
});

const pedido = (record) =>
  appRow(h, {
    "Nº LIGAÇÃO": "103000010",
    "DESCRIÇÃO DO SERVIÇO": ASFALTO,
    LOCALIDADE: "RIO BONITO",
    "USUÁRIO EMITIU O.S.": "BALCONISTA",
    "DATA DO PEDIDO": "03/12/2026",
    ...record,
  });

test("each pending request falls in one class: não programada, programada aguardando execução or Exoc", () => {
  assert.equal(h.otherChannelPendingKind(pedido({ "Nº DA PROGRAMAÇÃO": "não programada" })), "notScheduled");
  assert.equal(h.otherChannelPendingKind(pedido({ "Nº DA PROGRAMAÇÃO": "Não Programada" })), "notScheduled");
  assert.equal(h.otherChannelPendingKind(pedido({})), "notScheduled");
  assert.equal(h.otherChannelPendingKind(pedido({ "Nº DA PROGRAMAÇÃO": "188327" })), "scheduled");
  assert.equal(
    h.otherChannelPendingKind(pedido({ "Nº DA PROGRAMAÇÃO": "188327", OCORRENCIA_ENCERRAMENTO: "Suspenso" })),
    "exoc",
  );
  assert.equal(
    h.otherChannelPendingKind(pedido({ "Nº DA PROGRAMAÇÃO": "188327", OCORRENCIA_ENCERRAMENTO: "0-Executado" })),
    null,
  );
});

test("the pending count: latest request per matrícula, newest file per request, month of the request and the city", () => {
  h.activateRegion("lagos");
  const rows = [
    pedido({ "Nº LIGAÇÃO": "103000011", "Nº DO PEDIDO": "1", "Nº DA PROGRAMAÇÃO": "não programada" }),
    pedido({ "Nº LIGAÇÃO": "103000012", "Nº DO PEDIDO": "2", "Nº DA PROGRAMAÇÃO": "188001" }),
    pedido({
      "Nº LIGAÇÃO": "103000013", "Nº DO PEDIDO": "3", "Nº DA PROGRAMAÇÃO": "188002", LOCALIDADE: "CACHOEIRAS DE MACACU",
      OCORRENCIA_ENCERRAMENTO: "Retornar Depois", "DATA DE ENCERRAMENTO": "10/12/2026", "OBSERVAÇÕES TÉCNICAS": "LOCAL SEM REDE",
    }),
    // A Exoc antiga e o pedido novo da mesma matrícula: vale o novo (não programada), uma vez só.
    pedido({ "Nº LIGAÇÃO": "103000014", "Nº DO PEDIDO": "4", "Nº DA PROGRAMAÇÃO": "188003", OCORRENCIA_ENCERRAMENTO: "Retornar Depois", "DATA DO PEDIDO": "02/12/2026" }),
    pedido({ "Nº LIGAÇÃO": "103000014", "Nº DO PEDIDO": "5", "Nº DA PROGRAMAÇÃO": "não programada", "DATA DO PEDIDO": "08/12/2026" }),
    // A Exoc seguida de um pedido executado: não há pendência.
    pedido({ "Nº LIGAÇÃO": "103000015", "Nº DO PEDIDO": "6", "Nº DA PROGRAMAÇÃO": "188004", OCORRENCIA_ENCERRAMENTO: "Suspenso", "DATA DO PEDIDO": "02/12/2026" }),
    pedido({ "Nº LIGAÇÃO": "103000015", "Nº DO PEDIDO": "7", "Nº DA PROGRAMAÇÃO": "188005", OCORRENCIA_ENCERRAMENTO: "0-Executado", "DATA DO PEDIDO": "04/12/2026" }),
    // O mesmo pedido em dois arquivos: vale o arquivo mais novo (ali ele já foi executado).
    { ...pedido({ "Nº LIGAÇÃO": "103000016", "Nº DO PEDIDO": "8", "Nº DA PROGRAMAÇÃO": "não programada" }), __FILE_MODIFIED: 1 },
    { ...pedido({ "Nº LIGAÇÃO": "103000016", "Nº DO PEDIDO": "8", "Nº DA PROGRAMAÇÃO": "188006", OCORRENCIA_ENCERRAMENTO: "0-Executado" }), __FILE_MODIFIED: 2 },
    // Pedido de novembro: fora de dez/26.
    pedido({ "Nº LIGAÇÃO": "103000017", "Nº DO PEDIDO": "9", "Nº DA PROGRAMAÇÃO": "não programada", "DATA DO PEDIDO": "28/11/2026" }),
  ];
  const december = h.buildOtherChannelPending(rows, "2026-12", "all");
  assert.equal(december.total, 4);
  assert.equal(december.notScheduled, 2);
  assert.equal(december.scheduled, 1);
  assert.equal(december.exoc, 1);
  assert.equal(december.notScheduled + december.scheduled + december.exoc, december.total);
  assert.deepEqual(JSON.parse(JSON.stringify(december.exocStatuses)), [{ status: "Retornar Depois", value: 1 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(december.exocItems)), [
    {
      request: "3",
      connection: "103000013",
      city: "Cachoeiras de Macacu",
      requestedAt: "03/12/2026",
      closedAt: "10/12/2026",
      status: "Retornar Depois",
      reason: "LOCAL SEM REDE",
    },
  ]);
  assert.equal(h.buildOtherChannelPending(rows, "2026-11", "all").total, 1);
  assert.equal(h.buildOtherChannelPending(rows, "all", "all").total, 5);
  assert.equal(h.buildOtherChannelPending(rows, "2026-12", "Cachoeiras de Macacu").total, 1);
  assert.equal(h.buildOtherChannelPending(rows, "2026-12", "Itaocara").total, 0);
  // Com uma frente filtrada o painel passa a lista vazia (Outros canais não é de nenhuma frente).
  assert.equal(h.buildOtherChannelPending([], "2026-12", "all").total, 0);
  assert.match(
    dashboard,
    /const otherChannelPending = buildOtherChannelPending\(\s*front === "all" \? otherChannelRequestRows : \[\],\s*month,\s*city,\s*\);/,
  );
  assert.match(dashboard, /const otherChannelRequestRows = store\.attendance\.filter\(isOtherChannelRequestRow\);/);
  // A Venda Outros Canais e o total seguem só com o executado.
  assert.match(dashboard, /store\.attendance\.filter\(isOtherChannelAttendanceRow\)/);
  assert.match(dashboard, /const otherSales = otherRows\.length;/);
});

const TREE = {
  total: 30,
  commercial: 10,
  faturable: { total: 18, billed: 8, social: 2, backlog: 8, stages: [] },
  otherChannels: 2,
  cities: { otherChannels: [{ name: "Rio Bonito", value: 2 }] },
};
const PENDING = {
  total: 3,
  notScheduled: 2,
  scheduled: 0,
  exoc: 1,
  exocStatuses: [{ status: "Retornar Depois", value: 1 }],
  exocItems: [
    {
      request: "3190269",
      connection: "103497366",
      city: "Cachoeiras de Macacu",
      requestedAt: "04/12/2026",
      closedAt: "10/12/2026",
      status: "Retornar Depois",
      reason: "LOCAL SEM REDE",
    },
  ],
};

test("the Venda Outros Canais card shows the pending classes and the + opens the Exoc reasons", () => {
  const tree = treeModel.buildSalesTree(TREE);
  const closed = renderToStaticMarkup(React.createElement(SalesTreeView, { tree, otherPending: PENDING }));
  const card = textOf(closed.slice(closed.indexOf("data-other-channels")));
  assert.match(closed, /data-other-pending/);
  assert.match(card, /Pendentes 3/);
  assert.match(card, /Não programadas 2/);
  assert.match(card, /Exoc \(não executadas\) 1/);
  // A classe "Programadas, aguardando execução" só aparece quando existe.
  assert.doesNotMatch(closed, /data-other-pending-kind="scheduled"/);
  // O motivo fica dentro do "+".
  assert.doesNotMatch(closed, /LOCAL SEM REDE/);
  assert.doesNotMatch(closed, /data-other-exoc/);
  // Os pendentes não mudam o número do cartão nem o total.
  assert.equal(tree.otherChannels.value, 2);
  assert.equal(tree.total, 30);

  const open = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree, otherPending: PENDING, defaultOpen: ["otherChannels"] }),
  );
  assert.match(open, /data-cities="otherChannels"/, "o + continua abrindo as cidades");
  assert.match(open, /data-other-exoc-item/);
  const exoc = textOf(open.slice(open.indexOf("data-other-exoc")));
  assert.match(exoc, /Exoc · motivo da não execução/);
  assert.match(exoc, /Retornar Depois/);
  assert.match(exoc, /Matrícula 103497366 · Cachoeiras de Macacu · pedido 3190269 de 04\/12\/2026 · encerrado em 10\/12\/2026/);
  assert.match(exoc, /LOCAL SEM REDE/);

  const withScheduled = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree, otherPending: { ...PENDING, total: 8, scheduled: 5 } }),
  );
  assert.match(textOf(withScheduled), /Programadas, aguardando execução 5/);

  // Sem pendente, o cartão é o de antes.
  const none = renderToStaticMarkup(React.createElement(SalesTreeView, { tree }));
  assert.doesNotMatch(none, /data-other-pending/);
  assert.doesNotMatch(none, /Pendentes/);
});

test("in the Leste the card also shows when there are only pending requests", () => {
  const empty = treeModel.buildSalesTree({ ...TREE, total: 28, otherChannels: 0, cities: {} });
  assert.equal(treeModel.salesTreeFrontsShown(empty, true, 0).otherChannels, false);
  assert.equal(treeModel.salesTreeFrontsShown(empty, true, 0, 3).otherChannels, true);
  const html = renderToStaticMarkup(
    React.createElement(SalesTreeView, { tree: empty, hideEmptyFronts: true, otherPending: PENDING }),
  );
  assert.match(html, /data-other-channels/);
  assert.match(textOf(html), /Pendentes 3/);
  assert.match(
    dashboard,
    /hideEmptyFronts=\{region === "leste"\}\s*otherPending=\{model\.otherChannelPending\}/,
  );
});

test("the visible change raised the APP_BUILD and the docs record the rule", () => {
  const build = page.match(/const APP_BUILD = "(\d{4}-\d{2}-\d{2})-[a-z0-9-]+";/);
  assert.ok(build && build[1] >= "2026-12-10", "APP_BUILD tem de ser de 10/12/2026 ou depois");
  assert.match(claude, /Pendentes da Venda Outros Canais \(10\/12\/2026\)/);
  assert.match(claude, /as pendentes são as que estiverem com a frase "não programada"/);
  assert.match(claude, /tabSeparatedTextSheet/);
});
