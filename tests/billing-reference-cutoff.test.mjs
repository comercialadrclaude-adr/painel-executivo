import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// A cobrança de uma referência só conta para o mês selecionado e os anteriores.
// Antes, as Faturadas de set/26 pegavam a cobrança de QUALQUER referência: uma
// implantação de 30/09 cobrada só em out/26 entrava como Faturada, enquanto o
// faturamento de set/26 e as "implantações de outros meses" não a tinham — e
// 118 + 2 não dava 119. Agora a situação de um mês olha a cobrança até a
// referência dele, e as Faturadas, o faturamento do período e as implantações de
// outros meses fecham.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "isImplantation",
  "implantationMatricula",
  "buildRealizedImplantationRecords",
  "countImplantationSituations",
  "billingReferenceCounts",
  "serviceAvulsoThroughMonth",
  "legacyBillingThroughMonth",
  "closedImplantationStatus",
  "mergeClosedImplantationSnapshot",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const cobranca = (matricula, valor, referencia) =>
  appRow(h, { "N. da Ligacao": matricula, "Valor Parcela": valor, "Referencia de Leitura": referencia });
const atividade = (matricula, data) =>
  appRow(h, {
    "Tipo de Atividade": "Ligação de Água",
    "Status da Atividade": "Finalizada",
    Recurso: "RIOMLTIN-001",
    Cidade: "ITAOCARA",
    Data: data,
    Matrícula: matricula,
    Categoria: "R-RESIDENCIAL",
  });

test("counts a billing reference only for the selected month and the ones before it", () => {
  assert.equal(h.billingReferenceCounts("2026-09", "2026-09"), true);
  assert.equal(h.billingReferenceCounts("2026-08", "2026-09"), true);
  // O mês posterior não entra.
  assert.equal(h.billingReferenceCounts("2026-10", "2026-09"), false);
  // Todos os meses: sem corte. Sem referência na linha ou sem mês: nada a cortar.
  assert.equal(h.billingReferenceCounts("2026-10", "all"), true);
  assert.equal(h.billingReferenceCounts("", "2026-09"), true);
  assert.equal(h.billingReferenceCounts("2026-10", ""), true);
});

test("cuts the Serviço Avulso and the Faturamento Implantação at the reference of the month", () => {
  const linhas = [
    cobranca("100000001", "1.471,68", "09/2026"),
    cobranca("100000002", "1.471,68", "10/2026"), // cobrada só em out/26
    cobranca("100000003", "30,66", "09/2026"),
    cobranca("100000003", "30,66", "10/2026"), // parcela de out/26 não soma em set/26
    cobranca("100000004", "500,00", "08/2026"),
  ];
  const ate = h.serviceAvulsoThroughMonth(linhas, "2026-09");
  assert.deepEqual(plain([...ate.entries()].sort()), [
    ["100000001", 1471.68],
    ["100000003", 30.66],
    ["100000004", 500],
  ]);
  assert.equal(ate.has("100000002"), false);
  // Sem corte, a de out/26 volta e a parcela soma as duas.
  const tudo = h.serviceAvulsoThroughMonth(linhas, "all");
  assert.equal(tudo.has("100000002"), true);
  assert.equal(Math.round(tudo.get("100000003") * 100) / 100, 61.32);

  const antigas = [
    { connection: "100000001", front: "Serviços", value: 1471.68, period: "2026-09" },
    { connection: "100000002", front: "Serviços", value: 1471.68, period: "2026-10" },
  ];
  const mapa = h.legacyBillingThroughMonth(antigas, "2026-09");
  assert.deepEqual([...mapa.keys()], ["Serviços|100000001"]);
});

test("leaves an implantation billed only in a later reference out of the Faturadas of its month", () => {
  const linhas = [
    atividade("100000001", new Date(2026, 8, 10)), // cobrada em set/26
    atividade("100000002", new Date(2026, 8, 30)), // implantada em 30/09, cobrada só em out/26
    atividade("100000003", new Date(2026, 8, 12)), // nunca cobrada
  ];
  const cobrancas = [
    cobranca("100000001", "1.471,68", "09/2026"),
    cobranca("100000002", "1.471,68", "10/2026"),
  ];
  const candidatos = new Map(
    ["100000001", "100000002", "100000003"].map((m) => [m, [{ name: "FULANO DE TAL", source: "Atividades" }]]),
  );
  const situacoes = (ate) =>
    plain(
      h.countImplantationSituations(
        h.buildRealizedImplantationRecords(
          linhas,
          new Map(),
          h.serviceAvulsoThroughMonth(cobrancas, ate),
          candidatos,
          new Map(),
          new Map(),
          new Map(),
        ),
      ),
    );
  // Em setembro: 1 Faturada e 2 no Backlog (a de 30/09 volta ao Backlog).
  const setembro = situacoes("2026-09");
  assert.equal(setembro.billed, 1);
  assert.equal(setembro.backlog, 2);
  // Em outubro (ou em todos os meses) a cobrança de out/26 já conta.
  assert.equal(situacoes("2026-10").billed, 2);
  assert.equal(situacoes("all").billed, 2);
});

test("takes a closed month's Faturada back to its situation when it was billed only later", () => {
  // A coorte guardada pode ter virado Faturada por cobrança de out/26.
  assert.equal(h.closedImplantationStatus("Faturada", "Backlog", true), "Backlog");
  assert.equal(h.closedImplantationStatus("Faturada", "Não faturada — Social", true), "Não faturada — Social");
  // Sem o dado atual do caso, volta ao Backlog.
  assert.equal(h.closedImplantationStatus("Faturada", undefined, true), "Backlog");
  // Cobrada até o mês (ou sem o aviso), a Faturada continua Faturada.
  assert.equal(h.closedImplantationStatus("Faturada", "Backlog", false), "Faturada");
  assert.equal(h.closedImplantationStatus("Faturada", "Backlog"), "Faturada");
  assert.equal(h.closedImplantationStatus("Backlog", "Faturada", false), "Faturada");
  // Se o dado do mês também diz Faturada, a cobrança é até o mês e vale.
  assert.equal(h.closedImplantationStatus("Faturada", "Faturada", true), "Faturada");

  const registro = (connection, status, value = 0) => ({
    key: `Serviços|${connection}`,
    connection,
    status,
    value,
    team: "RIOMLTIN-001",
    front: "Serviços",
    social: false,
  });
  const salvo = {
    version: 1,
    month: "2026-09",
    capturedAt: "t0",
    updatedAt: "t0",
    records: [registro("100000001", "Faturada", 1471.68), registro("100000002", "Faturada", 1471.68)],
  };
  const atual = [registro("100000001", "Faturada", 1471.68), registro("100000002", "Backlog")];
  const fundido = h.mergeClosedImplantationSnapshot(salvo, atual, new Set(["100000002"]));
  assert.deepEqual(
    plain(fundido.records.map((item) => [item.connection, item.status, item.value])),
    [
      ["100000001", "Faturada", 1471.68],
      ["100000002", "Backlog", 0],
    ],
  );
  // Sem o aviso, nada muda e o mesmo objeto volta.
  assert.equal(h.mergeClosedImplantationSnapshot(salvo, atual), salvo);
});

test("the dashboard decides the situation of a month with the billing up to its reference", () => {
  // As bases de cobrança cortadas na referência de cada mês.
  assert.match(dashboard, /const billingThrough = \(through: string\) => \{/);
  assert.match(dashboard, /serviceAvulso: serviceAvulsoThroughMonth\(serviceAvulsoRows, through\)/);
  assert.match(dashboard, /legacy: legacyBillingThroughMonth\(allConsolidatedBilling, through\)/);
  // A captura da coorte de cada mês fechado usa a cobrança até aquele mês e guarda o aviso.
  assert.match(dashboard, /const through = billingThrough\(period\);\s*billedLaterByMonth\.set\(period, billedLaterThrough\(period\)\);/);
  assert.match(dashboard, /through\.legacy,\s*through\.serviceAvulso,/);
  assert.match(dashboard, /prepared\.billedLaterByMonth\.get\(key\),/);
  // A tela do mês usa as mesmas bases cortadas e o aviso, na coorte guardada.
  assert.match(dashboard, /billingOfMonth\.legacy,\s*billingOfMonth\.serviceAvulso,/);
  assert.match(dashboard, /billedLaterThanMonth\.has\(saved\.connection\),/);
  // O card de Venda faturável segue olhando a cobrança de qualquer referência.
  assert.match(dashboard, /const billedFaturableConnections = billedConnectionSet\(\s*serviceAvulsoByConnection,\s*billingByFrontConnection,\s*\);/);
});
