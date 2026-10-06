import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// 05/10/2026: o usuário pediu para retirar, por enquanto, a árvore das vendas e
// deixar só a das implantações; a árvore dos faturáveis será refeita depois, com
// calma. Estes testes travam a retirada e que a árvore das implantações voltou ao
// desenho que ele já tinha validado (sem "N de vendas" nas folhas).

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFile(`${root}/${path}`, "utf8");

test("the sales tree is gone: no files, no import, no tab panel, no model, no check", async () => {
  assert.equal(existsSync(`${root}/lib/sales-tree.ts`), false);
  assert.equal(existsSync(`${root}/components/sales-tree.tsx`), false);
  const dashboard = await read("app/dashboard-client.tsx");
  assert.doesNotMatch(dashboard, /sales-tree|SalesTreeView|buildSalesTree/);
  assert.doesNotMatch(dashboard, /salesTree|treeSales|saleDestination/);
  assert.doesNotMatch(dashboard, /Árvore das vendas|Árvore da venda faturável/);
});

test("the Árvore tab has the implantation tree (no sales tree), with the same numbers as the cards", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  const tab = dashboard.slice(
    dashboard.indexOf('<TabsContent value="arvore"'),
    dashboard.indexOf('<TabsContent\n              value="termos"'),
  );
  assert.ok(tab.length > 0, "the Árvore tab was found");
  // A das implantações e, logo abaixo, a dos termos (tests/term-tree.test.mjs); a das
  // vendas continua retirada.
  assert.equal((tab.match(/<Panel/g) ?? []).length, 2);
  assert.match(tab, /title="Árvore das implantações"/);
  assert.doesNotMatch(tab, /Árvore das vendas|SalesTreeView/);
  assert.match(tab, /<ImplantationTreeView tree=\{model\.implantationTree\} \/>/);
  // A árvore é montada só com os totais por frente e as cidades, como os cards.
  assert.match(
    dashboard,
    /const implantationTree = buildImplantationTree\(\{\s*services: \{ implanted: implServices, \.\.\.realizedBillingServices \},\s*vcg: \{ implanted: implVcg, \.\.\.realizedBillingVcg \},\s*byCity: implantationTreeCities,\s*\}\);/,
  );
});

test("the implantation tree leaves no longer say how many come from sales", async () => {
  const [lib, view] = await Promise.all([
    read("lib/implantation-tree.ts"),
    read("components/implantation-tree.tsx"),
  ]);
  assert.doesNotMatch(lib, /fromSales|TreeFromSales/);
  assert.doesNotMatch(view, /fromSales|data-from-sales|de vendas/);
});

test("the faturable Social rule stays the same as the Implantações one", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  assert.match(dashboard, /const socialFaturableConnections = socialConnectionSet\(/);
  assert.doesNotMatch(dashboard, /serviceAvulsoSocialConnectionSet/);
});
