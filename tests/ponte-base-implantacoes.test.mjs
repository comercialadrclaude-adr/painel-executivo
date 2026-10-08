import assert from "node:assert/strict";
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
  "billedValueOf",
]);
const ler = (registro) => h.normalizedRow(registro, "a.xlsx", "s", "p", 0);

const nota = (valor, referencia, tipo = "NOTA FISCAL MENSAL") =>
  `<debito><tipofatura>${tipo}</tipofatura><valor>R$ ${valor}</valor><referencia>${referencia}</referencia><vencimento>04/04/2024</vencimento></debito>`;
const debitos = (...itens) => `<debitos>${itens.join("")}</debitos>`;

// ---------------------------------------------------------------------------
// A leitura das duas marcas novas (PARSER_VERSION 23).

test("the parser version was bumped so the folder is read again with the new marks", () => {
  assert.match(dashboard, /const PARSER_VERSION = 23;/);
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
    "MAT PROVISÓRIA: 92602676648COLETOR: RIOVCGVENIN",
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

test("both Base Faturável cards open the Faturadas by where the implantation is", () => {
  const vendas = dashboard.slice(
    dashboard.indexOf('label="Base Faturável"\n                  value={brNumber(model.vcgSales)}'),
    dashboard.indexOf('label="Venda Outros Canais"'),
  );
  assert.ok(vendas.length > 0, "card da aba Vendas não encontrado");
  assert.match(vendas, /<BilledSplitNote\s+split=\{model\.vcgSalesBilledSplit\}/);
  const vcg = dashboard.slice(
    dashboard.indexOf('label="Base Faturável"\n                  value={brNumber(model.vcgFaturable)}'),
    dashboard.indexOf('label="Efetividade"'),
  );
  assert.ok(vcg.length > 0, "card da aba Cadastro VCG não encontrado");
  assert.match(vcg, /<BilledSplitNote\s+split=\{model\.vcgFaturableBilledSplit\}/);
  // Os números dos cards continuam os mesmos: a nota só abre as Faturadas.
  assert.match(vendas, /model\.vcgSalesStatus\["Faturada"\]/);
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
  assert.match(dashboard, /recalculated: vcgSalesStatus\["Faturada"\] \+ vcgSalesSocial \+ vcgSalesBacklog/);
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
  assert.deepEqual(plain(lib.BASE_BOXES.map((caixa) => caixa.key)), ["billed", "social", "backlog"]);
  assert.deepEqual(plain(lib.IMPLANTATION_SITUATIONS.map((item) => item.key)), [
    "billed",
    "social",
    "backlog",
    "withoutRegistration",
  ]);
});

test("the Implantações tab shows the Base × VCG table and the Conferências checks it", () => {
  assert.match(
    dashboard,
    /<BaseImplantationBridgeTable\s+bridge=\{model\.baseImplantationBridge\}\s+outsideBase=\{model\.vcgOutsideBase\}\s+implantations=\{model\.realizedBillingVcg\}/,
  );
  // O quadro fica na aba Implantações, antes do percentual por frente.
  assert.ok(
    dashboard.indexOf("<BaseImplantationBridgeTable") < dashboard.indexOf("Percentual faturado por frente"),
  );
  assert.ok(dashboard.includes('indicator: "Ponte: Base Faturável por situação nas Implantações da VCG"'));
  // O quadro usa as mesmas matrículas e a mesma Base do card (vcgSalesItems), sem número novo.
  assert.match(dashboard, /buildBaseImplantationBridge\(\s*vcgSalesItems\.map\(/);
});

test("the three billed blocks of each front go from the biggest to the smallest: total, this month, other months", () => {
  const totalServicos = dashboard.indexOf('data-billed-total="services"');
  const totalVcg = dashboard.indexOf('data-billed-total="vcg"');
  const neste = [...dashboard.matchAll(/\{billedThisPeriodLabel\}/g)].map((m) => m.index);
  const outros = [...dashboard.matchAll(/\{billedOtherPeriodLabel\}/g)].map((m) => m.index);
  assert.equal(neste.length, 2);
  assert.equal(outros.length, 2);
  // Serviços e depois VCG, cada um com o total primeiro.
  assert.ok(totalServicos > 0 && totalServicos < neste[0], "Serviços: o total vem antes do mês");
  assert.ok(neste[0] < outros[0], "Serviços: o mês vem antes dos outros meses");
  assert.ok(outros[0] < totalVcg, "VCG começa depois dos três blocos de Serviços");
  assert.ok(totalVcg < neste[1], "VCG: o total vem antes do mês");
  assert.ok(neste[1] < outros[1], "VCG: o mês vem antes dos outros meses");
  // Os números continuam os mesmos: só a ordem mudou.
  assert.match(dashboard, /model\.billedInPeriodServices\.connections/);
  assert.match(dashboard, /model\.billingFromOtherMonthsVcg\.connections/);
});

test("the three billed lines of each front close: total = this month + other months, in count and in value", () => {
  // Pedido do usuário (08/10/2026): "A conta não fecha. É em cima: 28, 19, 9" na VCG e
  // "119, 117, 2" em Serviços. A linha do meio é só as Faturadas (a quantidade e o valor
  // delas); a Social que já tem cobrança conta só em Social e não entra nessa linha.
  for (const frente of ["Services", "Vcg"]) {
    assert.match(
      dashboard,
      new RegExp(
        `\\{brNumber\\(model\\.realizedBilling${frente}\\.billed\\)\\}\\s*\\{" · "\\}\\s*\\{brCurrency\\(model\\.realizedBilling${frente}\\.billedValue\\)\\}`,
      ),
      frente,
    );
  }
  // A explicação da Social que eu tinha posto embaixo da linha do meio saiu: a conta fecha sozinha.
  assert.ok(!dashboard.includes("data-billed-month-breakdown"));
  assert.ok(!dashboard.includes("billedThisMonthBreakdownText"));
  // O valor da frente (com a Social cobrada) segue existindo para os outros cards.
  assert.match(dashboard, /billedValue: billedValueOf\(records\)/);
  assert.match(dashboard, /model\.realizedBilledValue|realizedBilledValue = realizedBillingTotal\.value/);
});

test("the value of the billed line leaves the Social that was charged out of it", () => {
  const registro = (status, social, value) => ({ status, social, value });
  const registros = [
    registro("Faturada", false, 100),
    registro("Faturada", false, 200),
    registro("Faturada", true, 50), // Social já cobrada: conta só em Social
    registro("Backlog", false, 0),
    registro("Não faturada — Social", true, 0),
  ];
  assert.equal(h.billedValueOf(registros), 300);
  // A quantidade da linha é a das Faturadas, a mesma conta dos cards.
  assert.equal(h.countImplantationSituations(registros.map((r) => ({ ...r, front: "VCG" }))).billed, 2);
  assert.equal(h.billedValueOf([]), 0);
  // Sem Social cobrada (Serviços de set/26), o valor é o mesmo de antes.
  assert.equal(h.billedValueOf([registro("Faturada", false, 168609.6)]), 168609.6);
});
