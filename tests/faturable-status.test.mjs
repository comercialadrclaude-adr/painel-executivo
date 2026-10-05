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
    "\nglobalThis.__out = { faturableStatus, isProvisionalConnectionNumber, faturableStatusCounts, billedConnectionSet };",
  context,
);
const {
  faturableStatus,
  isProvisionalConnectionNumber,
  faturableStatusCounts,
  billedConnectionSet,
} = context.__out;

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

// Os dois cards da frente Faturável — o da aba de Vendas e o da aba de
// Cadastro - VCG — têm o mesmo rótulo de propósito: contam a mesma coisa em
// populações ligeiramente diferentes. O ícone é o que distingue um do outro.
function cardFaturavel(icone) {
  const posicoes = [];
  for (
    let i = source.indexOf('label="Venda Faturável"');
    i > 0;
    i = source.indexOf('label="Venda Faturável"', i + 1)
  ) {
    posicoes.push(i);
  }
  assert.equal(posicoes.length, 2, "deveria haver dois cards da Venda Faturável");
  const cards = posicoes.map((inicio) => {
    // O card seguinte, no mesmo grid de KPIs, é o fim deste.
    const fim = source.indexOf("\n                <KpiCard", inicio);
    assert.ok(fim > inicio, "o card da Venda Faturável não tem vizinho depois");
    return source.slice(inicio, fim);
  });
  const card = cards.find((texto) => texto.includes(`icon={${icone}}`));
  assert.ok(card, `nenhum card da Venda Faturável usa icon={${icone}}`);
  return card;
}

test("classifies every card's own population, not the neighbour's number", () => {
  // O card de Vendas e o de VCG contam conjuntos ligeiramente diferentes — o
  // de Vendas não passa pelo filtro de dia do Forms. Herdar o número do
  // vizinho faria os dois discordarem no dia em que os conjuntos divergissem.
  assert.match(source, /const vcgSalesStatus = faturableStatusCounts\(\s*faturableKeys,/);

  const vendas = cardFaturavel("Users");
  assert.match(vendas, /value=\{brNumber\(model\.vcgSales\)\}/);
  assert.match(vendas, /brNumber\(model\.vcgSalesStatus\["Faturada"\]\)/);
  assert.match(vendas, /brNumber\(model\.vcgSalesSocialInBacklog\)/);
  assert.match(vendas, /brNumber\(model\.vcgSalesBacklog\)/);

  const vcg = cardFaturavel("CircleDollarSign");
  assert.match(vcg, /value=\{brNumber\(model\.vcgFaturable\)\}/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBilled\)/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableSocialInBacklog\)/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBacklog\)/);
  // Nenhum dos dois pode ler o campo do vizinho.
  assert.ok(!/vcgFaturable/.test(vendas));
  assert.ok(!/vcgSalesStatus/.test(vcg));
});

test("both faturável cards split the total into Faturadas and Backlog, with all the Social inside the Backlog", () => {
  // O número grande é o apurado, que é também o que o Total de vendas soma.
  // O detalhe o abre em duas partes que somam ele: o que já faturou e o
  // Backlog — tudo o que ainda não faturou, INCLUINDO todo o Social, que fica
  // no Backlog até ser tratado (se depois da implantação não faturar, é a aba
  // de Implantações que o leva para Social).
  for (const icone of ["Users", "CircleDollarSign"]) {
    const card = cardFaturavel(icone);
    assert.match(
      card,
      /entra inteiro no Total de vendas/,
      `${icone}: o card não diz que o número grande entra no total`,
    );
    const faturadas = card.indexOf(">Faturadas<");
    const backlog = card.indexOf(">Backlog<");
    assert.ok(faturadas > 0 && backlog > faturadas, `${icone}: ordem do detalhe`);
    // O Social não é mais uma linha à parte, e o rótulo é só "Backlog".
    assert.doesNotMatch(card, /Social · não fatura|Backlog · a faturar/);
    assert.doesNotMatch(card, /Faturável · confirmado|Provisória · a tratar/);
  }
  assert.match(
    source,
    /const vcgFaturableSocialInBacklog =\s*vcgFaturableSocial \+ vcgFaturableSocialPending;/,
  );
  assert.match(
    source,
    /const vcgFaturableBacklog =\s*vcgFaturableConfirmed \+\s*vcgFaturableProvisional \+\s*vcgFaturableNoLookup \+\s*vcgFaturableSocialInBacklog;/,
  );
  assert.match(
    source,
    /const vcgSalesSocialInBacklog =\s*vcgSalesStatus\.Social \+ vcgSalesStatus\["Social a tratar"\];/,
  );
  assert.match(
    source,
    /const vcgSalesBacklog =\s*vcgSalesStatus\["Faturável"\] \+\s*vcgSalesStatus\["Provisória"\] \+\s*vcgSalesStatus\["Sem base de consulta"\] \+\s*vcgSalesSocialInBacklog;/,
  );
  // E a conta fecha: Faturadas + Backlog = total apurado.
  const contagem = faturableStatusCounts(
    [1, 2, 3, 4, 5].map((n) => `2026-09|MAT|10000000${n}`),
    new Map([
      ["100000002", consulta("SOCIAL")],
      ["100000003", consulta("CAD UNICO")],
      ["100000004", consulta("RESIDENCIAL NORMAL")],
      ["100000005", consulta("RESIDENCIAL NORMAL")],
    ]),
    new Set(["100000001"]),
    new Set(["100000005"]),
  );
  const social = contagem.Social + contagem["Social a tratar"];
  const backlog =
    contagem["Faturável"] + contagem["Provisória"] + contagem["Sem base de consulta"] + social;
  assert.equal(contagem.Faturada, 1);
  assert.equal(social, 3);
  assert.equal(backlog, 4);
  assert.equal(contagem.Faturada + backlog, 5);
});

test("the sales card shows the same figure the total adds up", () => {
  // O Total de vendas soma as apuradas, não as confirmadas. Enquanto o número
  // grande do card era o confirmado, 110 + 10 não dava os 141 exibidos ao
  // lado, e a conta só fechava para quem lesse a nota em letra miúda.
  assert.match(source, /const salesTotal = commercial \+ vcgSales;/);

  const card = cardFaturavel("Users");
  assert.match(card, /value=\{brNumber\(model\.vcgSales\)\}/);

  // E o card do total abre a soma em vez de só nomear as parcelas.
  const total = source.slice(
    source.indexOf('label="Total de vendas"\n                  value='),
  );
  assert.match(
    total.slice(0, 400),
    /\$\{brNumber\(model\.commercial\)\} Comercial \+ \$\{brNumber\(model\.vcgSales\)\} Faturável/,
  );
});

// Encontramos matrícula que já tinha parcela lançada no Serviço Avulso
// contando ainda como Faturável, sem sinalização nenhuma disso no painel.
// "Faturada" tem de tirar a matrícula das outras quatro, não somar-se a
// elas — senão a conta do card passa a dar mais que o apurado.
test("puts \"Faturada\" ahead of every other situação, since real billing is ground truth", () => {
  // Já faturada tira a matrícula de onde quer que ela estivesse: provisória
  // de venda, sem base, Social ou ligação provisória.
  assert.equal(faturableStatus("92602642990", undefined, true), "Faturada");
  assert.equal(faturableStatus("103999999", undefined, true), "Faturada");
  assert.equal(
    faturableStatus("103123149", consulta("SOCIAL"), true),
    "Faturada",
  );
  assert.equal(
    faturableStatus(
      "103123149",
      consulta("RESIDENCIAL NORMAL", "PROVISORIA"),
      true,
    ),
    "Faturada",
  );
  assert.equal(
    faturableStatus("103123149", consulta("RESIDENCIAL NORMAL"), true),
    "Faturada",
  );
  // Sem cobrança lançada, cada uma continua na sua situação de sempre.
  assert.equal(
    faturableStatus("103123149", consulta("SOCIAL"), false),
    "Social",
  );
});

test("both faturável cards show a fifth line for what is already billed, without leaking to the neighbour", () => {
  const vendas = cardFaturavel("Users");
  assert.match(vendas, /Faturadas/);
  assert.match(vendas, /brNumber\(model\.vcgSalesStatus\["Faturada"\]\)/);

  const vcg = cardFaturavel("CircleDollarSign");
  assert.match(vcg, /Faturadas/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBilled\)/);

  // Nenhum dos dois lê o campo "já faturada" do vizinho.
  assert.ok(!/vcgFaturableBilled/.test(vendas));
  assert.ok(!/vcgSalesStatus\["Faturada"\]/.test(vcg));
});

test("classifies each record with the billed flag, so a paid matrícula leaves the other four", () => {
  const bloco = source.slice(
    source.indexOf("status: faturableStatus(\n"),
    source.indexOf("consultaSubCategory: consulta?.subCategory"),
  );
  assert.match(bloco, /billedFaturableConnections\.has\(connection\),/);
  // Os dois cards partem do MESMO conjunto de faturadas.
  assert.match(
    source,
    /const billedFaturableConnections = billedConnectionSet\(\s*serviceAvulsoByConnection,\s*billingByFrontConnection,\s*\);/,
  );
  assert.match(
    source,
    /faturableStatusCounts\(\s*faturableKeys,\s*consultaClienteByConnection,\s*billedFaturableConnections,\s*socialFaturableConnections,\s*\)/,
  );
});

test("counts as billed what the Implantações tab counts as billed: Serviço Avulso or Faturamento Implantação", () => {
  // O card olhava só o Serviço Avulso e deixava como "Faturável" matrícula
  // que a aba de Implantações já mostrava como implantação faturada VCG.
  const faturadas = billedConnectionSet(
    new Map([
      ["103121399", 1272.96],
      ["103123072", 0],
    ]),
    new Map([
      ["VCG|103489581", { status: "Faturada", value: 1272.96 }],
      ["Serviços|103140818", { status: "Faturada", value: 900 }],
      ["VCG|103283678", { status: "Não faturada", value: 0 }],
    ]),
  );
  assert.deepEqual(
    [...faturadas].sort(),
    ["103121399", "103140818", "103489581"],
  );

  const contagem = faturableStatusCounts(
    [
      "2026-09|MAT|103121399",
      "2026-08|MAT|103489581",
      "2026-07|MAT|103140818",
      "2026-07|MAT|103283678",
    ],
    new Map([
      ["103283678", { subCategory: "RESIDENCIAL NORMAL", connectionStatus: "ATIVA" }],
    ]),
    faturadas,
    new Set(),
  );
  assert.equal(contagem.Faturada, 3);
  assert.equal(contagem["Faturável"], 1);
});

// O Social que só vem do Cadastro ou da categoria da O.S. ainda não foi
// tratado: conta como Backlog ("Social a tratar") até ser tratado. Se depois da
// implantação a matrícula não faturar, é a aba de Implantações que a leva para
// Social. O Social que o Consulta Cliente confirma continua Social.
test("keeps the Social that only comes from the Cadastro or the O.S. in the Backlog until it is treated", () => {
  assert.equal(
    faturableStatus("103123149", consulta("RESIDENCIAL NORMAL"), false, true),
    "Social a tratar",
  );
  // Vale também sem Consulta Cliente e para a provisória de venda.
  assert.equal(faturableStatus("103999999", undefined, false, true), "Social a tratar");
  assert.equal(faturableStatus("92602642990", undefined, false, true), "Social a tratar");
  // Já faturada continua acima de tudo.
  assert.equal(
    faturableStatus("103123149", consulta("RESIDENCIAL NORMAL"), true, true),
    "Faturada",
  );
  // Quando o Consulta Cliente confirma (Social, Projetos, Cad Único, Baixa
  // Renda), ele foi tratado: é Social, não "a tratar".
  for (const sub of ["SOCIAL", "CAD UNICO", "PROJETOS", "BAIXA RENDA"])
    assert.equal(faturableStatus("103123149", consulta(sub), false, true), "Social", sub);

  const contagem = faturableStatusCounts(
    ["2026-09|MAT|103123149", "2026-09|MAT|103123150", "2026-09|MAT|103123151"],
    new Map([
      ["103123149", consulta("RESIDENCIAL NORMAL")],
      ["103123150", consulta("RESIDENCIAL NORMAL")],
      ["103123151", consulta("SOCIAL")],
    ]),
    new Set(),
    new Set(["103123149", "103123151"]),
  );
  assert.equal(contagem["Social a tratar"], 1);
  assert.equal(contagem.Social, 1);
  assert.equal(contagem["Faturável"], 1);
  // As situações continuam exclusivas e somam o apurado.
  assert.equal(
    Object.values(contagem).reduce((soma, n) => soma + n, 0),
    3,
  );
});

test("both faturável cards say how much of the Backlog is Social, until it is treated", () => {
  for (const icone of ["Users", "CircleDollarSign"]) {
    const card = cardFaturavel(icone);
    assert.match(card, /Social, até serem tratadas/, icone);
  }
  assert.match(cardFaturavel("Users"), /model\.vcgSalesSocialInBacklog/);
  assert.match(cardFaturavel("CircleDollarSign"), /model\.vcgFaturableSocialInBacklog/);
  // O Excel diz o mesmo e descreve a ordem das regras.
  assert.match(source, /Backlog \(inclui todo o Social\)/);
  assert.match(source, /Faturadas \+ Backlog = total/);
  assert.match(source, /Social a tratar \(categoria Social só na O\.S\. ou no Cadastro\)/);
});

test("finds Social in the O.S. category and in the Cadastro", () => {
  const trecho = source.slice(
    source.indexOf("function socialConnectionSet"),
    source.indexOf("function isGenericTermRequester"),
  );
  const ctx = vm.createContext({
    Set,
    norm: (value) =>
      String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim(),
    text: (row, ...keys) => String(keys.map((key) => row[key]).find((value) => value) ?? ""),
    activityFaturableConnection: (row) => String(row["Matrícula"] ?? "").replace(/\D/g, ""),
  });
  vm.runInContext(
    ts.transpileModule(trecho, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
    }).outputText + "\nglobalThis.__social = socialConnectionSet;",
    ctx,
  );
  const social = ctx.__social(
    [
      { "Matrícula": "103140818", Categoria: "Social" },
      { "Matrícula": "103140819", Categoria: "Residencial" },
      { "Matrícula": "", Categoria: "Social" },
    ],
    new Map([
      ["103283678", "SOCIAL"],
      ["103283679", "RESIDENCIAL"],
    ]),
  );
  assert.deepEqual([...social].sort(), ["103140818", "103283678"]);

  // Os dois cards e o Excel partem do MESMO conjunto, montado de todas as
  // O.S. do interior e do Cadastro.
  assert.match(
    source,
    /const socialFaturableConnections = socialConnectionSet\(\s*scopedActivities,\s*cadastroCategoryByConnection,\s*\);/,
  );
  assert.match(source, /socialFaturableConnections\.has\(connection\),/);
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
