import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const tree = await readFile(new URL("../lib/term-tree.ts", import.meta.url), "utf8");

// Pedido do usuário (30/12/2026, "Criar a situação"): o termo Negociado sem cobrança no Serviço Avulso não entrava em
// nenhuma situação (a conferência dava 196 × 194).
test("a negotiated term without a charge has its own situation in the chart, tree, card and Excel", () => {
  assert.match(dashboard, /!row\.billed && !row\.nonBillable && row\.status === "Negociado"/);
  assert.match(dashboard, /name: "Negociado sem faturamento", value: termDashboardNegotiatedNotBilled\.length/);
  assert.match(dashboard, /negotiatedNotBilled: count\(termDashboardNegotiatedNotBilled\)/);
  assert.match(dashboard, /Indicador: "Negociado sem faturamento", Valor: model\.termDashboardNegotiatedNotBilled/);
  assert.match(dashboard, /label="Negociado sem faturamento"/);
  assert.match(tree, /key: "negotiatedNotBilled", label: "Negociado sem faturamento"/);
});
