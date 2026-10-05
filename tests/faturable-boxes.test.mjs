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
//   Social     · o Consulta Cliente confirma (Social, Cad Único, Projetos, Baixa
//                Renda) ou a O.S./Cadastro diz Social e ainda vai ser tratado;
//   Backlog    · o que falta faturar, sem o Social.
//
// No card, o Social aparece dentro do Backlog ("Faturadas 13 · Backlog 32 (26
// Social)"), como nas duas linhas de cima. Faturadas + Social + Backlog = o total
// de cada tipo, e Venda + Tratativa cadastral = o número grande.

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

// Nove matrículas, uma de cada destino possível, seis de venda e três de tratativa.
const VENDAS = {
  faturada: "103000001",
  social: "103000002",
  socialATratar: "103000003",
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
    [VENDAS.social, consulta("CAD UNICO")],
    [VENDAS.socialATratar, consulta("RESIDENCIAL NORMAL")],
    [VENDAS.faturavel, consulta("RESIDENCIAL NORMAL")],
    [VENDAS.faturada, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.faturada, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.social, consulta("SOCIAL")],
    [TRATATIVAS.faturavel, consulta("RESIDENCIAL NORMAL")],
  ]);
  const faturadas = new Set([VENDAS.faturada, TRATATIVAS.faturada]);
  const sociaisDaOS = new Set([VENDAS.socialATratar]);
  return { chaves, campo, porChave, base, faturadas, sociaisDaOS };
}

test("each status falls into exactly one caixinha", () => {
  assert.equal(h.faturableBox("Faturada"), "billed");
  assert.equal(h.faturableBox("Social"), "social");
  assert.equal(h.faturableBox("Social a tratar"), "social");
  assert.equal(h.faturableBox("Faturável"), "backlog");
  assert.equal(h.faturableBox("Provisória"), "backlog");
  assert.equal(h.faturableBox("Sem base de consulta"), "backlog");
});

test("venda and tratativa cadastral each add up to their three caixinhas", () => {
  const c = cenario();
  const itens = h.faturableKeyItems(c.chaves, c.campo, c.porChave, c.base, c.faturadas, c.sociaisDaOS);
  const caixas = plain(h.faturableKindBoxes(itens));

  assert.deepEqual(caixas.sale, { total: 6, billed: 1, social: 2, backlog: 3 });
  assert.deepEqual(caixas.cadastral, { total: 3, billed: 1, social: 1, backlog: 1 });
  for (const tipo of [caixas.sale, caixas.cadastral])
    assert.equal(tipo.billed + tipo.social + tipo.backlog, tipo.total);
  // Nenhuma matrícula fica de fora: os dois tipos somam o número grande.
  assert.equal(caixas.sale.total + caixas.cadastral.total, c.chaves.length);
});

test("the caixinhas by type agree with the two lines at the top of the card", () => {
  const c = cenario();
  const itens = h.faturableKeyItems(c.chaves, c.campo, c.porChave, c.base, c.faturadas, c.sociaisDaOS);
  const caixas = plain(h.faturableKindBoxes(itens));
  const situacao = plain(h.faturableStatusCounts(c.chaves, c.base, c.faturadas, c.sociaisDaOS));

  // Faturadas do card = Faturadas dos dois tipos.
  assert.equal(situacao["Faturada"], caixas.sale.billed + caixas.cadastral.billed);
  // O Backlog do card inclui todo o Social: Social + Social a tratar + o resto.
  const backlogDoCard =
    situacao["Faturável"] + situacao["Provisória"] + situacao["Sem base de consulta"] +
    situacao["Social"] + situacao["Social a tratar"];
  assert.equal(backlogDoCard, caixas.sale.social + caixas.sale.backlog + caixas.cadastral.social + caixas.cadastral.backlog);
  // Faturadas + Backlog = o número grande.
  assert.equal(situacao["Faturada"] + backlogDoCard, c.chaves.length);
});

test("the Social that already has a bill is Faturada, not counted twice", () => {
  // A regra de precedência segue valendo: Faturada vem antes de Social. Uma
  // matrícula Social que já tem cobrança está só em Faturadas.
  const chaves = [chave("103000010")];
  const base = new Map([["103000010", consulta("SOCIAL")]]);
  const itens = h.faturableKeyItems(chaves, new Set(chaves), new Map(), base, new Set(["103000010"]), new Set());
  assert.deepEqual(plain(h.faturableKindBoxes(itens)).sale, { total: 1, billed: 1, social: 0, backlog: 0 });
});

test("the cards write each type with its caixinhas, with the Social inside the Backlog", () => {
  const linha = dashboard.slice(dashboard.indexOf("function FaturableKindLine("), dashboard.indexOf("function FaturableKinds("));
  assert.match(linha, /Faturadas \{brNumber\(counts\.billed\)\} · Backlog \{brNumber\(backlog\)\}/);
  // O Backlog do tipo inclui o Social, e o Social é dito entre parênteses.
  assert.match(linha, /const backlog = counts\.backlog \+ counts\.social;/);
  assert.match(linha, /\(\$\{brNumber\(counts\.social\)\} Social\)/);
  assert.match(linha, /data-faturable-boxes=\{kind\}/);
  // Venda e Tratativa cadastral usam a mesma linha, nas duas abas.
  assert.match(dashboard, /<FaturableKindLine label="Venda" counts=\{kinds\.sale\} kind="sale" \/>/);
  assert.match(dashboard, /label="Tratativa cadastral"\s*counts=\{kinds\.cadastral\}/);
});

test("the Conferências tab checks that no number is left loose", () => {
  const bloco = dashboard.slice(dashboard.indexOf("const consistencyChecks = ["), dashboard.indexOf("].map((check) => ({"));
  for (const indicador of [
    "Venda Faturável: Faturadas + Backlog",
    "Venda Faturável: Venda + Tratativa cadastral",
    "Venda Faturável: caixinhas por tipo",
    "Venda Faturável (Cadastro VCG): Faturadas + Backlog",
    "Venda Faturável (Cadastro VCG): caixinhas por tipo",
  ])
    assert.ok(bloco.includes(`indicator: "${indicador}"`), `falta a conferência "${indicador}"`);
  // A conferência olha o número do card contra a soma das caixinhas.
  assert.match(bloco, /recalculated: vcgSalesStatus\["Faturada"\] \+ vcgSalesBacklog/);
  assert.match(bloco, /recalculated: vcgFaturableBilled \+ vcgFaturableBacklog/);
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
