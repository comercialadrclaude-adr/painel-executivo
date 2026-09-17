import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Nem todo "faturável" do Forms vira cobrança. Das 29 apuradas em set/26:
// 8 eram Social (não faturam), 12 eram provisórias (não dá para saber antes
// da tratativa) e só 9 eram faturáveis de verdade. As 18 apareciam como
// faturáveis e não apareciam em lugar nenhum como Social ou Backlog.
//
// A classificação cruza a matrícula com o Consulta Cliente, a fotografia da
// base comercial. Este arquivo trava as regras com os casos reais daquele
// arquivo.

const source = await readFile(
  new URL("../app/dashboard-client.tsx", import.meta.url),
  "utf8",
);

const bloco = source.slice(
  source.indexOf("const NON_BILLING_SUB_CATEGORIES"),
  source.indexOf("function isGenericTermRequester"),
);
assert.ok(bloco.includes("faturableStatus"), "trecho não encontrado");

const context = vm.createContext({ Set, Boolean });
vm.runInContext(
  ts.transpileModule(bloco, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.None,
    },
  }).outputText +
    "\nglobalThis.__out = { faturableStatus, isProvisionalConnectionNumber };",
  context,
);
const { faturableStatus, isProvisionalConnectionNumber } = context.__out;

const consulta = (subCategory, connectionStatus = "ATIVA") => ({
  subCategory,
  connectionStatus,
  city: "RIO BONITO",
});

test("sends the sales provisional number to Provisória, whatever else it is", () => {
  // As 9 de set/26: 11 dígitos, começam com 926, não existem na base
  // comercial sob campo nenhum.
  for (const m of [
    "92602642990",
    "92602643649",
    "92602644476",
    "92602645073",
    "92602676648",
    "92602676879",
    "92602723852",
    "92602737828",
    "92602745870",
  ]) {
    assert.equal(isProvisionalConnectionNumber(m), true, m);
    assert.equal(faturableStatus(m, undefined), "Provisória");
  }
  // Uma matrícula real tem 9 dígitos e começa com 1.
  assert.equal(isProvisionalConnectionNumber("103123149"), false);
});

test("treats the four non-billing sub-categories as Social", () => {
  // Os quatro nomes que o negócio trata como Social. Procurar pela palavra
  // "SOCIAL" acharia só o primeiro.
  for (const sub of ["SOCIAL", "CAD UNICO", "PROJETOS", "BAIXA RENDA"])
    assert.equal(faturableStatus("103123149", consulta(sub)), "Social", sub);

  // E as que faturam continuam faturando.
  for (const sub of [
    "RESIDENCIAL NORMAL",
    "COMERCIAL NORMAL",
    "PEQUENO COMERCIO",
    "ENT S FIM LUCRATIVO",
    "PUBLICO MUNICIPAL",
    "INDUSTRIAL NORMAL",
  ])
    assert.equal(faturableStatus("103123149", consulta(sub)), "Faturável", sub);
});

test("puts the exemption ahead of the pending treatment", () => {
  // Uma ligação Social não passa a faturar por ser tratada, então Social vem
  // antes de "provisória". Sem essa ordem, 103491625 e 103491692 — Social e
  // CAD UNICO, ambas com ligação Provisória — sumiriam de Social.
  assert.equal(
    faturableStatus("103491625", consulta("SOCIAL", "PROVISORIA")),
    "Social",
  );
  assert.equal(
    faturableStatus("103491692", consulta("CAD UNICO", "PROVISORIA")),
    "Social",
  );
  // Já uma residencial com ligação provisória fica a tratar.
  assert.equal(
    faturableStatus("103491694", consulta("RESIDENCIAL NORMAL", "PROVISORIA")),
    "Provisória",
  );
});

test("never guesses where the lookup does not reach", () => {
  // Fora das cidades que o Consulta Cliente cobre, a ausência da matrícula
  // não quer dizer que ela não exista — quer dizer que não dá para saber.
  // Chamar isso de faturável seria o erro de hoje; chamar de Social ou
  // Backlog seria inventar.
  assert.equal(faturableStatus("103999999", undefined), "Sem base de consulta");
});

test("reproduces the 29 of set/26: 9 faturáveis, 8 Social, 12 provisórias", () => {
  // Os 29 casos reais do arquivo que originou esta mudança.
  const casos = [
    ["103123149", "SOCIAL", "ATIVA"],
    ["103124658", "RESIDENCIAL NORMAL", "INATIVA"],
    ["103283357", "RESIDENCIAL NORMAL", "ATIVA"],
    ["103283420", "CAD UNICO", "ATIVA"],
    ["103283461", "RESIDENCIAL NORMAL", "ATIVA"],
    ["103471981", "PROJETOS", "ATIVA"],
    ["103490628", "PROJETOS", "ATIVA"],
    ["103491437", "RESIDENCIAL NORMAL", "PROVISORIA"],
    ["103491439", "PROJETOS", "ATIVA"],
    ["103491625", "SOCIAL", "PROVISORIA"],
    ["103491692", "CAD UNICO", "PROVISORIA"],
    ["103491694", "RESIDENCIAL NORMAL", "PROVISORIA"],
    ["103491696", "RESIDENCIAL NORMAL", "PROVISORIA"],
    ["103121399", "RESIDENCIAL NORMAL", "ATIVA"],
    ["103122614", "COMERCIAL NORMAL", "INATIVA"],
    ["103122744", "RESIDENCIAL NORMAL", "INATIVA"],
    ["103123072", "RESIDENCIAL NORMAL", "INATIVA"],
    ["103120161", "SOCIAL", "PROVISORIA"],
    ["103123145", "RESIDENCIAL NORMAL", "ATIVA"],
    ["103123146", "RESIDENCIAL NORMAL", "INATIVA"],
    ...[
      "92602745870", "92602642990", "92602643649", "92602644476",
      "92602645073", "92602676648", "92602676879", "92602723852",
      "92602737828",
    ].map((m) => [m, null, null]),
  ];

  const contagem = { Faturável: 0, Social: 0, Provisória: 0, "Sem base de consulta": 0 };
  for (const [matricula, sub, situacao] of casos)
    contagem[faturableStatus(matricula, sub ? consulta(sub, situacao) : undefined)] += 1;

  assert.deepEqual(contagem, {
    Faturável: 9,
    Social: 8,
    Provisória: 12,
    "Sem base de consulta": 0,
  });
  // E as quatro somam as 29 apuradas, que é o que o card promete.
  assert.equal(
    Object.values(contagem).reduce((soma, n) => soma + n, 0),
    casos.length,
  );
});

test("recognises the Consulta Cliente folder by its columns", () => {
  const bloco = source.slice(
    source.indexOf("function classifyRows"),
    source.indexOf("function resolveTermSourceKind"),
  );
  // Pelas colunas, como todas as outras bases: o nome do arquivo pode mudar.
  assert.match(bloco, /has\("N° da Ligação", "N da Ligacao"\)/);
  assert.match(bloco, /has\("Situação da Ligação", "Situacao da Ligacao"\)/);
  assert.match(bloco, /has\("Sub-Categoria", "Sub Categoria"\)/);
  assert.match(bloco, /return "Consulta Cliente";/);
  // Antes de Cadastro, que é a regra mais frouxa das duas.
  assert.ok(
    bloco.indexOf('return "Consulta Cliente"') <
      bloco.indexOf('return "Cadastro"'),
  );
});

test("keeps the two columns the lookup depends on, and bumps the parser", () => {
  // normalizedRow descarta toda coluna fora desta lista. Sem as duas, o
  // cruzamento leria linhas vazias e classificaria tudo como sem base.
  assert.match(source, /"SITUACAO DA LIGACAO", "SUB CATEGORIA",/);
  // E sem subir a versão, quem já tem a pasta em cache continuaria sem elas.
  assert.ok(
    Number(source.match(/const PARSER_VERSION = (\d+);/)[1]) >= 18,
    "PARSER_VERSION não pode ficar abaixo de 18",
  );
});

test("classifies every card's own population, not the neighbour's number", () => {
  // O card de Vendas e o de VCG contam conjuntos ligeiramente diferentes — o
  // de Vendas não passa pelo filtro de dia do Forms. Herdar o número do
  // vizinho faria os dois discordarem no dia em que os conjuntos divergissem.
  assert.match(source, /const vcgSalesStatus = faturableStatusCounts\(\s*faturableKeys,/);

  const inicio = source.indexOf('label="Venda Faturável"');
  assert.ok(inicio > 0, "o card da frente Faturável na aba de Vendas sumiu");
  const card = source.slice(inicio, source.indexOf("icon={Users}", inicio));
  assert.match(card, /value=\{brNumber\(model\.vcgSales\)\}/);
  assert.match(card, /brNumber\(model\.vcgSalesStatus\["Faturável"\]\)/);
  assert.match(card, /brNumber\(model\.vcgSalesStatus\.Social\)/);
  assert.match(card, /brNumber\(model\.vcgSalesStatus\["Provisória"\]\)/);
  // O card de VCG continua medindo cobrança, e por isso continua abrindo o
  // confirmado no número grande — mas a partir do seu próprio conjunto.
  assert.match(source, /value=\{brNumber\(model\.vcgFaturableConfirmed\)\}/);
  assert.match(source, /de \$\{brNumber\(model\.vcgFaturable\)\} apuradas/);
});

test("the sales card shows the same figure the total adds up", () => {
  // O Total de vendas soma as apuradas, não as confirmadas. Enquanto o número
  // grande do card era o confirmado, 110 + 10 não dava os 141 exibidos ao
  // lado, e a conta só fechava para quem lesse a nota em letra miúda.
  assert.match(source, /const salesTotal = commercial \+ vcgSales;/);

  const inicio = source.indexOf('label="Venda Faturável"');
  const card = source.slice(inicio, source.indexOf("icon={Users}", inicio));
  assert.match(card, /value=\{brNumber\(model\.vcgSales\)\}/);
  assert.match(card, /entra inteiro no Total de vendas/);

  // E o card do total abre a soma em vez de só nomear as parcelas.
  const total = source.slice(
    source.indexOf('label="Total de vendas"\n                  value='),
  );
  assert.match(
    total.slice(0, 400),
    /\$\{brNumber\(model\.commercial\)\} Comercial \+ \$\{brNumber\(model\.vcgSales\)\} Faturável/,
  );
});

test("reads the matrícula out of the key, and admits when there is none", () => {
  const contador = source.slice(
    source.indexOf("function faturableStatusCounts"),
    source.indexOf("function isGenericTermRequester"),
  );
  assert.match(contador, /key\.includes\("\|MAT\|"\) \? key\.split\("\|MAT\|"\)\[1\] : ""/);
  // Sem matrícula não há o que consultar. A chave vazia cai em "Sem base de
  // consulta" pela própria regra, que é a resposta honesta.
  assert.equal(faturableStatus("", undefined), "Sem base de consulta");
});
