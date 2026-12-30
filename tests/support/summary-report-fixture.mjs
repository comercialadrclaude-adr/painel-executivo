import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

// Apoio dos testes do PDF e do texto do resumo: os dois leem o MESMO modelo
// (SummaryReportData), então o dado de exemplo e o carregador dos módulos ficam
// num lugar só.

const read = (name) => readFile(new URL(`../../lib/${name}.ts`, import.meta.url), "utf8");
const sources = {
  "./daily-matrix": await read("daily-matrix"),
  "./summary-format": await read("summary-format"),
  "./summary-report": await read("summary-report"),
  "./summary-text": await read("summary-text"),
  "./summary-trees": await read("summary-trees"),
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

// Carrega um módulo de lib/ com as dependências dele (daily-matrix e
// summary-format são folhas; summary-report e summary-text usam as duas).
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
export const loadSummaryTrees = () => load("./summary-trees");

// A produção por dia de um serviço, com a meta do mês e os dias úteis dele.
export const chart = (servicesLabel, vcgLabel, days, goals, monthGoal) => ({
  servicesLabel,
  vcgLabel,
  days,
  goals,
  goalMonth: "2026-09",
  goalMonthLabel: "set/26",
  businessDays: 22,
  monthGoal,
});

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
    daily: {
      // set/26: 01/09 é terça, 05/09 sábado, 06/09 domingo, 07/09 segunda.
      // Meta de venda VCG zero no Metas.xlsx: só a meta do Comercial.
      sales: chart(
        "Comercial",
        "Faturável",
        [
          { day: "2026-09-01", services: 12, vcg: 3, total: 15 },
          { day: "2026-09-02", services: 9, vcg: 0, total: 9 },
        ],
        { services: 253 / 22, vcg: null, total: null },
        253,
      ),
      // Sábado 05/09 com serviço executado entra, em vermelho e sem meta;
      // domingo 06/09 sem serviço nem aparece.
      implantation: chart(
        "Serviços",
        "VCG",
        [
          { day: "2026-09-01", services: 10, vcg: 7, total: 17 },
          { day: "2026-09-05", services: 2, vcg: 0, total: 2 },
          { day: "2026-09-06", services: 0, vcg: 0, total: 0 },
          { day: "2026-09-07", services: 5, vcg: 4, total: 9 },
        ],
        { services: 300 / 22, vcg: 243 / 22, total: null },
        543,
      ),
      // Planilha só com a meta total do indicador, e nenhum termo no período.
      terms: chart("Serviços", "VCG", [], { services: null, vcg: null, total: 354 / 22 }, 354),
    },
    billing: {
      implantationValue: 612185.7,
      implantationLaunches: 147,
      termsValue: 1601993.52,
      termsCount: 180,
    },
    implantationFronts: [
      { name: "Serviços", implanted: 204, billed: 115, social: 78, withoutRegistration: 0 },
      { name: "VCG", implanted: 123, billed: 20, social: 15, withoutRegistration: 82 },
    ],
    // Os 384 termos do card, abertos pela frente de serviço da equipe.
    termsByFront: [
      { name: "Fiscalização", count: 196 },
      { name: "Corte - Religa", count: 57 },
      { name: "Pós Corte", count: 47 },
      { name: "VCG Rio Bonito", count: 46 },
      { name: "Recuperação de Cortados", count: 25 },
      { name: "Serviços - Comerciais", count: 7 },
      { name: "Cobrança", count: 2 },
      { name: "Não mapeada", count: 4 },
    ],
    termsUnmappedTeams: ["RIOVCGVENIN-001"],
    vcg: {
      visited: 1069, results: 171, effectiveness: 0.16, faturable: 62,
      billed: 14, social: 1, backlog: 47,
    },
    ...overrides,
  };
}

