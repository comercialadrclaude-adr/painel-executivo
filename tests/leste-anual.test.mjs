import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// "Anual Field Leste.xlsx" (pedido do usuário, 03/12/2026: "são todos os serviços que foram realizados nesse ano na
// Leste… Repare que a coluna de datas está diferente"): a coluna Data vem por extenso — "quinta-feira, 29 de janeiro
// de 2026" — e não como "29/01/26". Sem reconhecer esse formato, toda linha ficava sem data e fora de todos os meses.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const lines = dashboard.split("\n");
function declaration(name) {
  const start = lines.findIndex((line) => line.startsWith(`function ${name}(`) || line.startsWith(`const ${name} = `));
  assert.ok(start >= 0, name);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (depth <= 0) return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(name);
}
const context = vm.createContext({});
vm.runInContext(
  ts.transpileModule(
    `${["norm", "PORTUGUESE_MONTHS", "parseDate", "monthKey"].map(declaration).join("\n")}\nglobalThis.api = { parseDate, monthKey };`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
  ).outputText,
  context,
);
const { parseDate, monthKey } = context.api;
const dia = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

test("reads the long Portuguese date of the Leste annual file", () => {
  assert.deepEqual(dia(parseDate("quinta-feira, 29 de janeiro de 2026")), [2026, 1, 29]);
  assert.deepEqual(dia(parseDate("sábado, 31 de janeiro de 2026")), [2026, 1, 31]);
  assert.deepEqual(dia(parseDate("terça-feira, 3 de março de 2026")), [2026, 3, 3]);
  assert.deepEqual(dia(parseDate("segunda-feira, 2 de novembro de 2026")), [2026, 11, 2]);
  // Sem o dia da semana, em caixa alta e sem acento também.
  assert.deepEqual(dia(parseDate("15 DE MARCO DE 2026")), [2026, 3, 15]);
  assert.equal(monthKey(parseDate("quarta-feira, 1 de dezembro de 2026")), "2026-12");
  // Data que não existe não vira outro dia, e texto sem data segue sem data.
  assert.equal(parseDate("31 de fevereiro de 2026"), null);
  assert.equal(parseDate("29 de janus de 2026"), null);
  assert.equal(parseDate("sem data"), null);
});

test("the formats read before keep working the same way", () => {
  assert.deepEqual(dia(parseDate("01/12/26")), [2026, 12, 1]);
  assert.deepEqual(dia(parseDate("29/01/2026 14:30")), [2026, 1, 29]);
  assert.equal(parseDate("29/01/2026 14:30").getHours(), 14);
  assert.deepEqual(dia(parseDate("2026-01-29")), [2026, 1, 29]);
  // Número de série do Excel (29/01/2026 = 46051).
  assert.deepEqual(dia(parseDate(46051)), [2026, 1, 29]);
});

test("the docs record what the annual file has and what was done with it", async () => {
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  assert.match(claude, /"Anual Field Leste\.xlsx" \(03\/12\/2026\)/);
  assert.match(claude, /\*\*não há março\*\*/);
  assert.match(claude, /\*\*janeiro vem em dobro\*\*/);
  assert.match(claude, /\*\*Pendente de decisão do usuário\*\*: as vendas VCG da Leste/);
});
