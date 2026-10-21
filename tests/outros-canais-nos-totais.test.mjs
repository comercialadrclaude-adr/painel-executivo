import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Pedido do usuário (21/10/2026), com os prints do card "Total de vendas" (197) e da tabela de metas, onde a linha
// "Vendas · Outros canais (fora do total)" aparecia separada: "Pode juntar vendas de outros canais nos totais igual ao
// pdf."
//
// No painel, o Total de vendas passa a somar a Venda Outros Canais (Comercial + Base Faturável + Outros canais), como o
// Total do PDF, e a meta total de Vendas soma a meta dela (200 + 80 + 15 = 295). Vale no card da Resumo, na tabela de
// metas, nos gráficos mensais, na árvore das vendas, no selo de meta, na Conferências, no Excel e no texto do WhatsApp.
// O que NÃO muda: os PDFs (que já somavam, e seguem recebendo só o que as equipes de campo venderam) e a matriz "por dia"
// (Outros canais não tem produção por dia).

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, claude, readme, summaryReport] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("CLAUDE.md"),
  read("README.md"),
  read("lib/summary-report.ts"),
]);

test("o Total de vendas soma a Venda Outros Canais, mas só com todas as frentes, e as equipes de campo seguem à parte", () => {
  // Outros Canais é do Atendimento e não pertence a nenhuma frente do filtro: com uma frente escolhida ele fica de fora.
  assert.match(dashboard, /const otherInTotal = front === "all" \? otherSales : 0;/);
  assert.match(dashboard, /const fieldSales = commercial \+ vcgSales;/);
  assert.match(dashboard, /const salesTotal = fieldSales \+ otherInTotal;/);
  // "Vendas / dia" segue no que as equipes de campo venderam.
  assert.match(dashboard, /const avgSalesDay = finalizedDays \? fieldSales \/ finalizedDays : 0;/);
  // A árvore soma as três partes e as cidades do Total incluem as da Venda Outros Canais.
  assert.match(dashboard, /otherChannels: otherInTotal,/);
  assert.match(dashboard, /const otherInTotalCities =\s*front === "all"/);
  // A evolução mensal (gráficos e tabela de metas) soma a Venda Outros Canais do mês.
  assert.match(dashboard, /salesTotal: salesCommercial \+ salesVcg \+ salesOther,/);
  // A Conferências confere a nova soma.
  assert.match(
    dashboard,
    /indicator: "Total de vendas",\s*displayed: salesTotal,\s*recalculated: commercial \+ vcgSales \+ otherInTotal,/,
  );
});

test("a meta total de Vendas soma a de Outros canais; o PDF e a matriz por dia seguem na meta só de campo", () => {
  assert.match(dashboard, /function goalTotalValue\(\s*entries: GoalEntry\[\],\s*month: string,\s*indicator: GoalIndicator,\s*withOther = true,\s*\)/);
  // A meta que o PDF e a matriz usam, sem Outros canais.
  assert.match(dashboard, /const salesFieldGoal = goalTotalValue\(goalEntries, goalReferenceMonth, "venda", false\);/);
  assert.match(dashboard, /sales: model\.salesFieldGoal,/);
  // O PDF recebe o total só de campo e soma Outros canais por conta própria (a linha do quadro Resultado).
  assert.match(dashboard, /total: model\.commercial \+ model\.vcgSales,/);
  assert.match(summaryReport, /const totalRealized = split\.total \+ \(hasOther \? other\.value : 0\);/);
  assert.match(summaryReport, /const totalGoal = goal !== null && hasOther \? goal \+ otherGoal : goal;/);
  // Nada ficou "fora do total" no painel: a marca outsideTotal e a legenda saíram.
  assert.doesNotMatch(dashboard, /outsideTotal/);
  assert.doesNotMatch(dashboard, /Vendas · Outros canais \(fora do total\)/);
});

test("the visible change raised the APP_BUILD and the docs record Outros canais inside the totals", () => {
  assert.match(page, /const APP_BUILD = "2026-10-21-outros-canais-nos-totais";/);
  assert.match(claude, /Outros canais nos totais do painel \(21\/10\/2026\)/);
  assert.match(claude, /Pode juntar vendas de outros canais nos totais igual ao pdf/);
  assert.match(readme, /Outros canais nos totais do painel/);
});
