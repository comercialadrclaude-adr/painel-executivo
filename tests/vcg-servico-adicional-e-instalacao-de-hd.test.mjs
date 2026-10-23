import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (20/10/2026), com duas matrículas do Excel das faturáveis de out/26:
//
// 1) 102931617 (VCG): Backlog em "Pendente de Tratativa" só porque a O.S. de implantação
//    trazia serviço adicional. O Consulta Cliente a mostra Ativa e com titular de verdade:
//    "Porque esse cliente está como tratativa pendente se já está tudo certo com ele?" e
//    "Essa não teve nenhum serviço que fosse impeditivo". Decisão: Ativa + titular válido
//    libera, na Base Faturável e nas Implantações da VCG.
// 2) 103122699: venda de 14/10, Instalação de HD executada em 15/10, ligação ainda Inativa. Ela
//    ficava em "Pendente de Implantação" (nenhuma Ligação de Água finalizada): "teve Instalação
//    de HD mas está inativa e deveria contar como Pendente de Tratativa. Isso deve contar como
//    implantação também". Decisão: só nas matrículas faturáveis; a aba Implantações não muda.

const source = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "isImplantation",
  "isHdInstallation",
  "implantationTrailByConnection",
  "buildRealizedImplantationRecords",
  "countImplantationSituations",
  "implantationSituationKey",
  "backlogReason",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const consulta = (extra = {}) => ({
  subCategory: "RESIDENCIAL NORMAL",
  connectionStatus: "ATIVA",
  city: "RIO BONITO",
  customerName: "DEBORA GONCALVES ALVARENGA",
  installedAt: new Date(2026, 9, 5),
  ...extra,
});
const implantacao = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Ligação de Água",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGEXTIN-008",
    DATA: "05/10/2026",
    CIDADE: "RIO BONITO",
    "CODIGO DESCRICAO": "317007-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4 - TERRA",
    ...extra,
  });
const comServicoAdicional = (linha) => ({ ...linha, __SERVICO_ADICIONAL: true });
// O nome que as O.S. trazem: o genérico, como no cadastro ainda sem titular.
const NOME_GENERICO = new Map([["102931617", [{ name: "REALIZE SEU CADASTRO COM A AGUAS DO RIO", source: "Atividades" }]]]);
const NOME_VALIDO = new Map([["102931617", [{ name: "DEBORA GONCALVES ALVARENGA", source: "Atividades" }]]]);

function registro(linhas, { consultaCliente, nomes = NOME_GENERICO } = {}) {
  const [primeiro] = h.buildRealizedImplantationRecords(
    linhas,
    new Map(),
    new Map(),
    nomes,
    new Map(),
    new Map(),
    new Map(consultaCliente ? [["102931617", consultaCliente]] : []),
  );
  return primeiro;
}

test("VCG: serviço adicional does not hold an implantation the Consulta Cliente shows Ativa with a valid holder", () => {
  const linha = comServicoAdicional(implantacao("102931617"));
  const liberada = registro([linha], { consultaCliente: consulta() });
  assert.equal(liberada.front, "VCG");
  assert.equal(liberada.status, "Backlog");
  // A contagem dos cards: Backlog, e não mais Clientes sem cadastro.
  const contagem = plain(h.countImplantationSituations([liberada]));
  assert.equal(contagem.backlog, 1);
  assert.equal(contagem.withoutRegistration, 0);
  assert.equal(h.implantationSituationKey(liberada), "backlog");
});

test("VCG: serviço adicional still holds it when the Consulta Cliente does not prove the ligação is ready", () => {
  const linha = comServicoAdicional(implantacao("102931617"));
  const seguraPelaOS = { nomes: NOME_VALIDO };
  // Sem registro no Consulta Cliente nada prova que esteja pronta: segue como era.
  assert.equal(registro([linha], seguraPelaOS).status, "Com serviço adicional");
  // Ligação que não está Ativa (inativa, cortada, provisória...): não libera.
  for (const situacao of ["INATIVA", "CORTADA", "CORTE PEDIDO", "DESATIVADA", "PROVISORIA"])
    assert.equal(
      registro([linha], { ...seguraPelaOS, consultaCliente: consulta({ connectionStatus: situacao }) }).status,
      "Com serviço adicional",
      situacao,
    );
  // Ativa, mas ainda sem titular de verdade: também não libera.
  assert.equal(
    registro([linha], { ...seguraPelaOS, consultaCliente: consulta({ customerName: "REALIZE SEU CADASTRO COM A AGUAS DO RIO" }) }).status,
    "Com serviço adicional",
  );
  // E, na VCG, "Com serviço adicional" segue contando em Clientes sem cadastro.
  const contagem = plain(h.countImplantationSituations([registro([linha], seguraPelaOS)]));
  assert.equal(contagem.withoutRegistration, 1);
  assert.equal(contagem.backlog, 0);
});

test("Serviços keeps its serviço adicional status: the release is only for the VCG", () => {
  const servicos = comServicoAdicional(implantacao("102931617", { RECURSO: "RIOIMPIN01" }));
  const r = registro([servicos], { consultaCliente: consulta() });
  assert.equal(r.front, "Serviços");
  assert.equal(r.status, "Com serviço adicional");
  // Em Serviços ela já era Backlog na contagem; nada mudou.
  assert.equal(plain(h.countImplantationSituations([r])).backlog, 1);
});

test("an implantation without serviço adicional is untouched: Backlog with a valid holder, sem cadastro without", () => {
  assert.equal(registro([implantacao("102931617")], { consultaCliente: consulta() }).status, "Backlog");
  assert.equal(registro([implantacao("102931617")], { nomes: NOME_VALIDO }).status, "Backlog");
  assert.equal(registro([implantacao("102931617")]).status, "Clientes sem cadastro");
});

test("the released VCG implantation is Aguardando faturamento in the Backlog of the Base Faturável", () => {
  const liberada = registro([comServicoAdicional(implantacao("102931617"))], { consultaCliente: consulta() });
  const trilha = h.implantationTrailByConnection([comServicoAdicional(implantacao("102931617"))], new Set(["102931617"]));
  const motivo = plain(
    h.backlogReason({
      saleMonth: "2026-10",
      trail: trilha.get("102931617"),
      situation: liberada.status,
      front: liberada.front,
      consulta: consulta(),
      connection: "102931617",
    }),
  );
  assert.equal(motivo.stage, "awaitingBilling");
  assert.equal(motivo.key, "implantedAwaiting");
  // A que o serviço adicional ainda segura continua Pendente de Tratativa.
  const presa = plain(
    h.backlogReason({
      saleMonth: "2026-10",
      trail: trilha.get("102931617"),
      situation: "Com serviço adicional",
      front: "VCG",
      consulta: consulta({ connectionStatus: "CORTADA" }),
      connection: "102931617",
    }),
  );
  assert.equal(presa.stage, "pendingTreatment");
  assert.equal(presa.key, "implantedAdditionalService");
});

// ---------------------------------------------------------------------------------------------
// Instalação de HD

const hd = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Hidrometria",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOHIDIN-001",
    DATA: "15/10/2026",
    CIDADE: "RIO BONITO",
    "CODIGO DESCRICAO": "204001-INSTALAÇÃO DE HD",
    ...extra,
  });
const venda = (matricula) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Venda Potenciais/Factíveis",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGVENIN-002",
    DATA: "15/10/2026",
    "CODIGO DESCRICAO": "313001-VENDAS FACTÍVEL ÁGUA",
  });
const trilha = (linhas, matriculas = ["103122699"]) =>
  h.implantationTrailByConnection(linhas, new Set(matriculas));
const dia = (data) => (data ? `${data.getDate()}/${data.getMonth() + 1}/${data.getFullYear()}` : null);

test("an executed Instalação de HD is the finalized implantation of a faturável matrícula without any Ligação de Água", () => {
  const t = trilha([venda("103122699"), hd("103122699")]).get("103122699");
  assert.equal(dia(t.finalizedAt), "15/10/2026");
  assert.equal(t.finalizedByHd, true);
  assert.equal(t.attempt, null);
  // O código antigo da mesma O.S. (104001) também é a instalação.
  const antigo = trilha([hd("103122699", { "CODIGO DESCRICAO": "104001-INSTALAÇÃO DE HD" })]).get("103122699");
  assert.equal(antigo.finalizedByHd, true);
});

test("the HD installation that counts is executed and is an installation, not a replacement", () => {
  // Substituição de HD não é instalação; a O.S. cancelada ou paralisada também não.
  for (const extra of [
    { "CODIGO DESCRICAO": "204005-SUBSTITUIÇÃO DE HD (SEM CUSTO)" },
    { "CODIGO DESCRICAO": "110032-VISTORIA DE IRREGULARIDADE - FURTO DE HD" },
    { "STATUS DA ATIVIDADE": "Cancelada" },
    { "STATUS DA ATIVIDADE": "Paralisada" },
  ])
    assert.equal(trilha([hd("103122699", extra)]).get("103122699"), undefined, JSON.stringify(extra));
  // Outra matrícula (que não é a de uma venda faturável) nem entra na trilha.
  assert.equal(trilha([hd("103000001")]).get("103000001"), undefined);
});

test("a finalized Ligação de Água wins over the HD installation, and its attempts keep their meaning", () => {
  const comAgua = trilha([
    hd("103122699", { DATA: "20/10/2026" }),
    implantacao("103122699", { DATA: "10/10/2026" }),
  ]).get("103122699");
  assert.equal(dia(comAgua.finalizedAt), "10/10/2026");
  assert.ok(!comAgua.finalizedByHd);
  // Sem Ligação de Água finalizada, a HD vale mesmo havendo tentativa que não terminou.
  const tentativa = trilha([
    implantacao("103122699", { "STATUS DA ATIVIDADE": "Paralisada", DATA: "12/10/2026" }),
    hd("103122699"),
  ]).get("103122699");
  assert.equal(dia(tentativa.finalizedAt), "15/10/2026");
  assert.equal(tentativa.finalizedByHd, true);
  assert.equal(tentativa.attempt.status, "PARALISADA");
});

test("the Implantações tab does not count the HD installation: only the faturável matrículas do", () => {
  assert.equal(h.isImplantation(hd("103122699")), false);
  assert.equal(h.isHdInstallation(hd("103122699")), true);
  assert.equal(h.isHdInstallation(venda("103122699")), false);
  // A conta da aba (isImplantation) continua sendo só a Ligação de Água finalizada.
  const inicio = source.indexOf("function isImplantation(");
  const predicado = source.slice(inicio, source.indexOf("\n}\n", inicio));
  assert.doesNotMatch(predicado, /HD/);
});

const instalada = (extra = {}) => ({
  subCategory: "RESIDENCIAL NORMAL",
  connectionStatus: "INATIVA",
  city: "RIO BONITO",
  customerName: "LUCIANA BENVINDO MARTINS PINTO",
  installedAt: new Date(2026, 9, 15, 12, 3),
  ...extra,
});
const motivo = (consultaCliente, linhas = [venda("103122699"), hd("103122699")]) =>
  plain(
    h.backlogReason({
      saleMonth: "2026-10",
      trail: trilha(linhas).get("103122699"),
      situation: null,
      consulta: consultaCliente,
      connection: "103122699",
    }),
  );

test("HD installed on an Inativa ligação is Pendente de Tratativa, not Pendente de Implantação", () => {
  // O caso do usuário: a 103122699, com o titular válido e a ligação Inativa.
  const inativa = motivo(instalada());
  assert.equal(inativa.stage, "pendingTreatment");
  assert.equal(inativa.key, "implantedInactive");
  assert.match(inativa.detail, /Instalação de HD executada em 15\/10\/2026 \(vale como implantação\)/);
  // Sem a HD e sem data de instalação no Consulta Cliente, a mesma matrícula é Pendente de Implantação
  // (com a data, o Consulta Cliente prova a instalação: veja instalada-no-consulta-cliente.test.mjs).
  assert.equal(motivo(instalada({ installedAt: null }), [venda("103122699")]).stage, "pendingImplantation");
  // Sem titular válido: pendente de tratativa pelo cadastro.
  assert.equal(motivo(instalada({ customerName: "LOTE NAO CADASTRADO" })).key, "implantedNoRegistration");
  // Ligação provisória.
  assert.equal(motivo(instalada({ connectionStatus: "PROVISORIA" })).key, "implantedProvisional");
});

test("HD installed on an Ativa ligação with a valid holder is ready to bill", () => {
  const pronta = motivo(instalada({ connectionStatus: "ATIVA" }));
  assert.equal(pronta.stage, "awaitingBilling");
  assert.equal(pronta.key, "implantedAwaiting");
  // Sem registro no Consulta Cliente nada prova que esteja inativa: segue pronta.
  assert.equal(motivo(undefined).stage, "awaitingBilling");
});

test("the docs record both rules", async () => {
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  assert.match(claude, /Ativa \+ titular válido libera/);
  assert.match(claude, /Instalação de HD/);
  assert.match(readme, /Instalação de HD/);
});
