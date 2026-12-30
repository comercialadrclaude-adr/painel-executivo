import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Pedido do usuário (14/10/2026), com os prints da árvore do faturamento da VCG ("Meses anteriores
// 17 · R$ 1.553,07") e da tabela "Faturamento do período por mês de implantação" (jun/26 R$ 30,66;
// "Implantação não localizada" 4 · R$ 133,99): "Vamos fazer uma classificação! Se o valor da
// implantação for menor que R$ 600, entra como Parcela, acima desse valor entra como implantação
// mesmo."
//
// A classe de cada cobrança sai de um limite só (lib/billing-kind.ts), que substituiu a regra antiga
// (menos da metade da mediana das cobranças carregadas). Cada matrícula cai numa classe só, e as duas
// classes somam as matrículas e o valor de cada parte da árvore.

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [kindSource, treeSource, treeViewSource, implViewSource, dashboard, claude] = await Promise.all([
  read("../lib/billing-kind.ts"),
  read("../lib/billing-tree.ts"),
  read("../components/billing-tree.tsx"),
  read("../components/implantation-tree.tsx"),
  read("../app/dashboard-client.tsx"),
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
const kind = run(kindSource);
const { buildBillingTree } = run(treeSource);
const implView = run(implViewSource, (name) => (name === "react" ? React : {}));
const { BillingTreeView } = run(treeViewSource, (name) => (name === "react" ? React : implView));
const plain = (value) => JSON.parse(JSON.stringify(value));
const nbsp = (texto) => texto.replace(/\u00a0/g, " ");
const textOf = (html) => nbsp(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());

test("below R$ 600 is Parcela and from R$ 600 up is Implantação", () => {
  assert.equal(kind.INSTALLMENT_CEILING, 600);
  assert.equal(kind.billingKindOf(0.01), "Parcela");
  assert.equal(kind.billingKindOf(30.66), "Parcela");
  assert.equal(kind.billingKindOf(28.66), "Parcela");
  assert.equal(kind.billingKindOf(599.99), "Parcela");
  // O limite é "menor que R$ 600": R$ 600 já é Implantação.
  assert.equal(kind.billingKindOf(600), "Implantação");
  assert.equal(kind.billingKindOf(1272.96), "Implantação");
  assert.equal(kind.billingKindOf(1471.68), "Implantação");
  // A frente de uma cobrança sem implantação localizada só é creditada à VCG se for parcela.
  assert.equal(kind.isInstallmentValue(599.99), true);
  assert.equal(kind.isInstallmentValue(600), false);
  assert.equal(kind.isInstallmentValue(0), false);
});

test("each matrícula falls in one class, and the two classes add up to the matrículas and the value", () => {
  const partes = plain(
    kind.classifyBilling([
      { connection: "A", value: 30.66 },
      { connection: "B", value: 28.66 },
      { connection: "B", value: 28.66 },
      { connection: "C", value: 1272.96 },
      // Uma matrícula com uma parcela e uma cobrança cheia conta uma vez só, como Implantação.
      { connection: "D", value: 28.66 },
      { connection: "D", value: 1355.76 },
    ]),
  );
  assert.deepEqual(partes.installment, { connections: 2, value: 30.66 + 28.66 * 2 });
  assert.equal(partes.implantation.connections, 2);
  assert.equal(Math.round(partes.implantation.value * 100), Math.round((1272.96 + 28.66 + 1355.76) * 100));
  assert.equal(partes.implantation.connections + partes.installment.connections, 4, "A, B, C e D");
  // Cobrança sem matrícula não conta matrícula (como o número grande), mas o valor entra na classe dele.
  const solta = plain(kind.classifyBilling([{ connection: "", value: 40 }, { connection: "", value: 900 }]));
  assert.deepEqual(solta.installment, { connections: 0, value: 40 });
  assert.deepEqual(solta.implantation, { connections: 0, value: 900 });
  // Nada vira nada.
  assert.deepEqual(plain(kind.classifyBilling([])), plain(kind.EMPTY_KINDS));
});

test("addKinds adds two parts (the total is this month + the other months)", () => {
  const a = kind.classifyBilling([{ connection: "A", value: 1272.96 }]);
  const b = kind.classifyBilling([
    { connection: "B", value: 30.66 },
    { connection: "C", value: 28.66 },
  ]);
  const soma = plain(kind.addKinds(a, b));
  assert.deepEqual(soma.implantation, { connections: 1, value: 1272.96 });
  assert.equal(soma.installment.connections, 2);
  assert.equal(Math.round(soma.installment.value * 100), Math.round((30.66 + 28.66) * 100));
});

const VCG_OUT26 = {
  // 17 matrículas de meses anteriores, todas de parcela (R$ 1.553,07), e 5 implantações cheias neste mês.
  thisMonth: {
    connections: 5,
    value: 6778.8,
    kinds: {
      implantation: { connections: 5, value: 6778.8 },
      installment: { connections: 0, value: 0 },
    },
  },
  otherMonths: {
    connections: 17,
    value: 1553.07,
    kinds: {
      implantation: { connections: 0, value: 0 },
      installment: { connections: 17, value: 1553.07 },
    },
  },
  total: { connections: 22, value: 8331.87 },
};
const SERVICOS = {
  thisMonth: { connections: 12, value: 51788.16 },
  otherMonths: { connections: 5, value: 13778.82 },
  total: { connections: 17, value: 65566.98 },
};

test("the billing tree carries Implantação and Parcela under each part and checks they add up", () => {
  const arvore = plain(buildBillingTree({ services: SERVICOS, vcg: VCG_OUT26, allMonths: false }));
  const vcg = arvore.fronts.find((front) => front.key === "vcg");
  assert.deepEqual(vcg.branches[1].kinds.installment, { connections: 17, value: 1553.07 });
  assert.deepEqual(vcg.branches[0].kinds.implantation, { connections: 5, value: 6778.8 });
  assert.equal(vcg.consistent, true);
  // Sem a abertura (Serviços aqui), a árvore segue como era.
  const servicos = arvore.fronts.find((front) => front.key === "services");
  assert.equal(servicos.branches[0].kinds, undefined);
  assert.equal(servicos.consistent, true);
  assert.equal(arvore.consistent, true);

  // Se Implantação + Parcela não fecham a parte, a árvore diz que não fecha.
  const errada = plain(
    buildBillingTree({
      services: SERVICOS,
      vcg: {
        ...VCG_OUT26,
        otherMonths: {
          ...VCG_OUT26.otherMonths,
          kinds: {
            implantation: { connections: 0, value: 0 },
            installment: { connections: 16, value: 1553.07 },
          },
        },
      },
      allMonths: false,
    }),
  );
  assert.equal(errada.fronts.find((front) => front.key === "vcg").consistent, false);
  assert.equal(errada.consistent, false);
  // Valor que não fecha ao centavo também derruba a verificação.
  const centavo = plain(
    buildBillingTree({
      services: SERVICOS,
      vcg: {
        ...VCG_OUT26,
        otherMonths: {
          ...VCG_OUT26.otherMonths,
          kinds: {
            implantation: { connections: 0, value: 0 },
            installment: { connections: 17, value: 1553.08 },
          },
        },
      },
      allMonths: false,
    }),
  );
  assert.equal(centavo.consistent, false);
});

test("the tree on screen shows Implantação and Parcela under the Valor of each part", () => {
  const html = renderToStaticMarkup(
    React.createElement(BillingTreeView, {
      tree: buildBillingTree({ services: SERVICOS, vcg: VCG_OUT26, allMonths: false }),
    }),
  );
  const texto = textOf(html);
  assert.match(html, /data-billing-kinds="otherMonths"/);
  assert.match(html, /data-billing-kind="installment"/);
  assert.match(html, /data-billing-kind="implantation"/);
  // "Meses anteriores 17 · R$ 1.553,07": as 17 são Parcela, e Implantação fica em zero.
  assert.match(texto, /Parcela 17 · R\$ 1.553,07/);
  assert.match(texto, /Implantação 0 · R\$ 0,00/);
  assert.match(texto, /Implantação 5 · R\$ 6\.778,80/);
  // A árvore de Serviços, sem a abertura, não ganha as linhas.
  assert.equal((html.match(/data-billing-kinds=/g) ?? []).length, 2, "só as duas partes da VCG");
});

test("the dashboard uses the single R$ 600 rule and drops the old median rule", () => {
  assert.match(dashboard, /from "@\/lib\/billing-kind"/);
  assert.match(dashboard, /const isServiceAvulsoInstallment = isInstallmentValue;/);
  assert.doesNotMatch(dashboard, /serviceAvulsoFullCharge/);
  assert.doesNotMatch(dashboard, /serviceAvulsoChargeValues/);
  assert.match(dashboard, /serviceAvulsoInstallmentCeiling: INSTALLMENT_CEILING,/);
  // A classe de cada cobrança do período e a de cada parte da árvore.
  assert.match(dashboard, /kind: billingKindOf\(item\.value\),/);
  assert.match(dashboard, /kinds: classifyBilling\(rows\),/);
  assert.match(dashboard, /kinds: addKinds\(billedThisMonthServices\.kinds, billingFromOtherMonthsServices\.kinds\),/);
  assert.match(dashboard, /kinds: addKinds\(billedThisMonthVcg\.kinds, billingFromOtherMonthsVcg\.kinds\),/);
  // O limite de R$ 600 mora em lib/billing-kind.ts.
  assert.match(kindSource, /export const INSTALLMENT_CEILING = 600;/);
});

test("the table by implantation month opens the matrículas into Implantação and Parcela", () => {
  const tabela = dashboard.slice(
    dashboard.indexOf('title="Faturamento do período por mês de implantação"'),
    dashboard.indexOf("</Panel>", dashboard.indexOf('title="Faturamento do período por mês de implantação"')),
  );
  assert.ok(tabela.length > 0, "a tabela foi encontrada");
  assert.match(tabela, /title="Matrículas com cobrança de R\$ 600 ou mais"\s*>\s*Implantação\s*<\/TableHead>/);
  assert.match(tabela, /title="Matrículas só com cobrança abaixo de R\$ 600"\s*>\s*Parcela\s*<\/TableHead>/);
  assert.match(tabela, /brNumber\(item\.implantations\)/);
  assert.match(tabela, /brNumber\(item\.installments\)/);
  // A linha de total soma as duas colunas.
  assert.match(tabela, /sum \+ item\.implantations/);
  assert.match(tabela, /sum \+ item\.installments/);
  // As duas colunas fecham com as matrículas da linha.
  assert.match(dashboard, /implantations: \[\.\.\.item\.full\.values\(\)\]\.filter\(Boolean\)\.length,/);
  assert.match(dashboard, /installments: \[\.\.\.item\.full\.values\(\)\]\.filter\(\(full\) => !full\)\.length,/);
});

test("the Excel and the Conferências tab carry the classification", () => {
  // Excel das implantações: a coluna "Classificação" diz Parcela ou Implantação do que já foi cobrado.
  assert.match(
    dashboard,
    /Classificação:\s*record\.status === "Faturada" && record\.value > 0\s*\? billingKindOf\(record\.value\)\s*: "",/,
  );
  // Conferências: Implantação + Parcela fecham as matrículas e o valor (em centavos) de cada frente.
  assert.ok(dashboard.includes("`Faturado ${target}: Implantação + Parcela = matrículas`"));
  assert.ok(dashboard.includes("`Faturado ${target}: Implantação + Parcela = valor (em centavos)`"));
});

test("the docs record the R$ 600 classification", () => {
  assert.match(claude, /R\$ 600/);
  assert.match(claude, /Parcela/);
  assert.match(claude, /lib\/billing-kind\.ts/);
});
