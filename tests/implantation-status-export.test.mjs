import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Os cards de Backlog e Clientes sem cadastro dizem quantas implantações
// finalizadas ficaram sem faturamento. Quem vai atrás delas precisa das
// matrículas e, principalmente, do motivo de cada uma não ter conciliado —
// sem o motivo a planilha é uma lista de matrículas sem pista do que conferir.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const funcao = source.slice(
  source.indexOf("  async function exportImplantationStatusExcel("),
  source.indexOf("  function exportAudit() {"),
);
assert.ok(
  funcao.includes("exportImplantationStatusExcel"),
  "trecho da função não encontrado",
);

// As colunas da ponte com a Base Faturável (função do módulo) e a lib que ela usa.
const colunasPonte = source.slice(
  source.indexOf("function implantationBridgeColumns("),
  source.indexOf("// A repartição por frente dos cards de implantação."),
);
assert.ok(colunasPonte.includes("Na Base Faturável?"), "colunas da ponte não encontradas");
const libPonte = await readFile(
  new URL("../lib/base-implantation-bridge.ts", import.meta.url),
  "utf8",
);

function registro(connection, status, city, front = "Serviços") {
  return {
    connection,
    status,
    front,
    row: { __CIDADE: city, __EQUIPE: `Equipe ${city}` },
    customerName: `Cliente ${connection}`,
    customerNameSource: "Base Interior",
    hasValidCustomerName: status === "Backlog",
    category: "Ligação de água",
    value: 0,
  };
}

async function rodar(status, { records, reconciliation = [], bridge = new Map() } = {}) {
  const mensagens = [];
  let arquivo = null,
    bytes = null,
    exportando = [];
  const context = vm.createContext({
    console,
    Map,
    Date,
    Promise,
    model: {
      exportData: {
        realizedBillingRecords: records,
        billingReconciliation: reconciliation,
        implantationBridgeByConnection: bridge,
      },
    },
    month: "2026-09",
    city: "all",
    front: "all",
    day: "all",
    monthLabel: (key) => `mês ${key}`,
    dateLabel: () => "",
    parseDate: () => null,
    activityCity: (row) => row.__CIDADE,
    activityTeam: (row) => row.__EQUIPE,
    activityDate: () => new Date(2026, 8, 3),
    text: () => "PROTO-1",
    setMessage: (message) => { if (message) mensagens.push(message); },
    setExportingExcel: (value) => exportando.push(value),
  });
  vm.runInContext(
    await readFile(new URL("../public/vendor/xlsx.full.min.js", import.meta.url), "utf8"),
    context,
  );
  context.XLSX.writeFile = (book, name) => {
    arquivo = name;
    bytes = context.XLSX.write(book, { type: "array", bookType: "xlsx" });
  };
  context.window = { XLSX: context.XLSX, setTimeout };
  // A lib da ponte (rótulos e origem) e a função que monta as colunas dela.
  context.exports = {};
  vm.runInContext(
    ts.transpileModule(libPonte, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
    context,
  );
  Object.assign(context, context.exports);
  vm.runInContext(
    ts.transpileModule(colunasPonte, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  vm.runInContext(
    ts.transpileModule(funcao, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  await context.exportImplantationStatusExcel(status);
  return {
    mensagens,
    arquivo,
    exportando,
    book: bytes ? context.XLSX.read(bytes, { type: "array" }) : null,
    linhas: (book, sheet) =>
      context.XLSX.utils.sheet_to_json(book.Sheets[sheet]),
  };
}

test("exports only the rows behind the card that was clicked", async () => {
  const resultado = await rodar("Backlog", {
    records: [
      registro("102", "Backlog", "Barra"),
      registro("101", "Backlog", "Arari"),
      registro("103", "Clientes sem cadastro", "Arari"),
      registro("104", "Faturada", "Arari"),
      registro("105", "Não faturada — Social", "Arari"),
    ],
  });

  assert.deepEqual(resultado.mensagens, []);
  assert.ok(resultado.book, "nenhuma planilha foi escrita");
  assert.deepEqual(Array.from(resultado.book.SheetNames), [
    "Resumo",
    "Implantacoes",
  ]);

  const linhas = resultado.linhas(resultado.book, "Implantacoes");
  // Array.from porque a planilha é lida dentro do vm: o array vem do outro
  // realm e deepStrictEqual compara o protótipo, não só o conteúdo.
  assert.deepEqual(
    Array.from(linhas, (linha) => linha.Matrícula),
    // Só o Backlog, e ordenado por cidade e depois matrícula: a lista é para
    // ser trabalhada em campo, cidade a cidade.
    //
    // Texto, não número: matrícula com zero à esquerda não pode ser
    // convertida pelo Excel ao abrir o arquivo.
    ["101", "102"],
  );
  assert.equal(linhas.every((linha) => linha.Situação === "Backlog"), true);

  const resumo = resultado.linhas(resultado.book, "Resumo");
  assert.equal(resumo.find((linha) => linha.Indicador === "Quantidade").Valor, 2);
  assert.equal(resumo.find((linha) => linha.Indicador === "Grupo").Valor, "Backlog");
  // O critério vai junto: quem recebe o arquivo não estava na tela.
  assert.match(
    resumo.find((linha) => linha.Indicador === "Critério").Valor,
    /nome de cliente válido/,
  );
  assert.match(resultado.arquivo, /^implantacoes_backlog_\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test("carries the reconciliation reason for each matrícula", async () => {
  const resultado = await rodar("Clientes sem cadastro", {
    records: [
      registro("201", "Clientes sem cadastro", "Arari"),
      registro("202", "Clientes sem cadastro", "Arari", "VCG"),
    ],
    reconciliation: [
      {
        connection: "201",
        front: "Serviços",
        reason: "Matrícula não encontrada na base de faturamento",
        match: "Não encontrada",
        billingRows: 0,
      },
      // Mesma matrícula em outra frente não pode vazar para esta linha: a
      // chave do cruzamento é frente + matrícula.
      {
        connection: "202",
        front: "Serviços",
        reason: "Motivo da outra frente",
        match: "Exata",
        billingRows: 9,
      },
      {
        connection: "202",
        front: "VCG",
        reason: "Rubrica fora da implantação de água",
        match: "Exata",
        billingRows: 3,
      },
    ],
  });

  const linhas = resultado.linhas(resultado.book, "Implantacoes");
  assert.equal(
    linhas[0]["Motivo da não conciliação"],
    "Matrícula não encontrada na base de faturamento",
  );
  assert.equal(
    linhas[1]["Motivo da não conciliação"],
    "Rubrica fora da implantação de água",
  );
  assert.equal(linhas[1]["Linhas encontradas"], 3);
  assert.match(resultado.arquivo, /clientes_sem_cadastro/);
});

test("says so instead of writing an empty workbook", async () => {
  const resultado = await rodar("Backlog", {
    records: [registro("301", "Faturada", "Arari")],
  });

  assert.equal(resultado.book, null);
  assert.deepEqual(resultado.mensagens, [
    "Nenhuma implantação em Backlog com os filtros atuais.",
  ]);
  // E não deixa o painel preso em "exportando".
  assert.deepEqual(resultado.exportando, []);
});

test("puts the button on both cards, out of the printed report", async () => {
  assert.equal(
    source.match(/void exportImplantationStatusExcel\(/g)?.length,
    2,
  );
  assert.match(source, /aria-label="Baixar Excel do Backlog"/);
  assert.match(source, /aria-label="Baixar Excel de clientes sem cadastro"/);
  // Desabilitado quando não há o que baixar, e enquanto outra exportação roda.
  assert.match(source, /disabled=\{exportingExcel \|\| !model\.realizedBacklog\}/);
  assert.match(
    source,
    /disabled=\{\s*exportingExcel \|\| !model\.realizedWithoutRegistration\s*\}/,
  );
  // No PDF um botão é só um retângulo sem função.
  assert.match(source, /\{action\}/);
  assert.match(source, /<div className="mt-3" data-no-print>/);
});

test("carries the Base Faturável bridge columns for the VCG, blank for Serviços", async () => {
  const resultado = await rodar("Clientes sem cadastro", {
    records: [
      registro("201", "Clientes sem cadastro", "Rio Bonito", "VCG"),
      registro("202", "Clientes sem cadastro", "Rio Bonito", "VCG"),
      registro("203", "Clientes sem cadastro", "Rio Bonito", "VCG"),
      registro("204", "Clientes sem cadastro", "Itaocara", "Serviços"),
    ],
    bridge: new Map([
      // Projeto VCG com conta mensal já emitida, e na Base.
      ["201", { inBase: true, marks: { projectVcg: true, bills: { count: 3, value: 466.22, oldest: "2024-03" } } }],
      // Só Projeto VCG, fora da Base.
      ["202", { inBase: false, marks: { projectVcg: true, bills: null } }],
      // Sem nenhuma marca.
      ["203", { inBase: false, marks: undefined }],
      ["204", { inBase: false, marks: undefined }],
    ]),
  });
  assert.deepEqual(resultado.mensagens, []);
  const linhas = resultado.linhas(resultado.book, "Implantacoes");
  const por = (matricula) => linhas.find((linha) => String(linha["Matrícula"]) === matricula);
  assert.equal(por("201")["Na Base Faturável?"], "Sim");
  assert.equal(por("201")["Origem da O.S."], "Projeto VCG");
  assert.equal(por("201")["Sem cadastro: origem"], "Com conta mensal já emitida");
  assert.equal(por("201")["Notas mensais emitidas"], 3);
  assert.equal(por("201")["Valor das notas mensais (R$)"], 466.22);
  assert.equal(por("201")["Nota mensal mais antiga"], "03/2024");
  assert.equal(por("202")["Na Base Faturável?"], "Não");
  assert.equal(por("202")["Sem cadastro: origem"], "Projeto VCG, aguardando tratativa");
  assert.equal(por("202")["Notas mensais emitidas"] ?? "", "");
  assert.equal(por("203")["Sem cadastro: origem"], "Outras origens");
  // Serviços não tem Base Faturável: a coluna fica em branco.
  assert.equal(por("204")["Na Base Faturável?"] ?? "", "");
  assert.equal(por("204")["Sem cadastro: origem"] ?? "", "");
});
