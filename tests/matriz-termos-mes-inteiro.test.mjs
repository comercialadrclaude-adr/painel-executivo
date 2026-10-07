import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário (07/10/2026): a tabela "Mês de aplicação × ciclo de
// faturamento (21 a 20)" ganha uma irmã pelo MÊS INTEIRO — do dia 1 ao último
// dia —, "para vermos tudo dentro do mês". A do ciclo continua onde estava.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const plain = (value) => JSON.parse(JSON.stringify(value));

function funcao(nome) {
  const inicio = source.indexOf(`function ${nome}(`);
  assert.ok(inicio >= 0, `função ${nome} não encontrada`);
  return source.slice(inicio, source.indexOf("\n}\n", inicio) + 3);
}
function transpilar(codigo) {
  return ts.transpileModule(codigo, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText;
}

// O trecho real do painel que monta as colunas e as linhas do mês inteiro.
const bloco = source.slice(
  source.indexOf("const termMonthColumns = ["),
  source.indexOf('// O card "Faturamento ocorrido no período"'),
);
assert.ok(bloco.includes("termMonthColumnTotals"), "bloco do mês inteiro não encontrado");

const dia = (texto) => {
  const [ano, mes, diaDoMes] = texto.split("-").map(Number);
  return new Date(ano, mes - 1, diaDoMes);
};
const caso = (os, aplicacao, faturamento, extra = {}) => ({
  os,
  application: aplicacao ? dia(aplicacao) : null,
  notification: null,
  negotiation: faturamento ? dia(faturamento) : null,
  billed: Boolean(faturamento),
  ...extra,
});

function rodar(termCasesAllPeriods, termCycleRows) {
  const context = vm.createContext({ Date, Number, Object, Set, termCasesAllPeriods, termCycleRows });
  vm.runInContext(
    transpilar(funcao("monthKey")) +
      transpilar(funcao("billingCycleMonthKey")) +
      transpilar(bloco) +
      "\nglobalThis.__out = { termMonthColumns, termMonthRows, termMonthColumnTotals, monthKey, billingCycleMonthKey };",
    context,
  );
  return context.__out;
}

// Duas linhas de aplicação (jan e fev/26), como o painel as entrega vindas da
// matriz do ciclo: as colunas de situação e o total já estão nelas.
const CICLO = [
  { applicationMonth: "2026-01", values: {}, billed: 3, cancelled: 0, exempt: 0, noStatus: 0, waiting: 0, total: 3 },
  { applicationMonth: "2026-02", values: {}, billed: 1, cancelled: 1, exempt: 0, noStatus: 0, waiting: 0, total: 2 },
];
const CASOS = [
  // Faturado em 25/02: no ciclo 21 a 20 cai em MARÇO; no mês inteiro, em fevereiro.
  caso("A", "2026-01-10", "2026-02-25"),
  caso("B", "2026-01-20", "2026-02-10"),
  // Sem data de aplicação, vale a de notificação (mesma regra da matriz).
  { ...caso("E", null, "2026-01-31"), notification: dia("2026-01-05") },
  caso("C", "2026-02-05", "2026-03-21"),
  caso("D", "2026-02-06", null, { status: "Cancelado" }),
];

test("agrupa o faturamento pelo mês de calendário, e não pelo ciclo 21 a 20", () => {
  const saida = rodar(CASOS, CICLO);
  // O mesmo faturamento de 25/02 muda de coluna entre as duas visões.
  assert.equal(saida.billingCycleMonthKey(dia("2026-02-25")), "2026-03");
  assert.equal(saida.monthKey(dia("2026-02-25")), "2026-02");

  assert.deepEqual(plain(saida.termMonthColumns), ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(plain(saida.termMonthRows[0].values), {
    "2026-01": 1,
    "2026-02": 2,
    "2026-03": 0,
  });
  assert.deepEqual(plain(saida.termMonthRows[1].values), {
    "2026-01": 0,
    "2026-02": 0,
    "2026-03": 1,
  });
  assert.deepEqual(plain(saida.termMonthColumnTotals), {
    "2026-01": 1,
    "2026-02": 2,
    "2026-03": 1,
  });
});

test("cada linha fecha no faturado dela, e as colunas de situação são as do ciclo", () => {
  const saida = rodar(CASOS, CICLO);
  CICLO.forEach((linhaDoCiclo, indice) => {
    const linha = saida.termMonthRows[indice];
    const soma = Object.values(plain(linha.values)).reduce((total, valor) => total + valor, 0);
    assert.equal(soma, linha.billed, `${linha.applicationMonth}: a soma dos meses não bate com o faturado`);
    for (const campo of ["applicationMonth", "billed", "cancelled", "exempt", "noStatus", "waiting", "total"])
      assert.equal(linha[campo], linhaDoCiclo[campo], `${linha.applicationMonth}: ${campo}`);
  });
  // E a soma das colunas é o faturado total da tabela.
  const somaColunas = Object.values(plain(saida.termMonthColumnTotals)).reduce((t, v) => t + v, 0);
  assert.equal(somaColunas, CICLO.reduce((t, linha) => t + linha.billed, 0));
});

test("não inventa coluna para termo sem faturamento", () => {
  const saida = rodar([caso("X", "2026-01-10", null)], [
    { applicationMonth: "2026-01", values: {}, billed: 0, cancelled: 0, exempt: 0, noStatus: 1, waiting: 0, total: 1 },
  ]);
  assert.deepEqual(plain(saida.termMonthColumns), []);
  assert.deepEqual(plain(saida.termMonthRows[0].values), {});
});

test("a tabela do mês inteiro vem logo depois da do ciclo, do mesmo componente e com os mesmos totais", () => {
  const ciclo = source.indexOf('title="Mês de aplicação × ciclo de faturamento (21 a 20)"');
  const mes = source.indexOf('title="Mês de aplicação × mês de faturamento (mês inteiro)"');
  assert.ok(ciclo > 0 && mes > ciclo, "a do mês inteiro tem de vir depois da do ciclo");
  const bloco2 = source.slice(mes, source.indexOf("/>", mes));
  assert.match(bloco2, /do dia 1 ao último dia do mês indicado/);
  assert.match(bloco2, /columns: model\.termMonthColumns/);
  assert.match(bloco2, /rows: model\.termMonthRows/);
  assert.match(bloco2, /columnTotals: model\.termMonthColumnTotals/);
  // Totais por situação: os mesmos do ciclo, nunca uma segunda conta.
  assert.match(bloco2, /totals: model\.termCycleTotals/);
  assert.match(bloco2, /01\/02\/2026 a 28\/02\/2026/);
  // As duas usam o mesmo componente (a do ciclo continua intacta).
  assert.equal(source.match(/<TermBillingMatrixPanel/g).length, 2);
  assert.match(source, /Exemplo: fev\/26 considera faturamentos de 21\/01\/2026 a 20\/02\/2026\./);
  // O título antigo, o de calendário que o usuário havia trocado pelo ciclo,
  // não volta com o mesmo nome.
  assert.doesNotMatch(source, /title="Mês de aplicação × mês de faturamento"/);
});

test("o modelo expõe as colunas do mês inteiro e o Excel ganha a aba dela", () => {
  assert.match(source, /\n {6}termMonthColumns,\n {6}termMonthRows,\n {6}termMonthColumnTotals,\n/);
  assert.match(source, /appendSheet\("Matriz_Termos_MesInteiro"/);
  // A aba usa os totais por situação do ciclo, igual à tabela da tela.
  const aba = source.slice(
    source.indexOf('appendSheet("Matriz_Termos_MesInteiro"'),
    source.indexOf('"Faturamento_Termos"'),
  );
  assert.match(aba, /model\.termMonthRows\.map/);
  assert.match(aba, /model\.termMonthColumnTotals/);
  assert.match(aba, /"Total faturado": model\.termCycleTotals\.billed/);
});
