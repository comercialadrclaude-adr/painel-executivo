import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Implantações: a matrícula é Social pela categoria da O.S./Cadastro ou pela
// sub-categoria do Consulta Cliente (Social, Projetos, Cad Único, Baixa Renda).
// Quando ela já faturou, continua Faturada — a cobrança lançada é fato — e o
// "Social faturado" conta quantas das faturadas são Social. Sem cobrança, vai
// para Social.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "isImplantation",
  "activityFront",
  "implantationMatricula",
  "implantationMeasure",
  "buildRealizedImplantationRecords",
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

test("a billed Social matrícula stays Faturada and is counted as Social faturado", () => {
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
  // O Social faturado: faturadas que são Social (2), já contadas nas 3 faturadas.
  const faturadas = resultado.filter((item) => item.status === "Faturada");
  assert.equal(faturadas.length, 3);
  assert.equal(faturadas.filter((item) => item.social).length, 2);
  // E as não faturadas — Social são só as sem cobrança (2).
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

test("the dashboard counts Social faturado inside the Faturadas, per front and in total", () => {
  assert.match(
    dashboard,
    /socialBilled: records\.filter\(\s*\(record\) => record\.status === "Faturada" && record\.social,\s*\)\.length,/,
  );
  assert.match(dashboard, /realizedSocialBilled = realizedBillingTotal\.socialBilled,/);
  // Cartão de Faturadas, blocos de cada frente, Excel e PDF/texto trazem o número.
  assert.match(dashboard, /Social faturado:\{" "\}/);
  assert.equal((dashboard.match(/Social faturado\n\s+<\/span>/g) ?? []).length, 2);
  assert.match(dashboard, /Faturadas — das quais Social/);
  assert.equal((dashboard.match(/Social: record\.social \? "Sim" : "Não",/g) ?? []).length, 2);
  assert.match(dashboard, /socialBilled, social, withoutRegistration/);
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
