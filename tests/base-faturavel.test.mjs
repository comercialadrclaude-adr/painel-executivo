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

test("a Base Faturável tem o mesmo nome e o mesmo resumo na aba Vendas (árvore) e na aba Cadastro - VCG (card)", async () => {
  assert.doesNotMatch(source, /label="Venda Faturável"/);
  assert.doesNotMatch(source, /indicator: "Venda Faturável/);
  // Aba Cadastro - VCG: o card segue, com o resumo embaixo.
  const posicoes = [];
  let i = source.indexOf('label="Base Faturável"');
  while (i >= 0) {
    posicoes.push(i);
    i = source.indexOf('label="Base Faturável"', i + 1);
  }
  assert.equal(posicoes.length, 1, "o card da aba Cadastro - VCG (a aba Vendas virou árvore em 14/10/2026)");
  const proximo = source.indexOf("<KpiCard", posicoes[0]);
  const card = source.slice(posicoes[0], proximo > 0 ? proximo : posicoes[0] + 4500);
  // O resumo: as três caixinhas, o Backlog em etapas, a divisão do Social, Venda × Tratativa e os motivos.
  for (const parte of ["Faturadas", "Social", "Backlog", "<BacklogStages", "<SocialSplitNote", "<FaturableKinds", "<FaturableBacklogReasons"])
    assert.ok(card.includes(parte), `falta "${parte}" no card`);
  // Aba Vendas: a árvore tem o mesmo nome e as mesmas caixinhas e etapas, e os mesmos detalhes embaixo.
  const tree = await readFile(new URL("../lib/sales-tree.ts", import.meta.url), "utf8");
  assert.match(tree, /label: "Base Faturável"/);
  for (const parte of ['"Faturadas"', '"Social"', '"Backlog"'])
    assert.ok(tree.includes(parte), `falta ${parte} na árvore`);
  assert.match(source, /stages: BACKLOG_STAGES\.map\(\(stage\) => \(\{\s*key: stage\.key,\s*label: stage\.label,\s*value: vcgSalesBacklogStages\[stage\.key\],/);
  const detalhe = source.slice(
    source.indexOf("data-sales-tree-detail"),
    source.indexOf('title="Vendas por dia"'),
  );
  for (const parte of ["<SocialSplitNote", "<BilledSplitNote", "<FaturableKinds", "<FaturableBacklogReasons"])
    assert.ok(detalhe.includes(parte), `falta "${parte}" embaixo da árvore`);
  // As conferências do card usam o nome novo.
  for (const indicador of [
    "Base Faturável: Faturadas + Social + Troca de titularidade + Backlog",
    "Base Faturável: etapas do Backlog",
    "Base Faturável: Venda + Tratativa cadastral",
    "Base Faturável (Cadastro VCG): Faturadas + Social + Troca de titularidade + Backlog",
  ])
    assert.ok(source.replace(/indicator:\s+"/g, 'indicator: "').includes(`indicator: "${indicador}"`), indicador);
});
