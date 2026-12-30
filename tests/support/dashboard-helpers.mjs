import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

// Roda de verdade as funções puras do painel (tudo o que vem antes do primeiro
// componente, KpiCard): leitura de linhas, regras de implantação, classificação
// de situação. Os testes usam isto para exercitar a regra real, e não uma
// cópia dela.

const source = await readFile(new URL("../../app/dashboard-client.tsx", import.meta.url), "utf8");
const start = source.indexOf("declare global");
const end = source.indexOf("function KpiCard(");
if (start < 0 || end < 0 || end < start)
  throw new Error("não achei o trecho das funções puras de app/dashboard-client.tsx");
const region = source.slice(start, end);

// O que as funções puras importam de lib/ (os imports ficam antes do trecho lido acima): a
// classificação Parcela × Implantação de R$ 600, usada por billedThisMonthFrom.
const billingKindSource = await readFile(new URL("../../lib/billing-kind.ts", import.meta.url), "utf8");
const codedKeySource = await readFile(new URL("../../lib/coded-key.ts", import.meta.url), "utf8");
export const codedKey = (() => {
  const own = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(codedKeySource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    own,
  );
  return own.exports.codedKey;
})();
const billingKind = (() => {
  const own = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(billingKindSource, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    own,
  );
  return own.exports;
})();

// `extraContext`: o que as funções puras importam de lib/ além da classificação de R$ 600 (por exemplo
// termFrontForTeam, de lib/service-fronts.ts, que buildTermCases usa).
export function loadDashboardHelpers(names, extraContext = {}) {
  const context = vm.createContext({
    console, Map, Set, Date, Number, String, Math, JSON, RegExp, Intl, Array, Object, Boolean,
    parseInt, parseFloat, isNaN, Symbol, Promise,
    ...billingKind,
    codedKey,
    ...extraContext,
  });
  vm.runInContext(
    ts.transpileModule(`${region}\nglobalThis.__helpers = { ${names.join(", ")} };`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.__helpers;
}

// Uma linha do jeito que o painel a guarda: as colunas com o nome normalizado.
export function appRow(helpers, record) {
  const row = { __FILE: "Atividades-INTERIOR.xlsx", __FILE_MODIFIED: 1 };
  for (const [key, value] of Object.entries(record)) row[helpers.norm(key)] = value;
  return row;
}
