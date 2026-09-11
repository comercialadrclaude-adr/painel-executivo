import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Uma implantação finalizada que não aparece como faturada passa por uma
// cadeia de filtros (ocorrência, departamento, tipo de solicitação, rubrica,
// localidade) e por um cruzamento de matrícula. Quando um deles derruba a
// linha, o painel só mostrava o rótulo genérico "Backlog"/"Clientes sem
// cadastro" — sem dizer onde a conciliação quebrou.
//
// Estes testes rodam as funções reais de diagnóstico sobre linhas
// sintéticas, cada uma reproduzindo um motivo diferente.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name, { indent = "" } = {}) {
  const prefixes = [
    `${indent}function ${name}(`,
    `${indent}const ${name} = `,
  ];
  const start = lines.findIndex((line) =>
    prefixes.some((prefix) => line.startsWith(prefix)),
  );
  assert.ok(start >= 0, `declaração de ${name} não encontrada`);
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    for (const character of lines[index]) {
      if ("{([".includes(character)) depth += 1;
      if ("})]".includes(character)) depth -= 1;
    }
    if (index > start && depth <= 0)
      return lines.slice(start, index + 1).join("\n");
  }
  throw new Error(`fim da declaração de ${name} não encontrado`);
}

const helpers = [
  "norm",
  "connectionKey",
  "val",
  "text",
  "numeric",
  "isServiceAvulsoBillingRow",
  "isWaterImplantationCharge",
]
  .map((name) => declaration(name))
  .join("\n");
// Declaradas dentro do model, com indentação de quatro espaços.
const diagnostics = [
  "billingMatchFor",
  "billingRejectionReason",
  "serviceAvulsoRejectionReason",
]
  .map((name) => declaration(name, { indent: "    " }))
  .join("\n");

const context = vm.createContext({
  console,
  Map,
  Number,
  String,
  isInteriorCity: (value) => /ARARUAMA|RIO BONITO/.test(String(value ?? "")),
  rawBillingByConnection: new Map(),
  rawBillingByTrimmedConnection: new Map(),
});
vm.runInContext(
  ts.transpileModule([helpers, diagnostics].join("\n"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText +
    "\nglobalThis.__api = { norm, billingMatchFor, billingRejectionReason, serviceAvulsoRejectionReason };",
  context,
);
const api = context.__api;

const row = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [api.norm(key), value]),
  );

const BASE = {
  "Nº Ligação": "103122618",
  "Nome Departamento": "VEM COM A GENTE",
  "Tipo de Solicitação": "IMPLANTACAO DE LIGACAO DE AGUA",
  "Ocorrência Encerramento": "0-EXECUTADO",
  "Valor Serviço": "1.437,00",
};

test("accepts a billing row that clears every eligibility filter", () => {
  assert.equal(api.billingRejectionReason(row(BASE)), "");
});

test("names the eligibility filter that dropped the billing row", () => {
  assert.match(
    api.billingRejectionReason(
      row({ ...BASE, "Ocorrência Encerramento": "1-NAO EXECUTADO" }),
    ),
    /não é 0-EXECUTADO/,
  );
  assert.match(
    api.billingRejectionReason(
      row({ ...BASE, "Nome Departamento": "COMERCIAL" }),
    ),
    /Departamento fora de/,
  );
  // O filtro que mais silenciosamente derruba o VCG: o departamento está
  // certo, mas o tipo de solicitação não traz a frase esperada.
  assert.match(
    api.billingRejectionReason(
      row({ ...BASE, "Tipo de Solicitação": "VEM COM A GENTE" }),
    ),
    /Tipo de solicitação não é implantação de ligação de água/,
  );
  assert.match(
    api.billingRejectionReason(row({ ...BASE, "Valor Serviço": "0" })),
    /sem valor/,
  );
});

const AVULSO = {
  "N. da Ligacao": "103122618",
  Rubrica: "LIG AGUA",
  "Valor Parcela": "1.437,00",
  "Referencia de Leitura": "08/2026",
  "Nome da Localidade": "ARARUAMA",
};

test("names the Serviço Avulso filter that dropped the row", () => {
  assert.equal(api.serviceAvulsoRejectionReason(row(AVULSO)), "");
  assert.match(
    api.serviceAvulsoRejectionReason(
      row({ ...AVULSO, Rubrica: "VEM COM A GENTE" }),
    ),
    /Rubrica fora de "LIG AGUA": VEM COM A GENTE/,
  );
  assert.match(
    api.serviceAvulsoRejectionReason(
      row({ ...AVULSO, "Nome da Localidade": "NITEROI" }),
    ),
    /Localidade fora do interior: NITEROI/,
  );
  assert.match(
    api.serviceAvulsoRejectionReason(row({ ...AVULSO, Rubrica: "" })),
    /sem as colunas de Serviço Avulso/,
  );
});

test("matches the matrícula exactly, and also across a stray check digit", () => {
  const billingRow = row(BASE);
  context.rawBillingByConnection.set("103122618", [billingRow]);
  context.rawBillingByTrimmedConnection.set("10312261", [billingRow]);

  assert.equal(api.billingMatchFor("103122618").match, "Exata");
  // Atividade com um dígito a mais do que o faturamento.
  assert.equal(
    api.billingMatchFor("1031226189").match,
    "Sem o último dígito",
  );
  // Atividade com um dígito a menos do que o faturamento.
  assert.equal(
    api.billingMatchFor("10312261").match,
    "Com um dígito a mais",
  );
  assert.equal(api.billingMatchFor("999999999").match, "Não encontrada");
  assert.equal(api.billingMatchFor("999999999").rows.length, 0);
});

test("exports the per-matrícula reconciliation sheet", () => {
  assert.match(source, /"Conciliacao_Faturamento"/);
  assert.match(source, /"Motivo da não conciliação": item\.reason/);
  assert.match(source, /"Matrícula no Faturamento": item\.match/);
  assert.match(source, /billingReconciliationSummary/);
});
