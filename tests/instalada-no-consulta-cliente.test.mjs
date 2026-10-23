import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário, 23/10/2026, com duas matrículas da Base Faturável de out/26 que apareciam em
// "Pendente de Implantação":
//   103122847 — "Esse teve implantação em 2023" (Consulta Cliente: Ativa, "LOTE NAO CADASTRADO", Instalado em 27/09/2023);
//   103122699 — "teve Instalação de HD e ainda está como pendente de implantação" (Consulta Cliente: Inativa, titular
//               válido, Instalado em 15/10/2026 com medidor novo), mesmo caso da regra da Instalação de HD de 20/10.
// Sem O.S. finalizada nos arquivos lidos, a data "Instalado em" do Consulta Cliente prova que a ligação foi instalada, e
// instalada é implantada: a matrícula segue para Pendente de Tratativa ou Aguardando faturamento. A ligação PROVISÓRIA não
// entra (segue sem implantação). Só o Backlog da venda faturável lê isso; a aba Implantações e as Faturadas não mudam.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
const h = loadDashboardHelpers(["norm", "implantationTrailByConnection", "backlogReason"]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const consulta = (extra = {}) => ({
  subCategory: "RESIDENCIAL NORMAL",
  connectionStatus: "ATIVA",
  city: "RIO BONITO",
  customerName: "MARIA DA SILVA",
  installedAt: null,
  ...extra,
});
const motivo = (entrada) =>
  plain(h.backlogReason({ saleMonth: "2026-10", trail: undefined, situation: null, consulta: undefined, ...entrada }));

test("103122847: instalada em 2023 e ainda sem nome é Pendente de Tratativa, não de Implantação", () => {
  const m = motivo({
    consulta: consulta({ customerName: "LOTE NAO CADASTRADO", installedAt: new Date(2023, 8, 27) }),
    connection: "103122847",
  });
  assert.equal(m.stage, "pendingTreatment");
  assert.equal(m.key, "implantedNoRegistration");
  assert.match(m.detail, /Ligação instalada em 27\/09\/2023 \(Consulta Cliente; vale como implantação\)/);
  assert.match(m.detail, /sem cadastro/);
  assert.equal(m.implantedProof, "Instalado em (Consulta Cliente)");
  assert.equal(new Date(m.implantedAt).getFullYear(), 2023);
});

test("instalada antes da venda, Ativa e com titular válido está pronta para faturar", () => {
  const m = motivo({ consulta: consulta({ installedAt: new Date(2023, 8, 27) }) });
  assert.equal(m.stage, "awaitingBilling");
  assert.equal(m.key, "implantedAwaiting");
});

test("103122699: instalada (medidor novo) mas Inativa é Pendente de Tratativa mesmo sem a O.S. de HD nos arquivos", () => {
  const m = motivo({
    consulta: consulta({
      connectionStatus: "INATIVA",
      customerName: "LUCIANA BENVINDO MARTINS PINTO",
      installedAt: new Date(2026, 9, 15, 12, 3),
    }),
    connection: "103122699",
  });
  assert.equal(m.stage, "pendingTreatment");
  assert.equal(m.key, "implantedInactive");
  assert.match(m.detail, /Ligação instalada em 15\/10\/2026 \(Consulta Cliente; vale como implantação\)/);
  assert.match(m.detail, /inativa/);
});

test("a ligação provisória não prova implantação: segue Pendente de Implantação", () => {
  const m = motivo({ consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2026, 9, 15) }) });
  assert.equal(m.stage, "pendingImplantation");
  assert.equal(m.key, "installedNoOrder");
  assert.equal(m.implantedAt, undefined);
});

test("sem data de instalação (ou sem registro no Consulta Cliente) nada muda: Pendente de Implantação", () => {
  assert.equal(motivo({ consulta: consulta() }).key, "noImplantation");
  assert.equal(motivo({}).key, "noImplantation");
  const comTentativa = motivo({
    trail: { finalizedAt: null, attempt: { date: new Date(2026, 9, 5), status: "PARALISADA" } },
    consulta: consulta(),
  });
  assert.equal(comTentativa.key, "attemptPaused");
  assert.equal(comTentativa.implantedAt, undefined);
});

test("a O.S. finalizada vale mais que a data do Consulta Cliente, e a prova diz qual foi", () => {
  const os = motivo({
    trail: { finalizedAt: new Date(2026, 9, 2), attempt: null },
    consulta: consulta({ installedAt: new Date(2023, 8, 27) }),
  });
  assert.match(os.detail, /Implantação finalizada em 02\/10\/2026/);
  assert.equal(os.implantedProof, "O.S. de Ligação de Água finalizada");
  const hd = motivo({
    trail: { finalizedAt: new Date(2026, 9, 15), finalizedByHd: true, attempt: null },
    consulta: consulta({ installedAt: new Date(2026, 9, 15) }),
  });
  assert.match(hd.detail, /Instalação de HD executada em 15\/10\/2026/);
  assert.equal(hd.implantedProof, "Instalação de HD executada");
});

test("só o Backlog da venda faturável lê a data: Faturadas e Implantações seguem pela O.S. (nenhum número validado mudou)", () => {
  // A trilha (que alimenta "Faturada: onde está") não ganha a data do Consulta Cliente.
  const trilhas = h.implantationTrailByConnection([], new Set(["103122847"]));
  assert.equal(trilhas.size, 0);
  const trecho = dashboard.slice(dashboard.indexOf("function implantationTrailByConnection("), dashboard.indexOf("// O Backlog da venda faturável se abre em três etapas"));
  assert.doesNotMatch(trecho, /installedAt/);
  // O Excel das faturáveis traz a data e a prova.
  assert.match(dashboard, /"Prova da implantação \(Backlog\)": record\.reason\?\.implantedProof \?\? ""/);
  assert.match(dashboard, /record\.implantationFinalizedAt \?\? record\.reason\?\.implantedAt \?\? null/);
});

test("os documentos registram a regra", () => {
  assert.match(claude, /Instalado em.*vale como implantação|vale como implantação.*Instalado em/s);
  assert.match(claude, /103122847/);
  assert.match(readme, /103122847/);
});
