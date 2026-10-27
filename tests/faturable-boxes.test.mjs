import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Nenhum número do card Base Faturável fica solto. Cada matrícula faturável —
// venda (O.S. 313001 ou "Venda factível") ou tratativa cadastral ("Lote não
// cadastrado — novo cliente") — cai em exatamente UMA caixinha:
//
//   Faturadas  · já tem cobrança de ligação de água no Serviço Avulso (ou no
//                Faturamento Implantação);
//   Social     · a MESMA regra das Implantações: a sub-categoria do Consulta Cliente
//                (Social, Cad Único, Projetos, Baixa Renda) ou a categoria Social
//                da O.S. ou do Cadastro. Social vem antes de Faturada (pedido do
//                usuário, 05/10/2026, para a árvore de vendas bater com a de
//                implantação);
//   Troca de titularidade · a matrícula já tinha hidrômetro antes da O.S. e o nome foi incluído ou
//                modificado (27/10/2026): não vai faturar, então sai do Backlog; só existe com a prova do
//                Consulta Cliente (tests/troca-de-titularidade.test.mjs);
//   Backlog    · o que falta faturar: faturável confirmada, provisória e sem base.
//
// Faturadas + Social + Troca de titularidade + Backlog = o total de cada tipo, e Venda + Tratativa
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

// Nove matrículas, uma de cada destino possível: seis de venda e três de tratativa.
const VENDAS = {
  faturada: "103000001",
  social: "103000002",
  socialSoDaOS: "103000003",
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
    // Social só pela O.S.: também é Social.
    [VENDAS.socialSoDaOS, consulta("RESIDENCIAL NORMAL")],
    [VENDAS.faturavel, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.faturada, consulta("RESIDENCIAL NORMAL")],
    [TRATATIVAS.social, consulta("CAD UNICO")],
    [TRATATIVAS.faturavel, consulta("RESIDENCIAL NORMAL")],
  ]);
  // A Social que já tem cobrança (VENDAS.social) conta só como Social.
  const faturadas = new Set([VENDAS.faturada, VENDAS.social, TRATATIVAS.faturada]);
  const sociaisDaOS = new Set([VENDAS.socialSoDaOS]);
  return { chaves, campo, porChave, base, faturadas, sociaisDoServicoAvulso: sociaisDaOS };
}

test("each status falls into exactly one caixinha", () => {
  assert.equal(h.faturableBox("Faturada"), "billed");
  assert.equal(h.faturableBox("Social"), "social");
  assert.equal(h.faturableBox("Troca de titularidade"), "ownerChange");
  assert.equal(h.faturableBox("Faturável"), "backlog");
  assert.equal(h.faturableBox("Provisória"), "backlog");
  assert.equal(h.faturableBox("Sem base de consulta"), "backlog");
});

test("venda and tratativa cadastral each add up to their caixinhas", () => {
  const c = cenario();
  const itens = h.faturableKeyItems(c.chaves, c.campo, c.porChave, c.base, c.faturadas, c.sociaisDoServicoAvulso);
  const caixas = plain(h.faturableKindBoxes(itens));

  // Venda: 1 faturada, 2 Social (o Consulta Cliente, mesmo já cobrada, e a O.S.) e
  // 3 no Backlog — a faturável, a provisória e a sem base.
  assert.deepEqual(caixas.sale, { total: 6, billed: 1, social: 2, ownerChange: 0, backlog: 3 });
  assert.deepEqual(caixas.cadastral, { total: 3, billed: 1, social: 1, ownerChange: 0, backlog: 1 });
  for (const tipo of [caixas.sale, caixas.cadastral])
    assert.equal(tipo.billed + tipo.social + tipo.ownerChange + tipo.backlog, tipo.total);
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
  const backlogDoCard = situacao["Faturável"] + situacao["Provisória"] + situacao["Sem base de consulta"];
  assert.equal(backlogDoCard, caixas.sale.backlog + caixas.cadastral.backlog);
  assert.equal(situacao["Faturada"] + situacao["Social"] + backlogDoCard, c.chaves.length);
});

test("the Social of the Consulta Cliente is Social even when it is already billed", () => {
  // Social pelo Consulta Cliente (Cad Único), sem cobrança: Social.
  const soConsulta = [chave("103000010")];
  const base = new Map([["103000010", consulta("CAD UNICO")]]);
  let itens = h.faturableKeyItems(soConsulta, new Set(soConsulta), new Map(), base, new Set(), new Set());
  assert.deepEqual(plain(h.faturableKindBoxes(itens)).sale, { total: 1, billed: 0, social: 1, ownerChange: 0, backlog: 0 });
  // Social com cobrança: só Social, não conta em Faturadas (como nas Implantações).
  const cobrada = [chave("103000011")];
  const base2 = new Map([["103000011", consulta("SOCIAL")]]);
  itens = h.faturableKeyItems(cobrada, new Set(cobrada), new Map(), base2, new Set(["103000011"]), new Set());
  assert.deepEqual(plain(h.faturableKindBoxes(itens)).sale, { total: 1, billed: 0, social: 1, ownerChange: 0, backlog: 0 });
});

test("the cards write each type with its caixinhas", () => {
  const linha = dashboard.slice(dashboard.indexOf("function FaturableKindLine("), dashboard.indexOf("function FaturableKinds("));
  assert.match(
    linha,
    /Faturadas \{brNumber\(counts\.billed\)\} · Social \{brNumber\(counts\.social\)\} ·\s*\{counts\.ownerChange\s*\?[\s\S]*?Troca de titularidade[\s\S]*?: ""\}\{" "\}\s*Backlog \{brNumber\(counts\.backlog\)\}/,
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
    "Base Faturável: Faturadas + Social + Troca de titularidade + Backlog",
    "Base Faturável: Venda + Tratativa cadastral",
    "Base Faturável: caixinhas por tipo",
    "Base Faturável (Cadastro VCG): Faturadas + Social + Troca de titularidade + Backlog",
    "Base Faturável (Cadastro VCG): caixinhas por tipo",
  ])
    assert.ok(
      new RegExp(`indicator:\\s*"${indicador.replace(/[()+]/g, "\\$&")}"`).test(bloco),
      `falta a conferência "${indicador}"`,
    );
  // A conferência olha o número do card contra a soma das caixinhas.
  assert.match(
    bloco,
    /recalculated:\s*vcgSalesStatus\["Faturada"\] \+\s*vcgSalesSocial \+\s*vcgSalesOwnerChange \+\s*vcgSalesBacklog/,
  );
  assert.match(
    bloco,
    /recalculated:\s*vcgFaturableBilled \+\s*vcgFaturableSocial \+\s*vcgFaturableOwnerChange \+\s*vcgFaturableBacklog/,
  );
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
