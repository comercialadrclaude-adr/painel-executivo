import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A produção por dia é uma matriz (dias nas colunas, uma linha por frente), a
// mesma no painel e no PDF. Só entram datas com serviço executado; sábado e
// domingo são dias não úteis — vermelhos e sem meta; a meta diária (meta do
// mês ÷ dias úteis) só existe nos dias úteis do mês a que a meta se refere.

const source = await readFile(new URL("../lib/daily-matrix.ts", import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const { buildDailyMatrix, goalPerBusinessDay, goalRows, heatColor, isBusinessDay, monthShortLabel } =
  context.exports;
const plain = (value) => JSON.parse(JSON.stringify(value));

const input = (overrides = {}) => ({
  servicesLabel: "Serviços",
  vcgLabel: "VCG",
  days: [],
  goals: { services: 13.5, vcg: 2.5, total: null },
  goalMonth: "2026-09",
  goalMonthLabel: "set/26",
  businessDays: 22,
  monthGoal: 354,
  ...overrides,
});
const day = (date, services, vcg) => ({ day: date, services, vcg, total: services + vcg });

test("treats Monday to Friday as business days and the weekend as not", () => {
  // set/2026: 01/09 é terça, 05/09 sábado, 06/09 domingo, 07/09 segunda.
  assert.equal(isBusinessDay("2026-09-01"), true);
  assert.equal(isBusinessDay("2026-09-04"), true);
  assert.equal(isBusinessDay("2026-09-05"), false);
  assert.equal(isBusinessDay("2026-09-06"), false);
  assert.equal(isBusinessDay("2026-09-07"), true);
});

test("only dates with some service executed show up, weekends included", () => {
  const [band] = buildDailyMatrix(
    input({
      days: [
        day("2026-09-04", 11, 3),
        day("2026-09-03", 0, 0), // dia sem serviço: não aparece
        day("2026-09-05", 2, 0), // sábado COM serviço: aparece
        day("2026-09-06", 0, 0), // domingo sem serviço: não aparece
        day("2026-09-07", 0, 4),
        { day: "", services: 3, vcg: 0, total: 3 }, // sem data: não aparece
      ],
    }),
  );
  assert.deepEqual(
    plain(band.columns.map((column) => [column.dd, column.businessDay])),
    [
      ["04", true],
      ["05", false],
      ["07", true],
    ],
  );
  // O total do dia é a soma das frentes e a ordem é cronológica.
  assert.deepEqual(plain(band.columns.map((column) => column.total)), [14, 2, 4]);
  // 04/09 é sexta, 05/09 sábado e 07/09 segunda.
  assert.deepEqual(plain(band.columns.map((column) => column.weekday)), ["S", "S", "S"]);
  // A inicial do dia da semana, de terça 01/09 a segunda 07/09.
  const semana = buildDailyMatrix(
    input({ days: [1, 2, 3, 4, 5, 6, 7].map((dia) => day(`2026-09-0${dia}`, 1, 0)) }),
  )[0];
  assert.deepEqual(
    plain(semana.columns.map((column) => column.weekday)),
    ["T", "Q", "Q", "S", "S", "D", "S"],
  );
  assert.deepEqual(
    plain(semana.columns.map((column) => column.businessDay)),
    [true, true, true, true, false, false, true],
  );
  assert.deepEqual(plain(band.totals), { services: 13, vcg: 7, total: 20 });
  assert.deepEqual(plain(band.max), { services: 11, vcg: 4 });
});

test("gives the daily goal only to business days of the goal month", () => {
  const bands = buildDailyMatrix(
    input({
      days: [
        day("2026-08-31", 5, 1), // segunda, mas de outro mês: a meta é de set/26
        day("2026-09-04", 11, 3), // sexta, mês da meta
        day("2026-09-05", 2, 0), // sábado: nunca tem meta
        day("2026-09-06", 1, 0), // domingo: nunca tem meta
      ],
    }),
  );
  assert.deepEqual(plain(bands.map((band) => band.month)), ["2026-08", "2026-09"]);
  const sem = { services: null, vcg: null, total: null };
  const com = { services: 13.5, vcg: 2.5, total: null };
  assert.deepEqual(plain(bands[0].columns[0].goal), sem);
  assert.deepEqual(plain(bands[1].columns.map((column) => column.goal)), [com, sem, sem]);
});

test("splits several months into one band each, with its own totals", () => {
  const bands = buildDailyMatrix(
    input({
      days: [day("2026-09-30", 4, 1), day("2026-08-31", 7, 0), day("2026-09-01", 6, 2)],
    }),
  );
  assert.deepEqual(
    plain(bands.map((band) => [band.month, band.label, band.totals.total])),
    [
      ["2026-08", "ago/26", 7],
      ["2026-09", "set/26", 13],
    ],
  );
  assert.equal(monthShortLabel("2026-09"), "set/26");
});

test("says how much each business day must deliver to reach the monthly goal", () => {
  // 354 ÷ 22 dias úteis = 16,09 por dia útil; por frente, a meta diária de cada uma.
  const goal = goalPerBusinessDay(input());
  assert.equal(goal.monthGoal, 354);
  assert.equal(goal.businessDays, 22);
  assert.equal(goal.total, 354 / 22);
  assert.equal(goal.services, 13.5);
  assert.equal(goal.vcg, 2.5);
  // Sem meta cadastrada, ou sem dias úteis: nada a mostrar.
  assert.equal(goalPerBusinessDay(input({ monthGoal: null })), null);
  assert.equal(goalPerBusinessDay(input({ monthGoal: 0 })), null);
  assert.equal(goalPerBusinessDay(input({ businessDays: 0 })), null);
});

test("draws one goal row per front that has a goal, or only the total", () => {
  assert.deepEqual(plain(goalRows(input())), [
    { key: "services", label: "Serviços" },
    { key: "vcg", label: "VCG" },
  ]);
  // Venda: meta só do Comercial.
  assert.deepEqual(
    plain(
      goalRows(
        input({ servicesLabel: "Comercial", vcgLabel: "Faturável", goals: { services: 11.5, vcg: null, total: null } }),
      ),
    ),
    [{ key: "services", label: "Comercial" }],
  );
  // Metas.xlsx só com o total do indicador.
  assert.deepEqual(
    plain(goalRows(input({ goals: { services: null, vcg: null, total: 16.1 } }))),
    [{ key: "total", label: "Total" }],
  );
  assert.deepEqual(plain(goalRows(input({ goals: { services: null, vcg: null, total: null } }))), []);
});

test("shades each cell by its production, in the scale of its own row", () => {
  // Sem produção não tem cor; o maior valor da linha é o mais escuro.
  assert.equal(heatColor("services", 0, 22), null);
  assert.equal(heatColor("vcg", 3, 0), null);
  const claro = heatColor("services", 1, 22);
  const escuro = heatColor("services", 22, 22);
  assert.equal(escuro.background, "#0d366b");
  assert.equal(escuro.color, "#ffffff");
  assert.notEqual(claro.background, escuro.background);
  // Texto escuro sobre cor clara e claro sobre cor escura: sempre legível.
  assert.equal(claro.color, "#0b1f3a");
  // Azul para Serviços e verde para VCG; o mesmo valor da própria escala
  // sempre dá o passo mais escuro de cada uma.
  assert.equal(heatColor("vcg", 7, 7).background, "#064e3b");
  assert.notEqual(heatColor("vcg", 7, 7).background, escuro.background);
  // Escalas independentes: 5 de 5 no VCG é tão escuro quanto 22 de 22 em Serviços.
  assert.equal(heatColor("vcg", 5, 5).background, heatColor("vcg", 9, 9).background);
});
