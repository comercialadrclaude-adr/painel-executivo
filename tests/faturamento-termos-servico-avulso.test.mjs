import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Pedido do usuário, 30/12/2026: o faturamento dos termos sai do Serviço Avulso. Toda linha com uma das 32 rubricas
// conta ("Apareceu a rúbrica, tá faturado, você soma"); a cobrança é ligada ao termo pela matrícula.

async function load() {
  const source = await readFile(new URL("../lib/term-billing-rubrics.ts", import.meta.url), "utf8");
  const context = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
      .outputText,
    context,
  );
  return context.exports;
}

const line = (connection, month, value, rubric = "VIOLACAO DO LACRE RES") => ({
  connection,
  month,
  value,
  city: "Rio Bonito",
  rubric,
  file: "Servico avulso 12-2026.csv",
});
const term = (os, matricula, application, extra = {}) => ({
  os,
  matricula,
  application: new Date(application),
  status: "Sem Status",
  billed: false,
  ...extra,
});

test("counts only the 32 term rubrics of the Serviço Avulso, by their exact name", async () => {
  const { TERM_BILLING_RUBRICS, isTermBillingRubric } = await load();
  assert.equal(TERM_BILLING_RUBRICS.length, 32);
  for (const rubric of TERM_BILLING_RUBRICS) assert.equal(isTermBillingRubric(rubric), true, rubric);
  assert.equal(isTermBillingRubric("ACRESCIMOS MANDADO JUDICIAL"), true);
  assert.equal(isTermBillingRubric('LIG. AGUA 3/4" - VAZAO 3M³/H - TERRA'), false);
  assert.equal(isTermBillingRubric('VIOLACAO OU RETIRADA DE HD 1,5" RES'), false);
  assert.equal(isTermBillingRubric("CORTE NO REGISTRO"), false);
});

test("sums every charge, and links it to the applied term by matrícula", async () => {
  const { groupTermCharges, assignTermCharges } = await load();
  const charges = groupTermCharges([
    line("101", "2026-12", 100),
    line("101", "2026-12", 50, "NAO CUMPRIMENTO DE INTIMACAO RES"),
    line("202", "2026-12", 30),
    line("303", "2026-12", 7),
  ]);
  assert.deepEqual(Array.from(charges, (c) => c.value), [150, 30, 7]);
  const antigo = term("1", "101", "2026-09-10");
  const novo = term("2", "101", "2026-11-05");
  const depois = term("3", "202", "2027-01-05");
  const { rows, billedTerms } = assignTermCharges(charges, [antigo, novo, depois]);
  assert.equal(rows.length, 3, "a cobrança sem termo continua somando");
  assert.equal(rows[0].term, novo);
  assert.equal(billedTerms.has(antigo), false);
  assert.equal(rows[1].term, undefined, "termo aplicado depois da cobrança não é o dono dela");
  assert.equal(rows[2].term, undefined);
});

test("a second month goes to the other term of the matrícula before repeating one", async () => {
  const { groupTermCharges, assignTermCharges } = await load();
  const a = term("1", "101", "2026-09-10");
  const b = term("2", "101", "2026-10-05");
  const { billedTerms } = assignTermCharges(
    groupTermCharges([line("101", "2026-12", 20), line("101", "2026-11", 10)]),
    [a, b],
  );
  assert.equal(billedTerms.get(b).month, "2026-11");
  assert.equal(billedTerms.get(a).month, "2026-12");
});

test("uses Faturamento Termos only in months without the Serviço Avulso", async () => {
  const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /!serviceAvulsoMonths\.has\(monthKey\(termBillingDate\(row\)\)\)/);
  assert.match(dashboard, /isTermBillingRubric\(val\(row, "Rubrica"\)\) &&\s*isInteriorCity\(val\(row, "Nome da Localidade"\)\)/);
  assert.match(dashboard, /\[\.\.\.historicalTermBillingRows, \.\.\.serviceAvulsoTermRows\]/);
});
