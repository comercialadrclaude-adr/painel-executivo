import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário (07/10/2026): a tabela "Mês de aplicação × ciclo de
// faturamento (21 a 20)" ganhou uma irmã pelo MÊS INTEIRO — do dia 1 ao último
// dia —, "para vermos tudo dentro do mês". Em 14/10/2026 ele mandou retirar esse
// visual do painel ("Pode retirar esse visual do painel"): a conta e a aba do Excel
// ficam, a tabela da tela saiu. A do ciclo continua onde estava.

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

test("a tabela do mês inteiro saiu da aba Termos: fica só a do ciclo 21 a 20, e o modelo continua", () => {
  // Pedido do usuário (14/10/2026), com a tela da tabela "Mês de aplicação × mês de faturamento
  // (mês inteiro)": "Pode retirar esse visual do painel". Só o visual saiu: a conta (termMonthColumns,
  // termMonthRows, termMonthColumnTotals) seguiu; a aba do Excel saiu depois (veja o último teste).
  assert.doesNotMatch(source, /title="Mês de aplicação × mês de faturamento \(mês inteiro\)"/);
  assert.doesNotMatch(source, /Mês de aplicação \/ mês de faturamento — mês inteiro/);
  assert.doesNotMatch(source, /do dia 1 ao último dia do mês indicado/);
  assert.doesNotMatch(source, /01\/02\/2026 a 28\/02\/2026/);
  // A tela não lê mais as colunas do mês inteiro (só o modelo as expõe).
  const tela = source.slice(source.indexOf("<TermBillingMatrixPanel"), source.indexOf("Motivos de Isenção"));
  assert.doesNotMatch(tela, /termMonthColumns|termMonthRows|termMonthColumnTotals/);
  // A do ciclo continua intacta, do mesmo componente, e é a única.
  assert.equal(source.match(/<TermBillingMatrixPanel/g).length, 1);
  // (14/10/2026, pedido do usuário: "Troque o Ciclo de faturamento por Mês de Faturamento": só o
  // nome mudou; os números seguem sendo os do ciclo do dia 21 ao dia 20.)
  assert.match(source, /title="Mês de aplicação × mês de faturamento \(21 a 20\)"/);
  assert.doesNotMatch(source, /Mês de aplicação × ciclo de faturamento/);
  assert.match(source, /Exemplo: fev\/26 considera faturamentos de 21\/01\/2026 a 20\/02\/2026\./);
  assert.match(tela, /columns: model\.termCycleColumns/);
  assert.match(tela, /totals: model\.termCycleTotals/);
  // O título antigo, o de calendário (sem o "21 a 20"), não volta com o mesmo nome.
  assert.doesNotMatch(source, /title="Mês de aplicação × mês de faturamento"/);
});

test("o modelo ainda expõe as colunas do mês inteiro, mas o Excel não tem mais a aba dela", () => {
  // Pedido do usuário (14/10/2026): "Pode remover a aba MesInteiro do Excel" / "Pode tirar". Só a aba
  // `Matriz_Termos_MesInteiro` saiu; a conta do modelo seguiu como estava, e a do ciclo (a
  // `Matriz_Termos_21a20`, a mesma da tela) fica no Excel.
  assert.match(source, /\n {6}termMonthColumns,\n {6}termMonthRows,\n {6}termMonthColumnTotals,\n/);
  assert.doesNotMatch(source, /appendSheet\("Matriz_Termos_MesInteiro"/);
  assert.doesNotMatch(source, /model\.termMonthRows\.map|model\.termMonthColumns\.map|model\.termMonthColumnTotals/);
  assert.match(source, /appendSheet\("Matriz_Termos_21a20"/);
});
