import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Nenhum número do card Venda Faturável fica solto. Cada matrícula faturável —
// venda (O.S. 313001 ou "Venda factível") ou tratativa cadastral ("Lote não
// cadastrado — novo cliente") — cai em exatamente UMA caixinha:
//
//   Faturadas  · já tem cobrança de ligação de água no Serviço Avulso (ou no
//                Faturamento Implantação);
//   Social     · SÓ o que o Serviço Avulso já constatou como Social (a cobrança
//                da ligação de água traz a categoria SOCIAL ou SOCIAL ESPECIAL).
//                O Social do Consulta Cliente, da O.S. e do Cadastro não
//                classifica mais a matrícula (pedido do usuário, 05/10/2026);
//   Backlog    · o que falta faturar: faturável confirmada, provisória e sem base.
//
// Faturadas + Social + Backlog = o total de cada tipo, e Venda + Tratativa
// cadastral = o número grande. Cada card mostra "Faturadas 13 · Social 1 ·
// Backlog 31".

const dashboard = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "faturableStatus",
  "faturableKeyStatus",
  "faturableStatusCounts",
  "faturableBox",
  "faturableKindBoxes",
  "faturableKeyItems",
  "groupFaturableFormRows",
  "isProvisionalConnectionNumber",
]);
const plain = (value) => JSON.parse(JSON.stringify(value));

const resposta = (matricula, texto) =>
  appRow(h, {
    MATRICULA: matricula,
    "ATUALIZACAO REALIZADA": texto,
    "HORA DE CONCLUSAO": new Date("2026-09-03T10:00:00"),
  });
const chave = (matricula) => `2026-09|MAT|${matricula}`;
const consulta = (subCategory, connectionStatus = "ATIVA") => ({ subCategory, connectionStatus });

// Dez matrículas, uma de cada destino possível: sete de venda e três de tratativa.
const VENDAS = {
  faturada: "103000001",
  social: "103000002",
  socialSoDoConsulta: "103000003",
  faturavel: "103000004",
  provisoria: "92600000001",
  semBase: "103000006",
};
const TRATATIVAS = { faturada: "103000007", social: "103000008", faturavel: "103000009" };

function cenario() {
  const formularios = Object.values(TRATATIVAS).map((m) =>
    resposta(m, "Lote não cadastrado - novo cliente"),
  );
  const porChave = h.groupFaturableFormRows(formularios);
  const campo = new Set(Object.values(VENDAS).map(chave));
  const chaves = [...Object.values(VENDAS).map(chave), ...porChave.keys()];
  const base = new Map([
    [VENDAS.faturada, consulta("RESIDENCIAL NORMAL")],
    [VENDAS.social, consulta("SOCIAL")],
    // Social só pelo Consulta Cliente: não classifica, vai para o Backlog.
    [VENDAS.socialSoDoConsulta, consulta("CAD UNICO")],
    [VENDAS.faturavel, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.faturada, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.social, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.faturavel, consulta("RESIDENCIAL NORMAL")],
  ]);
  const faturadas = new Set([VENDAS.faturada, VENDAS.social, TRATATIVAS.faturada, TRATATIVAS.social]);
  // O que o Serviço Avulso já constatou como Social.
  const sociaisDoServicoAvulso = new Set([VENDAS.social, TRATATIVAS.social]);
  return { chaves, campo, porChave, base, faturadas, sociaisDoServicoAvulso };
}

test("each status falls into exactly one caixinha", () => {
  assert.equal(h.faturableBox("Faturada"), "billed");
  assert.equal(h.faturableBox("Social"), "social");
  assert.equal(h.faturableBox("Faturável"), "backlog");
  assert.equal(h.faturableBox("Provisória"), "backlog");
  assert.equal(h.faturableBox("Sem base de consulta"), "backlog");
});

test("venda and tratativa cadastral each add up to their three caixinhas", () => {
  const c = cenario();
  const itens = h.faturableKeyItems(c.chaves, c.campo, c.porChave, c.base, c.faturadas, c.sociaisDoServicoAvulso);
  const caixas = plain(h.faturableKindBoxes(itens));

  // Venda: 1 faturada, 1 Social (Serviço Avulso) e 4 no Backlog — a Social só do
  // Consulta Cliente, a faturável, a provisória e a sem base.
  assert.deepEqual(caixas.sale, { total: 6, billed: 1, social: 1, backlog: 4 });
  assert.deepEqual(caixas.cadastral, { total: 3, billed: 1, social: 1, backlog: 1 });
  for (const tipo of [caixas.sale, caixas.cadastral])
    assert.equal(tipo.billed + tipo.social + tipo.backlog, tipo.total);
  // Nenhuma matrícula fica de fora: os dois tipos somam o número grande.
  assert.equal(caixas.sale.total + caixas.cadastral.total, c.chaves.length);
});

test("the caixinhas by type agree with the lines at the top of the card", () => {
  const c = cenario();
  const itens = h.faturableKeyItems(c.chaves, c.campo, c.porChave, c.base, c.faturadas, c.sociaisDoServicoAvulso);
  const caixas = plain(h.faturableKindBoxes(itens));
  const situacao = plain(h.faturableStatusCounts(c.chaves, c.base, c.faturadas, c.sociaisDoServicoAvulso));

  assert.equal(situacao["Faturada"], caixas.sale.billed + caixas.cadastral.billed);
  assert.equal(situacao["Social"], caixas.sale.social + caixas.cadastral.social);
  // O Backlog do card é a faturável, a provisória e a sem base — o Social não está nele.
  const backlogDoCard = situacao["Faturável"] + situacao["Provisória"] + situacao["Sem base de consulta"];
  assert.equal(backlogDoCard, caixas.sale.backlog + caixas.cadastral.backlog);
  // Faturadas + Social + Backlog = o número grande.
  assert.equal(situacao["Faturada"] + situacao["Social"] + backlogDoCard, c.chaves.length);
});

test("the Social of the Consulta Cliente is Backlog, and the Social of the Serviço Avulso is only Social", () => {
  // Social só pelo Consulta Cliente (Cad Único), sem cobrança: Backlog.
  const soConsulta = [chave("103000010")];
  const base = new Map([["103000010", consulta("CAD UNICO")]]);
  let itens = h.faturableKeyItems(soConsulta, new Set(soConsulta), new Map(), base, new Set(), new Set());
  assert.deepEqual(plain(h.faturableKindBoxes(itens)).sale, { total: 1, billed: 0, social: 0, backlog: 1 });
  // Social constatado no Serviço Avulso, com cobrança: só Social, não conta em Faturadas.
  const noServicoAvulso = [chave("103000011")];
  const base2 = new Map([["103000011", consulta("SOCIAL")]]);
  itens = h.faturableKeyItems(noServicoAvulso, new Set(noServicoAvulso), new Map(), base2, new Set(["103000011"]), new Set(["103000011"]));
  assert.deepEqual(plain(h.faturableKindBoxes(itens)).sale, { total: 1, billed: 0, social: 1, backlog: 0 });
});

test("the cards write each type with its three caixinhas", () => {
  const linha = dashboard.slice(dashboard.indexOf("function FaturableKindLine("), dashboard.indexOf("function FaturableKinds("));
  assert.match(
    linha,
    /Faturadas \{brNumber\(counts\.billed\)\} · Social \{brNumber\(counts\.social\)\} ·\s*Backlog \{brNumber\(counts\.backlog\)\}/,
  );
  // O Social não está mais dentro do Backlog.
  assert.doesNotMatch(linha, /counts\.backlog \+ counts\.social|\(\$\{brNumber\(counts\.social\)\} Social\)/);
  assert.match(linha, /data-faturable-boxes=\{kind\}/);
  // Venda e Tratativa cadastral usam a mesma linha, nas duas abas.
  assert.match(dashboard, /<FaturableKindLine label="Venda" counts=\{kinds\.sale\} kind="sale" \/>/);
  assert.match(dashboard, /label="Tratativa cadastral"\s*counts=\{kinds\.cadastral\}/);
});

test("the Conferências tab checks that no number is left loose", () => {
  const bloco = dashboard.slice(dashboard.indexOf("const consistencyChecks = ["), dashboard.indexOf("].map((check) => ({"));
  for (const indicador of [
    "Venda Faturável: Faturadas + Social + Backlog",
    "Venda Faturável: Venda + Tratativa cadastral",
    "Venda Faturável: caixinhas por tipo",
    "Venda Faturável (Cadastro VCG): Faturadas + Social + Backlog",
    "Venda Faturável (Cadastro VCG): caixinhas por tipo",
  ])
    assert.ok(bloco.includes(`indicator: "${indicador}"`), `falta a conferência "${indicador}"`);
  // A conferência olha o número do card contra a soma das caixinhas.
  assert.match(bloco, /recalculated:\s*vcgSalesStatus\["Faturada"\] \+ vcgSalesSocial \+ vcgSalesBacklog/);
  assert.match(bloco, /recalculated:\s*vcgFaturableBilled \+ vcgFaturableSocial \+ vcgFaturableBacklog/);
});

test("each record carries its caixinha and the billing that sustains it", () => {
  const registros = dashboard.slice(dashboard.indexOf("const vcgFaturableRecords = ["), dashboard.indexOf("const vcgCadastralRecords"));
  assert.match(registros, /box: faturableBox\(status\)/);
  assert.match(registros, /billingReference:/);
  assert.match(registros, /billingValue:/);
  assert.match(registros, /billingSource:/);
  assert.match(registros, /otherCharges:/);
  // Os cartões da aba VCG contam os próprios registros, os da aba Vendas as chaves.
  assert.match(dashboard, /const vcgFaturableKindBoxes = faturableKindBoxes\(vcgFaturableRecords\)/);
  assert.match(dashboard, /const vcgSalesKindBoxes = faturableKindBoxes\(/);
});
