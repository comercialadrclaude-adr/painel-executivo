import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// O gráfico único Vendas × Implantações foi movido para cima, acima do
// grid de cards (era o contrário: cards primeiro, gráfico depois). O texto
// de referência dentro dos cards precisa concordar com a nova posição.
test("shows the combined sales/implantation chart above the goal cards grid", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const panelStart = dashboard.indexOf("Metas e realizado por frente");
  const panelEnd = dashboard.indexOf(
    'title="Situação de faturamento das implantações"',
    panelStart,
  );
  const panel = dashboard.slice(panelStart, panelEnd);

  const chartIndex = panel.indexOf("data={model.salesImplantationTrend}");
  // Desde 21/10/2026 os cards por frente ficam recolhidos em "Evolução mês a mês por frente" (<details>), depois
  // da tabela de metas e do gráfico único.
  const cardsGridIndex = panel.indexOf("data-goal-evolution");
  const tableIndex = panel.indexOf("data-goal-table");

  assert.ok(chartIndex > 0);
  assert.ok(cardsGridIndex > 0);
  assert.ok(tableIndex > 0);
  assert.ok(
    chartIndex < cardsGridIndex,
    "combined chart must render before the goal cards grid",
  );
  assert.ok(tableIndex < chartIndex, "a tabela de metas vem antes do gráfico único");
  assert.match(panel, /logo acima desta lista/);
  assert.doesNotMatch(panel, /logo abaixo dos cards/);
});
