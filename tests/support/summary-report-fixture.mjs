import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

// Apoio dos testes do PDF e do texto do resumo: os dois leem o MESMO modelo
// (SummaryReportData), então o dado de exemplo e o carregador dos módulos ficam
// num lugar só.

const read = (name) => readFile(new URL(`../../lib/${name}.ts`, import.meta.url), "utf8");
const sources = {
  "./summary-format": await read("summary-format"),
  "./summary-report": await read("summary-report"),
  "./summary-text": await read("summary-text"),
};

function runModule(source, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require });
  vm.runInContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
}

// Carrega um módulo de lib/ com as dependências dele (summary-format é folha;
// summary-report e summary-text usam ela).
function load(name, cache = {}) {
  if (!cache[name])
    cache[name] = runModule(sources[name], (dependency) => {
      assert.ok(dependency in sources, `dependência inesperada: ${dependency}`);
      return load(dependency, cache);
    });
  return cache[name];
}

export const loadSummaryReport = () => load("./summary-report");
export const loadSummaryText = () => load("./summary-text");

export function reportData(overrides = {}) {
  return {
    generatedAt: new Date(2026, 9, 1, 9, 38),
    filters: ["Período: set/26", "Cidade: Todas as 12 cidades", "Frente: Todas as frentes"],
    businessDaysRemaining: 22,
    production: {
      sales: { services: 215, vcg: 62, total: 277 },
      implantation: { services: 214, vcg: 141, total: 355 },
      terms: { services: 334, vcg: 50, total: 384 },
      otherChannelSales: 17,
      goals: { sales: 253, implantation: 543, terms: 354 },
    },
    billing: {
      implantationValue: 204061.9,
      termsValue: 533997.84,
    },
    implantationFronts: [
      { name: "Serviços", implanted: 204, billed: 115, social: 78, withoutRegistration: 0 },
      { name: "VCG", implanted: 123, billed: 20, social: 15, withoutRegistration: 82 },
    ],
    vcg: { visited: 1069, results: 171, effectiveness: 0.16 },
    ...overrides,
  };
}

