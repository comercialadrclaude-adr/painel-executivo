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
  assert.equal(h.goalRowLabel("Vendas · Outros canais (fora do total)"), "Outros canais (fora do total)");
  assert.equal(h.goalRowLabel("Sem separador"), "Sem separador");

  const card = (indicator, front, label, actual, goal, extra = {}) => ({
    label, indicator, front, actual, goal, percentage: goal ? actual / goal : null, ...extra,
  });
  const rows = plain(
    h.goalTableRows(
      [
        card("venda", "Comercial", "Vendas · Comercial", 142, 200),
        card("venda", "VCG", "Vendas · VCG", 55, 80),
        card("venda", "Outros canais", "Vendas · Outros canais (fora do total)", 5, 15, { outsideTotal: true }),
        card("implantacao", "Serviços", "Implantações · Serviços", 107, 215),
        card("implantacao", "VCG", "Implantações · VCG", 155, 270),
      ],
      { venda: 280, implantacao: 485 },
      true,
    ),
  );
  assert.deepEqual(
    rows.map((row) => row.label),
    [
      "Vendas · Comercial",
      "Vendas · VCG",
      "Vendas · Total",
      "Vendas · Outros canais (fora do total)",
      "Implantações · Serviços",
      "Implantações · VCG",
      "Implantações · Total",
    ],
  );
  assert.equal(rows.find((row) => row.front === "Total" && row.indicator === "venda").actual, 197, "o Total segue sem Outros canais");
});

test("a tabela da Resumo desenha uma faixa por indicador, a barra lateral e a linha de Outros canais em cinza", () => {
  const tabela = dashboard.slice(
    dashboard.indexOf("data-goal-table"),
    dashboard.indexOf("data-goal-evolution") > 0 ? dashboard.indexOf("{model.salesImplantationTrend.length ? (") : undefined,
  );
  assert.match(tabela, /data-goal-group=\{card\.indicator\}/, "uma faixa por indicador");
  assert.match(tabela, /<th\s+colSpan=\{5\}/, "a faixa ocupa as cinco colunas");
  assert.match(tabela, /newGroup =\s*index === 0 \|\| cards\[index - 1\]\.indicator !== card\.indicator/, "faixa também no primeiro bloco");
  assert.match(tabela, /border-l-4/, "barra lateral colorida");
  assert.match(tabela, /card\.outsideTotal \? "border-l-slate-300" : group\.accent/, "Outros canais com a barra cinza");
  assert.match(tabela, /goalRowLabel\(card\.label\)/, "a linha não repete o indicador");
  assert.match(tabela, /italic text-slate-600/);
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
  assert.match(page, /const APP_BUILD = "2026-10-21-tabela-de-metas-separada-por-indicador";/);
  assert.match(claude, /Tabela de metas separada por indicador \(21\/10\/2026\)/);
  assert.match(claude, /Faça uma\s+separação pois está tudo muito igual ao outro/);
  assert.match(readme, /faixa de título por indicador/);
});
