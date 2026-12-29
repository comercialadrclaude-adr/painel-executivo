import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Nem todo "faturável" do Forms vira cobrança, e cada matrícula cai em
// exatamente uma situação: Social, Faturada, Provisória, Sem base de consulta ou
// Faturável (as três últimas são o Backlog).
//
// Social é a MESMA regra das Implantações (pedido do usuário, 05/10/2026, para a
// árvore de vendas bater com a de implantação): a sub-categoria do Consulta
// Cliente (Social, Cad Único, Projetos, Baixa Renda) ou a categoria Social da
// O.S. ou do Cadastro. Social vem antes de Faturada: a matrícula Social que já
// tem cobrança conta só como Social.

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

test("treats the four non-billing sub-categories of the Consulta Cliente as Social", () => {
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
  // Uma ligação Social não passa a faturar por ser tratada, então Social vem
  // antes de "provisória".
  assert.equal(faturableStatus("103491625", consulta("SOCIAL", "PROVISORIA")), "Social");
  assert.equal(faturableStatus("103491692", consulta("CAD UNICO", "PROVISORIA")), "Social");
  // Já uma residencial com ligação provisória fica a tratar.
  assert.equal(faturableStatus("103491694", consulta("RESIDENCIAL NORMAL", "PROVISORIA")), "Provisória");
});

test("is Social too when only the O.S. or the Cadastro says Social, and Social comes before Faturada", () => {
  // O quarto argumento é a categoria Social da O.S. ou do Cadastro.
  assert.equal(faturableStatus("103123149", consulta("RESIDENCIAL NORMAL"), false, true), "Social");
  assert.equal(faturableStatus("103999999", undefined, false, true), "Social");
  assert.equal(faturableStatus("92602642990", undefined, false, true), "Social");
  // A matrícula Social que já tem cobrança conta só como Social, como nas Implantações.
  assert.equal(faturableStatus("103123145", consulta("SOCIAL"), true), "Social");
  assert.equal(faturableStatus("103123145", consulta("RESIDENCIAL NORMAL"), true, true), "Social");
  // Sem Social, a cobrança faz a Faturada.
  assert.equal(faturableStatus("103123145", consulta("RESIDENCIAL NORMAL"), true, false), "Faturada");
});

test("never guesses where the lookup does not reach", () => {
  // Fora das cidades que o Consulta Cliente cobre, a ausência da matrícula
  // não quer dizer que ela não exista — quer dizer que não dá para saber.
  // Chamar isso de faturável seria o erro de hoje; chamar de Social ou
  // Backlog seria inventar.
  assert.equal(faturableStatus("103999999", undefined), "Sem base de consulta");
});

test("reproduces the sort of the 60 of set/26: Social first, then Faturadas, then the Backlog", () => {
  const casos = [
    // [matrícula, sub-categoria no Consulta Cliente, situação da ligação, cobrada, Social na O.S./Cadastro]
    ["103123145", "SOCIAL", "ATIVA", true, false], // Social que já faturou: só Social
    ["103123072", "RESIDENCIAL NORMAL", "ATIVA", true, false],
    ["103121399", "RESIDENCIAL NORMAL", "CORTE PEDIDO", true, false],
    ["103123149", "SOCIAL", "ATIVA", false, false],
    ["103283420", "CAD UNICO", "ATIVA", false, false],
    ["103471981", "PROJETOS", "ATIVA", false, false],
    ["103123150", "RESIDENCIAL NORMAL", "ATIVA", false, true], // Social só pela O.S.
    ["103283357", "RESIDENCIAL NORMAL", "ATIVA", false, false],
    ["103491815", "RESIDENCIAL NORMAL", "PROVISORIA", false, false],
    ["92602745870", null, null, false, false],
  ];
  const contagem = { Faturada: 0, Social: 0, Faturável: 0, Provisória: 0, "Sem base de consulta": 0 };
  for (const [matricula, sub, situacao, cobrada, social] of casos)
    contagem[faturableStatus(matricula, sub ? consulta(sub, situacao) : undefined, cobrada, social)] += 1;
  assert.deepEqual(contagem, { Faturada: 2, Social: 5, Faturável: 1, Provisória: 2, "Sem base de consulta": 0 });
  // E as situações somam as apuradas, que é o que o card promete.
  assert.equal(Object.values(contagem).reduce((soma, n) => soma + n, 0), casos.length);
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
// A aba Vendas e Implantação trocou o card "Base Faturável" pela árvore das vendas
// (14/10/2026): o que o card lia agora é a montagem do modelo da árvore (`buildSalesTree`),
// com os mesmos campos. O card que segue como card é o da aba Cadastro - VCG.
function arvoreVendas() {
  const inicio = source.indexOf("const salesTree = buildSalesTree({");
  assert.ok(inicio > 0, "a árvore das vendas não foi encontrada");
  const marca = source.indexOf("otherChannels: otherInTotal,", inicio);
  const fim = source.indexOf("\n    });", marca);
  assert.ok(marca > inicio && fim > marca, "o fim da montagem da árvore das vendas não foi encontrado");
  return source.slice(inicio, fim);
}
function cardFaturavel(icone) {
  const posicoes = [];
  for (
    let i = source.indexOf('label="Base Faturável"');
    i > 0;
    i = source.indexOf('label="Base Faturável"', i + 1)
  ) {
    posicoes.push(i);
  }
  assert.equal(posicoes.length, 1, "deveria haver um card da Base Faturável (aba Cadastro - VCG)");
  const cards = posicoes.map((inicio) => {
    // O card seguinte, no mesmo grid de KPIs, é o fim deste.
    const fim = source.indexOf("\n                <KpiCard", inicio);
    assert.ok(fim > inicio, "o card da Base Faturável não tem vizinho depois");
    return source.slice(inicio, fim);
  });
  const card = cards.find((texto) => texto.includes(`icon={${icone}}`));
  assert.ok(card, `nenhum card da Base Faturável usa icon={${icone}}`);
  return card;
}

test("classifies every card's own population, not the neighbour's number", () => {
  // O card de Vendas e o de VCG contam conjuntos ligeiramente diferentes — o
  // de Vendas não passa pelo filtro de dia do Forms. Herdar o número do
  // vizinho faria os dois discordarem no dia em que os conjuntos divergissem.
  assert.match(source, /const vcgSalesStatus = faturableStatusCounts\(\s*faturableKeys,/);

  const vendas = arvoreVendas();
  assert.match(vendas, /total: vcgSales,/);
  assert.match(vendas, /billed: vcgSalesStatus\["Faturada"\],/);
  assert.match(vendas, /social: vcgSalesSocial,/);
  assert.match(vendas, /backlog: vcgSalesBacklog,/);

  const vcg = cardFaturavel("CircleDollarSign");
  assert.match(vcg, /value=\{brNumber\(model\.vcgFaturable\)\}/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBilled\)/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableSocial\)/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBacklog\)/);
  // Nenhum dos dois pode ler o campo do vizinho.
  assert.ok(!/vcgFaturable/.test(vendas));
  assert.ok(!/vcgSalesStatus/.test(vcg));
});

test("both faturável views split the total into Faturadas, Social and Backlog", () => {
  // O número grande é o apurado, que é também o que o Total de vendas soma.
  // O detalhe o abre em três caixinhas que somam ele: o que já faturou, o Social
  // (a mesma regra das Implantações) e o Backlog — tudo o que ainda não faturou.
  // Na aba Vendas é a árvore (Base Faturável → Faturadas, Social, Backlog e as etapas);
  // na aba Cadastro - VCG, o card.
  const arvore = readFileSync(new URL("../lib/sales-tree.ts", import.meta.url), "utf8");
  const arvoreFaturadas = arvore.indexOf('label: "Faturadas"');
  const arvoreSocial = arvore.indexOf('label: "Social"');
  const arvoreBacklog = arvore.indexOf('label: "Backlog"');
  assert.ok(
    arvoreFaturadas > 0 && arvoreSocial > arvoreFaturadas && arvoreBacklog > arvoreSocial,
    "árvore: ordem das caixinhas",
  );
  assert.match(arvore, /stages: faturable\.stages/);
  assert.match(
    arvoreVendas(),
    /stages: BACKLOG_STAGES\.map\(\(stage\) => \(\{\s*key: stage\.key,\s*label: stage\.label,\s*value: vcgSalesBacklogStages\[stage\.key\],/,
    "árvore: o Backlog não abre nas etapas",
  );
  for (const icone of ["CircleDollarSign"]) {
    const card = cardFaturavel(icone);
    // O card da aba Cadastro - VCG continua dizendo que o número entra no total.
    assert.match(
      card,
      /entra inteiro no Total de vendas/,
      `${icone}: o card não diz que o número grande entra no total`,
    );
    const faturadas = card.indexOf(">Faturadas<");
    const social = card.indexOf(">Social<");
    const backlog = card.indexOf(">Backlog<");
    assert.ok(faturadas > 0 && social > faturadas && backlog > social, `${icone}: ordem do detalhe`);
    // A frase "Social: a mesma regra das Implantações (...)" saiu dos dois lugares
    // a pedido do usuário (07/10/2026); o Backlog passou a abrir nas três etapas.
    assert.doesNotMatch(card, /a mesma regra das Implantações/, icone);
    assert.match(
      card,
      /<BacklogStages stages=\{model\.vcgFaturableBacklogStages\} \/>/,
      `${icone}: o Backlog não abre nas etapas`,
    );
    // Nada de "inclui N Social": o Social não está mais dentro do Backlog.
    assert.doesNotMatch(card, /Social, até serem tratadas|inclui/, icone);
    assert.doesNotMatch(card, /Social · não fatura|Backlog · a faturar/);
    assert.doesNotMatch(card, /Faturável · confirmado|Provisória · a tratar/);
  }
  assert.match(
    source,
    /const vcgFaturableBacklog =\s*vcgFaturableConfirmed \+ vcgFaturableProvisional \+ vcgFaturableNoLookup;/,
  );
  assert.match(source, /const vcgSalesSocial = vcgSalesStatus\.Social;/);
  assert.match(
    source,
    /const vcgSalesBacklog =\s*vcgSalesStatus\["Faturável"\] \+\s*vcgSalesStatus\["Provisória"\] \+\s*vcgSalesStatus\["Sem base de consulta"\];/,
  );
  // E a conta fecha: Faturadas + Social + Backlog = total apurado. O Social do
  // Consulta Cliente (matrículas 2 e 3) e o da O.S. (a 6) são a caixinha Social.
  const contagem = faturableStatusCounts(
    [1, 2, 3, 4, 5, 6].map((n) => `2026-09|MAT|10000000${n}`),
    new Map([
      ["100000002", consulta("SOCIAL")],
      ["100000003", consulta("CAD UNICO")],
      ["100000004", consulta("RESIDENCIAL NORMAL")],
      ["100000005", consulta("RESIDENCIAL NORMAL")],
      ["100000006", consulta("RESIDENCIAL NORMAL")],
    ]),
    new Set(["100000001", "100000006"]),
    new Set(["100000006"]),
  );
  const backlog = contagem["Faturável"] + contagem["Provisória"] + contagem["Sem base de consulta"];
  assert.equal(contagem.Faturada, 1);
  assert.equal(contagem.Social, 3);
  assert.equal(backlog, 2);
  assert.equal(contagem.Faturada + contagem.Social + backlog, 6);
});

test("the sales card shows the same figure the total adds up", () => {
  // O Total de vendas soma as apuradas, não as confirmadas. Enquanto o número
  // grande do card era o confirmado, 110 + 10 não dava os 141 exibidos ao
  // lado, e a conta só fechava para quem lesse a nota em letra miúda.
  // Desde 21/10/2026 ("Pode juntar vendas de outros canais nos totais igual ao pdf") o Total soma também a Venda
  // Outros Canais; `fieldSales` é só o que as equipes de campo venderam.
  assert.match(source, /const fieldSales = commercial \+ vcgSales;/);
  assert.match(source, /const salesTotal = fieldSales \+ otherInTotal;/);

  const arvore = arvoreVendas();
  assert.match(arvore, /total: salesTotal,/);
  assert.match(arvore, /commercial,/);
  assert.match(arvore, /total: vcgSales,/);

  // A árvore mostra essa soma no nó TOTAL DE VENDAS e a confere sozinha (Comercial +
  // Base Faturável = Total). A legenda que abria a conta ("54 Comercial + 7 Faturável")
  // saiu a pedido do usuário (07/10/2026): o número grande segue sendo o total.
  const tela = source.slice(
    source.indexOf("data-sales-tree-card"),
    source.indexOf('title="Vendas por dia"'),
  );
  assert.match(tela, /<SalesTreeView\s+tree=\{region === "leste" \? lesteSalesTree\(model\.salesTree\) : model\.salesTree\}/);
  assert.doesNotMatch(tela, /\bnote=/);
  const modelo = readFileSync(new URL("../lib/sales-tree.ts", import.meta.url), "utf8");
  assert.match(modelo, /input\.commercial \+ faturable\.total \+ input\.otherChannels === input\.total/);
});

// Encontramos matrícula que já tinha parcela lançada no Serviço Avulso
// contando ainda como Faturável, sem sinalização nenhuma disso no painel.
// "Faturada" tem de tirar a matrícula das outras quatro, não somar-se a
// elas — senão a conta do card passa a dar mais que o apurado.
test("puts \"Faturada\" ahead of every other situação but Social, since real billing is ground truth", () => {
  // Já faturada tira a matrícula de onde quer que ela estivesse: provisória
  // de venda, sem base ou ligação provisória.
  assert.equal(faturableStatus("92602642990", undefined, true), "Faturada");
  assert.equal(faturableStatus("103999999", undefined, true), "Faturada");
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
  // Com o Consulta Cliente dizendo Social, a matrícula é só Social, mesmo cobrada.
  assert.equal(faturableStatus("103123149", consulta("SOCIAL"), true), "Social");
  // Sem cobrança lançada, o Social segue Social.
  assert.equal(faturableStatus("103123149", consulta("SOCIAL"), false), "Social");
});

test("both faturável views show the already-billed line, without leaking to the neighbour", () => {
  const vendas = arvoreVendas();
  assert.match(vendas, /billed: vcgSalesStatus\["Faturada"\],/);

  const vcg = cardFaturavel("CircleDollarSign");
  assert.match(vcg, /Faturadas/);
  assert.match(vcg, /brNumber\(model\.vcgFaturableBilled\)/);

  // Nenhum dos dois lê o campo "já faturada" do vizinho.
  assert.ok(!/vcgFaturableBilled/.test(vendas));
  assert.ok(!/vcgSalesStatus\["Faturada"\]/.test(vcg));
});

test("classifies each record with the billed flag, so a paid matrícula leaves the other four", () => {
  const bloco = source.slice(
    source.indexOf("status = faturableStatus(\n"),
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
    /faturableStatusCounts\(\s*faturableKeys,\s*consultaClienteByConnection,\s*billedFaturableConnections,\s*socialFaturableConnections,\s*ownerChangeFaturableConnections,\s*\)/,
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

// A categoria Social da O.S. ou do Cadastro é a segunda evidência de Social da
// venda faturável (a primeira é a sub-categoria do Consulta Cliente).
test("finds Social in the O.S. category and in the Cadastro", () => {
  const trecho =
    source.slice(
      source.indexOf("const NON_BILLING_SUB_CATEGORIES"),
      source.indexOf("// O que o Consulta Cliente diz da matrícula"),
    ) +
    source.slice(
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

  // Os dois cards e o Excel partem do MESMO conjunto, montado de todas as O.S.
  // do interior e do Cadastro.
  assert.match(
    source,
    /const socialFaturableConnections = socialConnectionSet\(\s*scopedActivities,\s*cadastroCategoryByConnection,\s*\);/,
  );
  assert.match(source, /socialFaturableConnections\.has\(connection\),/);
  assert.doesNotMatch(source, /serviceAvulsoSocialConnectionSet/);
});

test("the Excel and the cards describe the three caixinhas and the Social rule of the Implantações", () => {
  assert.match(source, /Social \(Consulta Cliente, O\.S\. ou Cadastro\)/);
  assert.match(source, /Faturadas \+ Social \+ Troca de titularidade \+ Backlog = total/);
  assert.match(source, /A matrícula Social que já tem cobrança conta só como Social/);
  assert.doesNotMatch(source, /vcgFaturableSocialPending|vcgFaturableSocialInBacklog|vcgSalesSocialInBacklog/);
  assert.doesNotMatch(source, /"Social a tratar"/);
  assert.doesNotMatch(source, /constatado no Serviço Avulso|já constatou como Social/);
});

test("reads the matrícula out of the key, and admits when there is none", () => {
  const contador = source.slice(
    source.indexOf("function faturableKeyStatus"),
    source.indexOf("function isGenericTermRequester"),
  );
  assert.match(contador, /key\.includes\("\|MAT\|"\) \? key\.split\("\|MAT\|"\)\[1\] : ""/);
  // Sem matrícula não há o que consultar. A chave vazia cai em "Sem base de
  // consulta" pela própria regra, que é a resposta honesta.
  assert.equal(faturableStatus("", undefined), "Sem base de consulta");
});
