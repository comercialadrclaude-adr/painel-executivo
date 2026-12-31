import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (07/10/2026):
//
// 1) A matrícula com desdobro (coluna "Serviço adicionais resposta" de qualquer
//    O.S. dela) chegou a sair das vendas faturáveis (#102, 07/10/2026 de manhã).
//    Depois o usuário pediu para voltar à contagem anterior ("volte para quando os
//    faturáveis eram 62"): hoje ela CONTA como as outras, nas vendas faturáveis e
//    nas implantações, e o desdobro só é contado à parte (cartão da Auditoria).
// 2) O Backlog da venda faturável se abre embaixo em três etapas: Pendente de
//    Implantação (não houve implantação finalizada), Pendente de Tratativa
//    (houve, mas falta nome válido, ou está inativa ou provisória) e o que está
//    tudo certo para faturar.

const source = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "connectionKey",
  "val",
  "activityType",
  "activityStatus",
  "activityTeam",
  "activityCode",
  "activityFaturableConnection",
  "implantationMatricula",
  "isImplantationTeam",
  "isImplantation",
  "isVcgSale",
  "isDesdobroMatricula",
  "hasDesdobro",
  "connectionsWithDesdobro",
  "markDesdobroMatriculas",
  "implantationCountsAsBacklog",
  "pickImplantationSituation",
  "countImplantationSituations",
  "backlogReason",
  "backlogReasonCounts",
  "backlogStageCounts",
  "faturableBox",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

// A leitura de uma linha: o trecho real de normalizedRow, com a coluna "Serviço
// adicionais resposta".
const trecho = source.slice(
  source.indexOf("const ADDITIONAL_SERVICE_FLAG"),
  source.indexOf("function val("),
);
const leitura = vm.createContext({
  Set,
  norm: h.norm,
  PRESERVED_SERVICE_MARKERS: vm.runInNewContext(
    source.match(/const PRESERVED_SERVICE_MARKERS =\s*(\/.+\/g);/)[1],
  ),
  NORMALIZED_ROW_KEEP_KEYS: new Set(["SERVICO ADICIONAIS RESPOSTA", "MATRICULA", "OBSERVACAO", "TIPO DE ATIVIDADE"]),
  activityType: h.activityType,
  TERM_SERVICE_COLUMN_KEYS: new Set(["SERVICO ADICIONAIS RESPOSTA"]),
  preservedServiceMarkers: (value) => (String(value ?? "").trim() ? "SEM CODIGO DE TERMO" : null),
});
vm.runInContext(
  ts.transpileModule(trecho, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText + "\nglobalThis.__out = { normalizedRow, hasAdditionalService, hasDesdobro, isDesdobroResponse };",
  leitura,
);
const { normalizedRow, hasAdditionalService, hasDesdobro: lerDesdobro, isDesdobroResponse } = leitura.__out;
const ler = (registro) => normalizedRow(registro, "a.xlsx", "s", "p", 0);

test("the desdobro is the column filled with any phrase or service; empty means no desdobro", () => {
  // O usuário (07/10/2026): "aparece alguma frase ou tipo de serviço. Se o campo
  // estiver vazio, não houve desdobro." Não há palavra fixa a procurar.
  for (const texto of [
    "DESDOBRO DE LIGAÇÃO",
    "desdobramento de ligação",
    "VISTORIA DE IRREGULARIDADE - PÓS VARREDURA",
    "SUBSTITUIÇÃO DE HD (SEM CUSTO)",
    "Troca de titularidade",
  ]) {
    const linha = ler({ Matrícula: "103000001", "Serviço adicionais resposta": texto });
    assert.equal(lerDesdobro(linha), true, texto);
    // É também um serviço adicional: a marca antiga continua valendo.
    assert.equal(hasAdditionalService(linha), true, texto);
  }
  // Campo vazio (ou só espaços), ou sem a coluna: não houve desdobro.
  for (const registro of [
    { Matrícula: "2", "Serviço adicionais resposta": "" },
    { Matrícula: "3", "Serviço adicionais resposta": "   " },
    { Matrícula: "4" },
  ])
    assert.equal(lerDesdobro(ler(registro)), false, JSON.stringify(registro));
  // Só a coluna Serviço adicionais resposta conta: texto em outra coluna não marca.
  assert.equal(lerDesdobro(ler({ Matrícula: "5", Observação: "desdobro" })), false);
  // A variante da coluna sem acento também é a coluna.
  assert.equal(lerDesdobro(ler({ Matrícula: "6", "Servicos adicionais resposta": "algum serviço" })), true);
});

test("the answer of a term or of a VCG service (it brings a known code) is not a desdobro", () => {
  // A mesma coluna traz a resposta dos termos (110013/210013/310013), do 218003 e da
  // equipe RIOVCGEXTIN, muitas vezes como "310013 - descrição". Tratá-la como desdobro
  // tiraria da implantação a matrícula que só teve um termo, então fica de fora.
  for (const texto of ["110013", "310013 - TERMO DE IRREGULARIDADE", "210013; 110013", "218003", "RIOVCGEXTIN-001"])
    assert.equal(isDesdobroResponse(texto), false, texto);
  // Mas a palavra desdobro vale sempre, mesmo ao lado de um código; e qualquer frase
  // sem código reconhecido é desdobro.
  assert.equal(isDesdobroResponse("310013 + DESDOBRO"), true);
  assert.equal(isDesdobroResponse("vistoria pós varredura"), true);
  assert.equal(isDesdobroResponse(""), false);
  assert.equal(isDesdobroResponse(null), false);
  // Na linha lida, o termo não marca a matrícula.
  assert.equal(lerDesdobro(ler({ Matrícula: "7", "Serviço adicionais resposta": "310013" })), false);
});

test("the parser was bumped so the folder is read again and the desdobro is seen", () => {
  // Sem reler a pasta, o texto "desdobro" já tinha sido descartado e nenhuma
  // matrícula com desdobro seria vista.
  assert.ok(Number(source.match(/const PARSER_VERSION = (\d+);/)[1]) >= 22, "PARSER_VERSION tem de ser 22 ou mais");
  assert.match(source, /A versão 21 marca, já na leitura, o desdobro/);
  // A 22 muda o que é desdobro (coluna preenchida, e não a palavra): a pasta é relida de novo.
  assert.match(source, /A versão 22 muda o que é desdobro/);
});

const os = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Ligação de Água",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGEXTIN-001",
    "CODIGO DESCRICAO": "317007-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4",
    ...extra,
  });
const venda = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Venda Potenciais/Factíveis",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGVENIN-001",
    "CODIGO DESCRICAO": "313001",
    ...extra,
  });

test("collects the matrículas with desdobro from any O.S., of any type and month", () => {
  const linhas = [
    { ...os("103000001"), __DESDOBRO: true },
    // Outro tipo de O.S. (e outro mês): a matrícula é a mesma, o desdobro vale.
    { ...os("103000002", { "TIPO DE ATIVIDADE": "Termo", DATA: new Date(2026, 9, 3) }), __DESDOBRO: true },
    os("103000003"),
    // A matrícula escrita com pontos é a mesma matrícula (só os dígitos valem).
    { ...os("103.000.004"), __DESDOBRO: true },
    // O.S. sem matrícula não tem a quem atribuir o desdobro.
    { ...appRow(h, { "TIPO DE ATIVIDADE": "Termo" }), __DESDOBRO: true },
  ];
  const conjunto = h.connectionsWithDesdobro(linhas);
  assert.deepEqual([...conjunto].sort(), ["103000001", "103000002", "103000004"]);
  assert.equal(conjunto.has("103000003"), false);
  assert.equal(h.hasDesdobro(linhas[0]), true);
  assert.equal(h.hasDesdobro(linhas[2]), false);
  assert.equal(h.hasDesdobro(null), false);
});

test("the desdobro stamps every row of the matrícula, and only those", () => {
  const linhas = [
    { ...os("103000001"), __DESDOBRO: true }, // a O.S. do desdobro
    venda("103000001"), // outra O.S. da mesma matrícula, sem o texto
    os("103000002"), // outra matrícula
  ];
  const conjunto = h.connectionsWithDesdobro(linhas);
  const marcadas = h.markDesdobroMatriculas(linhas, conjunto);
  assert.deepEqual(Array.from(marcadas, (linha) => h.isDesdobroMatricula(linha)), [true, true, false]);
  // Só as linhas da matrícula são copiadas; as outras são as mesmas do cache.
  assert.notEqual(marcadas[0], linhas[0]);
  assert.equal(marcadas[2], linhas[2]);
  // Sem desdobro nenhum, a lista volta como veio.
  assert.equal(h.markDesdobroMatriculas(linhas, new Set()), linhas);
});

test("a matrícula with desdobro is still a faturável sale, and its implantation counts too", () => {
  const linhas = [
    { ...os("103000001"), __DESDOBRO: true },
    venda("103000001"),
    os("103000002"),
    venda("103000002"),
  ];
  const marcadas = h.markDesdobroMatriculas(linhas, h.connectionsWithDesdobro(linhas));
  // A marca existe (serve para contar), mas NÃO tira a venda: as duas vendas contam,
  // com ou sem a marca (pedido do usuário: "volte para quando os faturáveis eram 62").
  assert.deepEqual(Array.from(linhas, h.isVcgSale), [false, true, false, true]);
  assert.deepEqual(Array.from(marcadas, h.isVcgSale), [false, true, false, true]);
  assert.deepEqual(Array.from(marcadas, (linha) => h.isDesdobroMatricula(linha)), [true, true, false, false]);
  // A implantação também segue contando: toda Ligação de Água finalizada.
  assert.deepEqual(Array.from(marcadas, h.isImplantation), [true, false, true, false]);
  // O predicado de venda não conhece mais o desdobro (nem a exceção que o tirava).
  const inicio = source.indexOf("function isVcgSale(");
  const predicado = source.slice(inicio, source.indexOf("\n}\n", inicio));
  assert.doesNotMatch(predicado, /esdobro/);
  assert.doesNotMatch(source, /isVcgSaleIgnoringDesdobro/);
});

test("the implantations ignore the desdobro entirely, in the predicate, the cohorts and the tree", () => {
  // O predicado de implantação nem menciona o desdobro.
  const inicio = source.indexOf("function isImplantation(");
  const predicado = source.slice(inicio, source.indexOf("\n}\n", inicio));
  assert.doesNotMatch(predicado, /esdobro/);
  assert.doesNotMatch(source, /isImplantationIgnoringDesdobro/);
  // A coorte guardada dos meses fechados não é filtrada por desdobro…
  assert.doesNotMatch(source, /!desdobroConnections\.has\(record\.connection\)/);
  // …e a nota da aba Árvore segue a de antes.
  const nota = source.slice(source.indexOf("function duplicateImplantationsNote("), source.indexOf("function implantationMeasure("));
  assert.doesNotMatch(nota, /desdobro/);
  assert.match(source, /\{duplicateImplantationsNote\(model\.implantationDuplicates\)\}/);
  // A implantação com a coluna preenchida continua com o status de antes: "Com
  // serviço adicional" (Backlog em Serviços, Clientes sem cadastro na VCG).
  const registro = (status, front) => ({ status, front, social: false });
  assert.equal(h.countImplantationSituations([registro("Com serviço adicional", "Serviços")]).backlog, 1);
  assert.equal(h.countImplantationSituations([registro("Com serviço adicional", "VCG")]).withoutRegistration, 1);
});

test("the desdobro does not touch the other predicates of the panel", () => {
  // As visitas e o resultado do VCG (O.S. percorridas, efetividade) e a venda
  // comercial não passam pelo desdobro: a O.S. foi feita e o painel a conta.
  for (const nome of ["isVisitedVcg", "isProgrammedVcg", "isCommercialSale"]) {
    const inicio = source.indexOf(`function ${nome}(`);
    const bloco = source.slice(inicio, source.indexOf("\n}\n", inicio));
    assert.doesNotMatch(bloco, /Desdobro/, nome);
  }
});

test("the implantation counts as Backlog by the same rule as the Implantações tab", () => {
  const situacoes = ["Faturada", "Não faturada — Social", "Backlog", "Com serviço adicional", "Clientes sem cadastro"];
  for (const status of situacoes)
    for (const front of ["Serviços", "VCG"]) {
      const registro = { status, front, social: false };
      assert.equal(
        h.implantationCountsAsBacklog(registro),
        h.countImplantationSituations([registro]).backlog === 1,
        `${status} / ${front}`,
      );
    }
  const vcgSemCadastro = { status: "Clientes sem cadastro", front: "VCG" };
  const servicosBacklog = { status: "Backlog", front: "Serviços" };
  assert.deepEqual(plain(h.pickImplantationSituation([vcgSemCadastro, servicosBacklog])), servicosBacklog);
  assert.deepEqual(plain(h.pickImplantationSituation([vcgSemCadastro])), vcgSemCadastro);
  assert.equal(h.pickImplantationSituation([]), null);
});

const trail = { finalizedAt: new Date(2026, 8, 21), attempt: null };
const consulta = (extra = {}) => ({
  subCategory: "RESIDENCIAL NORMAL",
  connectionStatus: "ATIVA",
  city: "RIO BONITO",
  customerName: "MARIA DA SILVA",
  installedAt: null,
  hasMeter: true,
  ...extra,
});
const motivo = (entrada) =>
  plain(h.backlogReason({ saleMonth: "2026-09", trail: undefined, situation: null, consulta: undefined, ...entrada }));

test("without a finalized implantation, the Backlog is Pendente de Implantação", () => {
  for (const [nome, entrada] of [
    ["nada", {}],
    ["só o Consulta Cliente", { consulta: consulta() }],
    // Só a ligação provisória não prova a instalação (a data do Consulta Cliente das outras vale como implantação).
    ["provisória instalada sem O.S.", { consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2026, 9, 1) }) }],
    ["provisória instalada antes do mês", { consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2025, 8, 30) }) }],
    ["paralisada", { trail: { finalizedAt: null, attempt: { date: new Date(2026, 8, 25), status: "PARALISADA" } }, consulta: consulta() }],
    ["encerrada com ocorrência", { trail: { finalizedAt: null, attempt: { date: new Date(2026, 8, 25), status: "ENCERRADA COM OCORRENCIA" } }, consulta: consulta() }],
    ["cancelada", { trail: { finalizedAt: null, attempt: { date: new Date(2026, 8, 25), status: "CANCELADA" } }, consulta: consulta() }],
  ])
    assert.equal(motivo(entrada).stage, "pendingImplantation", nome);
  // A matrícula provisória (926…) não cruza com a implantação, que sai com a
  // definitiva: o motivo diz isso em vez de parecer um buraco nos dados.
  const provisoria = motivo({ connection: "92600000001" });
  assert.equal(provisoria.stage, "pendingImplantation");
  assert.match(provisoria.detail, /matrícula definitiva/);
});

test("implanted but not ready to bill is Pendente de Tratativa: no valid name, inactive or provisional", () => {
  const tratativa = (entrada) => motivo({ trail, situation: "Backlog", front: "VCG", consulta: consulta(), ...entrada });
  // Sem nome válido (a situação das Implantações diz "Clientes sem cadastro").
  const semNome = tratativa({ situation: "Clientes sem cadastro" });
  assert.equal(semNome.stage, "pendingTreatment");
  assert.equal(semNome.key, "implantedNoRegistration");
  // Sem nome válido, lido do Consulta Cliente (implantação de outro mês).
  assert.equal(
    tratativa({ situation: null, consulta: consulta({ customerName: "LOTE NAO CADASTRADO" }) }).stage,
    "pendingTreatment",
  );
  // Inativa ou desativada.
  for (const status of ["INATIVA", "DESATIVADA"]) {
    const inativa = tratativa({ consulta: consulta({ connectionStatus: status }) });
    assert.equal(inativa.stage, "pendingTreatment", status);
    assert.equal(inativa.key, "implantedInactive", status);
  }
  // Provisória.
  const provisoria = tratativa({ consulta: consulta({ connectionStatus: "PROVISORIA" }) });
  assert.equal(provisoria.stage, "pendingTreatment");
  assert.equal(provisoria.key, "implantedProvisional");
  // Na VCG o serviço adicional impede o faturamento (conta em Clientes sem cadastro).
  const adicional = tratativa({ situation: "Com serviço adicional" });
  assert.equal(adicional.stage, "pendingTreatment");
  assert.equal(adicional.key, "implantedAdditionalService");
});

test("implanted with everything right is Aguardando faturamento", () => {
  const pronta = motivo({ trail, situation: "Backlog", front: "VCG", consulta: consulta() });
  assert.equal(pronta.stage, "awaitingBilling");
  assert.equal(pronta.key, "implantedAwaiting");
  // Em Serviços o serviço adicional continua Backlog e pronto para faturar, como nas Implantações.
  assert.equal(
    motivo({ trail, situation: "Com serviço adicional", front: "Serviços", consulta: consulta() }).stage,
    "awaitingBilling",
  );
  // Sem registro no Consulta Cliente, nada prova que esteja inativa: segue pronta.
  assert.equal(motivo({ trail, situation: "Backlog", front: "Serviços" }).stage, "awaitingBilling");
});

test("the three stages add up to the Backlog, and every reason belongs to one stage", () => {
  const motivos = [
    motivo({}),
    motivo({ consulta: consulta({ connectionStatus: "PROVISORIA", installedAt: new Date(2026, 9, 1) }) }),
    motivo({ trail, situation: "Clientes sem cadastro", front: "VCG" }),
    motivo({ trail, situation: "Backlog", front: "VCG", consulta: consulta({ connectionStatus: "INATIVA" }) }),
    motivo({ trail, situation: "Backlog", front: "VCG", consulta: consulta() }),
    motivo({ trail, situation: "Backlog", front: "VCG", consulta: consulta() }),
  ];
  const etapas = plain(h.backlogStageCounts(motivos));
  assert.deepEqual(etapas, { pendingImplantation: 2, pendingTreatment: 2, awaitingBilling: 2 });
  assert.equal(Object.values(etapas).reduce((soma, n) => soma + n, 0), motivos.length);
  // Cada motivo do card tem etapa, e a contagem por motivo soma o mesmo total.
  assert.equal(plain(h.backlogReasonCounts(motivos)).reduce((soma, c) => soma + c.count, 0), motivos.length);
  const tabela = source.slice(source.indexOf("const BACKLOG_REASONS:"), source.indexOf("const BACKLOG_REASON_INFO"));
  assert.equal((tabela.match(/stage: "/g) ?? []).length, (tabela.match(/key: "/g) ?? []).length);
});

test("the box is still Faturadas, Social, Troca de titularidade or Backlog: the stages only open the Backlog", () => {
  assert.equal(h.faturableBox("Faturada"), "billed");
  assert.equal(h.faturableBox("Social"), "social");
  assert.equal(h.faturableBox("Troca de titularidade"), "ownerChange");
  for (const status of ["Faturável", "Provisória", "Sem base de consulta"])
    assert.equal(h.faturableBox(status), "backlog", status);
  // A quarta caixinha do desenho anterior ("Sem Implantação") não existe mais: o
  // que não tem implantação é uma etapa do Backlog, não uma caixinha. A quarta de hoje é a Troca de
  // titularidade (27/10/2026), que não fatura e por isso fica fora do Backlog.
  assert.match(source, /type FaturableBox = "billed" \| "social" \| "ownerChange" \| "backlog";/);
  assert.doesNotMatch(source, /Sem Implantação/);
});

test("the faturável Forms count the desdobro, and the audit only says how many there are", () => {
  // Toda resposta Faturável do Forms é faturável, com ou sem desdobro.
  assert.match(source, /const isFaturableForm = \(row: Row\) => formType\(row\) === "Faturável";/);
  assert.doesNotMatch(source, /!desdobroConnections\.has\(formMatricula\(row\)\)/);
  assert.match(source, /const generalFaturableForms = generalValidForms\.filter\(isFaturableForm\);/);
  assert.match(source, /const faturableForms = validForms\.filter\(isFaturableForm\);/);
  // A evolução mensal usa a mesma regra, sem exceção.
  assert.match(source, /formType\(row\) === "Faturável",\s*\);\s*const vcgSaleKeys/);
  // A conferência dos Forms não desconta mais nada.
  assert.doesNotMatch(source, /desdobroFaturableFormRecords|desdobroExcluded/);
  // O cartão da Auditoria e a linha do Excel dizem quantas faturáveis têm desdobro (já contadas).
  assert.match(source, /label="Faturáveis com desdobro"/);
  assert.match(source, /value=\{brNumber\(model\.faturablesWithDesdobro\)\}/);
  assert.match(source, /Valor: model\.faturablesWithDesdobro/);
  assert.match(source, /Indicador: "Matrículas faturáveis com desdobro \(já contadas\)"/);
  // A conta: venda 313001 ou Forms Faturável de matrícula com desdobro.
  const inicio = source.indexOf("const faturablesWithDesdobro = new Set(");
  const bloco = source.slice(inicio, source.indexOf(".size;", inicio));
  assert.match(bloco, /isVcgSale\(row\) && isDesdobroMatricula\(row\)/);
  assert.match(bloco, /isFaturableForm\(row\) &&\s*desdobroConnections\.has\(formMatricula\(row\)\)/);
});

test("the conferences check that the three stages add up to the Backlog of each card", () => {
  for (const [indicador, campo] of [
    ["Base Faturável: etapas do Backlog", "vcgSalesBacklogStages"],
    ["Base Faturável (Cadastro VCG): etapas do Backlog", "vcgFaturableBacklogStages"],
  ]) {
    const inicio = source.indexOf(`indicator: "${indicador}"`);
    assert.ok(inicio > 0, `falta a conferência "${indicador}"`);
    const bloco = source.slice(inicio, source.indexOf("criterion:", inicio));
    for (const etapa of ["pendingImplantation", "pendingTreatment", "awaitingBilling"])
      assert.ok(bloco.includes(`${campo}.${etapa}`), `${indicador}: falta ${etapa}`);
  }
});

// Pedido do usuário (08/10/2026), sobre as 8 O.S. da VCG de set/26 cuja resposta trazia só
// código de termo (310013 "IRREGULARIDADE IDENTIFICADA", com ou sem a vistoria 310031) e que
// o painel deixava de fora do desdobro: "Pode contar".
test("an implantation O.S. with only a termo code in the answer counts as desdobro", () => {
  const resposta = "310031 - VISTORIA DE IRREGULARIDADE - PÓS VARREDURA;310013 - IRREGULARIDADE IDENTIFICADA;";
  const implantacao = ler({ Matrícula: "109900048", "Tipo de Atividade": "Ligação de Água", "Serviço adicionais resposta": resposta });
  // A resposta, sozinha, continua sendo "de termo" (a exceção vale para o texto)...
  assert.equal(isDesdobroResponse(resposta), false);
  // ...mas na O.S. de Ligação de Água ela conta como desdobro.
  assert.equal(lerDesdobro(implantacao), true);
  assert.equal(
    lerDesdobro(ler({ Matrícula: "2", "Tipo de Atividade": "Ligação de Água", "Serviço adicionais resposta": "310013 - IRREGULARIDADE IDENTIFICADA;" })),
    true,
  );
  // Fora da implantação (a O.S. do próprio termo, sem ser Ligação de Água), o código de termo
  // segue não marcando a matrícula.
  assert.equal(lerDesdobro(ler({ Matrícula: "3", "Tipo de Atividade": "Irregularidade", "Serviço adicionais resposta": "310013" })), false);
  assert.equal(lerDesdobro(ler({ Matrícula: "4", "Serviço adicionais resposta": "310013" })), false);
  // A coluna vazia na implantação continua sem desdobro.
  assert.equal(lerDesdobro(ler({ Matrícula: "5", "Tipo de Atividade": "Ligação de Água", "Serviço adicionais resposta": "" })), false);
});

test("the matrícula of such an implantation O.S. is counted with desdobro, and nothing else changes", () => {
  const comCodigo = { ...os("109900032"), __SERVICO_ADICIONAL: true }; // só o código de termo, sem __DESDOBRO
  const semResposta = os("103000009");
  const termo = { ...venda("103000008"), __SERVICO_ADICIONAL: true }; // O.S. que não é Ligação de Água
  const conjunto = h.connectionsWithDesdobro([comCodigo, semResposta, termo]);
  assert.deepEqual([...conjunto], ["109900032"]);
  assert.equal(h.hasDesdobro(comCodigo), true);
  assert.equal(h.hasDesdobro(semResposta), false);
  assert.equal(h.hasDesdobro(termo), false);
  // A regra é só da contagem: a leitura da pasta não mudou por causa dela, então ela não exigiu novo
  // PARSER_VERSION (a versão subiu depois por outro motivo: o serviço 117007 de Outros canais, na 24).
  assert.ok(Number(source.match(/const PARSER_VERSION = (\d+);/)[1]) >= 23);
});
