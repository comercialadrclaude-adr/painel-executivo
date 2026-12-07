import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Os cards de Implantação mostravam só o total: 45 faturadas, 32 Social, 3 de
// Backlog, 43 sem cadastro. Quem precisava saber quanto disso era Serviços e
// quanto era VCG tinha de rolar até o painel de baixo — e lá os números vêm
// acompanhados de valor, que é outra pergunta.
//
// Agora cada card abre na repartição. Este arquivo trava o que faz essa
// repartição ser confiável: Serviços e VCG são os DOIS únicos valores de
// `front`, então as duas linhas somam o número grande do card. Sempre.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("      realizedBillingMetrics = (records"),
  source.indexOf("      realizedBilledValue ="),
);
assert.ok(bloco.includes("realizedBillingVcg"), "trecho não encontrado");
// A contagem de cada situação mora numa função pura, usada pelo trecho acima.
const contagem = source.slice(
  source.indexOf("function countImplantationSituations("),
  source.indexOf("function isNonBillableConnection("),
);
assert.ok(contagem.includes("withoutRegistration"), "contagem não encontrada");

function calcular(registros) {
  const context = vm.createContext({
    realizedBillingRecords: registros,
    // Uma parcela de 48x é faturamento, mas não é cobrança cheia; aqui só
    // precisa existir para o trecho rodar.
    isServiceAvulsoInstallment: (value) => value > 0 && value < 100,
  });
  // O trecho é um pedaço de uma lista `const a = ..., b = ...`: entra sem o
  // `const` e termina em vírgula. Aqui ele vira uma declaração completa.
  vm.runInContext(
    ts.transpileModule(contagem + "\nconst " + bloco.trimEnd().replace(/,$/, ";"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.None,
      },
    }).outputText +
      "\nglobalThis.__out = { realizedBillingTotal, realizedBillingServices," +
      " realizedBillingVcg };",
    context,
  );
  return context.__out;
}

function registro(front, status, value = 0) {
  return { front, status, value };
}

const BASE = [
  registro("Serviços", "Faturada", 1200),
  registro("Serviços", "Faturada", 800),
  registro("Serviços", "Não faturada — Social"),
  registro("Serviços", "Backlog"),
  registro("Serviços", "Clientes sem cadastro"),
  registro("VCG", "Faturada", 500),
  registro("VCG", "Não faturada — Social"),
  registro("VCG", "Não faturada — Social"),
  registro("VCG", "Clientes sem cadastro"),
  // Faturada só por parcela: conta como faturada, mas fica destacada à parte.
  registro("VCG", "Faturada", 30.66),
];

const SITUACOES = ["billed", "social", "backlog", "withoutRegistration"];

test("splits every situation into exactly Serviços plus VCG", () => {
  const r = calcular(BASE);
  for (const situacao of SITUACOES)
    assert.equal(
      r.realizedBillingServices[situacao] + r.realizedBillingVcg[situacao],
      r.realizedBillingTotal[situacao],
      `${situacao} não fecha`,
    );

  // Quatro faturadas: duas de Serviços e duas de VCG, uma delas só em parcela.
  assert.equal(r.realizedBillingTotal.billed, 4);
  assert.equal(r.realizedBillingServices.billed, 2);
  assert.equal(r.realizedBillingVcg.billed, 2);
  assert.equal(r.realizedBillingServices.backlog, 1);
  assert.equal(r.realizedBillingVcg.backlog, 0);
});

test("adds up the money by front too", () => {
  const r = calcular(BASE);
  assert.equal(
    r.realizedBillingServices.value + r.realizedBillingVcg.value,
    r.realizedBillingTotal.value,
  );
  assert.equal(r.realizedBillingServices.value, 2000);
  // A parcela de 48x entra no valor da frente, e aparece destacada.
  assert.equal(r.realizedBillingVcg.value, 530.66);
  assert.equal(r.realizedBillingVcg.billedByInstallment, 1);
  assert.equal(r.realizedBillingServices.billedByInstallment, 0);
});

test("shows a zero instead of hiding a front that has nothing", () => {
  const r = calcular([registro("Serviços", "Backlog")]);
  assert.equal(r.realizedBillingVcg.backlog, 0);
  assert.equal(r.realizedBillingServices.backlog, 1);
  // A soma continua fechando mesmo com uma frente vazia.
  assert.equal(
    r.realizedBillingServices.backlog + r.realizedBillingVcg.backlog,
    r.realizedBillingTotal.backlog,
  );
});

test("stands at zero on every front when there is nothing finalizado", () => {
  const r = calcular([]);
  for (const situacao of SITUACOES) {
    assert.equal(r.realizedBillingTotal[situacao], 0);
    assert.equal(r.realizedBillingServices[situacao], 0);
    assert.equal(r.realizedBillingVcg[situacao], 0);
  }
});

test("opens the four cards into the split, with one component for all of them", () => {
  const inicio = source.indexOf('aria-labelledby="implantation-section-title"');
  const secao = source.slice(inicio, source.indexOf("<div className=\"grid gap-5\">", inicio));

  for (const [situacao, quantos] of [
    ["billed", 1],
    ["social", 1],
    ["backlog", 1],
    ["withoutRegistration", 1],
  ]) {
    assert.equal(
      secao.split(`services={model.realizedBillingServices.${situacao}}`).length - 1,
      quantos,
      `${situacao} deveria abrir em Serviços uma única vez`,
    );
    assert.match(
      secao,
      new RegExp(`vcg=\\{model\\.realizedBillingVcg\\.${situacao}\\}`),
    );
  }

  // Um componente só, e não quatro blocos de JSX repetidos: a repartição tem
  // de ficar igual nos quatro cards.
  assert.match(source, /function FrontSplit\(\{/);
  assert.equal(secao.split("<FrontSplit").length - 1, 4);
});

test("keeps the front colours the tab already uses everywhere", () => {
  const componente = source.slice(
    source.indexOf("function FrontSplit({"),
    source.indexOf("function Panel({"),
  );
  // Azul para Serviços, verde para VCG — as mesmas cores dos cards de
  // Implantação Serviços e Implantação VCG logo acima.
  assert.match(componente, /Serviços<\/span>\s*<span className="shrink-0 font-bold text-\[#102840\]/);
  assert.match(componente, /VCG<\/span>\s*<span className="shrink-0 font-bold text-emerald-700/);
});
