import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (07/12/2026), com o print da árvore das vendas da Leste (TOTAL DE VENDAS 22 · Venda Outros
// Canais 0 · Venda comercial 0 · Base Faturável 22): "Coloque como Venda VCG e tire outros canais e comercial. Só
// devem aparecer se houver dado". Na Leste a Base Faturável se chama "Venda VCG", e a Venda comercial e a Venda
// Outros Canais só aparecem com dado. A Lagos não muda.

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const [modelSource, viewSource, baseViewSource, dashboard, page, claude] = await Promise.all([
  read("lib/sales-tree.ts"),
  read("components/sales-tree.tsx"),
  read("components/implantation-tree.tsx"),
  read("app/dashboard-client.tsx"),
  read("app/page.tsx"),
  read("CLAUDE.md"),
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
const treeModel = run(modelSource);
const baseView = run(baseViewSource, (name) => (name === "react" ? React : {}));
const { SalesTreeView } = run(viewSource, (name) =>
  name === "@/components/implantation-tree"
    ? baseView
    : name === "react"
      ? React
      : name === "@/lib/sales-tree"
        ? treeModel
        : {},
);
const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const STAGES = [
  { key: "pendingImplantation", label: "Pendente de Implantação", value: 3 },
  { key: "pendingTreatment", label: "Pendente de Tratativa", value: 4 },
  { key: "awaitingBilling", label: "Aguardando faturamento", value: 0 },
];
// O print da Leste: 22 = 0 comercial + 22 VCG + 0 outros canais.
const LESTE = {
  total: 22,
  commercial: 0,
  faturable: { total: 22, billed: 11, social: 4, backlog: 7, stages: STAGES },
  otherChannels: 0,
};

test("Leste: the Base Faturável is called Venda VCG and the empty fronts are not drawn", () => {
  const tree = treeModel.lesteSalesTree(treeModel.buildSalesTree(LESTE));
  assert.equal(tree.faturable.label, "Venda VCG");
  // Só o nome muda: números e conferências são os mesmos.
  assert.equal(tree.total, 22);
  assert.equal(tree.faturable.value, 22);
  assert.equal(tree.consistent, true);
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree, hideEmptyFronts: true }));
  const text = textOf(html);
  assert.match(text, /TOTAL DE VENDAS 22/);
  assert.match(text, /Venda VCG 22/);
  assert.doesNotMatch(text, /Base Faturável/);
  assert.doesNotMatch(html, /data-branch="commercial"/);
  assert.doesNotMatch(html, /data-other-channels/);
  assert.doesNotMatch(text, /Venda comercial|Venda Outros Canais/);
  assert.match(html, /data-branch="faturable"/);
  assert.match(text, /Faturadas 11/);
});

test("Leste: the commercial and other-channel fronts come back when they have data", () => {
  const comDado = treeModel.lesteSalesTree(
    treeModel.buildSalesTree({ ...LESTE, total: 27, commercial: 3, otherChannels: 2 }),
  );
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree: comDado, hideEmptyFronts: true }));
  assert.match(html, /data-branch="commercial"/);
  assert.match(html, /data-other-channels/);
  // Outros canais sem venda, mas com meta: o cartão aparece (ele mostra a meta).
  const comMeta = renderToStaticMarkup(
    React.createElement(SalesTreeView, {
      tree: treeModel.lesteSalesTree(treeModel.buildSalesTree(LESTE)),
      hideEmptyFronts: true,
      otherGoal: 15,
    }),
  );
  assert.match(comMeta, /data-other-channels/);
  assert.doesNotMatch(comMeta, /data-branch="commercial"/);
  assert.deepEqual(
    { ...treeModel.salesTreeFrontsShown(treeModel.buildSalesTree(LESTE), true, 0) },
    { commercial: false, otherChannels: false },
  );
});

test("Lagos keeps the Base Faturável name and always draws the three fronts, even at zero", () => {
  const tree = treeModel.buildSalesTree(LESTE);
  const html = renderToStaticMarkup(React.createElement(SalesTreeView, { tree }));
  const text = textOf(html);
  assert.match(text, /Base Faturável 22/);
  assert.match(html, /data-branch="commercial"/);
  assert.match(html, /data-other-channels/);
  assert.deepEqual(
    { ...treeModel.salesTreeFrontsShown(tree, false, null) },
    { commercial: true, otherChannels: true },
  );
});

test("the dashboard applies the Leste tree only in the Leste, and the docs record it", () => {
  assert.match(
    dashboard,
    /<SalesTreeView\s+tree=\{region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\}[\s\S]{0,120}hideEmptyFronts=\{region === "leste"\}/,
  );
  assert.match(page, /const APP_BUILD = "2026-12-07-leste-arvore-vendas";/);
  assert.match(claude, /Coloque como Venda VCG e tire outros canais e comercial\.\s+Só devem aparecer se houver dado/);
});
