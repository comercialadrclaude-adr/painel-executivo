import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Implantações: a matrícula é Social pela categoria da O.S./Cadastro ou pela
// sub-categoria do Consulta Cliente (Social, Projetos, Cad Único, Baixa Renda).
// O registro de uma Social que já faturou segue "Faturada" — a cobrança lançada
// é fato e o valor faturado a conta —, mas na contagem das situações ela é só
// Social: não existe "Social faturado" separado, e as Faturadas são as que
// faturaram e não são Social.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "isImplantation",
  "activityFront",
  "implantationMatricula",
  "implantationMeasure",
  "buildRealizedImplantationRecords",
  "countImplantationSituations",
  "mergeClosedImplantationSnapshot",
]);

const plain = (value) => JSON.parse(JSON.stringify(value));

const atividade = (matricula, extras = {}) =>
  appRow(h, {
    "Tipo de Atividade": "Ligação de Água",
    "Status da Atividade": "Finalizada",
    Recurso: "RIOMLTIN-001",
    Cidade: "ITAOCARA",
    Data: new Date(2026, 8, 10),
    "Matrícula": matricula,
    Categoria: "R-RESIDENCIAL",
    ...extras,
  });
const consulta = (subCategory) => ({ subCategory, connectionStatus: "ATIVA", city: "ITAOCARA", customerName: "FULANO DE TAL" });
const candidatos = (...matriculas) =>
  new Map(matriculas.map((m) => [m, [{ name: "FULANO DE TAL", source: "Atividades · solicitante" }]]));

// Classifica as linhas com a regra real do painel.
function classificar(rows, { faturadas = {}, consultas = {}, cadastro = {} } = {}) {
  const matriculas = rows.map((row) => h.implantationMatricula(row));
  return h
    .buildRealizedImplantationRecords(
      rows,
      new Map(),
      new Map(Object.entries(faturadas)),
      candidatos(...matriculas),
      new Map(Object.entries(cadastro)),
      new Map(),
      new Map(Object.entries(consultas)),
    )
    .map((record) => ({ connection: record.connection, status: record.status, social: record.social }));
}

test("a billed Social matrícula keeps its Faturada record, flagged Social", () => {
  const rows = [
    atividade("100000001", { Categoria: "RE-SOCIAL" }), // Social pela O.S., sem cobrança
    atividade("100000002", { Categoria: "RE-SOCIAL" }), // Social pela O.S., com cobrança
    atividade("100000003"), // Cad Único pelo Consulta Cliente, com cobrança
    atividade("100000004"), // Projetos pelo Consulta Cliente, sem cobrança
    atividade("100000005"), // residencial comum, com cobrança
    atividade("100000006"), // residencial comum, sem cobrança
  ];
  const resultado = classificar(rows, {
    faturadas: { "100000002": 1272.96, "100000003": 1272.96, "100000005": 1272.96 },
    consultas: { "100000003": consulta("CAD UNICO"), "100000004": consulta("PROJETOS") },
  });
  const por = plain(Object.fromEntries(resultado.map((item) => [item.connection, item])));
  assert.deepEqual(por["100000001"], { connection: "100000001", status: "Não faturada — Social", social: true });
  assert.deepEqual(por["100000002"], { connection: "100000002", status: "Faturada", social: true });
  assert.deepEqual(por["100000003"], { connection: "100000003", status: "Faturada", social: true });
  assert.deepEqual(por["100000004"], { connection: "100000004", status: "Não faturada — Social", social: true });
  assert.deepEqual(por["100000005"], { connection: "100000005", status: "Faturada", social: false });
  assert.deepEqual(por["100000006"], { connection: "100000006", status: "Backlog", social: false });
  // Três registros têm cobrança (2 deles Social) e dois Social ainda não faturaram.
  assert.equal(resultado.filter((item) => item.status === "Faturada").length, 3);
  assert.equal(resultado.filter((item) => item.status === "Não faturada — Social").length, 2);
});

test("Social, Cad Único, Projetos and Baixa Renda in the Consulta Cliente all count as Social", () => {
  for (const sub of ["SOCIAL", "CAD UNICO", "PROJETOS", "BAIXA RENDA"]) {
    const [item] = classificar([atividade("100000010")], { consultas: { "100000010": consulta(sub) } });
    assert.equal(item.status, "Não faturada — Social", sub);
    assert.equal(item.social, true, sub);
  }
  const [comum] = classificar([atividade("100000011")], {
    consultas: { "100000011": consulta("RESIDENCIAL NORMAL") },
  });
  assert.equal(comum.social, false);
  assert.equal(comum.status, "Backlog");
});

test("a Social matrícula counts only as Social, even when it already billed", () => {
  const rows = [
    atividade("100000001", { Categoria: "RE-SOCIAL" }), // Social pela O.S., sem cobrança
    atividade("100000002", { Categoria: "RE-SOCIAL" }), // Social pela O.S., com cobrança
    atividade("100000003"), // Cad Único pelo Consulta Cliente, com cobrança
    atividade("100000004"), // Projetos pelo Consulta Cliente, sem cobrança
    atividade("100000005"), // residencial comum, com cobrança
    atividade("100000006"), // residencial comum, sem cobrança
  ];
  const registros = h.buildRealizedImplantationRecords(
    rows,
    new Map(),
    new Map(Object.entries({ "100000002": 1272.96, "100000003": 1272.96, "100000005": 1272.96 })),
    candidatos(...rows.map((row) => h.implantationMatricula(row))),
    new Map(),
    new Map(),
    new Map(Object.entries({ "100000003": consulta("CAD UNICO"), "100000004": consulta("PROJETOS") })),
  );
  const situacoes = plain(h.countImplantationSituations(registros));
  // Faturadas: só a comum que faturou. Social: as 4 (2 sem cobrança e 2 que já faturaram).
  assert.equal(situacoes.billed, 1);
  assert.equal(situacoes.social, 4);
  assert.equal(situacoes.backlog, 1);
  // "charged" é quem tem cobrança lançada, Social ou não: a base do ticket médio.
  assert.equal(situacoes.charged, 3);
  // Cada implantação cai numa situação só: a soma fecha com as 6.
  assert.equal(
    situacoes.billed + situacoes.social + situacoes.backlog + situacoes.withoutRegistration,
    registros.length,
  );
});

test("counts the other situations once each, so the situations always add up to the implanted", () => {
  const registro = (front, status, social = false) => ({ front, status, social });
  const registros = [
    registro("Serviços", "Faturada"),
    registro("Serviços", "Faturada", true),
    registro("Serviços", "Não faturada — Social", true),
    registro("Serviços", "Backlog"),
    registro("Serviços", "Com serviço adicional"),
    registro("VCG", "Com serviço adicional"),
    registro("VCG", "Com serviço adicional"),
    registro("VCG", "Clientes sem cadastro"),
  ];
  const contagem = plain(h.countImplantationSituations(registros));
  // O serviço adicional não tem situação própria: em Serviços é Backlog (1 + 1) e
  // na VCG é Cliente sem cadastro (1 + 2). A soma das quatro fecha com as 8.
  assert.deepEqual(contagem, {
    billed: 1,
    social: 2,
    charged: 2,
    backlog: 2,
    withoutRegistration: 3,
    additionalService: 3,
  });
  assert.equal(contagem.billed + contagem.social + contagem.backlog + contagem.withoutRegistration, registros.length);
  // As frentes separadas somam o total.
  const porFrente = (front) => plain(h.countImplantationSituations(registros.filter((item) => item.front === front)));
  assert.equal(porFrente("Serviços").backlog + porFrente("VCG").backlog, contagem.backlog);
  assert.equal(porFrente("VCG").withoutRegistration, 3);
  // Uma coorte guardada antes do campo `social` traz o status sem a marca: o
  // status "Não faturada — Social" já diz que é Social, e a soma continua fechando.
  const antigo = plain(
    h.countImplantationSituations([{ front: "VCG", status: "Não faturada — Social" }, { front: "VCG", status: "Faturada" }]),
  );
  assert.equal(antigo.social, 1);
  assert.equal(antigo.billed, 1);
  // Sem registros, tudo zero.
  assert.deepEqual(plain(h.countImplantationSituations([])), {
    billed: 0,
    social: 0,
    charged: 0,
    backlog: 0,
    withoutRegistration: 0,
    additionalService: 0,
  });
});

test("the dashboard has no Social faturado anymore: Faturadas and Social come from the same count", () => {
  // Os blocos de cada frente, os cards, o Excel, o PDF e o texto leem os mesmos números.
  assert.match(dashboard, /\.\.\.countImplantationSituations\(records\),/);
  assert.doesNotMatch(dashboard, /socialBilled|realizedSocialBilled|Social faturado/);
  // O ticket médio divide o valor de todas as cobranças pelas que têm cobrança.
  assert.match(dashboard, /model\.realizedBilledValue \/ model\.realizedCharged/);
  assert.match(dashboard, /Social: record\.social \? "Sim" : "Não",/);
});

test("the same matrícula executed twice counts once, and only RIOVCGEXTIN implants for the VCG", () => {
  // O caso de 103491697 em set/26: executada em 21/09 e de novo em 23/09, mesmo protocolo.
  const repetida = [
    atividade("103491697", { Data: new Date(2026, 8, 21), Recurso: "RIOMLTIN-003" }),
    atividade("103491697", { Data: new Date(2026, 8, 23), Recurso: "RIOMLTIN-019" }),
    atividade("100000020", { Recurso: "RIOMLTTIN-001" }),
  ].filter(h.isImplantation);
  assert.equal(repetida.length, 3);
  assert.equal(h.implantationMeasure(repetida), 2);

  const equipes = (recurso) => h.isImplantation(atividade("100000030", { Recurso: recurso }));
  assert.equal(equipes("RIOVCGEXTIN-013"), true);
  assert.equal(h.activityFront(atividade("100000030", { Recurso: "RIOVCGEXTIN-013" })), "VCG - Rio Bonito");
  for (const recurso of ["RIOVCGPOPIN-001", "RIOVCGVENIN-002", "RIOVCGVARTIN-003"])
    assert.equal(equipes(recurso), false, recurso);
  // As equipes de Serviços (inclusive as com prefixo RIOMLTTIN) seguem sendo Serviços.
  for (const recurso of ["RIOMLTIN-001", "RIOMLTTIN-001"]) {
    assert.equal(equipes(recurso), true, recurso);
    assert.equal(h.activityFront(atividade("100000030", { Recurso: recurso })), "Serviços");
  }
});

test("a closed month saved before the Social flag existed gets it from the current data", () => {
  const salvo = {
    version: 1,
    month: "2026-09",
    capturedAt: "t0",
    updatedAt: "t0",
    records: [
      { key: "Serviços|100000040", connection: "100000040", status: "Faturada", value: 1272.96, team: "RIOMLTIN-001", front: "Serviços" },
      { key: "Serviços|100000041", connection: "100000041", status: "Backlog", value: 0, team: "RIOMLTIN-001", front: "Serviços" },
    ],
  };
  const atual = [
    { key: "Serviços|100000040", connection: "100000040", status: "Faturada", value: 1272.96, team: "RIOMLTIN-001", front: "Serviços", social: true },
    { key: "Serviços|100000041", connection: "100000041", status: "Backlog", value: 0, team: "RIOMLTIN-001", front: "Serviços", social: false },
  ];
  const merged = h.mergeClosedImplantationSnapshot(salvo, atual);
  assert.deepEqual(
    plain(merged.records.map((record) => [record.key, record.social])),
    [
      ["Serviços|100000040", true],
      ["Serviços|100000041", false],
    ],
  );
  // Com o campo já gravado, nada muda e o mesmo objeto volta.
  assert.equal(h.mergeClosedImplantationSnapshot(merged, atual), merged);
  // Sem dado atual, o campo fica sem valor e a tela trata como "não Social".
  const semAtual = h.mergeClosedImplantationSnapshot(salvo, []);
  assert.equal(semAtual.records[0].social, undefined);
  assert.match(dashboard, /social: saved\.social \?\? current\?\.social \?\? false,/);
});
