import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (09/10/2026), sobre a aba Vendas e Implantação:
//  1. os três cards (Implantações 89, Serviços 26, VCG 63) viram uma mini árvore só, que também
//     traz Faturadas, Social, Backlog e Sem cadastro de cada frente;
//  2. o faturamento ganha uma árvore só dele: Total faturada → Neste mês e Meses anteriores,
//     cada um com o valor (sem Social, Backlog e Sem cadastro);
//  3. o quadro "Base Faturável × Implantações da VCG" sai do painel;
//  4. o cabeçalho mostra a data e a hora da última atualização;
//  5. em "Vendas por dia", "Faturável" vira "VCG".

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const dashboard = await read("../app/dashboard-client.tsx");
const implSource = await read("../lib/implantation-tree.ts");
const billingSource = await read("../lib/billing-tree.ts");
const implViewSource = await read("../components/implantation-tree.tsx");
const billingViewSource = await read("../components/billing-tree.tsx");

function run(code, require = () => ({})) {
  const context = vm.createContext({ exports: {}, require, React });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
  return context.exports;
}
const { buildImplantationTree, buildImplantationSummaryTree } = run(implSource);
const { buildBillingTree } = run(billingSource);
const implView = run(implViewSource, (name) => (name === "react" ? React : {}));
const { BillingTreeView } = run(billingViewSource, (name) => (name === "react" ? React : implView));
const plain = (value) => JSON.parse(JSON.stringify(value));
const brl = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Os números do print de out/26.
const front = (o) => ({ implanted: 0, billed: 0, social: 0, backlog: 0, withoutRegistration: 0, ...o });
const IMPLANTACOES = {
  services: front({ implanted: 26, billed: 12, social: 11, backlog: 3, withoutRegistration: 0 }),
  vcg: front({ implanted: 63, billed: 5, social: 11, backlog: 0, withoutRegistration: 47 }),
};

test("the mini tree of the implantations has Total → Serviços and VCG → Faturadas, Social, Backlog and Sem cadastro", () => {
  const completa = buildImplantationTree(IMPLANTACOES);
  const resumo = plain(buildImplantationSummaryTree(completa));
  assert.equal(resumo.label, "IMPLANTAÇÕES TOTAL");
  assert.equal(resumo.total, 89);
  assert.equal(resumo.consistent, true);
  assert.deepEqual(resumo.branches.map((b) => [b.key, b.label, b.value]), [["services", "Serviços", 26], ["vcg", "VCG", 63]]);
  // As quatro folhas de sempre, nas duas frentes, mesmo as que valem zero (Sem cadastro de Serviços).
  const nomes = ["Faturadas", "Social", "Backlog de faturamento", "Sem cadastro"];
  for (const ramo of resumo.branches) assert.deepEqual(ramo.leaves.map((l) => l.label), nomes, ramo.key);
  assert.deepEqual(resumo.branches[0].leaves.map((l) => l.value), [12, 11, 3, 0]);
  assert.deepEqual(resumo.branches[1].leaves.map((l) => l.value), [5, 11, 0, 47]);
  // As folhas somam a frente e as frentes somam o total: os mesmos números dos cards, só reunidos.
  for (const ramo of resumo.branches) assert.equal(ramo.leaves.reduce((soma, l) => soma + l.value, 0), ramo.value);
  assert.equal(resumo.branches.reduce((soma, b) => soma + b.value, 0), resumo.total);
});

test("the mini tree is drawn with the same tree view as the other trees and does not change the full tree", () => {
  const completa = buildImplantationTree(IMPLANTACOES);
  const antes = JSON.stringify(completa);
  const resumo = buildImplantationSummaryTree(completa);
  assert.equal(JSON.stringify(completa), antes, "a árvore da aba Árvore não muda");
  const html = renderToStaticMarkup(
    React.createElement(implView.TreeView, {
      tree: resumo,
      ariaLabel: "Mini árvore das implantações",
      noCitiesText: "Nenhuma implantação por cidade.",
      idPrefix: "resumo-",
    }),
  );
  assert.match(html, /aria-label="Mini árvore das implantações"/);
  for (const texto of ["IMPLANTAÇÕES TOTAL", ">89<", ">Serviços<", ">VCG<", ">Faturadas<", ">Social<", ">Backlog de faturamento<", ">Sem cadastro<"])
    assert.ok(html.includes(texto), texto);
  // O "+" por cidade usa um prefixo próprio, para não repetir ids com a árvore da aba Árvore.
  assert.match(html, /aria-controls="tree-cities-resumo-lna"/);
});

const FATURAMENTO = {
  services: {
    total: { connections: 17, value: 65566.98 },
    thisMonth: { connections: 12, value: 51788.16 },
    otherMonths: { connections: 5, value: 13778.82 },
  },
  vcg: {
    total: { connections: 20, value: 21626.01 },
    thisMonth: { connections: 5, value: 20336.46 },
    otherMonths: { connections: 15, value: 1289.55 },
  },
};

test("the billing tree has Total faturada → Neste mês and Meses anteriores, each one with its value", () => {
  const arvore = plain(buildBillingTree({ ...FATURAMENTO, allMonths: false }));
  assert.deepEqual(arvore.fronts.map((f) => [f.key, f.label, f.total.connections, f.total.value]), [
    ["services", "Serviços", 17, 65566.98],
    ["vcg", "VCG", 20, 21626.01],
  ]);
  const [servicos, vcg] = arvore.fronts;
  assert.deepEqual(servicos.branches.map((b) => [b.label, b.connections, b.value]), [
    ["Neste mês", 12, 51788.16],
    ["Meses anteriores", 5, 13778.82],
  ]);
  assert.deepEqual(vcg.branches.map((b) => [b.label, b.connections, b.value]), [
    ["Neste mês", 5, 20336.46],
    ["Meses anteriores", 15, 1289.55],
  ]);
  // Neste mês + meses anteriores = total, em quantidade e em valor, até o centavo.
  assert.equal(arvore.consistent, true);
  assert.ok(arvore.fronts.every((f) => f.consistent));
});

test("the billing tree says when the parts do not add up to the total, except in all months", () => {
  const errado = structuredClone(FATURAMENTO);
  errado.vcg.otherMonths.connections = 14;
  assert.equal(buildBillingTree({ ...errado, allMonths: false }).consistent, false);
  const valor = structuredClone(FATURAMENTO);
  valor.services.thisMonth.value += 0.01;
  const conferida = plain(buildBillingTree({ ...valor, allMonths: false }));
  assert.equal(conferida.fronts[0].consistent, false);
  assert.equal(conferida.fronts[1].consistent, true);
  // Em "todos os meses" uma matrícula pode ter cobrança no próprio mês e em outro: a soma não vale,
  // e os rótulos deixam de dizer "neste mês".
  const todos = plain(buildBillingTree({ ...errado, allMonths: true }));
  assert.equal(todos.consistent, true);
  assert.deepEqual(todos.fronts[0].branches.map((b) => b.label), ["No mês da própria cobrança", "Em mês anterior ao da cobrança"]);
});

test("the billing tree shows only the billing: no Social, Backlog or Sem cadastro", () => {
  const html = renderToStaticMarkup(
    React.createElement(BillingTreeView, { tree: buildBillingTree({ ...FATURAMENTO, allMonths: false }) }),
  );
  assert.deepEqual([...html.matchAll(/data-billing-tree="([^"]+)"/g)].map((m) => m[1]), ["services", "vcg"]);
  assert.match(html, /Total faturada Serviços/);
  assert.match(html, /Total faturada VCG/);
  assert.equal((html.match(/>Neste mês</g) ?? []).length, 2);
  assert.equal((html.match(/>Meses anteriores</g) ?? []).length, 2);
  assert.equal((html.match(/>Valor</g) ?? []).length, 4);
  // Os números e os valores de cada nó, como no print.
  for (const valor of [65566.98, 51788.16, 13778.82, 21626.01, 20336.46, 1289.55])
    assert.ok(html.includes(brl(valor)), brl(valor));
  for (const numero of [">17<", ">12<", ">5<", ">20<", ">15<"]) assert.ok(html.includes(numero), numero);
  assert.doesNotMatch(html, /Social|Backlog|Sem cadastro|parcela/);
});

test("the Vendas e Implantação tab swaps the three cards and the two front cards for the trees", () => {
  const inicio = dashboard.indexOf('id="implantation-section-title"');
  const aba = dashboard.slice(inicio, dashboard.indexOf('data-print-title="4.', inicio) > 0 ? dashboard.indexOf('data-print-title="4.', inicio) : undefined);
  // Mini árvore no lugar dos três cards do topo, antes dos cards Faturadas, Social, Backlog e Sem cadastro.
  assert.match(aba, /data-implantation-summary-tree/);
  assert.ok(aba.indexOf("data-implantation-summary-tree") < aba.indexOf('label="Faturadas"'));
  assert.doesNotMatch(aba, /label="Implantação Serviços"|label="Implantação VCG"|label="Implantações"\s/);
  // A árvore do faturamento no lugar dos dois cards Serviços e VCG; os quatro números saíram deles.
  assert.match(aba, /<BillingTreeView tree=\{model\.billingTree\} \/>/);
  const faturamento = aba.slice(aba.indexOf("data-billing-trees-section"), aba.indexOf("Percentual faturado por frente"));
  assert.ok(faturamento.length > 0);
  assert.doesNotMatch(faturamento, /Social|Backlog|Sem cadastro/);
  assert.doesNotMatch(aba, /billedThisMonthServices\.connections\)\}/);
  // Os dois modelos vêm só dos números que o painel já calcula.
  assert.match(dashboard, /buildImplantationSummaryTree\(implantationTree\)/);
  assert.match(dashboard, /total: billedInPeriodServices,\s*thisMonth: billedThisMonthServices,\s*otherMonths: billingFromOtherMonthsServices,/);
  assert.match(dashboard, /total: billedInPeriodVcg,\s*thisMonth: billedThisMonthVcg,\s*otherMonths: billingFromOtherMonthsVcg,/);
});

const h = loadDashboardHelpers(["dateTimeLabel"]);

test("shows the date and the time of the last update, not only the time", () => {
  assert.equal(h.dateTimeLabel(new Date(2026, 9, 9, 11, 17, 42)), "09/10/2026 às 11:17");
  assert.equal(h.dateTimeLabel(new Date(2026, 0, 2, 7, 5)), "02/01/2026 às 07:05");
  // O cabeçalho usa a data e a hora. Desde 04/12/2026 é uma linha só ("a informação de atualização está duplicada"):
  // a "Última atualização compartilhada em …" saiu da tela.
  assert.match(dashboard, /Atualizado em \{dateTimeLabel\(store\.loadedAt\)\}/);
  assert.doesNotMatch(dashboard, /Última atualização compartilhada em/);
  assert.doesNotMatch(dashboard, /Atualizado às\{" "\}/);
  assert.doesNotMatch(dashboard, /atualização compartilhada às\{" "\}/);
});

test("Vendas por dia names the second row VCG, not Faturável", () => {
  assert.match(dashboard, /sales: dailyChart\(\s*"Comercial",\s*"VCG",/);
  assert.doesNotMatch(dashboard, /sales: dailyChart\(\s*"Comercial",\s*"Faturável"/);
  assert.match(dashboard, /Venda Comercial \+ VCG realizada em cada dia/);
  // Implantações e Termos seguem Serviços e VCG.
  assert.match(dashboard, /implantation: dailyChart\(\s*"Serviços",\s*"VCG",/);
  assert.match(dashboard, /terms: dailyChart\(\s*"Serviços",\s*"VCG",/);
});

test("the Base Faturável × Implantações da VCG table is gone from the screen", () => {
  assert.doesNotMatch(dashboard, /Base Faturável × Implantações da VCG/);
  assert.doesNotMatch(dashboard, /BaseImplantationBridgeTable/);
});
