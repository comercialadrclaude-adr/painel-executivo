import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (08/10/2026), depois de comparar as planilhas dele: "os números
// devem conversar entre si". A Base Faturável e as Implantações da VCG medem
// universos diferentes (a venda vira implantação, e a faturável de um mês pode ser
// implantada em outro), então nenhum número muda: cada lado ganha a abertura do que
// o outro conta, e as partes somam o número do card.
//
// 1) As Faturadas da Base abrem em: implantadas no período (faturadas ou não nas
//    Implantações) · antes · depois · sem implantação finalizada.
// 2) Cada situação das Implantações da VCG abre em: na Base Faturável · fora da Base.
// 3) Os Clientes sem cadastro da VCG abrem pela origem da O.S.: com conta mensal já
//    emitida · Projeto VCG aguardando tratativa · outras (PARSER_VERSION 23).
// 4) A coluna "Nome válido" passa a dizer o que a coluna "Cliente" mostra.

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const libSource = await readFile(new URL("../lib/base-implantation-bridge.ts", import.meta.url), "utf8");

function run(code) {
  const context = vm.createContext({ exports: {} });
  vm.runInContext(
    ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context.exports;
}
const lib = run(libSource);
const plain = (value) => JSON.parse(JSON.stringify(value));
const h = loadDashboardHelpers([
  "norm",
  "numeric",
  "normalizedRow",
  "parseMonthlyBills",
  "isProjectVcgObservation",
  "isProjectVcgRow",
  "monthlyBillsOfRow",
  "isImplantation",
  "implantationMatricula",
  "buildRealizedImplantationRecords",
  "countImplantationSituations",
  "implantationSituationKey",
  "billedThisMonthFrom",
  "socialBaseSentenceText",
]);
const ler = (registro) => h.normalizedRow(registro, "a.xlsx", "s", "p", 0);

const nota = (valor, referencia, tipo = "NOTA FISCAL MENSAL") =>
  `<debito><tipofatura>${tipo}</tipofatura><valor>R$ ${valor}</valor><referencia>${referencia}</referencia><vencimento>04/04/2024</vencimento></debito>`;
const debitos = (...itens) => `<debitos>${itens.join("")}</debitos>`;

// ---------------------------------------------------------------------------
// A leitura das duas marcas novas (PARSER_VERSION 23).

test("the parser version was bumped so the folder is read again with the new marks", () => {
  // A versão 23 trouxe as duas marcas; a 24 (serviço 117007 de Outros canais) não as tira.
  assert.ok(Number(dashboard.match(/const PARSER_VERSION = (\d+);/)[1]) >= 23);
  assert.match(dashboard, /A versão 23 marca, já na leitura/);
});

test("marks the O.S. of Projeto VCG by the beginning of the Observação", () => {
  const projeto = ler({
    Matrícula: "103000001",
    Observação: "FAVOR EXECUTAR IMPLANTAÇÃO - CLIENTE ACEITA RAMAL E HIDRÔMETRO",
  });
  assert.equal(h.isProjectVcgRow(projeto), true);
  // Sem acento, minúscula ou com espaços a mais: é a mesma frase.
  assert.equal(
    h.isProjectVcgObservation("  favor executar implantacao cliente aceita ramal"),
    true,
  );
  // A observação de outras origens não é Projeto VCG.
  for (const observacao of [
    "VENDA FACTÍVELNUMERO DA O.S: 123",
    "Solicitação registrada em campo a partir da: 1",
    "MAT PROVISÓRIA: 92601000005COLETOR: RIOVCGVENIN",
    "",
  ])
    assert.equal(h.isProjectVcgRow(ler({ Matrícula: "2", Observação: observacao })), false, observacao);
  // E a frase em outra coluna não marca.
  assert.equal(
    h.isProjectVcgRow(ler({ Matrícula: "3", Descrição: "FAVOR EXECUTAR IMPLANTAÇÃO - CLIENTE ACEITA" })),
    false,
  );
});

test("reads the monthly invoices of the Dados dos Débitos XML: how many, how much and since when", () => {
  const xml = debitos(
    nota("155,9", "03/2024"),
    nota("156,16", "04/2024"),
    nota("1.156,16", "05/2024"),
    nota("99,00", "01/2024", "PARCELAMENTO"), // outro tipo de fatura não é nota mensal
  );
  const linha = ler({ Matrícula: "103000001", "Dados dos Débitos": xml });
  assert.deepEqual(plain(h.monthlyBillsOfRow(linha)), {
    count: 3,
    value: 1468.22,
    oldest: "2024-03",
  });
  // O XML grande não é guardado na linha: só as três marcas.
  assert.equal(linha["DADOS DOS DEBITOS"], undefined);
  // Sem débitos, ou sem nenhuma nota mensal: sem marca.
  assert.equal(h.monthlyBillsOfRow(ler({ Matrícula: "2", "Dados dos Débitos": "" })), null);
  assert.equal(h.monthlyBillsOfRow(ler({ Matrícula: "3", "Dados dos Débitos": debitos(nota("10,00", "01/2024", "PARCELAMENTO")) })), null);
  assert.equal(h.monthlyBillsOfRow(ler({ Matrícula: "4" })), null);
  assert.equal(h.parseMonthlyBills("texto sem xml"), null);
});

// ---------------------------------------------------------------------------
// As Faturadas da Base, por onde está a implantação.

test("places a Faturada of the Base by where its implantation is", () => {
  // Matrícula implantada no período: verdadeiro quando as Implantações a contam como Faturada.
  const noPeriodo = new Map([
    ["103000001", true], // implantada e Faturada lá
    ["103000002", false], // implantada, mas não Faturada lá (cobrança de mês posterior)
  ]);
  const lugar = (matricula, mesFinalizada, mes = "2026-09") =>
    lib.billedPlace(matricula, noPeriodo, mesFinalizada, mes);
  assert.equal(lugar("103000001", "2026-09"), "inPeriodBilled");
  assert.equal(lugar("103000002", "2026-09"), "inPeriodOther");
  assert.equal(lugar("103000003", "2026-08"), "before");
  assert.equal(lugar("103000004", "2026-10"), "after");
  assert.equal(lugar("103000005", ""), "none");
  assert.equal(lugar("", ""), "none");
  // Todos os meses: tudo o que foi implantado está "no período".
  assert.equal(lugar("103000006", "2026-04", "all"), "inPeriodOther");
});

test("the five parts of the Faturadas always add up to the Faturadas of the card", () => {
  const noPeriodo = new Map([
    ["1", true],
    ["2", true],
    ["3", false],
  ]);
  const divisao = lib.splitBilledFaturables(
    [
      { connection: "1", finalizedMonth: "2026-09" },
      { connection: "2", finalizedMonth: "2026-09" },
      { connection: "3", finalizedMonth: "2026-09" },
      { connection: "4", finalizedMonth: "2026-08" },
      { connection: "5", finalizedMonth: "2026-10" },
      { connection: "6", finalizedMonth: "" },
      { connection: "7", finalizedMonth: "" },
    ],
    noPeriodo,
    "2026-09",
  );
  assert.deepEqual(plain(divisao), {
    inPeriodBilled: 2,
    inPeriodOther: 1,
    before: 1,
    after: 1,
    none: 2,
    total: 7,
  });
  assert.equal(
    divisao.inPeriodBilled + divisao.inPeriodOther + divisao.before + divisao.after + divisao.none,
    divisao.total,
  );
  for (const rotulo of Object.values(lib.BILLED_PLACE_LABEL)) assert.ok(rotulo.length > 5);
});

// ---------------------------------------------------------------------------
// Os Clientes sem cadastro da VCG, pela origem da O.S.

test("each Cliente sem cadastro of the VCG falls in one origin only, the monthly invoices first", () => {
  const marcas = new Map([
    ["1", { projectVcg: true, bills: { count: 2, value: 300.5, oldest: "2024-03" } }], // as duas marcas
    ["2", { projectVcg: false, bills: { count: 1, value: 100, oldest: "2023-11" } }], // só conta mensal
    ["3", { projectVcg: true, bills: null }], // só Projeto VCG
    ["4", { projectVcg: true, bills: null }],
    ["5", { projectVcg: false, bills: null }], // outra origem
  ]);
  assert.equal(lib.withoutRegistrationOrigin(marcas.get("1")), "monthlyBills");
  assert.equal(lib.withoutRegistrationOrigin(marcas.get("3")), "projectVcg");
  assert.equal(lib.withoutRegistrationOrigin(undefined), "other");
  const divisao = lib.splitWithoutRegistration(["1", "2", "3", "4", "5", "6"], marcas);
  assert.deepEqual(plain(divisao), {
    monthlyBills: 2,
    projectVcg: 2,
    other: 2, // a 5 e a 6 (sem marca nenhuma)
    total: 6,
    monthlyBillsValue: 400.5,
    monthlyBillsOldest: "2023-11",
  });
  assert.equal(divisao.monthlyBills + divisao.projectVcg + divisao.other, divisao.total);
  assert.equal(lib.monthReferenceLabel("2024-03"), "03/2024");
  assert.equal(lib.monthReferenceLabel(""), "");
});

// ---------------------------------------------------------------------------
// A coluna "Nome válido".

const atividade = (matricula, solicitante) =>
  appRow(h, {
    "Tipo de Atividade": "Ligação de Água",
    "Status da Atividade": "Finalizada",
    Recurso: "RIOVCGEXTIN-001",
    Cidade: "RIO BONITO",
    Data: new Date(2026, 8, 10),
    Matrícula: matricula,
    Categoria: "R-RESIDENCIAL",
    "Nome do Solicitante": solicitante,
  });
const registros = (linhas, candidatos, consulta) =>
  h.buildRealizedImplantationRecords(
    linhas,
    new Map(),
    new Map(),
    candidatos,
    new Map(),
    new Map(),
    consulta,
  );

test("Nome válido says what the Cliente column shows, including a valid name from the Consulta Cliente", () => {
  const linhas = [atividade("103000001", "LOTE NAO CADASTRADO"), atividade("103000002", "LOTE NAO CADASTRADO")];
  const candidatos = new Map(
    ["103000001", "103000002"].map((m) => [m, [{ name: "LOTE NAO CADASTRADO", source: "Atividades" }]]),
  );
  const consulta = new Map([
    // Nome de verdade só no Consulta Cliente, com a ligação em serviço.
    ["103000001", { customerName: "MARIA DA SILVA", subCategory: "RESIDENCIAL", connectionStatus: "ATIVA", installedAt: null }],
    // O Consulta Cliente também traz o nome genérico.
    ["103000002", { customerName: "LOTE NAO CADASTRADO", subCategory: "RESIDENCIAL", connectionStatus: "ATIVA", installedAt: null }],
  ]);
  const [comNome, semNome] = registros(linhas, candidatos, consulta);
  // A coluna "Cliente" mostra o nome do Consulta Cliente, e "Nome válido" agora diz Sim.
  assert.equal(comNome.customerName, "MARIA DA SILVA");
  assert.equal(comNome.customerNameSource, "Consulta Cliente");
  assert.equal(comNome.hasValidCustomerName, true);
  assert.equal(semNome.hasValidCustomerName, false);
  // A situação não muda: ela já usava o Consulta Cliente (Backlog) e o genérico segue sem cadastro.
  assert.equal(comNome.status, "Backlog");
  assert.equal(semNome.status, "Clientes sem cadastro");
});

test("Nome válido is true for a valid name in the O.S. as always", () => {
  const [registro] = registros(
    [atividade("103000003", "JOÃO PEREIRA")],
    new Map([["103000003", [{ name: "JOÃO PEREIRA", source: "Atividades" }]]]),
    new Map(),
  );
  assert.equal(registro.hasValidCustomerName, true);
  assert.equal(registro.customerNameSource, "Atividades");
});

// ---------------------------------------------------------------------------
// O que aparece nos cards, nas conferências e nos Excel.

test("both Base Faturável views open the Faturadas by where the implantation is", () => {
  // Na aba Vendas, a árvore das vendas (14/10/2026) e o detalhe embaixo dela.
  const vendas = dashboard.slice(
    dashboard.indexOf("data-sales-tree-card"),
    dashboard.indexOf('title="Vendas por dia"'),
  );
  assert.ok(vendas.length > 0, "árvore da aba Vendas não encontrada");
  assert.match(vendas, /<BilledSplitNote\s+split=\{model\.vcgSalesBilledSplit\}/);
  const vcg = dashboard.slice(
    dashboard.search(/label="Base Faturável"\s+value=\{brNumber\(model\.vcgFaturable\)\}/),
    dashboard.indexOf('title="Trocar a matrícula provisória pela real"'),
  );
  assert.ok(vcg.length > 0, "card da aba Cadastro VCG não encontrado");
  assert.match(vcg, /<BilledSplitNote\s+split=\{model\.vcgFaturableBilledSplit\}/);
  // Os números dos cards continuam os mesmos: a nota só abre as Faturadas.
  assert.match(dashboard, /billed: vcgSalesStatus\["Faturada"\],/);
  assert.match(vcg, /model\.vcgFaturableBilled/);
});

test("the Implantações cards open each situation into inside and outside the Base", () => {
  for (const situacao of ["billed", "social", "backlog", "withoutRegistration"]) {
    assert.match(
      dashboard,
      new RegExp(
        `<BaseBridgeNote\\s+inBase=\\{model\\.vcgInBase\\.${situacao}\\}\\s+outside=\\{model\\.vcgOutsideBase\\.${situacao}\\}`,
      ),
      situacao,
    );
  }
  // O card dos Clientes sem cadastro abre também a origem da O.S.
  assert.match(dashboard, /<WithoutRegistrationOrigins\s+split=\{model\.vcgWithoutRegistrationSplit\}/);
  // A conta dentro/fora da Base usa a mesma contagem dos cards.
  assert.match(dashboard, /const vcgInBase = countImplantationSituations\(/);
  assert.match(dashboard, /const vcgOutsideBase = countImplantationSituations\(/);
});

test("the Conferências tab checks the new openings against the big numbers", () => {
  for (const indicador of [
    "Base Faturável: Faturadas por implantação",
    "Base Faturável (Cadastro VCG): Faturadas por implantação",
    "Implantações VCG: dentro + fora da Base Faturável",
    "Implantações VCG: Clientes sem cadastro por origem",
  ])
    assert.ok(dashboard.includes(`indicator: "${indicador}"`), indicador);
});

test("the Excel files carry the bridge columns", () => {
  // Faturáveis: onde está a implantação das Faturadas, no detalhe e no resumo.
  assert.match(dashboard, /"Faturada: onde está": record\.billedPlace/);
  assert.match(dashboard, /Indicador: `Faturadas — \$\{BILLED_PLACE_LABEL\[place\]\}`/);
  // Implantações: na Base, origem da O.S. e notas mensais, nas duas planilhas.
  const colunas = dashboard.slice(
    dashboard.indexOf("function implantationBridgeColumns("),
    dashboard.indexOf("// A repartição por frente dos cards de implantação."),
  );
  for (const coluna of [
    '"Na Base Faturável?"',
    '"Origem da O.S."',
    '"Sem cadastro: origem"',
    '"Notas mensais emitidas"',
    '"Valor das notas mensais (R$)"',
    '"Nota mensal mais antiga"',
  ])
    assert.ok(colunas.includes(coluna), coluna);
  assert.equal(dashboard.match(/\.\.\.implantationBridgeColumns\(/g)?.length, 2);
});

test("the Base cards keep their big numbers: the bridge only opens them", () => {
  // Nenhuma regra mudou: a precedência da Base e a contagem das Implantações seguem iguais.
  assert.match(dashboard, /const vcgSales = faturableKeys\.size;/);
  // A Troca de titularidade (27/10/2026) é a quarta caixinha: a soma das caixinhas continua sendo o número do card.
  assert.match(
    dashboard,
    /recalculated:\s*vcgSalesStatus\["Faturada"\] \+\s*vcgSalesSocial \+\s*vcgSalesOwnerChange \+\s*vcgSalesBacklog/,
  );
});

// ---------------------------------------------------------------------------
// O quadro único "Base Faturável × Implantações da VCG" e a ordem dos blocos de faturado
// (pedido do usuário, 08/10/2026: "não estou vendo a conexão entre os faturáveis e as
// implantações" e "essa ordem deveria ser do maior para o menor").

test("the situation of one implantation is the same the cards count", () => {
  const registro = (status, social = false, front = "VCG") => ({ status, social, front });
  assert.equal(h.implantationSituationKey(registro("Faturada")), "billed");
  // A Social que faturou conta só em Social.
  assert.equal(h.implantationSituationKey(registro("Faturada", true)), "social");
  assert.equal(h.implantationSituationKey(registro("Não faturada — Social")), "social");
  assert.equal(h.implantationSituationKey(registro("Backlog")), "backlog");
  assert.equal(h.implantationSituationKey(registro("Clientes sem cadastro")), "withoutRegistration");
  // O serviço adicional: na VCG vai para Clientes sem cadastro e em Serviços para o Backlog.
  assert.equal(h.implantationSituationKey(registro("Com serviço adicional", false, "VCG")), "withoutRegistration");
  assert.equal(h.implantationSituationKey(registro("Com serviço adicional", false, "Serviços")), "backlog");
});

test("reads each matrícula of the Base by its box and by its situation in the VCG implantations", () => {
  const situacao = new Map([
    ["1", "billed"],
    ["2", "billed"],
    ["3", "social"],
    ["4", "backlog"],
    ["5", "withoutRegistration"],
  ]);
  const quadro = lib.buildBaseImplantationBridge(
    [
      { connection: "1", box: "billed" },
      { connection: "2", box: "billed" },
      { connection: "3", box: "social" },
      { connection: "5", box: "backlog" }, // faturável que é "sem cadastro" nas Implantações
      { connection: "9", box: "billed" }, // não é implantação da VCG no período
      { connection: "10", box: "backlog" },
      { connection: "", box: "backlog" }, // chave sem matrícula
    ],
    situacao,
  );
  assert.deepEqual(plain(quadro.rows.billed), {
    billed: 2, social: 0, backlog: 0, withoutRegistration: 0, outside: 1, total: 3,
  });
  assert.deepEqual(plain(quadro.rows.social), {
    billed: 0, social: 1, backlog: 0, withoutRegistration: 0, outside: 0, total: 1,
  });
  assert.deepEqual(plain(quadro.rows.backlog), {
    billed: 0, social: 0, backlog: 0, withoutRegistration: 1, outside: 2, total: 3,
  });
  assert.deepEqual(plain(quadro.baseTotal), {
    billed: 2, social: 1, backlog: 0, withoutRegistration: 1, outside: 3, total: 7,
  });
  // As linhas somam o total da Base, e as colunas somam o total de cada linha.
  const linhas = Object.values(quadro.rows);
  assert.equal(linhas.reduce((soma, linha) => soma + linha.total, 0), quadro.baseTotal.total);
  for (const linha of [...linhas, quadro.baseTotal])
    assert.equal(
      linha.billed + linha.social + linha.backlog + linha.withoutRegistration + linha.outside,
      linha.total,
    );
  assert.deepEqual(plain(lib.BASE_BOXES.map((caixa) => caixa.key)), ["billed", "social", "ownerChange", "backlog"]);
  assert.deepEqual(plain(lib.IMPLANTATION_SITUATIONS.map((item) => item.key)), [
    "billed",
    "social",
    "backlog",
    "withoutRegistration",
  ]);
});

test("the Implantações tab no longer shows the Base × VCG table, but the Conferências still checks it", () => {
  // Pedido do usuário (09/10/2026): "O card do terceiro print pode remover do painel".
  assert.ok(!dashboard.includes("<BaseImplantationBridgeTable"));
  assert.ok(!dashboard.includes("function BaseImplantationBridgeTable"));
  assert.ok(!dashboard.includes("data-base-implantation-bridge"));
  // A conta segue no modelo e na aba Conferências: a ponte não perdeu nenhuma verificação.
  assert.ok(dashboard.includes('indicator: "Ponte: Base Faturável por situação nas Implantações da VCG"'));
  // A conta usa as mesmas matrículas e a mesma Base do card (vcgSalesItems), sem número novo.
  assert.match(dashboard, /buildBaseImplantationBridge\(\s*vcgSalesItems\.map\(/);
});

test("the billing tree of each front goes from the biggest to the smallest: total, this month, other months", () => {
  const modelo = readFileSync(new URL("../lib/billing-tree.ts", import.meta.url), "utf8");
  const tela = readFileSync(new URL("../components/billing-tree.tsx", import.meta.url), "utf8");
  // Serviços e depois VCG, cada um com o total primeiro (nó da esquerda) e depois as duas partes.
  assert.ok(modelo.indexOf('key: "services"') < modelo.indexOf('key: "vcg"'));
  assert.ok(modelo.indexOf('key: "thisMonth"') < modelo.indexOf('key: "otherMonths"'));
  // O nó do total vem antes das partes no desenho (BillingTreeCard), e cada frente passa o seu.
  assert.ok(tela.indexOf("{...rootAttrs}") < tela.indexOf("branches.map(("));
  assert.ok(tela.indexOf('"data-billed-total": front.key') > 0);
  // Os números continuam os mesmos: só o desenho mudou.
  assert.match(dashboard, /total: billedInPeriodServices,/);
  assert.match(dashboard, /otherMonths: billingFromOtherMonthsVcg,/);
});

// Pedido do usuário (08/10/2026), vendo out/26: "Essa conta não fecha!" — total 20 · R$ 21.626,01,
// neste mês 6 · R$ 29.166,54 e de outros meses 15 · R$ 1.289,55. A linha do meio vinha de outra base
// (as implantações do mês já faturadas até o mês), enquanto o total e o "de outros meses" são as
// cobranças lançadas no período. Em set/26 as duas bases coincidiam; em out/26 não.
const entrada = (connection, value, front, fromOtherMonth) => ({ connection, value, front, fromOtherMonth });
const parcela = (valor) => valor < 100;

test("the billed-in-the-month line comes from the same base as the total and the other months", () => {
  // A parte "Neste mês" de cada frente da árvore do faturamento (quantidade e valor).
  for (const frente of ["Services", "Vcg"])
    assert.match(dashboard, new RegExp(`thisMonth: billedThisMonth${frente},`), frente);
  assert.match(dashboard, /billedThisMonthFrom\(\s*billingCohortEntries,\s*"Serviços",/);
  assert.match(dashboard, /billedThisMonthFrom\(\s*billingCohortEntries,\s*"VCG",/);
  // A linha antiga (implantações já faturadas até o mês) saiu: não há mais `billedValue`.
  assert.ok(!dashboard.includes("billedValueOf"));
  assert.ok(!dashboard.includes("billedValue:"));
});

test("total = this month + other months, in count and in value, as in out/26", () => {
  // out/26 de uma frente: 5 matrículas implantadas em out/26 e cobradas em out/26, mais 15
  // parcelas de implantações de meses anteriores. O total é a base inteira.
  const base = [
    ...[1, 2, 3, 4, 5].map((n) => entrada(`10300000${n}`, 1355.76, "VCG", false)), // 20.336,40
    ...Array.from({ length: 15 }, (_, i) => entrada(`1029000${String(i).padStart(2, "0")}`, 28.66, "VCG", true)),
    entrada("100000001", 1471.68, "Serviços", false), // de outra frente: não entra
    entrada("100000002", 500, null, false), // sem frente: não entra
  ];
  const nesteMes = h.billedThisMonthFrom(base, "VCG", parcela);
  assert.equal(nesteMes.connections, 5);
  assert.equal(Math.round(nesteMes.value * 100) / 100, 6778.8);
  assert.equal(nesteMes.installmentValue, 0);
  const outros = base.filter((item) => item.front === "VCG" && item.fromOtherMonth);
  const total = base.filter((item) => item.front === "VCG");
  const dinheiro = (linhas) => Math.round(linhas.reduce((soma, item) => soma + item.value, 0) * 100);
  const matriculas = (linhas) => new Set(linhas.map((item) => item.connection)).size;
  // 20 = 5 + 15 e o valor também fecha, centavo a centavo.
  assert.equal(matriculas(total), nesteMes.connections + matriculas(outros));
  assert.equal(dinheiro(total), Math.round(nesteMes.value * 100) + dinheiro(outros));
  // As parcelas de 48x do próprio mês aparecem à parte, sem mudar o valor da linha.
  const comParcela = h.billedThisMonthFrom([...base, entrada("103000009", 30.66, "VCG", false)], "VCG", parcela);
  assert.equal(comParcela.connections, 6);
  assert.equal(Math.round(comParcela.installmentValue * 100) / 100, 30.66);
  // Em set/26 (VCG): 28 = 19 + 9, e em Serviços 119 = 117 + 2.
  const servicos = [
    ...Array.from({ length: 117 }, (_, i) => entrada(`1031${String(i).padStart(5, "0")}`, 1440, "Serviços", false)),
    entrada("100000010", 1471.68, "Serviços", true),
    entrada("100000011", 1471.68, "Serviços", true),
  ];
  assert.equal(h.billedThisMonthFrom(servicos, "Serviços", parcela).connections, 117);
  assert.equal(matriculas(servicos), 119);
});

test("the Conferências tab checks that the billed total of each front closes", () => {
  assert.ok(dashboard.includes("Faturado do período ${target}: total = neste mês + outros meses"));
  assert.match(dashboard, /thisMonth\.connections \+ others\.connections/);
});

test("the Conferências tab compares the Faturadas card with the billed-in-the-month line of each front", () => {
  // Pedido do usuário (09/10/2026): "Pode deixar os dois iguais" (o card Faturadas e a linha
  // "neste mês"). Em set/26 dão o mesmo número; em out/26 divergiam, e esta conferência mostra a
  // diferença de cada frente enquanto a causa é apurada com os dados do mês.
  assert.ok(dashboard.includes('indicator: `Faturadas × linha "neste mês" ${target}`'));
  assert.match(dashboard, /displayed: card\.billed,\s*recalculated: month === "all" \? card\.billed : line\.connections,/);
});

test("opens the Faturadas of each front into charged in the month and charged before it, as in out/26", () => {
  // Out/26 (dados do usuário): Serviços 12 Faturadas, todas com cobrança em out/26; VCG 6 Faturadas,
  // 5 com cobrança em out/26 e 1 (a 109000038) só com cobrança de ANTES do mês (R$ 1.471,68). As partes
  // somam o card, e a linha "faturado neste mês" (cobranças lançadas no mês) é a parte "cobradas em out/26".
  const servicos = lib.splitBilledByMonthCharge(
    ["109000020", "109000017", "109000010", "109000011", "109000062", "109000068", "109000066", "109000067", "109000063", "109000069", "109000064", "109000022"],
    new Set(["109000020", "109000017", "109000010", "109000011", "109000062", "109000068", "109000066", "109000067", "109000063", "109000069", "109000064", "109000022", "100000099"]),
  );
  assert.deepEqual(plain(servicos), { inMonth: 12, earlier: 0, other: 0, outside: 0, total: 12 });
  const vcg = lib.splitBilledByMonthCharge(
    ["109000016", "109000014", "109000039", "109000038", "109000037", "109000061"],
    new Set(["109000016", "109000014", "109000039", "109000037", "109000061"]),
    new Set(["109000016", "109000014", "109000039", "109000038", "109000037", "109000061"]),
  );
  assert.deepEqual(plain(vcg), { inMonth: 5, earlier: 1, other: 0, outside: 1, total: 6 });
  // Sem cobrança no Serviço Avulso até o mês (só o arquivo antigo de Faturamento Implantação):
  // não é "cobrada antes", é outra origem. Sem a lista "até o mês", tudo o que não é do mês é "other".
  const antigo = lib.splitBilledByMonthCharge(["1", "2", "3"], new Set(["1"]), new Set(["1", "2"]));
  assert.deepEqual(plain(antigo), { inMonth: 1, earlier: 1, other: 1, outside: 2, total: 3 });
  assert.deepEqual(
    plain(lib.splitBilledByMonthCharge(["1", "2"], new Set(["1"]))),
    { inMonth: 1, earlier: 0, other: 1, outside: 1, total: 2 },
  );
  // Sem matrícula não conta como cobrada no mês.
  assert.deepEqual(plain(lib.splitBilledByMonthCharge([""], new Set([""]), new Set([""]))), { inMonth: 0, earlier: 0, other: 1, outside: 1, total: 1 });
  assert.deepEqual(plain(lib.splitBilledByMonthCharge([], new Set())), { inMonth: 0, earlier: 0, other: 0, outside: 0, total: 0 });
});

test("the Faturadas card explains the difference to the month's charge ALWAYS, with the rule untouched", () => {
  // Pedido do usuário (09/10/2026): "Não mexa na regra mas o número fica estranho e tem que está
  // explicando sempre". A nota aparece em qualquer mês (inclusive "todos os meses"), nas duas frentes,
  // mesmo quando as duas bases coincidem (set/26).
  assert.match(
    dashboard,
    /<BilledByMonthChargeNote\s+services=\{model\.billedByMonthChargeServices\}\s+vcg=\{model\.billedByMonthChargeVcg\}\s+periodLabel=\{periodLabel\}\s+allMonths=\{month === "all"\}/,
  );
  assert.doesNotMatch(dashboard, /\{month !== "all" \? \(\s*<BilledByMonthChargeNote/);
  assert.doesNotMatch(dashboard, /row\.counts\.outside > 0/);
  assert.doesNotMatch(dashboard, /if \(!rows\.length\) return null;/);
  // A regra do card não mudou: o corte continua sendo a cobrança até o mês.
  assert.match(dashboard, /\.filter\(\(\[, value\]\) => value > 0\)\s*\.map\(\(\[connection\]\) => connection\)/);
});

test("the Faturadas card note reads the same in every month and front", () => {
  const { billedByMonthChargeText: text } = loadDashboardHelpers(["billedByMonthChargeText"]);
  // Out/26, VCG: o 6 do card = 5 da linha + 1 cobrada antes.
  assert.equal(
    text("VCG", { inMonth: 5, earlier: 1, other: 0, total: 6 }, "out/26", false),
    "VCG: das 6, 5 cobradas em out/26 · 1 cobradas antes de out/26",
  );
  // Set/26: as duas bases coincidem e a explicação continua lá, com o zero.
  assert.equal(
    text("Serviços", { inMonth: 12, earlier: 0, other: 0, total: 12 }, "set/26", false),
    "Serviços: das 12, 12 cobradas em set/26 · 0 cobradas antes de set/26",
  );
  // O arquivo antigo de Faturamento Implantação só aparece quando existe.
  assert.equal(
    text("VCG", { inMonth: 4, earlier: 1, other: 1, total: 6 }, "out/26", false),
    "VCG: das 6, 4 cobradas em out/26 · 1 cobradas antes de out/26 · 1 só no Faturamento Implantação",
  );
  // Todos os meses: não há mês para comparar.
  assert.equal(
    text("VCG", { inMonth: 5, earlier: 0, other: 1, total: 6 }, "todos os meses", true),
    "VCG: das 6, 5 com cobrança no Serviço Avulso · 1 só no Faturamento Implantação",
  );
  assert.equal(text("Serviços", { inMonth: 0, earlier: 0, other: 0, total: 0 }, "out/26", false), "Serviços: nenhuma Faturada");
});

test("the Social card of the Implantações explains why it has more than the Base Faturável card", () => {
  // Out/26 (print do usuário, 09/10/2026): 11 Social nas Implantações da VCG e 8 na Base Faturável.
  // A Base conta as vendas do mês e as Implantações as ligações do mês; só 3 são as duas coisas.
  assert.equal(
    h.socialBaseSentenceText(3, 8, "out/26"),
    "VCG: das 11 Social de out/26, só 3 também são vendas de out/26 (Base Faturável); as outras 8 não são.",
  );
  // Os extremos leem bem, sem "as outras 0".
  assert.equal(
    h.socialBaseSentenceText(4, 0, "out/26"),
    "VCG: todas as 4 Social de out/26 também são vendas de out/26 (Base Faturável).",
  );
  assert.equal(
    h.socialBaseSentenceText(0, 5, "out/26"),
    "VCG: nenhuma das 5 Social de out/26 é uma das vendas de out/26 (Base Faturável).",
  );
  // Sem Social, sem frase.
  assert.equal(h.socialBaseSentenceText(0, 0, "out/26"), "");
});

test("the Social sentence is only on the Social card, and only when a month is selected", () => {
  assert.match(
    dashboard,
    /\{month !== "all" \? \(\s*<SocialBaseSentence\s+inBase=\{model\.vcgInBase\.social\}\s+outside=\{model\.vcgOutsideBase\.social\}\s+periodLabel=\{periodLabel\}/,
  );
  assert.equal((dashboard.match(/<SocialBaseSentence\b/g) ?? []).length, 1);
  // A nota numérica da ponte continua lá, ao lado da frase.
  assert.match(
    dashboard,
    /<BaseBridgeNote\s+inBase=\{model\.vcgInBase\.social\}\s+outside=\{model\.vcgOutsideBase\.social\}\s*\/>\s*\{month !== "all"/,
  );
});
