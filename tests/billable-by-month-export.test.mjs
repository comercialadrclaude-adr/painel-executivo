import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A tabela de faturáveis por mês é a resposta para "quantos são e em que pé
// estão". Baixá-la precisa entregar as duas coisas: a tabela como ela é lida
// na tela, para conferir sem refazer somas, e os termos que a compõem, para
// trabalhar a fila.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const funcao = source.slice(
  source.indexOf("  async function exportBillableByMonthExcel() {"),
  source.indexOf("  async function exportTermCycleExcel("),
);
assert.ok(funcao.includes("Faturaveis_Por_Mes"), "trecho não encontrado");

const POR_MES = [
  { month: "2026-07", onTime: 0, expired: 24, noStatus: 2, recurrent: 2, count: 28, value: 278943.99 },
  { month: "2026-09", onTime: 8, expired: 20, noStatus: 30, recurrent: 2, count: 60, value: 596625.33 },
];

async function rodar({ porMes = POR_MES, fila = [] } = {}) {
  const mensagens = [];
  let arquivo = null,
    bytes = null;
  const context = vm.createContext({
    // As cidades da região na tela (Lagos: 12); o Excel diz "Todas as 12 cidades".
    INTERIOR_CITY_LABELS: Array(12).fill(""),
    // As funções do painel fixam as cidades da região delas antes de contar (as duas regiões ficam abertas).
    activateRegion: () => {},
    region: "lagos",
    Date,
    Promise,
    model: {
      termBillableByMonth: porMes,
      termBillableYearTotal: { count: 88, value: 875569.32 },
      termForecastAverageByIrregularity: { HID: 9964.41 },
      exportData: { termBillableYearQueue: fila, termRecurrenceIndex: "indice", termCommissionIndex: new Map() },
    },
    month: "2026-09",
    city: "all",
    front: "Serviços",
    monthLabel: (key) => `L(${key})`,
    termIrregularityCode: () => "HID",
    isRecurrentTerm: (record) => record.reincidente === true,
    isCommissionReleased: () => false,
    commissionDecisionLabel: () => "Sem decisão da Comissão",
    commissionObservation: () => "",
    commissionOsKey: (value) => String(value),
    exportableTermCase: (record) => ({ "Nº O.S.": record.os }),
    setMessage: (message) => { if (message) mensagens.push(message); },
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
  await context.exportBillableByMonthExcel();
  return {
    mensagens,
    arquivo,
    book: bytes ? context.XLSX.read(bytes, { type: "array" }) : null,
    linhas: (book, sheet) =>
      context.XLSX.utils.sheet_to_json(book.Sheets[sheet]),
  };
}

test("writes the table as it is read on screen, total row included", async () => {
  const resultado = await rodar({ fila: [{ os: "9001" }, { os: "9002" }] });

  assert.deepEqual(resultado.mensagens, []);
  assert.deepEqual(Array.from(resultado.book.SheetNames), [
    "Faturaveis_Por_Mes",
    "Resumo",
    "Termos",
  ]);

  const linhas = resultado.linhas(resultado.book, "Faturaveis_Por_Mes");
  assert.equal(linhas.length, 3);
  assert.deepEqual(
    Array.from(linhas, (linha) => linha["Mês"]),
    ["L(2026-07)", "L(2026-09)", "TOTAL"],
  );

  // As quatro colunas (no prazo, vencidos, sem status e reincidentes) somam o total de cada linha — a
  // mesma conferência que a tela permite fazer a olho.
  for (const linha of linhas)
    assert.equal(
      linha["No prazo"] + linha.Vencidos + linha["Sem status"] + linha.Reincidentes,
      linha.Total,
    );

  // O total da planilha é o do card de acumulado, não uma soma refeita aqui.
  assert.equal(linhas.at(-1).Total, 88);
  assert.equal(linhas.at(-1)["Valor projetado"], 875569.32);
  // E o mês do filtro fica marcado, porque a planilha sai da tela.
  assert.equal(
    linhas.find((linha) => linha["Chave do mês"] === "2026-09")[
      "Do período selecionado"
    ],
    "Sim",
  );
  assert.equal(
    linhas.find((linha) => linha["Chave do mês"] === "2026-07")[
      "Do período selecionado"
    ],
    "Não",
  );
});

test("carries the terms behind the table, not only the totals", async () => {
  const resultado = await rodar({ fila: [{ os: "9001" }, { os: "9002", reincidente: true }] });

  const termos = resultado.linhas(resultado.book, "Termos");
  assert.equal(termos.length, 2);
  assert.equal(termos[0]["Ticket médio da mesma irregularidade"], 9964.41);
  assert.equal(termos[0]["Base disponível"], "Sim");
  // Quem recebe o arquivo vê qual termo da fila é reincidente (só fatura com aval da gerência).
  assert.deepEqual(
    Array.from(termos, (linha) => linha["Reincidente (exige aval da gerência)"]),
    ["Não", "Sim"],
  );
  assert.match(resultado.arquivo, /^faturaveis_por_mes_2026-09_\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test("records the rules the numbers depend on", async () => {
  const resultado = await rodar();
  const resumo = resultado.linhas(resultado.book, "Resumo");
  const valor = (indicador) =>
    resumo.find((linha) => linha.Indicador === indicador)?.Valor;

  // Texto, não número: como número o Excel exibiria "2.026" com separador.
  assert.equal(valor("Ano de referência"), "2026");
  assert.match(valor("Prazo"), /correm da notificação/);
  assert.match(valor("Prazo"), /Sem Status não tem prazo a vencer/);
  // O acumulado ignora o filtro de dia; a planilha diz isso em vez de deixar
  // quem recebe supor que o recorte da tela valeu.
  assert.match(valor("Filtro de dia"), /não recorta um ano/i);
  assert.equal(valor("Frente"), "Serviços");
  // Os reincidentes têm coluna própria e a planilha diz que não entram nas três situações.
  assert.match(valor("Reincidentes"), /aval da gerência/);
  assert.match(valor("Reincidentes"), /não entra em No prazo, Vencidos nem Sem status/);
});

test("says so instead of writing an empty workbook", async () => {
  const resultado = await rodar({ porMes: [] });

  assert.equal(resultado.book, null);
  assert.deepEqual(resultado.mensagens, [
    "Nenhum termo faturável no ano com os filtros atuais.",
  ]);
});

test("puts the button on the panel, out of the printed report", () => {
  assert.match(source, /void exportBillableByMonthExcel\(\)/);
  assert.match(source, /aria-label="Baixar Excel dos faturáveis por mês"/);
  assert.match(source, /<div className="mb-4 flex flex-wrap gap-2" data-no-print>/);
});
