import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// A frente da implantação sai da equipe que executou (activityFront lê
// "Recurso"); a frente do faturamento sai do "Nome Departamento" da linha
// faturada. Esses dois lados eram cruzados por uma chave estrita
// "frente|matrícula", então uma implantação executada pelo VCG e faturada no
// departamento "IMPLANTACAO DE LIGACAO AGUA" não encontrava o próprio
// faturamento: caía em Backlog com valor zero, e o valor aparecia em
// Serviços quando a mesma matrícula também tinha atividade de Serviços.
//
// Este teste roda as funções reais do dashboard sobre linhas sintéticas, em
// vez de comparar texto do código, porque o que precisa ficar travado é o
// resultado do cruzamento — não a forma como ele está escrito.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);
const lines = source.split("\n");

function declaration(name) {
  const start = lines.findIndex(
    (line) =>
      line.startsWith(`function ${name}(`) || line.startsWith(`const ${name} = `),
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

const extracted = [
  "norm",
  "standardSalesCategory",
  "NON_BILLING_SUB_CATEGORIES",
  "SOCIAL_SUB_CATEGORY_CODES",
  "canonicalSubCategory",
  "isSocialCategory",
  "connectionKey",
  "val",
  "text",
  "numeric",
  "PORTUGUESE_MONTHS",
  "parseDate",
  "monthKey",
  "activityDate",
  "activityStatus",
  "activityTeam",
  "activityType",
  "activityCity",
  "activityFront",
  "isValidImplantationCustomerName",
  "hasAdditionalService",
  "implantationMatricula",
  "interiorCityFromRow",
  "cityFromRowOrBases",
  "interiorCityLabel",
  "zoneKey",
  "consolidateImplantationBillingRows",
  "implantationBillingByFrontConnection",
  "serviceAvulsoValueByConnection",
  "buildRealizedImplantationRecords",
]
  .map(declaration)
  .join("\n");

const context = vm.createContext({
  console,
  Date,
  Math,
  Number,
  String,
  Set,
  Map,
  JSON,
  // Resolução de cidade e chave do Serviço Avulso não são o objeto deste
  // teste; bastam versões mínimas para as funções extraídas rodarem.
  INTERIOR_CITY_LABELS: ["Araruama"],
  ADDITIONAL_SERVICE_FLAG: "__SERVICO_ADICIONAL",
  INTERIOR_CITY_BY_ZONE: new Map(),
  INTERIOR_CITY_ALIASES: new Map(),
  isInteriorCity: (value) => String(value ?? "").trim() !== "",
  serviceAvulsoConnection: (row) =>
    String(row["N DA LIGACAO"] ?? "").replace(/\D/g, ""),
});
vm.runInContext(
  ts.transpileModule(extracted, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText +
    "\nglobalThis.__api = { norm, activityFront, consolidateImplantationBillingRows, implantationBillingByFrontConnection, serviceAvulsoValueByConnection, buildRealizedImplantationRecords };",
  context,
);
const api = context.__api;

// val()/text() leem row[norm(alias)], então as linhas sintéticas precisam das
// chaves já normalizadas, como saem do parser.
const row = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [api.norm(key), value]),
  );

const IMPLANTACAO_VCG = row({
  Matrícula: "123456",
  "Tipo de Atividade": "Ligação de Água",
  "Status da Atividade": "Finalizada",
  Data: "15/08/2026",
  Recurso: "VCG0231",
  Cidade: "Araruama",
  Categoria: "RESIDENCIAL",
  "Nome do Cliente": "MARIA DA SILVA",
});
const IMPLANTACAO_SERVICOS = row({
  ...{
    Matrícula: "123456",
    "Tipo de Atividade": "Ligação de Água",
    "Status da Atividade": "Finalizada",
    Data: "15/08/2026",
    Cidade: "Araruama",
    Categoria: "RESIDENCIAL",
    "Nome do Cliente": "MARIA DA SILVA",
  },
  Recurso: "RIOIMPIN01",
});
const faturamento = (department) =>
  row({
    "Nome Departamento": department,
    "Nº Ligação": "123456",
    "Nº da Solicitação": "999001",
    "Valor Serviço": "1.437,00",
    "Data Encerramento": "20/08/2026",
    "Tipo de Solicitação": "IMPLANTACAO DE LIGACAO DE AGUA",
    "Ocorrência Encerramento": "0-EXECUTADO",
  });

// O nome do cliente vem de um índice próprio, montado fora destas funções.
// Sem um nome válido o caso cairia em "Clientes sem cadastro" em vez de
// Backlog, o que não tem relação com o cruzamento de frente testado aqui.
const CLIENTES = new Map([
  ["123456", [{ name: "MARIA DA SILVA", source: "Atividades" }]],
]);

function realizadas(activities, billingRows, serviceAvulsoRows = []) {
  return api.buildRealizedImplantationRecords(
    activities,
    api.implantationBillingByFrontConnection(
      api.consolidateImplantationBillingRows(billingRows),
    ),
    api.serviceAvulsoValueByConnection(serviceAvulsoRows),
    CLIENTES,
    new Map(),
    new Map(),
    // Sem Consulta Cliente: o cruzamento com a base comercial não interfere
    // no que se testa aqui, que é o crédito da frente.
    new Map(),
  );
}

test("reads the implantation front from the team that executed it", () => {
  assert.equal(api.activityFront(IMPLANTACAO_VCG), "VCG - IN");
  assert.equal(api.activityFront(IMPLANTACAO_SERVICOS), "Serviços");
});

test("credits a VCG implantation billed under the Serviços department", () => {
  const [record] = realizadas(
    [IMPLANTACAO_VCG],
    [faturamento("IMPLANTACAO DE LIGACAO AGUA")],
  );

  assert.equal(record.front, "VCG");
  assert.equal(record.status, "Faturada");
  assert.equal(record.value, 1437);
});

test("still credits the front that matches the billing department", () => {
  const [record] = realizadas(
    [IMPLANTACAO_VCG],
    [faturamento("VEM COM A GENTE")],
  );

  assert.equal(record.front, "VCG");
  assert.equal(record.status, "Faturada");
  assert.equal(record.value, 1437);
});

test("does not duplicate the value when both fronts implanted the same matrícula", () => {
  const records = realizadas(
    [IMPLANTACAO_VCG, IMPLANTACAO_SERVICOS],
    [faturamento("IMPLANTACAO DE LIGACAO AGUA")],
  );

  assert.equal(records.length, 2);
  // O lançamento é do departamento de Serviços e a matrícula tem atividade de
  // Serviços: o casamento estrito continua valendo e o valor entra uma vez só.
  const billed = records.filter((record) => record.status === "Faturada");
  assert.equal(billed.length, 1);
  assert.equal(billed[0].front, "Serviços");
  assert.equal(
    records.reduce((sum, record) => sum + record.value, 0),
    1437,
  );
});

test("keeps crediting the front-agnostic Serviço Avulso value", () => {
  const [record] = realizadas([IMPLANTACAO_VCG], [], [
    row({
      "N. da Ligacao": "123456",
      Rubrica: "LIG AGUA",
      "Valor Parcela": "1.437,00",
      "Referencia de Leitura": "08/2026",
      "Nome da Localidade": "Araruama",
    }),
  ]);

  assert.equal(record.front, "VCG");
  assert.equal(record.status, "Faturada");
  assert.equal(record.value, 1437);
});

test("leaves a matrícula without any billing in the backlog", () => {
  const [record] = realizadas([IMPLANTACAO_VCG], []);

  assert.equal(record.front, "VCG");
  assert.equal(record.status, "Backlog");
  assert.equal(record.value, 0);
});

test("keeps an implantation with an additional service out of the backlog", () => {
  // "Serviço adicionais resposta" preenchida (ex.: VISTORIA DE IRREGULARIDADE
  // - PÓS VARREDURA, SUBSTITUIÇÃO DE HD): não é Backlog de faturamento.
  const [record] = realizadas(
    [{ ...IMPLANTACAO_VCG, __SERVICO_ADICIONAL: true }],
    [],
  );
  assert.equal(record.status, "Com serviço adicional");
  assert.equal(record.value, 0);

  // Basta uma linha da matrícula com serviço adicional, mesmo que não seja
  // a primeira (a que vira o registro).
  const [segunda] = realizadas(
    [IMPLANTACAO_VCG, { ...IMPLANTACAO_VCG, __SERVICO_ADICIONAL: true }],
    [],
  );
  assert.equal(segunda.status, "Com serviço adicional");
});

test("falls back to both fronts when looking up the implantation date", () => {
  const block = source.slice(
    source.indexOf("const latestImplantationBeforeBilling = ("),
    source.indexOf("const serviceAvulsoFromOtherMonths"),
  );

  assert.match(block, /const dates = datesFor\(selectedFronts\)/);
  assert.match(
    block,
    /dates\.length \? dates : datesFor\(\["Serviços", "VCG"\]\)/,
  );
});
