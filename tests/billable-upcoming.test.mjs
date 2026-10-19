import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A fila faturável é uma soma de duas coisas com prazos diferentes: o que já
// pode ser cobrado hoje e o que só libera quando os 10 dias vencerem. O painel
// mostrava o total e os liberados como cards, e deixava o terceiro número
// ("ainda no prazo") como nota de rodapé — quem lia via 140 e 116 e tinha de
// subtrair de cabeça para descobrir o que faltava.
//
// Agora os três são cards, e este arquivo trava a aritmética entre eles.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("    const termBillableWithinDeadline ="),
  source.indexOf("    const termAverageBilledValue ="),
);
assert.ok(
  bloco.includes("termBillableWithinDeadlineForecast"),
  "trecho não encontrado",
);

// As médias não são injetadas: o próprio trecho as deriva dos termos já
// faturados, que é como a previsão funciona em produção. Aqui a base dá
// HID = 1000 e RAM = 400, e SEM_BASE fica sem referência nenhuma.
const FATURADOS = [
  { os: "A", billed: true, value: 800, irregularity: "HID" },
  { os: "B", billed: true, value: 1200, irregularity: "HID" },
  { os: "C", billed: true, value: 400, irregularity: "RAM" },
  // Não faturado e valor zero não entram na média.
  { os: "D", billed: false, value: 9999, irregularity: "HID" },
  { os: "E", billed: true, value: 0, irregularity: "SEM_BASE" },
];

function calcular(casos) {
  const context = vm.createContext({
    termDashboardBillableQueue: casos,
    // Sem reincidentes aqui: a fila "comum" é a fila inteira (os reincidentes têm teste próprio, em
    // termos-reincidentes-faturaveis.test.mjs).
    termBillableOrdinaryQueue: casos,
    allTermCases: FATURADOS,
    termIrregularityCode: (row) => row.irregularity,
    Map,
    Object,
  });
  vm.runInContext(
    ts.transpileModule(bloco, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { termBillableWithinDeadline, termBillableReleased," +
      " termBillableWithinDeadlineForecast, termBillableReleasedForecast," +
      " termDashboardBillableQueueForecast };",
    context,
  );
  return context.__out;
}

const FILA = [
  { os: "1", status: "Aguardando comparecimento", range: "Aguardando no prazo", irregularity: "HID" },
  { os: "2", status: "Aguardando comparecimento", range: "Aguardando no prazo", irregularity: "RAM" },
  { os: "3", status: "Aguardando comparecimento", range: "Aguardando vencido", irregularity: "HID" },
  { os: "4", status: "Aguardando comparecimento", range: "Aguardando vencido", irregularity: "RAM" },
  { os: "5", status: "Sem Status", range: "Sem Status", irregularity: "HID" },
  // Sem histórico comparável: entra na contagem valendo zero e não some, porque
  // continua sendo trabalho parado.
  { os: "6", status: "Sem Status", range: "Sem Status", irregularity: "SEM_BASE" },
];

test("splits the queue into what bills now and what bills later", () => {
  const r = calcular(FILA);
  assert.equal(r.termBillableWithinDeadline.length, 2);
  assert.equal(r.termBillableReleased.length, 4);
  // O número do meio não é um quarto grupo: é exatamente o total menos o outro.
  assert.equal(
    r.termBillableWithinDeadline.length + r.termBillableReleased.length,
    FILA.length,
  );
});

test("projects the upcoming group by the same rule as the released one", () => {
  const r = calcular(FILA);
  // Ainda no prazo: um HID (1000) e um RAM (400).
  assert.equal(r.termBillableWithinDeadlineForecast, 1400);
  // Liberados: dois HID (2000), um RAM (400) e um sem base (0).
  assert.equal(r.termBillableReleasedForecast, 2400);
  // E os dois valores somam a previsão da fila inteira — o card de previsão
  // não é um terceiro cálculo paralelo.
  assert.equal(
    r.termBillableWithinDeadlineForecast + r.termBillableReleasedForecast,
    r.termDashboardBillableQueueForecast,
  );
});

test("counts a term with no comparable history without dropping it", () => {
  const r = calcular(
    [{ os: "9", status: "Sem Status", range: "Sem Status", irregularity: "SEM_BASE" }],
  );
  assert.equal(r.termBillableReleased.length, 1);
  assert.equal(r.termBillableReleasedForecast, 0);
});

test("stands at zero when nothing is inside the deadline", () => {
  const r = calcular(
    FILA.filter((row) => row.range !== "Aguardando no prazo"),
  );
  assert.equal(r.termBillableWithinDeadline.length, 0);
  assert.equal(r.termBillableWithinDeadlineForecast, 0);
});

test("puts the three numbers on screen as cards, not as a footnote", () => {
  const inicio = source.indexOf('aria-labelledby="terms-billable-title"');
  const secao = source.slice(inicio, source.indexOf("</section>", inicio));

  assert.match(secao, /label="Total faturáveis"/);
  assert.match(secao, /label="Faturáveis futuros"/);
  assert.match(secao, /label="Liberados para faturar"/);

  // O card do total abre nos três que o compõem (liberados, no prazo e reincidentes), para a conta ficar visível.
  assert.match(secao, /Já liberados para faturar/);
  assert.match(secao, /Ainda no prazo · liberam depois/);
  assert.match(secao, /Reincidentes · só com aval da gerência/);
  assert.match(secao, /Os três cards ao lado somam este total/);

  // O card novo carrega valor projetado e diz por que ninguém ali pode ser
  // cobrado hoje.
  assert.match(secao, /model\.termBillableWithinDeadlineForecast/);
  assert.match(secao, /Nenhum deles pode ser cobrado hoje/);

  // E o mesmo número não aparece mais como rodapé do card de liberados.
  assert.doesNotMatch(secao, /ficam de fora/);
});

test("gives the upcoming card its own download", () => {
  assert.match(source, /void exportUpcomingTermsExcel\(\)/);
  assert.match(source, /aria-label="Baixar Excel dos termos ainda no prazo"/);

  const funcao = source.slice(
    source.indexOf("  async function exportUpcomingTermsExcel() {"),
    source.indexOf('  // As matrículas por trás do card "Matrículas únicas faturáveis".'),
  );
  assert.ok(funcao.length > 0, "função não encontrada");
  assert.match(funcao, /"Ainda_No_Prazo"/);
  assert.match(funcao, /termBillableWithinDeadlineQueue/);
  // Quantos dias faltam para liberar é a informação que faz a lista servir
  // para planejar, e não só para conferir.
  assert.match(funcao, /"Dias restantes do prazo"/);
  assert.match(funcao, /Math\.max\(0, 10 - record\.days\)/);
  // O Resumo fecha a conta com os outros dois cards.
  assert.match(funcao, /Já liberados \(fora desta lista\)/);
  assert.match(funcao, /Fila faturável completa/);
});
