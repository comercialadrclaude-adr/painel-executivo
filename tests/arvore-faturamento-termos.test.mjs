import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (09/10/2026), com o print da aba Termos: "Vamos colocar o faturamento de
// termos em formato de árvore também". Os dois cards do painel "Faturamento dos termos"
// (Aplicados no período e já faturados; Faturamento ocorrido no período) viram duas árvores no
// mesmo desenho da árvore do faturamento das implantações.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const dashboard = await read("../app/dashboard-client.tsx");
const modelSource = await read("../lib/term-billing-tree.ts");
const implViewSource = await read("../components/implantation-tree.tsx");
const billingViewSource = await read("../components/billing-tree.tsx");
const termViewSource = await read("../components/term-billing-tree.tsx");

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
const { buildTermBillingTrees } = run(modelSource);
const implView = run(implViewSource, (name) => (name === "react" ? React : {}));
const billingView = run(billingViewSource, (name) => (name === "react" ? React : implView));
const { TermBillingTreeView } = run(termViewSource, (name) => (name === "react" ? React : billingView));
const plain = (value) => JSON.parse(JSON.stringify(value));
const brl = (value) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Os números do print de out/26.
const OUT26 = {
  appliedAndBilled: { count: 2, value: 21430.92, sameMonth: 2, otherMonth: 0, withoutDate: 0 },
  billedInPeriod: {
    count: 48,
    value: 169792.17,
    sameMonth: { count: 2, value: 21430.92 },
    earlierMonths: { count: 46, value: 148361.25 },
    withoutApplication: { count: 0, value: 0 },
  },
};

test("the tree of what was applied in the period and already billed has the same month and the other month", () => {
  const { appliedAndBilled } = plain(buildTermBillingTrees(OUT26));
  assert.equal(appliedAndBilled.label, "Aplicados no período e já faturados");
  assert.deepEqual(appliedAndBilled.total, { count: 2, value: 21430.92 });
  assert.deepEqual(appliedAndBilled.branches.map((b) => [b.label, b.count, b.value]), [
    ["Mesmo mês", 2, null],
    ["Outro mês", 0, null],
  ]);
  assert.equal(appliedAndBilled.consistent, true);
});

test("the tree of the billing in the period has applied in the own month and in earlier months, each with its value", () => {
  const { billedInPeriod } = plain(buildTermBillingTrees(OUT26));
  assert.equal(billedInPeriod.label, "Faturamento ocorrido no período");
  assert.deepEqual(billedInPeriod.total, { count: 48, value: 169792.17 });
  assert.deepEqual(billedInPeriod.branches.map((b) => [b.label, b.count, b.value]), [
    ["Aplicados no próprio mês", 2, 21430.92],
    ["Aplicados em meses anteriores", 46, 148361.25],
  ]);
  // 2 + 46 = 48 e R$ 21.430,92 + R$ 148.361,25 = R$ 169.792,17, ao centavo.
  assert.equal(billedInPeriod.consistent, true);
  assert.equal(buildTermBillingTrees(OUT26).consistent, true);
});

test("the 'without date' part only shows up when there is some, and the trees say when they do not add up", () => {
  const com = plain(
    buildTermBillingTrees({
      appliedAndBilled: { ...OUT26.appliedAndBilled, count: 3, withoutDate: 1 },
      billedInPeriod: {
        ...OUT26.billedInPeriod,
        count: 49,
        value: 169792.17 + 100,
        withoutApplication: { count: 1, value: 100 },
      },
    }),
  );
  assert.deepEqual(com.appliedAndBilled.branches.map((b) => [b.key, b.count]), [["sameMonth", 2], ["otherMonth", 0], ["withoutDate", 1]]);
  assert.deepEqual(com.billedInPeriod.branches.map((b) => b.key), ["sameMonth", "earlierMonths", "withoutDate"]);
  assert.equal(com.consistent, true);
  // Sem nada "sem data", a parte nem aparece (como no card antigo).
  assert.equal(plain(buildTermBillingTrees(OUT26)).billedInPeriod.branches.length, 2);
  // Uma parte a menos na quantidade ou um centavo a mais no valor: a árvore avisa.
  const menos = buildTermBillingTrees({ ...OUT26, appliedAndBilled: { ...OUT26.appliedAndBilled, count: 3 } });
  assert.equal(menos.appliedAndBilled.consistent, false);
  assert.equal(menos.consistent, false);
  const centavo = buildTermBillingTrees({
    ...OUT26,
    billedInPeriod: { ...OUT26.billedInPeriod, value: 56597.4 },
  });
  assert.equal(centavo.billedInPeriod.consistent, false);
});

test("draws both trees like the billing tree of the implantations", () => {
  const trees = buildTermBillingTrees(OUT26);
  const verde = renderToStaticMarkup(React.createElement(TermBillingTreeView, { tree: trees.appliedAndBilled }));
  const azul = renderToStaticMarkup(React.createElement(TermBillingTreeView, { tree: trees.billedInPeriod }));
  assert.match(verde, /data-term-billing-tree="appliedAndBilled"/);
  assert.match(azul, /data-term-billing-tree="billedInPeriod"/);
  assert.match(verde, /Aplicados no período e já faturados/);
  assert.match(azul, /Faturamento ocorrido no período/);
  // O total de cada árvore: quantidade e valor, como no card.
  assert.ok(verde.includes(brl(21430.92)));
  assert.ok(azul.includes(brl(169792.17)));
  for (const numero of [">2<", ">0<"]) assert.ok(verde.includes(numero), numero);
  for (const numero of [">48<", ">2<", ">46<"]) assert.ok(azul.includes(numero), numero);
  // O faturamento ocorrido mostra o valor de cada parte; a coorte aplicada só tem o valor total.
  assert.equal((azul.match(/>Valor</g) ?? []).length, 2);
  assert.ok(azul.includes(brl(148361.25)));
  assert.equal((verde.match(/>Valor</g) ?? []).length, 0);
  assert.match(verde, />Mesmo mês</);
  assert.match(verde, />Outro mês</);
  assert.match(azul, />Aplicados no próprio mês</);
  assert.match(azul, />Aplicados em meses anteriores</);
});

test("the Termos tab shows the billing tree in the place of the cards, keeping the caption and the cycle line", () => {
  const inicio = dashboard.indexOf('title="Faturamento dos termos"');
  const painel = dashboard.slice(inicio, dashboard.indexOf("</Panel>", inicio));
  // Pedido do usuário, 14/10/2026: "Retire esse aplicados no periodo e já faturados pois já temos a
  // informação na árvore de baixo". Só a árvore "Faturamento ocorrido no período" fica na tela; a
  // conta da outra (model.termBillingTrees.appliedAndBilled) e a verificação da aba Conferências
  // continuam.
  assert.doesNotMatch(painel, /<TermBillingTreeView\s+tree=\{model\.termBillingTrees\.appliedAndBilled\}/);
  assert.equal((painel.match(/<TermBillingTreeView/g) ?? []).length, 1, "só uma árvore na tela");
  assert.match(painel, /<TermBillingTreeView\s+tree=\{model\.termBillingTrees\.billedInPeriod\}/);
  assert.doesNotMatch(painel, /Aplicados em \$\{periodLabel\} · em que mês saiu o faturamento/);
  assert.doesNotMatch(painel, /em que mês saiu o faturamento/);
  // (O card "Total faturado de termos", de 14/10/2026, também lê billedInPeriod, no topo.)
  assert.ok(
    painel.indexOf("<TermBilledTotalCard") < painel.indexOf("<TermBillingTreeView"),
    "o card total vem antes da árvore",
  );
  // Os cards antigos saíram.
  assert.doesNotMatch(painel, /rounded-2xl border border-emerald-200 bg-emerald-50\/80/);
  assert.doesNotMatch(painel, /model\.termBilledAppliedSameMonth/);
  // A legenda que diz qual eixo a árvore fixa e a linha do ciclo 21 a 20 continuam.
  assert.match(painel, /de que mês veio a aplicação/);
  assert.match(painel, /No ciclo 21 a 20 ·/);
  assert.match(painel, /model\.termCycleBilledInPeriod/);
  // A árvore diz quando as partes não somam o total.
  assert.match(painel, /data-term-billing-tree-check/);
  // A conta da coorte aplicada continua no modelo (a Conferências a confere).
  assert.match(dashboard, /appliedAndBilled: \{/);
});

test("the trees read the same numbers as the cards and the Conferências checks them", () => {
  // Os números do faturamento ocorrido: contagem e valor de cada parte, da mesma passada.
  assert.match(dashboard, /termBilledAppliedSameMonthValue \+= item\.value;/);
  assert.match(dashboard, /termBilledWithoutApplicationValue \+= item\.value;/);
  assert.match(
    dashboard,
    /buildTermBillingTrees\(\{\s*appliedAndBilled: \{\s*count: termDashboardNegotiated\.length,\s*value: termDashboardAppliedBilledValue,/,
  );
  assert.match(dashboard, /value: termDashboardNegotiatedValue,/);
  // A aba Conferências confere a coorte aplicada e o valor do faturamento ocorrido.
  assert.ok(dashboard.includes('indicator: "Termos aplicados e já faturados: mesmo mês + outro mês + sem data"'));
  assert.ok(dashboard.includes('indicator: "Valor do faturamento de termos no período (em centavos)"'));
});
