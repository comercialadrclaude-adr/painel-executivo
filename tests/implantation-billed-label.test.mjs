import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("labels the implantation billing KPI card 'Implantações Faturadas no Mês' everywhere it appears", async () => {
  const dashboard = await readFile(`${root}/app/dashboard-client.tsx`, "utf8");
  const matches = dashboard.match(/label="Implantações Faturadas no Mês"/g) ?? [];

  // O card fica no Resumo executivo. O da aba Vendas e Implantação saiu em 14/10/2026 ("Pode
  // tirar esse card pois já tem lá embaixo"): o mesmo total já aparece, em destaque, no card
  // "Implantações Faturadas no Mês" de dentro de "Situação das implantações finalizadas", com o
  // mesmo nome e o mesmo model.billedValue.
  assert.equal(matches.length, 1);
  assert.doesNotMatch(dashboard, /Total faturado de implantação/);
  const vendas = dashboard.slice(
    dashboard.indexOf('data-print-title="3. Vendas e Implantação"'),
    dashboard.indexOf('value="termos"', dashboard.indexOf('data-print-title="3. Vendas e Implantação"')),
  );
  assert.doesNotMatch(vendas, /label="Implantações Faturadas no Mês"/);
  // O total segue na aba, uma vez só, no card em destaque.
  assert.equal((vendas.match(/brCurrency\(model\.billedValue\)/g) ?? []).length, 1);
  assert.match(vendas, /data-billed-highlight/);
  assert.match(vendas, /Implantações Faturadas no Mês/);
});
