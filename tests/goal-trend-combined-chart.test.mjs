import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// Antes desta mudança, "Vendas · Total" e "Implantações · Total" tinham cada
// uma seu próprio gráfico de barras Meta x Realizado, em escalas diferentes
// (implantação ~2x venda), lado a lado — difícil de entender rapidamente.
// Foi consolidado em um único gráfico comparativo, com eixo duplo.
test("merges Sales and Implantation goal trends into one dual-axis chart", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const panelStart = dashboard.indexOf("Metas e realizado por frente");
  assert.ok(panelStart > 0);
  const panelEnd = dashboard.indexOf(
    'title="Situação de faturamento das implantações"',
    panelStart,
  );
  const panel = dashboard.slice(panelStart, panelEnd);

  // Os cards individuais de Total de Venda e Implantação não repetem mais
  // o próprio gráfico de tendência — apontam para o gráfico único.
  assert.match(
    panel,
    /indicator === "venda" \|\| indicator === "implantacao"/,
  );
  assert.match(panel, /goalFrontName === "Total"/);
  assert.match(
    panel,
    /gráfico único <strong className="text-slate-600">Vendas × Implantações<\/strong>/,
  );

  // O gráfico único usa eixo duplo (uma escala por frente) para que a
  // altura de cada barra reflita o desempenho contra a própria meta.
  assert.match(panel, /data=\{model\.salesImplantationTrend\}/);
  assert.match(panel, /<ComposedChart/);
  assert.match(panel, /yAxisId="sales"/);
  assert.match(panel, /yAxisId="implantacao"/);
  assert.match(panel, /dataKey="salesActual"/);
  assert.match(panel, /dataKey="implantationActual"/);
  assert.match(panel, /dataKey="salesGoal"/);
  assert.match(panel, /dataKey="implantationGoal"/);

  // Uma frente que não seja Venda/Implantação (ex.: Termos) mantém o card
  // com seu próprio gráfico Meta x Realizado, sem regressão.
  const otherFrontCardStart = panel.indexOf(") : (", panel.indexOf(
    'indicator === "venda" || indicator === "implantacao"',
  ));
  assert.ok(otherFrontCardStart > 0);
});

test("computes the combined trend from the same monthly totals used by the goal cards", async () => {
  const dashboard = await readFile(
    `${root}/app/dashboard-client.tsx`,
    "utf8",
  );

  const defStart = dashboard.indexOf("const salesImplantationTrend =");
  const defBlock = dashboard.slice(defStart, dashboard.indexOf(";", defStart) + 1);

  assert.match(defBlock, /monthlyEvolution\.map/);
  assert.match(
    defBlock,
    /salesGoal: goalTotalValue\(goalEntries, period\.month, "venda"\)/,
  );
  assert.match(defBlock, /salesActual: period\.salesTotal/);
  assert.match(
    defBlock,
    /implantationGoal: goalTotalValue\(goalEntries, period\.month, "implantacao"\)/,
  );
  assert.match(defBlock, /implantationActual: period\.implantationTotal/);

  // Precisa estar exposto no retorno do modelo para o gráfico consumir.
  assert.match(dashboard, /\n\s*salesImplantationTrend,\n/);
});
