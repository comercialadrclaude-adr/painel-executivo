import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A matriz de ciclo classificava o termo isento que ainda está com status
// "Aguardando comparecimento" como AGUARDANDO, enquanto os cards de "Situação
// e prazos" passaram a classificá-lo como ISENTO. As duas telas discordavam
// sobre os mesmos termos.
//
// O dado decide a favor do isento: entre os termos que efetivamente faturaram
// em set/26, 1 em 230 carregava marca de isenção; em jan/26, antes da mudança
// de processo, era 1 em 3.
//
// A promessa desta troca é que ela NÃO mexe em nenhum total — só no rateio
// entre duas colunas. É isso que este arquivo verifica.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const inicio = source.indexOf("function termCycleBucket");
const bloco = source.slice(inicio, source.indexOf("\n}", inicio) + 2);
assert.ok(bloco.includes("exempt"), "trecho não encontrado");

const context = vm.createContext({});
vm.runInContext(
  ts.transpileModule(bloco, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText + "\nglobalThis.__bucket = termCycleBucket;",
  context,
);
const bucket = context.__bucket;

// A ordem antiga, reproduzida aqui como referência para a comparação.
function bucketAntigo(record) {
  if (record.billed) return "billed";
  if (record.status === "Cancelado") return "cancelled";
  if (record.status === "Aguardando comparecimento") return "waiting";
  if (record.nonBillable) return "exempt";
  return "noStatus";
}

// Cancelado e isento são colunas separadas. Onde a conta antiga falava de uma
// coluna só, o que se compara agora é a soma das duas.
function cancelOuIsento(totais) {
  return totais.cancelled + totais.exempt;
}

function caso(os, status, extra = {}) {
  return { os, status, billed: false, nonBillable: false, ...extra };
}

const BASE = [
  caso("1", "Aguardando comparecimento"),
  caso("2", "Aguardando comparecimento", { nonBillable: true }),
  caso("3", "Sem Status"),
  caso("4", "Sem Status", { nonBillable: true }),
  caso("5", "Cancelado"),
  caso("6", "Cancelado", { nonBillable: true }),
  caso("7", "Aguardando comparecimento", { billed: true }),
  caso("8", "Aguardando comparecimento", { billed: true, nonBillable: true }),
  caso("9", "Negociado"),
];

function contar(fn) {
  const totais = {
    billed: 0,
    cancelled: 0,
    exempt: 0,
    noStatus: 0,
    waiting: 0,
  };
  for (const row of BASE) totais[fn(row)] += 1;
  return totais;
}

test("resolves the exemption before the deadline, as the cards do", () => {
  assert.equal(
    bucket(caso("x", "Aguardando comparecimento", { nonBillable: true })),
    "exempt",
  );
  assert.equal(bucket(caso("x", "Aguardando comparecimento")), "waiting");
});

test("keeps every row total identical — only two columns trade volume", () => {
  const antes = contar(bucketAntigo);
  const depois = contar(bucket);

  // O total fecha nos dois casos: nenhum termo some, nenhum é contado duas vezes.
  const soma = (t) => t.billed + cancelOuIsento(t) + t.noStatus + t.waiting;
  assert.equal(soma(antes), BASE.length);
  assert.equal(soma(depois), BASE.length);

  // Faturado e Sem Status não se mexem.
  assert.equal(depois.billed, antes.billed);
  assert.equal(depois.noStatus, antes.noStatus);

  // O cancelado não muda de coluna: quem está cancelado continua cancelado.
  assert.equal(depois.cancelled, antes.cancelled);

  // A soma das duas colunas que trocam é constante...
  assert.equal(
    depois.waiting + cancelOuIsento(depois),
    antes.waiting + cancelOuIsento(antes),
  );
  // ...e o que mudou foi exatamente o isento aguardando, nem mais nem menos.
  const isentosAguardando = BASE.filter(
    (row) =>
      !row.billed &&
      row.nonBillable &&
      row.status === "Aguardando comparecimento",
  ).length;
  assert.equal(antes.waiting - depois.waiting, isentosAguardando);
  assert.equal(depois.exempt - antes.exempt, isentosAguardando);
});

test("leaves cancelled and billed ahead of the exemption", () => {
  // Faturado ganha de tudo, inclusive da isenção: quem faturou aparece como
  // faturado, e é por isso que os meses antigos não mudam de número.
  assert.equal(
    bucket(caso("x", "Aguardando comparecimento", { billed: true, nonBillable: true })),
    "billed",
  );
  // E o cancelado não é contado duas vezes por também ser isento: ele fica na
  // coluna de cancelados, que vem primeiro.
  assert.equal(bucket(caso("x", "Cancelado", { nonBillable: true })), "cancelled");
});

test("splits cancelled from exempt without moving any total", () => {
  // A coluna única virou duas. O que cada uma recebe é o que a precedência já
  // dizia: cancelado é a O.S. encerrada, isento é o termo que não fatura.
  const totais = contar(bucket);
  const cancelados = BASE.filter(
    (row) => !row.billed && row.status === "Cancelado",
  ).length;
  const isentos = BASE.filter(
    (row) => !row.billed && row.status !== "Cancelado" && row.nonBillable,
  ).length;
  assert.equal(totais.cancelled, cancelados);
  assert.equal(totais.exempt, isentos);
  // E a soma das duas devolve exatamente a coluna única que existia antes da
  // separação — a mesma precedência, com os dois destinos somados.
  const colunaUnica = BASE.filter(
    (row) =>
      !row.billed && (row.status === "Cancelado" || row.nonBillable),
  ).length;
  assert.equal(cancelOuIsento(totais), colunaUnica);
});

test("never routes a matrix total through the bucket", () => {
  // O corpo da matriz (faturamento por ciclo) sai de billedRows, e o total de
  // cada linha é a contagem bruta de aplicações. Nenhum dos dois passa por
  // termCycleBucket — é o que sustenta a promessa de que os totais não mudam.
  assert.match(
    source,
    /const billedRows = applicationRows\.filter\(\s*\(row\) => row\.billed && row\.negotiation,\s*\);/,
  );
  assert.match(source, /billed: billedRows\.length,/);
  assert.match(source, /total: applicationRows\.length,/);
  const matriz = source.slice(
    source.indexOf("const billedRows = applicationRows"),
    source.indexOf("const termCycleColumnTotals"),
  );
  // Dentro do bloco da linha, o bucket só decide as três colunas de situação.
  assert.deepEqual(
    Array.from(matriz.matchAll(/termCycleBucket\(row\) === "(\w+)"/g), (m) => m[1]).sort(),
    ["cancelled", "exempt", "noStatus", "waiting"],
  );
});
