import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Troca de titularidade (pedido do usuário, 27/10/2026: "Se já houve implantação na matrícula antes
// da O.S. e o nome do cliente foi incluído ou modificado, depois de comparar o que veio de rua com o
// Consulta Cliente, ele deve ser classificado como Troca de titularidade, pois não vai faturar porque
// já havia instalação de hidrômetro"). É a quarta caixinha da Base Faturável, ao lado de Faturadas,
// Social e Backlog, e só existe quando as três provas aparecem juntas.

const source = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "ownerChangeEvidence",
  "sameCustomerName",
  "faturableStatus",
  "faturableKeyStatus",
  "faturableStatusCounts",
  "faturableBox",
  "faturableKindBoxes",
  "faturableKeyItems",
  "OWNER_CHANGE_MIN_AGE_DAYS",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

// Um registro do Consulta Cliente do jeito que o painel o guarda (só o que a regra lê).
const consulta = (extra = {}) => ({
  customerName: "MARIA FICTICIA RODRIGUES",
  connectionStatus: "ATIVA",
  subCategory: "RESIDENCIAL NORMAL",
  installedAt: new Date(2023, 4, 10),
  hasMeter: true,
  ...extra,
});
const prova = (extra = {}) =>
  plain(
    h.ownerChangeEvidence({
      saleMonth: "2026-09",
      consulta: consulta(),
      fieldNames: ["LOTE NAO CADASTRADO"],
      registrationForm: false,
      ...extra,
    }),
  );

test("hidrômetro de 2023 e a rua trouxe nome genérico: o nome foi INCLUÍDO, é troca de titularidade", () => {
  const evidencia = prova();
  assert.equal(evidencia.nameChange, "incluído");
  assert.equal(evidencia.fieldName, "LOTE NAO CADASTRADO");
  assert.equal(evidencia.consultaName, "MARIA FICTICIA RODRIGUES");
});

test("a resposta do Forms 'Lote não cadastrado' também vale como nome incluído", () => {
  const evidencia = prova({ fieldNames: [], registrationForm: true });
  assert.equal(evidencia.nameChange, "incluído");
  assert.match(evidencia.fieldName, /Lote não cadastrado \(Forms\)/);
});

test("a rua trouxe o nome de uma pessoa e o Consulta tem o de outra: nome MODIFICADO", () => {
  const evidencia = prova({ fieldNames: ["JOSE CARLOS PEREIRA"] });
  assert.equal(evidencia.nameChange, "modificado");
  assert.equal(evidencia.fieldName, "JOSE CARLOS PEREIRA");
});

test("o mesmo nome escrito de outro jeito não é outra pessoa", () => {
  assert.equal(h.sameCustomerName("MARIA FICTICIA RIBEIRO RODRIGUES", "MARIA FICTICIA RODRIGUES"), true);
  assert.equal(h.sameCustomerName("Maria Ficticia da Silva", "MARIA FICTICIA SILVA"), true);
  assert.equal(h.sameCustomerName("JOSE CARLOS PEREIRA", "MARIA FICTICIA RODRIGUES"), false);
  // Só um nome em comum (o sobrenome) não basta.
  assert.equal(h.sameCustomerName("ANA RODRIGUES", "MARIA RODRIGUES"), false);
  assert.equal(prova({ fieldNames: ["MARIA FICTICIA RIBEIRO RODRIGUES"] }), null);
});

test("sem hidrômetro no Consulta Cliente não há prova: a data 'Instalado em' sozinha não basta", () => {
  assert.equal(prova({ consulta: consulta({ hasMeter: false }) }), null);
  assert.equal(prova({ consulta: consulta({ installedAt: null }) }), null);
  assert.equal(prova({ consulta: undefined }), null);
});

test("a instalação precisa ser anterior à venda com folga de 90 dias (a 109900021, instalada em 31/08, fatura)", () => {
  assert.equal(h.OWNER_CHANGE_MIN_AGE_DAYS, 90);
  // Instalada no fim do mês anterior e vendida em set/26: ligação nova, não é troca de titularidade.
  assert.equal(prova({ consulta: consulta({ installedAt: new Date(2026, 7, 31) }) }), null);
  // A folga conta 90 dias para trás do dia 1º do mês da venda: 01/09 - 90 dias = 03/06.
  assert.equal(prova({ consulta: consulta({ installedAt: new Date(2026, 5, 4) }) }), null);
  assert.notEqual(prova({ consulta: consulta({ installedAt: new Date(2026, 5, 2) }) }), null);
  // Em 2023, 2024 ou 2025 passa.
  for (const ano of [2022, 2023, 2024, 2025])
    assert.notEqual(prova({ consulta: consulta({ installedAt: new Date(ano, 0, 15) }) }), null, String(ano));
});

test("ligação provisória e Consulta sem nome de verdade não provam nada", () => {
  assert.equal(prova({ consulta: consulta({ connectionStatus: "PROVISORIA" }) }), null);
  assert.equal(prova({ consulta: consulta({ customerName: "LOTE NAO CADASTRADO" }) }), null);
  assert.equal(prova({ consulta: consulta({ customerName: "REALIZE SEU CADASTRO" }) }), null);
  assert.equal(prova({ consulta: consulta({ customerName: "" }) }), null);
});

test("sem mudança de nome não é troca: a rua já trouxe o mesmo titular, ou nada trouxe", () => {
  assert.equal(prova({ fieldNames: ["MARIA FICTICIA RODRIGUES"] }), null);
  assert.equal(prova({ fieldNames: [] }), null);
});

test("a precedência é Social > Faturada > Troca de titularidade > Provisória > Sem base > Faturável", () => {
  const ativa = consulta();
  assert.equal(h.faturableStatus("103000001", ativa, false, false, true), "Troca de titularidade");
  // Faturada e Social continuam valendo mais.
  assert.equal(h.faturableStatus("103000001", ativa, true, false, true), "Faturada");
  assert.equal(h.faturableStatus("103000001", ativa, false, true, true), "Social");
  assert.equal(
    h.faturableStatus("103000001", consulta({ subCategory: "CAD UNICO" }), false, false, true),
    "Social",
  );
  // Sem a marca, o resto segue como sempre.
  assert.equal(h.faturableStatus("103000001", ativa), "Faturável");
  assert.equal(h.faturableStatus("92600000001", undefined), "Provisória");
  assert.equal(h.faturableStatus("103000001", undefined), "Sem base de consulta");
});

test("a troca de titularidade é uma caixinha à parte: fora do Backlog, e as quatro somam o total", () => {
  assert.equal(h.faturableBox("Troca de titularidade"), "ownerChange");
  const chaves = ["2026-09|MAT|103000001", "2026-09|MAT|103000002", "2026-09|MAT|103000003", "2026-09|MAT|103000004"];
  const base = new Map(chaves.map((chave) => [chave.split("|MAT|")[1], consulta()]));
  const faturadas = new Set(["103000001"]);
  const sociais = new Set(["103000002"]);
  const trocas = new Set(["103000003", "103000001"]);

  const contagem = plain(h.faturableStatusCounts(chaves, base, faturadas, sociais, trocas));
  assert.deepEqual(contagem, {
    Faturada: 1,
    "Faturável": 1,
    Social: 1,
    "Troca de titularidade": 1,
    "Provisória": 0,
    "Sem base de consulta": 0,
  });

  const itens = h.faturableKeyItems(chaves, new Set(chaves), new Map(), base, faturadas, sociais, trocas);
  const caixas = plain(h.faturableKindBoxes(itens)).sale;
  assert.deepEqual(caixas, { total: 4, billed: 1, social: 1, ownerChange: 1, backlog: 1 });
  assert.equal(caixas.billed + caixas.social + caixas.ownerChange + caixas.backlog, caixas.total);
});

test("sem a lista de trocas as funções se comportam como antes (o parâmetro novo é opcional)", () => {
  const chaves = ["2026-09|MAT|103000001"];
  const base = new Map([["103000001", consulta()]]);
  assert.equal(h.faturableKeyStatus(chaves[0], base, new Set(), new Set()), "Faturável");
  assert.equal(plain(h.faturableStatusCounts(chaves, base, new Set(), new Set()))["Troca de titularidade"], 0);
});

// ---------------------------------------------------------------------------
// Onde o painel mostra a quarta caixinha.

test("o modelo lê o Consulta Cliente: o hidrômetro é preservado e a leitura das planilhas foi refeita", () => {
  // N° do Medidor entra nas colunas preservadas e no registro do Consulta; PARSER_VERSION sobe para a pasta
  // ser relida (sem isso o cache antigo não traz a coluna e nenhuma troca seria achada).
  assert.match(source, /"INSTALADO EM",\s*"N DO MEDIDOR",/);
  assert.match(source, /hasMeter: Boolean\(text\(row, "N° do Medidor", "N do Medidor"\)\),/);
  const versao = Number(source.match(/const PARSER_VERSION = (\d+);/)?.[1]);
  assert.ok(versao >= 26, `PARSER_VERSION ${versao}`);
});

test("a árvore das vendas ganha a folha Troca de titularidade só quando existe", async () => {
  const lib = (() => {
    const ctx = vm.createContext({ exports: {} });
    return readFile(new URL("../lib/sales-tree.ts", import.meta.url), "utf8").then((texto) => {
      vm.runInContext(
        ts.transpileModule(texto, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        }).outputText,
        ctx,
      );
      return ctx.exports;
    });
  })();
  const { buildSalesTree } = await lib;
  const entrada = (ownerChange) => ({
    total: 100,
    commercial: 60,
    faturable: {
      total: 40,
      billed: 10,
      social: 5,
      ...(ownerChange === undefined ? {} : { ownerChange }),
      backlog: 25 - (ownerChange ?? 0),
      stages: [
        { key: "pendingImplantation", label: "Pendente de Implantação", value: 10 - (ownerChange ?? 0) },
        { key: "pendingTreatment", label: "Pendente de Tratativa", value: 10 },
        { key: "awaitingBilling", label: "Aguardando faturamento", value: 5 },
      ],
    },
    otherChannels: 0,
  });

  const sem = plain(buildSalesTree(entrada(undefined)));
  assert.deepEqual(sem.faturable.leaves.map((folha) => folha.key), ["billed", "social", "backlog"]);
  const zero = plain(buildSalesTree(entrada(0)));
  assert.deepEqual(zero.faturable.leaves.map((folha) => folha.key), ["billed", "social", "backlog"]);

  const com = plain(buildSalesTree(entrada(3)));
  assert.deepEqual(com.faturable.leaves.map((folha) => folha.key), ["billed", "social", "ownerChange", "backlog"]);
  const folha = com.faturable.leaves.find((item) => item.key === "ownerChange");
  assert.equal(folha.label, "Troca de titularidade");
  assert.equal(folha.value, 3);
  assert.equal(com.checks.boxesAddUpToFaturable, true);
  assert.equal(com.consistent, true);
  // Sem a folha nova na soma, a árvore diria que não fecha.
  const naoFecha = plain(buildSalesTree({ ...entrada(3), faturable: { ...entrada(3).faturable, ownerChange: 0 } }));
  assert.equal(naoFecha.checks.boxesAddUpToFaturable, false);
});

test("os cards, a árvore e o Excel dizem 'Troca de titularidade' e o PDF 2 recebe a folha pela árvore", async () => {
  // Card da aba Cadastro - VCG: a linha só aparece com troca (data-owner-change-box).
  assert.match(source, /model\.vcgFaturableOwnerChange \? \(\s*<div[^>]*data-owner-change-box/);
  // A árvore da aba Vendas recebe o número do mesmo modelo.
  assert.match(source, /ownerChange: vcgSalesOwnerChange,\s*backlog: vcgSalesBacklog,/);
  // O Excel tem o motivo e as colunas de prova por matrícula.
  assert.match(source, /"Troca de titularidade: o que mudou": record\.ownerChange\?\.nameChange/);
  assert.match(source, /"Troca de titularidade: nome que veio da rua"/);
  assert.match(source, /"Troca de titularidade: nome no Consulta Cliente"/);
  assert.match(source, /Indicador: "Critério da Troca de titularidade"/);
  // O PDF e o texto não desenham a caixinha, mas a árvore do PDF 2 vem do mesmo modelo.
  const trees = await readFile(new URL("../lib/summary-trees.ts", import.meta.url), "utf8");
  assert.match(trees, /leaves: tree\.faturable\.leaves\.map/);
  assert.match(trees, /"green" \| "amber" \| "blue" \| "slate"/);
  // Os dados do PDF/WhatsApp levam o número para a soma fechar com a Base.
  assert.match(source, /ownerChange: model\.vcgFaturableOwnerChange,/);
  // A ponte Base × Implantações também conhece a caixinha.
  const ponte = await readFile(new URL("../lib/base-implantation-bridge.ts", import.meta.url), "utf8");
  assert.match(ponte, /\{ key: "ownerChange", label: "Troca de titularidade" \}/);
});

test("a Troca de titularidade não mexe no que já existia: o tipo 'Troca de Titularidade' do Forms e o Social seguem", () => {
  // O card "Titularidade trocada" do Cadastro - VCG (resposta do Forms) é outra coisa e continua.
  assert.match(source, /Indicador: "Titularidade trocada \(já tinham nome\)"/);
  // Social e Faturada vêm antes dela na precedência.
  const funcao = source.slice(source.indexOf("function faturableStatus("), source.indexOf("function faturableKeyStatus("));
  assert.ok(funcao.indexOf('return "Social"') < funcao.indexOf('return "Faturada"'));
  assert.ok(funcao.indexOf('return "Faturada"') < funcao.indexOf('return "Troca de titularidade"'));
  assert.ok(funcao.indexOf('return "Troca de titularidade"') < funcao.indexOf('return "Provisória"'));
});

test("o CLAUDE.md, o README e o ARQUITETURA registram a regra, o que NÃO foi feito e a Sub-Categoria do arquivo novo", async () => {
  const claude = await readFile(new URL("../CLAUDE.md", import.meta.url), "utf8");
  assert.match(claude, /Troca de titularidade \(Base Faturável; pedido do usuário, 27\/10\/2026/);
  assert.match(claude, /OWNER_CHANGE_MIN_AGE_DAYS = 90/);
  assert.match(claude, /Sub-Categoria/);
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /Troca de titularidade/);
  const prompt = await readFile(new URL("../PROMPT_PARA_CONTINUAR.md", import.meta.url), "utf8");
  assert.match(prompt, /Troca de titularidade/);
});

test("a versão da tela sobe para o navegador carregar a Troca de titularidade", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  // O APP_BUILD sobe a cada mudança visível; quem fixa o valor atual é o teste da mudança mais recente.
  assert.match(page, /const APP_BUILD = "\d{4}-\d{2}-\d{2}-[a-z0-9-]+";/);
});
