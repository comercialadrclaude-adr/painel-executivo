import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("labels the implantation billing KPI card 'Implantações Faturadas no Mês' everywhere it appears", async () => {
  const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
  const matches = dashboard.match(/label="Implantações Faturadas no Mês"/g) ?? [];

  // Shown both in the Resumo executivo grid and the Vendas e Implantação tab,
  // both bound to the same model.billedValue.
  assert.equal(matches.length, 2);
  assert.doesNotMatch(dashboard, /Total faturado de implantação/);
});
