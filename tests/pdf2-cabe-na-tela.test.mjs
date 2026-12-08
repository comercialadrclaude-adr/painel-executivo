import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadSummaryReport, reportData } from "./support/summary-report-fixture.mjs";

// Pedido do usuário (08/12/2026), com o print do PDF em paisagem cortado embaixo na prévia: "É só não cortar o conteúdo. Faça
// de forma que apareça o resumo sem cortar". Na prévia, a folha deitada encolhe até caber inteira na janela.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [printSource, page, claude] = await Promise.all([read("lib/print-dashboard.ts"), read("app/page.tsx"), read("CLAUDE.md")]);
const context = vm.createContext({ exports: {}, URL, Blob: class {}, document: {} });
vm.runInContext(
  ts.transpileModule(printSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
    .outputText,
  context,
);
const { fitSheetsToWindow } = context.exports;

function fakeWindow(innerWidth, innerHeight, sheet = { offsetHeight: 670, offsetWidth: 1123 }) {
  const style = { textContent: "", setAttribute() {} };
  const listeners = {};
  const doc = {
    createElement: () => style,
    head: { append() {} },
    querySelectorAll: () => [sheet, sheet],
    querySelector: () => ({ offsetHeight: 58 }),
  };
  const view = { innerWidth, innerHeight, addEventListener: (name, fn) => (listeners[name] = fn) };
  return { style, doc, view, listeners };
}

test("on a short window the landscape sheets shrink on screen until they fit whole; never above the real size", () => {
  const short = fakeWindow(1221, 640);
  fitSheetsToWindow(short.doc, short.view);
  // (640 - 58 - 32) / 670 = 0,821
  assert.equal(short.style.textContent, "@media screen { main { zoom: 0.821; } }");
  // A janela cresceu: a folha volta ao tamanho real.
  short.view.innerHeight = 900;
  short.view.innerWidth = 1600;
  short.listeners.resize();
  assert.equal(short.style.textContent, "");
  // Janela estreita: vale a largura.
  const narrow = fakeWindow(700, 2000);
  fitSheetsToWindow(narrow.doc, narrow.view);
  assert.equal(narrow.style.textContent, "@media screen { main { zoom: 0.595; } }");
});

test("only the landscape PDF asks for it, and only on screen (the saved PDF does not change)", () => {
  const { buildSummaryReportLandscapeHtml, buildSummaryReportBothHtml, buildSummaryReportHtml } = loadSummaryReport();
  const interior = reportData({ region: "lagos" });
  const leste = reportData({ region: "leste" });
  assert.match(buildSummaryReportLandscapeHtml(interior, leste, "t"), /<body data-fit-sheet>/);
  assert.doesNotMatch(buildSummaryReportBothHtml(interior, leste, "t"), /data-fit-sheet/);
  assert.doesNotMatch(buildSummaryReportHtml(interior, "t"), /data-fit-sheet/);
  assert.match(printSource, /if \(target\.body\?\.hasAttribute\("data-fit-sheet"\) && frame\.contentWindow\) fitSheetsToWindow\(target, frame\.contentWindow\);/);
  assert.match(printSource, /@media screen \{ main \{ zoom:/);
});

test("the build went up and the docs record the request", () => {
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /É\s+só\s+não\s+cortar\s+o\s+conteúdo/);
});
