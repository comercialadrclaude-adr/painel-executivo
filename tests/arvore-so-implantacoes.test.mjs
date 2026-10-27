import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

// 05/10/2026: o usuário pediu para retirar, por enquanto, a árvore das vendas e
// deixar só a das implantações; a árvore dos faturáveis seria refeita depois, com
// calma. A árvore das implantações voltou ao desenho que ele já tinha validado (sem
// "N de vendas" nas folhas).
//
// 14/10/2026: o usuário pediu "Transforme esses cartões em árvore" (os cards da aba
// Vendas e os de Termos aplicados) e "pode retirar a aba árvore do painel pois não é
// mais necessária". A árvore das vendas de hoje é a dos CARDS (Total de vendas →
// Comercial e Base Faturável → Faturadas, Social e Backlog), montada só com os números
// deles; a dos faturáveis, que cruzava a venda com a implantação, continua retirada.

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFile(`${root}/${path}`, "utf8");

test("the old faturáveis tree stays out: the sales tree is only the cards' numbers", async () => {
  assert.equal(existsSync(`${root}/lib/sales-tree.ts`), true);
  assert.equal(existsSync(`${root}/components/sales-tree.tsx`), true);
  const dashboard = await read("app/dashboard-client.tsx");
  // Nada da árvore antiga, que cruzava a venda com a implantação.
  assert.doesNotMatch(dashboard, /treeSales|saleDestination|Árvore da venda faturável/);
  // A de hoje só reúne os números dos cards, nenhum com fonte própria.
  assert.match(
    dashboard,
    /const salesTree = buildSalesTree\(\{\s*total: salesTotal,\s*commercial,\s*faturable: \{\s*total: vcgSales,\s*billed: vcgSalesStatus\["Faturada"\],\s*social: vcgSalesSocial,\s*ownerChange: vcgSalesOwnerChange,\s*backlog: vcgSalesBacklog,/,
  );
  assert.match(dashboard, /otherChannels: otherInTotal,/);
});

test("the Árvore tab is gone; the implantation tree is in Vendas e Implantação and the term tree in Termos", async () => {
  const dashboard = await read("app/dashboard-client.tsx");
  assert.doesNotMatch(dashboard, /value="arvore"/);
  assert.doesNotMatch(dashboard, /arvore: "Árvore"/);
  assert.doesNotMatch(dashboard, /<Network \/>/);
  assert.doesNotMatch(dashboard, /ImplantationTreeView|title="Árvore das implantações"|title="Árvore dos termos"/);
  // Cinco abas cabem na faixa de navegação.
  assert.match(dashboard, /sm:grid-cols-3 lg:grid-cols-5/);
  // A árvore das implantações segue na aba Vendas e Implantação (mini árvore) e a dos
  // termos na aba Termos, no lugar dos cards.
  assert.match(dashboard, /data-implantation-summary-tree/);
  assert.match(dashboard, /<TermTreeView\s+tree=\{model\.termTree\}\s+label="TERMOS APLICADOS"/);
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
