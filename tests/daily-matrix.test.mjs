import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A produção por dia é uma matriz (dias nas colunas, uma linha por frente), a
// mesma no painel e no PDF. Só entram datas com serviço executado; sábado e
// domingo são dias não úteis — vermelhos e sem meta; a meta diária (meta do
// mês ÷ dias úteis) é uma linha só e só existe nos dias úteis do mês a que a
// meta se refere.

const source = await readFile(new URL("../lib/daily-matrix.ts", import.meta.url), "utf8");
const context = vm.createContext({ exports: {} });
vm.runInContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  context,
);
const { buildDailyMatrix, goalPerBusinessDay, heatColor, isBusinessDay, monthShortLabel, MATRIX_PALETTE } =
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

test("gives the day goal only to business days of the goal month, one value for the day", () => {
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
  // A meta do dia é a do total: 354 ÷ 22 dias úteis. A de cada frente fica na
  // faixa do topo (goalPerBusinessDay), não nas células.
  assert.equal(bands[0].columns[0].goal, null);
  assert.deepEqual(plain(bands[1].columns.map((column) => column.goal)), [354 / 22, null, null]);
  // Sem meta no mês, nenhum dia tem meta.
  const [semMeta] = buildDailyMatrix(input({ days: [day("2026-09-04", 1, 0)], monthGoal: null }));
  assert.equal(semMeta.columns[0].goal, null);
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

test("shades each cell by its production, in the scale of its own row: light blue for the first row, light green for the second", () => {
  // Sem produção não tem cor; o maior valor da linha é o tom mais forte da escala.
  assert.equal(heatColor("services", 0, 22), null);
  assert.equal(heatColor("vcg", 3, 0), null);
  for (const front of ["services", "vcg"]) {
    const palette = MATRIX_PALETTE[front];
    const fraco = heatColor(front, 1, 22);
    const forte = heatColor(front, 22, 22);
    assert.equal(forte.background, palette.ramp[6], front);
    assert.equal(fraco.background, palette.ramp[0], front);
    assert.notEqual(fraco.background, forte.background);
    // Os números levam a tinta escura da mesma cor em todos os tons.
    assert.equal(fraco.color, palette.ink);
    assert.equal(forte.color, palette.ink);
    // Escalas independentes por linha: 5 de 5 é tão forte quanto 9 de 9.
    assert.equal(heatColor(front, 5, 5).background, heatColor(front, 9, 9).background);
  }
  // Duas cores, uma por linha: a primeira é azul e a segunda é verde (o canal
  // dominante de cada tom diz a cor).
  const [rS, gS, bS] = [1, 3, 5].map((i) => parseInt(heatColor("services", 22, 22).background.slice(i, i + 2), 16));
  const [rV, gV, bV] = [1, 3, 5].map((i) => parseInt(heatColor("vcg", 22, 22).background.slice(i, i + 2), 16));
  assert.ok(bS > gS && gS > rS, "a primeira linha é azul");
  assert.ok(gV > bV && gV > rV, "a segunda linha é verde");
  assert.notEqual(MATRIX_PALETTE.services.ramp[6], MATRIX_PALETTE.vcg.ramp[6]);
});

// A luminância e o contraste (WCAG) de duas cores #rrggbb.
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [claro, escuro] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
};

test("the matrix colors are soft: light tones of one color per row, with readable numbers", () => {
  for (const [front, palette] of Object.entries(MATRIX_PALETTE)) {
    assert.equal(palette.ramp.length, 7, front);
    // Do mais claro ao mais forte, sempre ficando claro: nada de azul-marinho nem
    // de verde-floresta (o tom mais forte ainda é um tom claro-médio).
    const luminancias = Array.from(palette.ramp, luminance);
    assert.deepEqual([...luminancias].sort((a, b) => b - a), luminancias, `${front}: do claro ao forte`);
    assert.ok(luminancias[0] >= 0.8, `${front}: o tom mais fraco é bem claro (${luminancias[0].toFixed(2)})`);
    assert.ok(luminancias[6] >= 0.35, `${front}: o tom mais forte ainda é claro (${luminancias[6].toFixed(2)})`);
    // Todos os tons têm contraste de pelo menos 4,5 com a tinta dos números.
    for (const tom of palette.ramp)
      assert.ok(contrast(tom, palette.ink) >= 4.5, `${front} ${tom} contra ${palette.ink}`);
    // A tinta é escura.
    assert.ok(luminance(palette.ink) < 0.1, `${front}: tinta escura`);
  }
});

test("the dots keep the colors of the goal chart pills: blue for the first row (Vendas), green for the second (Implantações)", async () => {
  const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const cores = Object.fromEntries(
    [...dashboard.matchAll(/^\s{2}(blue2|green): "(#[0-9A-Fa-f]{6})",$/gm)].map((m) => [m[1], m[2]]),
  );
  assert.equal(MATRIX_PALETTE.services.accent.toLowerCase(), cores.blue2.toLowerCase());
  assert.equal(MATRIX_PALETTE.vcg.accent.toLowerCase(), cores.green.toLowerCase());
});

test("the panel paints each row with its own color in all three matrices, not one color per matrix (the PDF no longer has them)", async () => {
  const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
  const pdf = await readFile(new URL("../lib/summary-report.ts", import.meta.url), "utf8");
  // Painel: os pontinhos das linhas, os nomes das frentes na faixa do topo e as células.
  const matriz = dashboard.slice(
    dashboard.indexOf("function DailyGoalMatrix("),
    dashboard.indexOf("function Panel("),
  );
  assert.match(matriz, /\["services", chart\.servicesLabel, MATRIX_PALETTE\.services\.accent\]/);
  assert.match(matriz, /\["vcg", chart\.vcgLabel, MATRIX_PALETTE\.vcg\.accent\]/);
  assert.match(matriz, /heatColor\(\s*key,/);
  assert.match(matriz, /color: MATRIX_PALETTE\.services\.ink/);
  assert.match(matriz, /color: MATRIX_PALETTE\.vcg\.ink/);
  // Não existe mais a cor por indicador (a primeira versão, errada), nem as cores
  // antigas mais fortes.
  assert.doesNotMatch(dashboard, /MATRIX_PALETTE\[chart\.indicator\]|indicator: DailyMatrixInput/);
  assert.doesNotMatch(matriz, /#146B88|#10B981/);
  assert.doesNotMatch(pdf, /SERVICES_INK|VCG_INK|#146B88|#10B981|chart\.indicator/);
  // O PDF não leva mais as matrizes "por dia" (pedido do usuário, 09/10/2026: só o principal para a
  // diretoria): o detalhe por dia fica no painel, e a paleta só vale lá.
  assert.doesNotMatch(pdf, /MATRIX_PALETTE|heatColor|buildDailyMatrix|goalPerBusinessDay|daily-matrix/);
});
