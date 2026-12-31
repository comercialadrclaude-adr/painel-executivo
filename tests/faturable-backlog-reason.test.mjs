import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Para cada matrícula do Backlog da venda faturável, o painel diz por que ela
// ainda não faturou: houve implantação finalizada (O.S. de Ligação de Água
// finalizada)? Em que situação ela ficou nas Implantações? Se não houve, o que
// aconteceu com a O.S. (paralisada, encerrada com ocorrência, cancelada) e o que
// o Consulta Cliente diz da ligação (data de instalação).

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "implantationTrailByConnection",
  "backlogReason",
  "backlogReasonCounts",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const os = (matricula, status, dia, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Ligação de Água",
    "STATUS DA ATIVIDADE": status,
    RECURSO: "RIOVCGEXTIN-001",
    "CODIGO DESCRICAO": "317007-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4",
    DATA: new Date(2026, 8, dia),
    ...extra,
  });
const consulta = (extra = {}) => ({
  subCategory: "RESIDENCIAL NORMAL",
  connectionStatus: "ATIVA",
  city: "RIO BONITO",
  customerName: "MARIA DA SILVA",
  installedAt: null,
  hasMeter: true,
  ...extra,
});
const motivo = (entrada) => plain(h.backlogReason({ saleMonth: "2026-09", trail: undefined, situation: null, consulta: undefined, ...entrada }));
const trilha = (finalizedDia = null, attempt = null) => ({
  finalizedAt: finalizedDia ? new Date(2026, 8, finalizedDia) : null,
  attempt: attempt ? { date: new Date(2026, 8, attempt.dia), status: attempt.status } : null,
});

test("reads the finalized implantation and the last attempt out of the Ligação de Água O.S.", () => {
  const linhas = [
    os("103000001", "Paralisada", 10),
    os("103000001", "Finalizada", 12),
    os("103000001", "Finalizada", 20), // a última finalizada vale
    os("103000002", "Paralisada", 5),
    os("103000002", "Encerrada com Ocorrência", 9), // a última tentativa vale
    // Outra matrícula, outro tipo de atividade e equipe que não implanta ficam de fora.
    os("103000003", "Finalizada", 3),
    os("103000001", "Finalizada", 25, { "TIPO DE ATIVIDADE": "Repavimentação" }),
    os("103000002", "Finalizada", 26, { RECURSO: "RIOVCGVENIN-002" }),
  ];
  const trilhas = h.implantationTrailByConnection(linhas, new Set(["103000001", "103000002"]));
  assert.equal(trilhas.size, 2);
  const a = trilhas.get("103000001");
  assert.equal(a.finalizedAt.getDate(), 20);
  assert.equal(a.attempt.status, "PARALISADA");
  const b = trilhas.get("103000002");
  assert.equal(b.finalizedAt, null);
  assert.equal(b.attempt.status, "ENCERRADA COM OCORRENCIA");
  assert.equal(b.attempt.date.getDate(), 9);
});

test("with a finalized implantation, the reason is what the Implantações tab says", () => {
  const cadastro = motivo({ trail: trilha(21), situation: "Clientes sem cadastro" });
  assert.equal(cadastro.key, "implantedNoRegistration");
  assert.match(cadastro.detail, /Implantação finalizada em 21\/09\/2026/);
  assert.match(cadastro.detail, /sem cadastro/);

  for (const situacao of ["Backlog", "Com serviço adicional"]) {
    const aguardando = motivo({ trail: trilha(21), situation: situacao });
    assert.equal(aguardando.key, "implantedAwaiting", situacao);
    assert.match(aguardando.detail, /ainda sem cobrança no Serviço Avulso/);
  }
});

test("an implantation from another month is read from the Consulta Cliente", () => {
  const trail = trilha(2);
  assert.equal(motivo({ trail, consulta: consulta({ customerName: "LOTE NAO CADASTRADO" }) }).key, "implantedNoRegistration");
  assert.equal(motivo({ trail, consulta: consulta() }).key, "implantedAwaiting");
  // A matrícula Social não é Backlog (é a caixinha Social), então não há motivo Social.
  assert.equal(h.backlogReasonCounts([{ key: "implantedAwaiting" }]).length, 1);
  assert.doesNotMatch(dashboard, /implantedSocial/);
});

test("without a finalized implantation, the installation date and the last O.S. explain it", () => {
  // Uma ligação PROVISÓRIA não prova implantação (as outras, sim: veja instalada-no-consulta-cliente.test.mjs).
  // Instalada antes do mês da venda: a implantação não é deste período.
  const antes = motivo({ consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2025, 8, 30) }) });
  assert.equal(antes.key, "installedBefore");
  assert.match(antes.detail, /30\/09\/2025/);
  assert.match(antes.detail, /antes do mês da venda/);

  // Instalada no mês da venda ou depois, sem O.S. finalizada nos arquivos.
  const depois = motivo({ consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2026, 9, 1) }) });
  assert.equal(depois.key, "installedNoOrder");
  assert.match(depois.detail, /01\/10\/2026/);
  // E a última O.S. de implantação, quando houve, entra no texto.
  const comTentativa = motivo({
    trail: trilha(null, { dia: 30, status: "PARALISADA" }),
    consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2026, 9, 1) }),
  });
  assert.equal(comTentativa.key, "installedNoOrder");
  assert.match(comTentativa.detail, /paralisada em 30\/09\/2026/);
});

test("without installation date, the status of the last implantation O.S. is the reason", () => {
  const porStatus = (status) => motivo({ trail: trilha(null, { dia: 25, status }), consulta: consulta() });
  assert.equal(porStatus("PARALISADA").key, "attemptPaused");
  assert.equal(porStatus("ENCERRADA COM OCORRENCIA").key, "attemptOccurrence");
  assert.equal(porStatus("CANCELADA").key, "attemptCancelled");
  assert.equal(porStatus("PROGRAMADA").key, "attemptOther");
  assert.match(porStatus("ENCERRADA COM OCORRENCIA").detail, /encerrada com ocorrência em 25\/09\/2026/);
  assert.match(porStatus("PARALISADA").detail, /ainda não foi finalizada/);
});

test("with nothing at all, says there is no implantation in the files read", () => {
  const nada = motivo({ consulta: consulta() });
  assert.equal(nada.key, "noImplantation");
  assert.match(nada.detail, /Sem O\.S\. de Ligação de Água/);
  assert.match(motivo({ consulta: consulta({ connectionStatus: "PROVISORIA" }) }).detail, /provisória no Consulta Cliente/);
  assert.equal(motivo({}).key, "noImplantation");
});

test("counts the reasons in the card order, and they add up to the Backlog", () => {
  const motivos = [
    { key: "noImplantation" },
    { key: "implantedAwaiting" },
    { key: "installedNoOrder" },
    { key: "implantedAwaiting" },
    { key: "attemptPaused" },
  ];
  const contagem = plain(h.backlogReasonCounts(motivos));
  assert.deepEqual(
    contagem.map((c) => [c.key, c.count]),
    [["implantedAwaiting", 2], ["installedNoOrder", 1], ["attemptPaused", 1], ["noImplantation", 1]],
  );
  assert.equal(contagem.reduce((soma, c) => soma + c.count, 0), motivos.length);
  assert.deepEqual(plain(h.backlogReasonCounts([])), []);
});

test("the Consulta Cliente carries the installation date, and the parser was bumped to read it", () => {
  assert.match(dashboard, /installedAt: Date \| null;/);
  assert.match(dashboard, /installedAt: parseDate\(val\(row, "Instalado em"\)\),/);
  // Sem a coluna na lista, normalizedRow a descarta na leitura.
  assert.match(dashboard, /"SITUACAO DA LIGACAO", "SUB CATEGORIA", "INSTALADO EM",/);
  assert.ok(Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 20, "PARSER_VERSION tem de ser 20 ou mais");
});

test("both cards list the reasons, the model reads every month of O.S. and only the Backlog gets a reason", () => {
  for (const campo of ["vcgSalesBacklogReasons", "vcgFaturableBacklogReasons"])
    assert.match(dashboard, new RegExp(`<FaturableBacklogReasons\\s+reasons=\\{model\\.${campo}\\}`));
  const componente = dashboard.slice(dashboard.indexOf("function FaturableBacklogReasons("), dashboard.indexOf("function KpiCard("));
  assert.match(componente, /<details/);
  assert.match(componente, /Por que o Backlog ainda não faturou/);
  assert.match(componente, /data-backlog-reason=\{reason\.key\}/);
  // As O.S. são as de todos os meses lidos.
  assert.match(dashboard, /implantationTrailByConnection\(\s*scopedActivities,\s*backlogReasonConnections,\s*\)/);
  // A situação é a que a aba de Implantações mostra, e só o Backlog tem motivo.
  assert.match(dashboard, /realizedBillingRecords\.map\(\(record\) => \[record\.connection, record\.status\]\)/);
  assert.match(dashboard, /record\.box === "backlog"\s*\? backlogReasonOf\(record\.connection, record\.month\)\s*: null/);
  // O PDF não leva os motivos.
  const pdf = dashboard.slice(dashboard.indexOf("  function summaryReportData()"), dashboard.indexOf("  async function exportPdf()"));
  assert.doesNotMatch(pdf, /BacklogReasons/);
});
