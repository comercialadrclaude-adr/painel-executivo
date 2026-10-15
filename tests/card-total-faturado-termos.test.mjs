import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (14/10/2026), com o print do painel "Faturamento dos termos": "Coloque um card
// total faturado juntando tudo. Os do mês e os de outros meses."
//
// O card fica no topo do painel, antes das duas árvores: o valor total faturado no período em
// destaque, a quantidade de termos faturados e, embaixo e menores, os aplicados no próprio mês e
// os aplicados em meses anteriores (e os sem data de aplicação, só quando existem). Não calcula
// nada: lê a árvore "Faturamento ocorrido no período", cujo total é o do card "Termos faturados no
// mês" do Resumo e o do PDF.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [dashboard, modelSource, implViewSource, billingViewSource, cardSource, claude] = await Promise.all([
  read("../app/dashboard-client.tsx"),
  read("../lib/term-billing-tree.ts"),
  read("../components/implantation-tree.tsx"),
  read("../components/billing-tree.tsx"),
  read("../components/term-billed-total-card.tsx"),
  read("../CLAUDE.md"),
]);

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
const { TermBilledTotalCard } = run(cardSource, (name) =>
  name === "@/components/billing-tree" ? billingView : name === "@/components/implantation-tree" ? implView : {},
);
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const nbsp = (texto) => texto.replace(/ /g, " ");

// Os números do print de out/26: 74 termos faturados, R$ 208.670,28 = 6 aplicados no próprio mês
// (R$ 11.625,74) + 68 aplicados em meses anteriores (R$ 197.044,54).
const OUT26 = {
  appliedAndBilled: { count: 7, value: 12112.1, sameMonth: 6, otherMonth: 1, withoutDate: 0 },
  billedInPeriod: {
    count: 74,
    value: 208670.28,
    sameMonth: { count: 6, value: 11625.74 },
    earlierMonths: { count: 68, value: 197044.54 },
    withoutApplication: { count: 0, value: 0 },
  },
};
const render = (input, periodText = "out/26") =>
  renderToStaticMarkup(
    React.createElement(TermBilledTotalCard, {
      tree: buildTermBillingTrees(input).billedInPeriod,
      periodText,
    }),
  );

test("shows the total billed in highlight, the number of terms and the two parts that add up to it", () => {
  const html = render(OUT26);
  const texto = nbsp(textOf(html));
  // A ordem de leitura: título, legenda, valor grande, quantidade, e as partes embaixo.
  const ordem = [
    "Total faturado de termos",
    "Faturado em out/26 · aplicados no próprio mês + aplicados em meses anteriores",
    "R$ 208.670,28",
    "74 termos faturados",
    "Aplicados no próprio mês 6 · R$ 11.625,74",
    "Aplicados em meses anteriores 68 · R$ 197.044,54",
  ].map((parte) => texto.indexOf(parte));
  assert.ok(ordem.every((posicao) => posicao >= 0), `partes do card: ${JSON.stringify(ordem)}`);
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "a ordem de leitura");
  // O valor total é o número grande (3xl/4xl) e as partes ficam menores (sm), com a quantidade antes do valor.
  assert.match(html, /text-3xl[^"]*sm:text-4xl[^>]*>R\$\s208\.670,28</);
  assert.match(html, /data-term-billed-highlight/);
  assert.match(html, /data-term-billed-part="sameMonth"/);
  assert.match(html, /data-term-billed-part="earlierMonths"/);
  // As partes somam o total, em quantidade e em valor (ao centavo).
  assert.equal(6 + 68, 74);
  assert.equal(Math.round((11625.74 + 197044.54) * 100), Math.round(208670.28 * 100));
});

test("each part is one block, with its label over its own quantity and value, never value beside the neighbour's label", () => {
  // Pedido do usuário (15/10/2026), com o print do card em out/26: "Essa informação está conflitante!
  // Afinal, foram 9 de meses anteriores ou 68?". Os números estavam certos (9 + 68 = 77 e
  // R$ 18.241,32 + R$ 197.044,54 = R$ 215.285,86), mas cada parte era uma linha com o rótulo na ponta
  // esquerda e o valor na direita (justify-between): o "9 · R$ 18.241,32" da primeira ficava colado
  // no rótulo "Aplicados em meses anteriores" da segunda e parecia ser dele.
  const html = render(OUT26);
  // Rótulo em cima, quantidade e valor dela logo embaixo, no mesmo bloco.
  assert.match(
    html,
    /data-term-billed-part="sameMonth"[^>]*><p[^>]*>Aplicados no próprio mês<\/p><p[^>]*>6 · R\$\s11\.625,74<\/p><\/li>/,
  );
  assert.match(
    html,
    /data-term-billed-part="earlierMonths"[^>]*><p[^>]*>Aplicados em meses anteriores<\/p><p[^>]*>68 · R\$\s197\.044,54<\/p><\/li>/,
  );
  // Nenhuma parte volta a espalhar rótulo e valor pelas pontas da linha, e cada bloco tem a sua barra.
  assert.doesNotMatch(cardSource, /justify-between gap-3 text-sm/);
  const partes = html.slice(html.indexOf("<ul"), html.indexOf("</ul>"));
  assert.doesNotMatch(partes, /justify-between/);
  assert.equal((partes.match(/border-l-2/g) ?? []).length, 2, "uma barra por parte");
  // Os números do print de out/26 continuam fechando: as partes somam o total, em quantidade e em valor.
  const out = JSON.parse(JSON.stringify(buildTermBillingTrees({
    ...OUT26,
    billedInPeriod: {
      count: 77,
      value: 215285.86,
      sameMonth: { count: 9, value: 18241.32 },
      earlierMonths: { count: 68, value: 197044.54 },
      withoutApplication: { count: 0, value: 0 },
    },
  }).billedInPeriod));
  assert.equal(out.consistent, true);
  const texto = nbsp(textOf(render({
    ...OUT26,
    billedInPeriod: {
      count: 77,
      value: 215285.86,
      sameMonth: { count: 9, value: 18241.32 },
      earlierMonths: { count: 68, value: 197044.54 },
      withoutApplication: { count: 0, value: 0 },
    },
  })));
  assert.match(texto, /Aplicados no próprio mês 9 · R\$ 18\.241,32/);
  assert.match(texto, /Aplicados em meses anteriores 68 · R\$ 197\.044,54/);
  assert.match(texto, /R\$ 215\.285,86 77 termos faturados/);
});

test("the card reads the same tree as the panel, so its total is the one of the Termos faturados no mês card and the PDF", () => {
  const { billedInPeriod } = JSON.parse(JSON.stringify(buildTermBillingTrees(OUT26)));
  assert.deepEqual(billedInPeriod.total, { count: 74, value: 208670.28 });
  assert.equal(billedInPeriod.consistent, true);
  // No modelo, essa árvore é montada com os números dos cards (nenhum com fonte própria).
  assert.match(
    dashboard,
    /billedInPeriod: \{\s*count: termDashboardBilledInPeriod,\s*value: termDashboardNegotiatedValue,/,
  );
  // E o Resumo e o PDF mostram esse mesmo total.
  assert.match(dashboard, /value=\{brCurrency\(model\.termDashboardNegotiatedValue\)\}/);
  assert.match(dashboard, /termsValue: model\.termDashboardNegotiatedValue,/);
});

test("the part without application date only shows up when it exists, and it still adds up", () => {
  const semData = render({
    ...OUT26,
    billedInPeriod: {
      count: 76,
      value: 209000.28,
      sameMonth: { count: 6, value: 11625.74 },
      earlierMonths: { count: 68, value: 197044.54 },
      withoutApplication: { count: 2, value: 330 },
    },
  });
  const texto = nbsp(textOf(semData));
  assert.match(texto, /76 termos faturados/);
  assert.match(texto, /Sem data de aplicação localizada 2 · R\$ 330,00/);
  assert.match(semData, /data-term-billed-part="withoutDate"/);
  // Sem ela, não aparece.
  assert.doesNotMatch(render(OUT26), /withoutDate|Sem data de aplicação/);
});

test("says termo (singular) for one and does not invent a value when a part has none", () => {
  const um = render({
    ...OUT26,
    billedInPeriod: {
      count: 1,
      value: 1500,
      sameMonth: { count: 1, value: 1500 },
      earlierMonths: { count: 0, value: 0 },
      withoutApplication: { count: 0, value: 0 },
    },
  });
  assert.match(textOf(um), /1 termo faturado/);
  assert.doesNotMatch(textOf(um), /1 termos/);
  // Mês sem faturamento: zero em tudo, sem quebrar.
  const zero = render({
    ...OUT26,
    billedInPeriod: {
      count: 0,
      value: 0,
      sameMonth: { count: 0, value: 0 },
      earlierMonths: { count: 0, value: 0 },
      withoutApplication: { count: 0, value: 0 },
    },
  });
  assert.match(nbsp(textOf(zero)), /R\$ 0,00/);
  assert.match(textOf(zero), /0 termos faturados/);
  // Uma parte sem valor no modelo (a coorte aplicada) mostra só a quantidade.
  const semValor = renderToStaticMarkup(
    React.createElement(TermBilledTotalCard, {
      tree: buildTermBillingTrees(OUT26).appliedAndBilled,
      periodText: "out/26",
    }),
  );
  assert.doesNotMatch(nbsp(textOf(semValor)), /Mesmo mês 6 · R\$/);
  assert.match(textOf(semValor), /Mesmo mês 6/);
});

test("the Termos tab puts the card at the top of the Faturamento dos termos panel, before the tree", () => {
  const painel = dashboard.slice(
    dashboard.indexOf('title="Faturamento dos termos"'),
    dashboard.indexOf('aria-labelledby="terms-status-title"'),
  );
  assert.ok(painel.length > 0, "o painel foi encontrado");
  const card = painel.indexOf("<TermBilledTotalCard");
  const arvores = painel.indexOf("data-term-billing-trees");
  assert.ok(card > 0 && arvores > card, "o card vem antes da árvore");
  assert.match(
    painel,
    /<TermBilledTotalCard\s+tree=\{model\.termBillingTrees\.billedInPeriod\}\s+periodText=\{periodLabel\}\s*\/>/,
  );
  // A árvore "Aplicados no período e já faturados" saiu da tela (14/10/2026); fica a do faturamento
  // ocorrido, a linha do ciclo 21 a 20 e a conferência.
  assert.doesNotMatch(painel, /tree=\{model\.termBillingTrees\.appliedAndBilled\}/);
  assert.match(painel, /<TermBillingTreeView\s+tree=\{model\.termBillingTrees\.billedInPeriod\}/);
  assert.match(painel, /No ciclo 21 a 20/);
  assert.match(painel, /data-term-billing-tree-check/);
  // O card não tem número próprio: tudo vem da árvore.
  assert.doesNotMatch(cardSource, /termDashboard|model\./);
});

test("the docs record the card", () => {
  assert.match(claude, /Total faturado de termos/);
});
