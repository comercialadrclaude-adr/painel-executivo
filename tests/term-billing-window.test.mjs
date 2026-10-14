import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Dois painéis vizinhos da aba de termos dizem "faturado" e contam janelas
// diferentes: o card usa o mês de calendário (01 a 30/09) e a matriz usa o
// ciclo 21 a 20 (21/08 a 20/09). Num faturamento que fecha no dia 20, a
// negociação se concentra justamente na virada — então os dois totais
// divergem por natureza, e sem dizer isso na tela o mesmo faturamento
// aparece com dois números e parece erro.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name) {
  const start = lines.findIndex((line) =>
    line.startsWith(`function ${name}(`),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (index > start && depth <= 0)
      return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

const context = vm.createContext({ Date, Number, String });
vm.runInContext(
  ts.transpileModule(declaration("billingCycleRangeLabel"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText + "\nglobalThis.__label = billingCycleRangeLabel;",
  context,
);
const billingCycleRangeLabel = context.__label;

test("spells out the window each cycle column covers", () => {
  assert.equal(billingCycleRangeLabel("2026-09"), "21/08 a 20/09");
  assert.equal(billingCycleRangeLabel("2026-02"), "21/01 a 20/02");
  // Janeiro atravessa o ano: o ciclo começa em dezembro do ano anterior.
  assert.equal(billingCycleRangeLabel("2026-01"), "21/12 a 20/01");
  assert.equal(billingCycleRangeLabel(""), "");
});

test("reads the cycle figures from the matrix itself, not a parallel count", () => {
  const block = source.slice(
    source.indexOf("const termCycleBilledInPeriod ="),
    source.indexOf("const termCycleExportRows"),
  );

  // Um terceiro total, ainda que defensável, só criaria mais uma linha para
  // conciliar: os números do card saem da mesma fonte da matriz.
  assert.match(block, /termCycleColumnTotals\[month\]/);
  assert.match(
    block,
    /termCycleRows\.find\(\(row\) => row\.applicationMonth === month\)/,
  );
  // O resto da coluna é "outros meses", não "anteriores": uma negociação
  // registrada antes da aplicação cai aqui e deve continuar visível.
  assert.match(
    block,
    /termCycleBilledAppliedOtherMonths =\s*termCycleBilledInPeriod - termCycleBilledAppliedSameMonth/,
  );
  assert.doesNotMatch(block, /termCycleBilledAppliedEarlierMonths/);
});

test("shows both windows in the card, and names each one", () => {
  // O número grande diz que é calendário; o bloco de baixo diz o intervalo
  // exato do ciclo, em vez de esperar que o leitor conheça a regra do dia 21.
  assert.match(source, /mês de calendário, do dia 1 ao último/);
  assert.match(source, /No ciclo 21 a 20 ·/);
  assert.match(source, /billingCycleRangeLabel\(month\)/);
  assert.match(source, /model\.termCycleBilledInPeriod/);
  assert.match(source, /model\.termCycleBilledAppliedSameMonth/);
  assert.match(source, /model\.termCycleBilledAppliedOtherMonths/);
  assert.match(source, /Mesma conta da matriz por ciclo/);

  // Em "todos os meses" não existe um ciclo único para nomear.
  //
  // A âncora é a legenda do card, que só existe no JSX: "Faturamento ocorrido
  // no período" também aparece no comentário do cálculo, e ancorar nela pegava
  // um trecho enorme do arquivo — o teste passaria por acidente.
  const inicio = source.indexOf(
    "O.S. com negociação registrada na pasta Faturamento Termos",
  );
  assert.ok(inicio > 0, "legenda do card não encontrada");
  const card = source.slice(
    inicio,
    source.indexOf('aria-labelledby="terms-status-title"', inicio),
  );
  assert.match(card, /\{month === "all" \? null : \(/);
  assert.match(card, /No ciclo 21 a 20 ·/);

  // E o Excel carrega as duas contas, para quem concilia fora da tela.
  assert.match(source, /"Termos faturados no ciclo 21 a 20"/);
  assert.match(
    source,
    /"Termos faturados na pasta Faturamento Termos \(mês de calendário\)"/,
  );
});

test("says which axis each of the two term cards fixes", () => {
  // Os dois cards são transpostos da mesma matriz: o verde fixa o mês de
  // APLICAÇÃO e varia o faturamento; o azul fixa o mês de FATURAMENTO e varia
  // a aplicação. Eles só compartilham a célula "aplicado e faturado no mês".
  //
  // Sem dizer isso na legenda, "Outro mês" (aplicado agora, faturou depois)
  // parece repetir "Aplicados em meses anteriores" (aplicado antes, faturou
  // agora) — são direções opostas, e o palpite natural é remover um dos dois.
  //
  // A árvore verde ("Aplicados no período e já faturados") saiu da tela em 14/10/2026 (pedido do
  // usuário: "pois já temos a informação na árvore de baixo"), e com ela a legenda "em que mês
  // saiu o faturamento"; a legenda da árvore azul, que fixa o faturamento, fica.
  assert.doesNotMatch(source, /em que mês saiu o faturamento/);
  assert.match(source, /Faturado em \$\{periodLabel\} · de que mês veio a aplicação/);
  // Em "todos os meses" não há mês para nomear, mas a direção continua dita.
  assert.match(source, /"Faturado no período · de que mês veio a aplicação"/);

  // A origem dos dados do card azul não se perde ao ganhar a linha de direção.
  assert.match(
    source,
    /O\.S\. com negociação registrada na pasta Faturamento Termos/,
  );

  // E as duas células que sustentam a leitura continuam na tela.
  // Os dois cards viraram árvores (09/10/2026), e as duas células que sustentam a leitura
  // seguem nelas: "Outro mês" (aplicado agora, faturou depois) e "Aplicados em meses
  // anteriores" (aplicado antes, faturou agora).
  assert.match(source, /otherMonth: termAppliedBilledOtherMonth,/);
  assert.match(source, /count: termBilledAppliedEarlierMonths,/);
});
