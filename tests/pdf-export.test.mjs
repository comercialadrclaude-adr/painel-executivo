import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const printing = await readFile(new URL("../lib/print-dashboard.ts", import.meta.url), "utf8");
const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("mounts five sections and builds an independent static report", () => {
  assert.equal(dashboard.match(/forceMount=\{exportingPdf \? true : undefined\}/g)?.length, 5);
  assert.match(dashboard, /await createPrintReport\(root, heading, title/);
  assert.match(printing, /target\.body\.append\(target\.importNode\(report, true\)\)/);
  assert.doesNotMatch(dashboard, /window\.setTimeout\(finishExport, 250\)/);
});

test("captures the plot and removes its zero-size measurement wrapper", () => {
  assert.match(printing, /\.recharts-wrapper > svg\.recharts-surface/);
  assert.match(printing, /container\.replaceChildren\(wrapper\)/);
  assert.match(printing, /canvas\.toDataURL\("image\/png"\)/);
  assert.match(printing, /if \(!width \|\| !height\) throw new Error/);
  assert.match(css, /\.dashboard-print-report \[data-slot="card"\]:has\(table\)/);
  assert.match(css, /display: table !important/);
});

function waitHarness(missing = false) {
  let frame = 0;
  const context = vm.createContext({ exports: {}, document: { fonts: { ready: Promise.resolve() } },
    requestAnimationFrame: (callback) => { frame++; queueMicrotask(callback); },
    performance: { now: () => frame * 100 },
  });
  vm.runInContext(ts.transpileModule(printing, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, context);
  const root = { querySelectorAll: (selector) => selector.includes("responsive-container") ? [{}] : missing ? [] : [{
    innerHTML: frame < 5 ? `layout-${frame}` : "complete plot",
    getBoundingClientRect: () => ({ width: frame < 3 ? 0 : 600, height: 260 }),
  }] };
  return { wait: () => context.exports.waitForPrintCharts(root), frames: () => frame };
}

test("waits for dimensions and stable contents after a resize", async () => {
  const harness = waitHarness();
  await harness.wait();
  assert.ok(harness.frames() >= 8);
});

test("rejects missing charts instead of printing an empty PDF", async () => {
  await assert.rejects(waitHarness(true).wait(), /gráficos não terminaram de carregar/);
});

test("keeps audit outside the main navigation", () => {
  const start = dashboard.indexOf('aria-label="Seções do dashboard"');
  const navigation = dashboard.slice(start, dashboard.indexOf("</TabsList>", start));
  assert.match(navigation, /value="insights"/);
  assert.doesNotMatch(navigation, /value="auditoria"/);
});

test("round-trips the Excel export with every tab and numeric matrix totals", async () => {
  const source = dashboard.slice(dashboard.indexOf("  async function exportExcel() {"), dashboard.indexOf("  function exportAudit() {"));
  const arrays = Object.fromEntries([...source.matchAll(/model\.(\w+)\.(?:map|join)\(/g)].map((match) => [match[1], []]));
  const dataArrays = Object.fromEntries([...source.matchAll(/model\.exportData\.(\w+)\.map\(/g)].map((match) => [match[1], []]));
  const model = new Proxy({ ...arrays, exportData: dataArrays, salesTotal: 37, termsProduced: 8,
    termMatrixRows: [{ applicationMonth: "2026-01", values: { "2026-01": 3, "Sem faturamento": 5 }, total: 8 }],
    termMatrixColumns: ["2026-01", "Sem faturamento"], termMatrixColumnTotals: { "2026-01": 3, "Sem faturamento": 5 }, termMatrixTotal: 8,
    termCycleColumns: ["2026-01"], termCycleRows: [{ applicationMonth: "2026-01", values: { "2026-01": 3 }, billed: 3, cancelledOrExempt: 1, noStatus: 2, waiting: 2, total: 8 }],
    termCycleColumnTotals: { "2026-01": 3 }, termCycleTotals: { billed: 3, cancelledOrExempt: 1, noStatus: 2, waiting: 2, total: 8 },
  }, { get: (target, key) => target[key] ?? 0 });
  const messages = [];
  const context = vm.createContext({ console, setTimeout, Uint8Array, ArrayBuffer, Date,
    model, month: "all", city: "all", front: "all", vcgDay: "all", activeTabLabel: "Resumo executivo",
    revenueInsights: { recoverableCases: 2, recoverableRevenue: 250, conversionOpportunity: 1, actions: [], citiesBelowAverage: [] },
    store: { files: [{ name: "Teste.csv", kind: "Atividades", rows: 8, status: "ok", note: "Teste" }] },
    exportableRow: (row) => row,
    setExportingExcel: () => {}, setMessage: (message) => { if (message) messages.push(message); },
  });
  vm.runInContext(await readFile(new URL("../public/vendor/xlsx.full.min.js", import.meta.url), "utf8"), context);
  let bytes;
  context.XLSX.writeFile = (book) => { bytes = context.XLSX.write(book, { type: "array", bookType: "xlsx" }); };
  context.window = { XLSX: context.XLSX, setTimeout };
  vm.runInContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  await context.exportExcel();
  assert.deepEqual(messages, []);
  assert.ok(bytes, "export did not write an Excel workbook");
  const book = context.XLSX.read(bytes, { type: "array" });
  const expected = ["Resumo", "Insights", "Vendas_Implantacao", "Termos_Resumo", "Cadastro_VCG", "Atividades", "Forms_VCG", "Faturamento_Mes", "Faturamento_Consolidado", "Situacao_Implantacoes", "Termos", "Matriz_Termos", "Matriz_Termos_21a20", "Faturamento_Termos", "Outros_Canais", "VCG_Atividades", "VCG_Equipes", "Conferencias", "Auditoria"];
  assert.deepEqual(Array.from(book.SheetNames), expected);
  const rows = (sheet) => context.XLSX.utils.sheet_to_json(book.Sheets[sheet]);
  assert.equal(rows("Resumo").find((row) => row.Indicador === "Total de vendas").Valor, 37);
  assert.equal(rows("Matriz_Termos").at(-1).Total, 8);
  assert.equal(rows("Matriz_Termos_21a20").at(-1)["Total faturado"], 3);
  assert.equal(rows("Matriz_Termos_21a20").at(-1).Total, 8);
  assert.equal(book.Sheets.Matriz_Termos_21a20.C2.t, "n");
});
