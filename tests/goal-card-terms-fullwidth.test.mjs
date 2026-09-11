import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// Todos os cards de meta (Venda, Implantação, Termos, por frente) usam a
// largura toda do grid e o mesmo gráfico combinado (área de Realizado +
// linha tracejada de Meta), em vez do antigo gráfico de duas colunas lado
// a lado, repetitivo e apertado em metade da largura.
test("stretches every goal card to full width with the unified area+line chart", async () => {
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

  // Toda card usa a largura toda do grid — não há mais um ramo estreito
  // para Venda/Implantação.
  assert.match(
    panel,
    /className="min-w-0 gap-0 overflow-hidden border-slate-200 py-0 shadow-sm xl:col-span-2"/,
  );

  // O ramo "Total" (quando Metas.xlsx só tem meta por indicador, sem
  // frente) continua apontando para o gráfico único, em vez de repetir o
  // gráfico combinado.
  assert.match(
    panel,
    /gráfico único <strong className="text-slate-600">Vendas × Implantações<\/strong>/,
  );

  // Todo o resto usa o gráfico combinado: gradiente por indicador, Area de
  // Realizado e Line tracejada de Meta.
  const chartStart = panel.indexOf("goalCardAccent(indicator)");
  const chartBranch = panel.slice(
    chartStart,
    panel.indexOf("</ComposedChart>", chartStart),
  );

  assert.match(chartBranch, /<ComposedChart/);
  assert.match(chartBranch, /<linearGradient/);
  assert.match(chartBranch, /<Area[\s\S]*dataKey="actual"[\s\S]*name="Realizado"/);
  assert.match(chartBranch, /<Line[\s\S]*dataKey="goal"[\s\S]*name="Meta"/);
});

test("labels each goal card as a total or a single front's goal", async () => {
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

  // Card badge: "Meta total" quando a frente é Total, "Meta desta frente"
  // nos demais casos — para não confundir com o gráfico único de totais.
  assert.match(panel, /goalFrontName === "Total"\s*\n\s*\? "Meta total"/);
  assert.match(panel, /: "Meta desta frente"/);

  // O gráfico único no topo se identifica como "Totais" e o texto deixa
  // explícito que soma as subfrentes.
  assert.match(panel, />\s*Totais\s*</);
  assert.match(panel, /Meta e realizado <strong className="text-slate-600">totais<\/strong>/);
});
