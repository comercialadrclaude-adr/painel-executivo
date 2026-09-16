import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// O card "Matrículas únicas faturáveis" mostra o total e a repartição por
// fonte. Quem vai atrás delas precisa da lista, e precisa da fonte de cada
// uma: é a fonte que explica por que Forms + Só Field + Nas duas é o total, e
// por que somar Forms com Field daria mais do que existe.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const funcao = source.slice(
  source.indexOf("  async function exportFaturableMatriculasExcel() {"),
  source.indexOf("  // A tabela de faturáveis por mês na forma em que ela é lida"),
);
assert.ok(funcao.includes("Matriculas_Faturaveis"), "trecho não encontrado");

async function rodar(records) {
  const mensagens = [];
  let arquivo = null,
    bytes = null;
  const context = vm.createContext({
    Date,
    Promise,
    model: {
      vcgFaturable: records.length,
      vcgFaturableForms: 53,
      vcgFaturableFieldOnly: 52,
      vcgFaturableOverlap: 16,
      exportData: { vcgFaturableRecords: records },
    },
    month: "2026-09",
    city: "all",
    vcgDay: "all",
    periodLabel: "set/26",
    monthLabel: (key) => `L(${key})`,
    dateLabel: () => "",
    parseDate: () => null,
    setMessage: (m) => { if (m) mensagens.push(m); },
    setExportingExcel: () => {},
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
  vm.runInContext(
    ts.transpileModule(funcao, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  await context.exportFaturableMatriculasExcel();
  return {
    mensagens,
    arquivo,
    book: bytes ? context.XLSX.read(bytes, { type: "array" }) : null,
    linhas: (book, sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]),
  };
}

const REGISTROS = [
  { key: "2026-09|MAT|101", connection: "101", source: "Forms", month: "2026-09",
    date: new Date(2026, 8, 3), city: "", team: "EQUIPE A" },
  { key: "2026-09|MAT|102", connection: "102", source: "Só Field", month: "2026-09",
    date: new Date(2026, 8, 4), city: "Miracema", team: "RIOVCGVENIN-001" },
  { key: "2026-09|MAT|103", connection: "103", source: "Forms e Field", month: "2026-09",
    date: new Date(2026, 8, 5), city: "Cordeiro", team: "RIOVCGVENIN-002" },
];

test("writes every matrícula with the source it came from", async () => {
  const resultado = await rodar(REGISTROS);

  assert.deepEqual(resultado.mensagens, []);
  assert.deepEqual(Array.from(resultado.book.SheetNames), [
    "Resumo",
    "Matriculas_Faturaveis",
  ]);

  const linhas = resultado.linhas(resultado.book, "Matriculas_Faturaveis");
  assert.equal(linhas.length, 3);
  assert.deepEqual(
    Array.from(linhas, (l) => l.Fonte),
    ["Forms", "Só Field", "Forms e Field"],
  );
  // Matrícula como texto: zero à esquerda não pode ser convertido pelo Excel.
  assert.deepEqual(
    Array.from(linhas, (l) => l.Matrícula),
    ["101", "102", "103"],
  );
  // A chave de união vai junto: é ela que define "sem duplicidades".
  assert.match(linhas[0]["Chave de união"], /^2026-09\|MAT\|101$/);
  assert.match(resultado.arquivo, /^matriculas_faturaveis_2026-09_\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test("records the split that explains the total", async () => {
  const resultado = await rodar(REGISTROS);
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (i) => resumo.find((l) => l.Indicador === i)?.Valor;

  assert.equal(valor("No Forms"), 53);
  assert.equal(valor("Só no Field"), 52);
  assert.equal(valor("Nas duas fontes"), 16);
  // Sem o critério, quem recebe o arquivo não sabe por que 53 + 52 não é 105.
  assert.match(valor("Critério"), /conta uma vez/);
  assert.match(valor("Critério"), /mês \+ matrícula/);
});

test("says so instead of writing an empty workbook", async () => {
  const resultado = await rodar([]);
  assert.equal(resultado.book, null);
  assert.deepEqual(resultado.mensagens, [
    "Nenhuma matrícula faturável com os filtros atuais.",
  ]);
});

test("builds the records from both key sets, without duplicating", () => {
  const bloco = source.slice(
    source.indexOf("const vcgFaturableFieldRowByKey = new Map<string, Row>()"),
    source.indexOf("const otherRows = otherChannelRows.filter"),
  );
  // A união é pela chave, a mesma que já define o total do card.
  assert.match(
    bloco,
    /\[\s*\.\.\.new Set\(\[\.\.\.vcgFaturableOsKeys, \.\.\.vcgFaturableFormKeys\]\),\s*\]/,
  );
  assert.match(bloco, /fieldRow && formRow\s*\? "Forms e Field"/);
  assert.match(bloco, /: fieldRow\s*\? "Só Field"\s*: "Forms"/);
});

test("puts the button on the card, out of the printed report", () => {
  assert.match(source, /void exportFaturableMatriculasExcel\(\)/);
  assert.match(source, /aria-label="Baixar Excel das matrículas únicas faturáveis"/);
  assert.match(source, /disabled=\{exportingExcel \|\| !model\.vcgFaturable\}/);
  // A ação do KpiCard já sai do PDF; um botão impresso é retângulo sem função.
  assert.match(source, /<div className="mt-3" data-no-print>/);
});
