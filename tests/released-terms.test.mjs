import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A fila faturável inclui quem ainda está dentro dos 10 dias de
// comparecimento — esse cliente tem prazo e não há o que cobrar dele ainda.
// O card de liberados tira esses, e mantém a separação visível porque os dois
// grupos que sobram chegam lá por motivos diferentes.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("    const termBillableWithinDeadline ="),
  source.indexOf("    // A projeção precisa usar casos realmente faturados"),
);
assert.ok(bloco.includes("termBillableReleased"), "trecho não encontrado");

function calcular(casos) {
  // Sem reincidentes aqui: a fila "comum" é a fila inteira.
  const context = vm.createContext({
    termDashboardBillableQueue: casos,
    termBillableOrdinaryQueue: casos,
  });
  vm.runInContext(
    ts.transpileModule(bloco, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { termBillableWithinDeadline, termBillableExpired," +
      " termBillableNoStatus, termBillableReleased };",
    context,
  );
  return context.__out;
}

const FILA = [
  { os: "1", status: "Aguardando comparecimento", range: "Aguardando no prazo" },
  { os: "2", status: "Aguardando comparecimento", range: "Aguardando no prazo" },
  { os: "3", status: "Aguardando comparecimento", range: "Aguardando vencido" },
  { os: "4", status: "Aguardando comparecimento", range: "Aguardando vencido" },
  { os: "5", status: "Aguardando comparecimento", range: "Aguardando vencido" },
  { os: "6", status: "Sem Status", range: "Sem Status" },
  { os: "7", status: "Sem Status", range: "Sem Status" },
];

test("takes out whoever is still inside the ten days", () => {
  const r = calcular(FILA);
  assert.equal(r.termBillableWithinDeadline.length, 2);
  assert.equal(r.termBillableReleased.length, 5);
  // Os três grupos particionam a fila: nada fica de fora nem conta duas vezes.
  assert.equal(
    r.termBillableWithinDeadline.length + r.termBillableReleased.length,
    FILA.length,
  );
});

test("keeps the two reasons separated, because they are not the same thing", () => {
  const r = calcular(FILA);
  // Vencido passou dos 10 dias contados da notificação.
  assert.equal(r.termBillableExpired.length, 3);
  // Sem Status não tem relógio: a O.S. não foi localizada na pasta de status,
  // então não há prazo correndo — nem confirmação de que o cliente foi avisado.
  assert.equal(r.termBillableNoStatus.length, 2);
  assert.equal(
    r.termBillableExpired.length + r.termBillableNoStatus.length,
    r.termBillableReleased.length,
  );
  // Um Sem Status nunca pode cair no balde de vencido, e vice-versa.
  assert.equal(
    r.termBillableExpired.every((row) => row.status !== "Sem Status"),
    true,
  );
  assert.equal(
    r.termBillableNoStatus.every((row) => row.range !== "Aguardando vencido"),
    true,
  );
});

test("stands at zero when the whole queue is still within the deadline", () => {
  const r = calcular(FILA.filter((row) => row.range === "Aguardando no prazo"));
  assert.equal(r.termBillableReleased.length, 0);
  assert.equal(r.termBillableWithinDeadline.length, 2);
});

test("shows the split on the card and offers the download", () => {
  assert.match(source, /label="Liberados para faturar"/);
  assert.match(source, /Fora do prazo de comparecimento/);
  assert.match(source, /Vencidos · passaram dos 10 dias/);
  assert.match(source, /Sem status · sem prazo correndo/);
  // Quantos ficaram de fora deixou de ser nota de rodapé daqui: virou o card
  // "Faturáveis futuros", ao lado, com valor projetado e Excel próprio. A nota
  // antiga saiu para não repetir o mesmo número em dois lugares.
  assert.doesNotMatch(source, /ainda no\s*\n?\s*prazo ficam de fora/);
  assert.match(source, /label="Faturáveis futuros"/);
  assert.match(source, /model\.termBillableReleasedForecast/);
  assert.match(source, /void exportReleasedTermsExcel\(\)/);
  assert.match(source, /aria-label="Baixar Excel dos termos liberados para faturar"/);
  // A seção passou a ter cinco cards em "todos os meses" e seis com mês filtrado (com o de reincidentes faturáveis).
  assert.match(source, /data-cards=\{month === "all" \? "5" : "6"\}/);
});

test("carries the reason into the workbook", () => {
  const funcao = source.slice(
    source.indexOf("  async function exportReleasedTermsExcel() {"),
    source.indexOf('  // As matrículas por trás do card "Matrículas únicas faturáveis".'),
  );
  assert.ok(funcao.length > 0, "função não encontrada");
  assert.match(funcao, /"Liberados_Para_Faturar"/);
  assert.match(funcao, /"Por que está liberado"/);
  assert.match(funcao, /record\.status === "Sem Status"/);
  // O Resumo diz quantos ficaram de fora e por qual regra.
  assert.match(funcao, /Ainda no prazo \(fora desta lista\)/);
  assert.match(funcao, /Sem Status não tem prazo a vencer/);
});
