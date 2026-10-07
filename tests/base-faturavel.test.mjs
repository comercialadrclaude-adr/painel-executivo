import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { appRow, loadDashboardHelpers } from "./support/dashboard-helpers.mjs";

// Pedido do usuário (07/10/2026), com o print do card "Venda Faturável" em 45:
//
// 1) "Preciso que volte para quando os faturáveis eram 62": o desdobro (coluna
//    "Serviço adicionais resposta" preenchida) tirou 17 matrículas das faturáveis
//    (62 → 45), e a contagem anterior volta. O resumo embaixo do card continua:
//    Faturadas, Social, Backlog em etapas, Venda e Tratativa cadastral.
// 2) "Mude o nome para Base Faturável".

const source = await readFile(new URL("../app/dashboard-client.tsx", import.meta.url), "utf8");
const h = loadDashboardHelpers([
  "norm",
  "val",
  "activityType",
  "activityStatus",
  "activityTeam",
  "activityCode",
  "activityFaturableConnection",
  "connectionsWithDesdobro",
  "markDesdobroMatriculas",
  "isDesdobroMatricula",
  "isVcgSale",
]);

const os = (matricula, extra = {}) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Ligação de Água",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGEXTIN-001",
    "CODIGO DESCRICAO": "317007-IMPLANTAÇÃO DE LIGAÇÃO DE ÁGUA 3/4",
    ...extra,
  });
const venda = (matricula) =>
  appRow(h, {
    MATRICULA: matricula,
    "TIPO DE ATIVIDADE": "Venda Potenciais/Factíveis",
    "STATUS DA ATIVIDADE": "Finalizada",
    RECURSO: "RIOVCGVENIN-001",
    "CODIGO DESCRICAO": "313001",
  });

test("62 vendas faturáveis seguem 62 mesmo com 17 matrículas com desdobro (e não 45)", () => {
  const linhas = [];
  for (let i = 1; i <= 62; i += 1) {
    const matricula = String(103000000 + i);
    linhas.push(venda(matricula));
    // As 17 primeiras têm uma O.S. de implantação com o "Serviço adicionais resposta" preenchido.
    if (i <= 17) linhas.push({ ...os(matricula), __DESDOBRO: true });
  }
  const desdobro = h.connectionsWithDesdobro(linhas);
  assert.equal(desdobro.size, 17, "17 matrículas com desdobro");
  const marcadas = h.markDesdobroMatriculas(linhas, desdobro);
  assert.equal(marcadas.filter(h.isVcgSale).length, 62, "as faturáveis seguem 62");
  assert.equal(linhas.filter(h.isVcgSale).length, 62);
  // O desdobro só é contado à parte: das 62 vendas, 17 são de matrícula com desdobro.
  assert.equal(marcadas.filter((linha) => h.isVcgSale(linha) && h.isDesdobroMatricula(linha)).length, 17);
});

test("os dois cards se chamam Base Faturável, com o mesmo resumo embaixo", () => {
  assert.doesNotMatch(source, /label="Venda Faturável"/);
  assert.doesNotMatch(source, /indicator: "Venda Faturável/);
  const posicoes = [];
  let i = source.indexOf('label="Base Faturável"');
  while (i >= 0) {
    posicoes.push(i);
    i = source.indexOf('label="Base Faturável"', i + 1);
  }
  assert.equal(posicoes.length, 2, "os dois cards (aba Vendas e aba Cadastro - VCG)");
  for (const inicio of posicoes) {
    // Do rótulo até o próximo card (ou, no último da aba, uma janela do tamanho do card).
    const proximo = source.indexOf("<KpiCard", inicio);
    const card = source.slice(inicio, proximo > 0 ? proximo : inicio + 4500);
    // O resumo: as três caixinhas, o Backlog em etapas, a divisão do Social, Venda × Tratativa e os motivos.
    for (const parte of ["Faturadas", "Social", "Backlog", "<BacklogStages", "<SocialSplitNote", "<FaturableKinds", "<FaturableBacklogReasons"])
      assert.ok(card.includes(parte), `falta "${parte}" no card`);
  }
  // As conferências do card usam o nome novo.
  for (const indicador of [
    "Base Faturável: Faturadas + Social + Backlog",
    "Base Faturável: etapas do Backlog",
    "Base Faturável: Venda + Tratativa cadastral",
    "Base Faturável (Cadastro VCG): Faturadas + Social + Backlog",
  ])
    assert.ok(source.includes(`indicator: "${indicador}"`), indicador);
});
