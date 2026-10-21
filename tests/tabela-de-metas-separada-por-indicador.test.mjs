import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (21/10/2026), com o print da tabela "Metas e realizado por frente" da Resumo: "Faça uma
// separação pois está tudo muito igual ao outro."
//
// A tabela ganhou uma faixa de título por indicador (Vendas, Implantações, Termos), cada um na sua cor, uma barra
// lateral colorida nas linhas e o nome do indicador deixou de se repetir em cada linha. Só o desenho mudou: números,
// ordem das linhas e goalTableRows são os de antes.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [dashboard, page, claude, readme] = await Promise.all([
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("CLAUDE.md"),
  read("README.md"),
]);

const h = loadDashboardHelpers(["goalRowLabel", "goalGroupStyle", "goalTableRows"]);
const plain = (value) => JSON.parse(JSON.stringify(value));

test("cada indicador tem título e cor próprios, e as três cores são diferentes", () => {
  const venda = plain(h.goalGroupStyle("venda"));
  const implantacao = plain(h.goalGroupStyle("implantacao"));
  const termos = plain(h.goalGroupStyle("termos"));
  assert.deepEqual([venda.title, implantacao.title, termos.title], ["Vendas", "Implantações", "Termos"]);
  assert.equal(new Set([venda.band, implantacao.band, termos.band]).size, 3, "faixas diferentes");
  assert.equal(new Set([venda.accent, implantacao.accent, termos.accent]).size, 3, "barras laterais diferentes");
  // Um indicador que o painel não conhece ainda ganha faixa (cinza) com o próprio nome.
  assert.equal(plain(h.goalGroupStyle("novo")).title, "novo");
});

test("a linha não repete o indicador que a faixa já diz, mas o rótulo de goalTableRows continua o de antes", () => {
  assert.equal(h.goalRowLabel("Vendas · Comercial"), "Comercial");
  assert.equal(h.goalRowLabel("Implantações · Total"), "Total");
  assert.equal(h.goalRowLabel("Vendas · Outros canais"), "Outros canais");
  assert.equal(h.goalRowLabel("Sem separador"), "Sem separador");

  const card = (indicator, front, label, actual, goal, extra = {}) => ({
    label, indicator, front, actual, goal, percentage: goal ? actual / goal : null, ...extra,
  });
  const rows = plain(
    h.goalTableRows(
      [
        card("venda", "Comercial", "Vendas · Comercial", 142, 200),
        card("venda", "VCG", "Vendas · VCG", 55, 80),
        card("venda", "Outros canais", "Vendas · Outros canais", 5, 15),
        card("implantacao", "Serviços", "Implantações · Serviços", 107, 215),
        card("implantacao", "VCG", "Implantações · VCG", 155, 270),
      ],
      { venda: 295, implantacao: 485 },
      true,
    ),
  );
  assert.deepEqual(
    rows.map((row) => row.label),
    [
      "Vendas · Comercial",
      "Vendas · VCG",
      "Vendas · Outros canais",
      "Vendas · Total",
      "Implantações · Serviços",
      "Implantações · VCG",
      "Implantações · Total",
    ],
  );
  // O Total de Vendas soma Outros canais (pedido de 21/10/2026: "Pode juntar vendas de outros canais nos totais igual ao pdf").
  assert.equal(rows.find((row) => row.front === "Total" && row.indicator === "venda").actual, 202);
});

test("a tabela da Resumo desenha uma faixa por indicador e uma barra lateral na cor dele em cada linha", () => {
  const tabela = dashboard.slice(
    dashboard.indexOf("data-goal-table"),
    dashboard.indexOf("data-goal-evolution") > 0 ? dashboard.indexOf("{model.salesImplantationTrend.length ? (") : undefined,
  );
  assert.match(tabela, /data-goal-group=\{card\.indicator\}/, "uma faixa por indicador");
  assert.match(tabela, /<th\s+colSpan=\{5\}/, "a faixa ocupa as cinco colunas");
  assert.match(tabela, /newGroup =\s*index === 0 \|\| cards\[index - 1\]\.indicator !== card\.indicator/, "faixa também no primeiro bloco");
  assert.match(tabela, /border-l-4/, "barra lateral colorida");
  assert.match(tabela, /border-l-4 last:border-b-0 \$\{group\.accent\}/, "a barra tem a cor do bloco");
  assert.match(tabela, /goalRowLabel\(card\.label\)/, "a linha não repete o indicador");
  // Outros canais é uma linha comum: nada de linha "fora do total" (itálico, barra cinza).
  assert.doesNotMatch(tabela, /outsideTotal|italic text-slate-600|border-l-slate-300/);
  // As colunas e o resto da tabela são os de antes.
  for (const coluna of ["Frente", "Realizado", "Meta", "A realizar", "% da meta"]) {
    assert.match(tabela, new RegExp(`>${coluna}</th>`), coluna);
  }
});

test("só a tela mudou: os PDFs, o texto do WhatsApp e o Excel não conhecem a separação", async () => {
  for (const arquivo of ["lib/summary-report.ts", "lib/summary-text.ts", "lib/print-dashboard.ts", "lib/summary-format.ts"]) {
    const fonte = await read(arquivo);
    assert.doesNotMatch(fonte, /goalGroupStyle|GOAL_GROUP_STYLES|goalRowLabel/, arquivo);
  }
});

test("the visible change raised the APP_BUILD and the docs record the separation", () => {
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
  assert.match(claude, /Tabela de metas separada por indicador \(21\/10\/2026\)/);
  assert.match(claude, /Faça uma\s+separação pois está tudo muito igual ao outro/);
  assert.match(readme, /faixa de título por indicador/);
});
