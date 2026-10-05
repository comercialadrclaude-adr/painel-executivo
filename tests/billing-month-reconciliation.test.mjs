import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// A tabela "Faturamento do período por mês de implantação" traz as matrículas
// cobradas na referência do período; as Faturadas das frentes são as implantações
// do mês já cobradas em QUALQUER referência e que não são Social. Em set/26 isso
// dava Serviços 118 nas Faturadas e 117 na tabela (uma implantação de 30/09
// cobrada só na referência de out/26), e a VCG parecia ter 19 quando o período
// faturou 28 (19 do mês e 9 de meses anteriores). O painel passa a mostrar o total
// faturado no período de cada frente e a conta que fecha a linha do mês com as
// Faturadas, em vez de deixar dois números sem explicação.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers(["reconcileBilledWithPeriod", "billedReconciliationText", "billedPeriodBreakdownText"]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(3, "0")}`);
const entry = (front, implantationMonth, connection) => ({ front, implantationMonth, connection });
const record = (front, connection, status = "Faturada", social = false) => ({ front, status, social, connection });

// Os números do painel de set/26.
const servicosMes = ids("S", 117);
const vcgMes = ids("V", 19);
const entradas = [
  ...servicosMes.map((c) => entry("Serviços", "2026-09", c)),
  ...ids("SA", 2).map((c) => entry("Serviços", "2026-08", c)),
  ...vcgMes.map((c) => entry("VCG", "2026-09", c)),
  ...ids("VA", 4).map((c) => entry("VCG", "2026-08", c)),
  ...ids("VJ", 3).map((c) => entry("VCG", "2026-07", c)),
  entry("VCG", "2026-05", "VM001"),
  entry("VCG", "", "VN001"), // implantação não localizada, parcela creditada à VCG
];
const registros = [
  // Serviços: as 117 da tabela e mais 1 implantada em 30/09, cobrada só em out/26.
  ...servicosMes.map((c) => record("Serviços", c)),
  record("Serviços", "S-OUTUBRO"),
  // VCG: 18 faturadas da tabela, 1 Social faturada que a tabela também conta e
  // mais 1 cobrada só em out/26.
  ...vcgMes.slice(0, 18).map((c) => record("VCG", c)),
  record("VCG", vcgMes[18], "Faturada", true),
  record("VCG", "V-OUTUBRO"),
];

test("closes the month row of the table with the Faturadas of each front", () => {
  const servicos = plain(h.reconcileBilledWithPeriod(entradas, registros, "Serviços", "2026-09"));
  const vcg = plain(h.reconcileBilledWithPeriod(entradas, registros, "VCG", "2026-09"));
  // Serviços: 117 na tabela + 1 cobrada em referência posterior = 118 Faturadas.
  assert.deepEqual(servicos, { table: 117, later: 1, socialInTable: 0, others: 0, billed: 118 });
  assert.equal(h.billedReconciliationText(servicos), "117 nesta tabela + 1 com cobrança em referência posterior = 118 Faturadas");
  // VCG: 19 na tabela + 1 posterior − 1 Social cobrada no mês (conta em Social) = 19 Faturadas.
  assert.deepEqual(vcg, { table: 19, later: 1, socialInTable: 1, others: 0, billed: 19 });
  assert.equal(
    h.billedReconciliationText(vcg),
    "19 nesta tabela + 1 com cobrança em referência posterior − 1 Social cobrada no mês (conta em Social) = 19 Faturadas",
  );
  // A conta sempre fecha: tabela + posterior − Social − outras = Faturadas.
  for (const r of [servicos, vcg]) assert.equal(r.table + r.later - r.socialInTable - r.others, r.billed);
});

test("says so when the numbers already match, and counts a billed matrícula with no Faturada implantation", () => {
  const igual = plain(
    h.reconcileBilledWithPeriod(
      [entry("Serviços", "2026-09", "A"), entry("Serviços", "2026-09", "B")],
      [record("Serviços", "A"), record("Serviços", "B")],
      "Serviços",
      "2026-09",
    ),
  );
  assert.equal(h.billedReconciliationText(igual), "2 nesta tabela = 2 Faturadas");
  // Uma matrícula cobrada no período cuja implantação o painel não tem como Faturada.
  const sobra = plain(
    h.reconcileBilledWithPeriod(
      [entry("VCG", "2026-09", "A"), entry("VCG", "2026-09", "B")],
      [record("VCG", "A"), record("VCG", "B", "Backlog")],
      "VCG",
      "2026-09",
    ),
  );
  assert.deepEqual(sobra, { table: 2, later: 0, socialInTable: 0, others: 1, billed: 1 });
  assert.equal(h.billedReconciliationText(sobra), "2 nesta tabela − 1 sem implantação faturada no painel = 1 Faturadas");
  // Cobrança de outra frente ou de outro mês não entra na conta desta frente.
  const outra = plain(
    h.reconcileBilledWithPeriod(
      [entry("Serviços", "2026-09", "A"), entry("VCG", "2026-09", "B"), entry("Serviços", "2026-08", "C")],
      [record("Serviços", "A"), record("VCG", "B")],
      "Serviços",
      "2026-09",
    ),
  );
  assert.deepEqual(outra, { table: 1, later: 0, socialInTable: 0, others: 0, billed: 1 });
  // Em "todos os meses" não há um mês para fechar: sem conta.
  assert.equal(h.reconcileBilledWithPeriod(entradas, registros, "VCG", "all"), null);
});

test("says what the total billed in the period of each front is made of", () => {
  // Serviços em set/26: 117 Faturadas + 2 de meses anteriores = 119 (a cobrança de out/26 não entra).
  assert.equal(
    h.billedPeriodBreakdownText({ total: 119, billed: 117, socialCharged: 0, others: 2 }),
    "= 117 Faturadas + 2 de outros meses",
  );
  // VCG: 18 Faturadas + 1 Social que faturou (conta em Social) + 9 de meses anteriores = 28.
  assert.equal(
    h.billedPeriodBreakdownText({ total: 28, billed: 18, socialCharged: 1, others: 9 }),
    "= 18 Faturadas + 1 Social (cobrada no mês) + 9 de outros meses",
  );
  assert.equal(
    h.billedPeriodBreakdownText({ total: 30, billed: 18, socialCharged: 2, others: 9 }),
    "= 18 Faturadas + 2 Social (cobradas no mês) + 9 de outros meses + 1 sem implantação faturada no painel",
  );
  // Se sobrar ou faltar alguma, a diferença aparece.
  assert.equal(
    h.billedPeriodBreakdownText({ total: 27, billed: 18, socialCharged: 0, others: 10 }),
    "= 18 Faturadas + 10 de outros meses − 1 sem implantação faturada no painel",
  );
  assert.equal((dashboard.match(/data-billed-breakdown/g) ?? []).length, 2);
});

test("shows the total billed in the period of each front and the reconciliation under the table", () => {
  // O total do período de cada frente é o total da coluna da tabela por mês de implantação.
  assert.match(
    dashboard,
    /const billedInPeriod = \(target: "Serviços" \| "VCG"\) => \(\{\s*connections: billingByImplantationMonth\.reduce\(\s*\(sum, item\) => sum \+ \(target === "VCG" \? item\.vcg : item\.services\),/,
  );
  assert.match(dashboard, /model\.billedInPeriodServices\.connections/);
  assert.match(dashboard, /model\.billedInPeriodVcg\.connections/);
  assert.equal((dashboard.match(/data-billed-total="/g) ?? []).length, 2);
  assert.match(dashboard, /Faturado · total de \$\{periodLabel\}, com as implantações de outros meses/);
  // A conta que fecha a linha do mês com as Faturadas, abaixo da tabela.
  assert.match(dashboard, /data-billed-reconciliation/);
  assert.match(dashboard, /Como a linha de \{periodLabel\} fecha com as Faturadas/);
  assert.match(dashboard, /billedReconciliationText\(\s*model\.billedReconciliationServices,?\s*\)/);
  assert.match(dashboard, /billedReconciliationText\(model\.billedReconciliationVcg\)/);
  // As Faturadas e o Social continuam vindo da contagem única das situações.
  assert.match(dashboard, /\.\.\.countImplantationSituations\(records\),/);
});
